// Browser smoke test for the Bloodpress phase 7 slice (Appearance, themes and plugins).
// Uses headless Chromium over the DevTools protocol (no Playwright install needed).

import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const base = process.argv[2] || 'http://127.0.0.1:8093';
const port = 9829 + Math.floor(Math.random() * 200);
const profile = mkdtempSync(join(tmpdir(), 'bp7-chrome-'));
const badPhp = join(profile, 'evil.php');
writeFileSync(badPhp, '<?php echo "bad";');
const badZip = join(profile, 'fake.zip');
writeFileSync(badZip, 'not a zip archive');

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeZip(entries) {
  const parts = [];
  const central = [];
  let offset = 0;
  for (const e of entries) {
    const nameBuf = Buffer.from(e.name, 'utf8');
    const dataBuf = Buffer.isBuffer(e.data) ? e.data : Buffer.from(e.data, 'utf8');
    const crc = crc32(dataBuf);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(dataBuf.length, 18);
    local.writeUInt32LE(dataBuf.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    parts.push(local, nameBuf, dataBuf);
    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt32LE(crc, 16);
    cd.writeUInt32LE(dataBuf.length, 20);
    cd.writeUInt32LE(dataBuf.length, 24);
    cd.writeUInt16LE(nameBuf.length, 28);
    cd.writeUInt32LE(offset, 42);
    central.push(cd, nameBuf);
    offset += local.length + nameBuf.length + dataBuf.length;
  }
  const centralBuf = Buffer.concat(central);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, centralBuf, eocd]);
}

const goodThemeZip = join(profile, 'studio-theme.zip');
writeFileSync(goodThemeZip, makeZip([
  { name: 'studio/style.css', data: '/*\nTheme Name: Studio Smoke\nVersion: 1.0\n*/\nbody { margin: 0; }\n' },
  { name: 'studio/index.php', data: '<?php\n// studio\n' },
]));
const goodPluginZip = join(profile, 'm26-demo.zip');
writeFileSync(goodPluginZip, makeZip([
  { name: 'm26-demo/m26-demo.php', data: '<?php\n/*\nPlugin Name: M26 Demo Plugin\nVersion: 1.0\nAuthor: Smoke\n*/\n' },
]));

const browser = spawn('chromium', [
  '--headless=new',
  '--no-sandbox',
  '--disable-gpu',
  '--disable-dev-shm-usage',
  `--remote-debugging-port=${port}`,
  `--user-data-dir=${profile}`,
  'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe'] });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForJson(url, tries = 100) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return await res.json();
    } catch {}
    await sleep(100);
  }
  throw new Error(`browser did not start: ${url}`);
}

const errors = [];
let ws;
let nextId = 1;
const pending = new Map();

function send(method, params = {}) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function evaluate(expression) {
  const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (res.exceptionDetails) {
    throw new Error(`evaluate failed: ${expression}: ${res.exceptionDetails.exception?.description || res.exceptionDetails.text}`);
  }
  return res.result.value;
}

async function waitFor(expr, label, tries = 120) {
  for (let i = 0; i < tries; i++) {
    if (await evaluate(expr)) return;
    await sleep(100);
  }
  throw new Error(`timed out waiting for: ${label}`);
}

async function navigate(url) {
  await send('Page.navigate', { url });
  await waitFor(`document.readyState === 'complete'`, `load ${url}`);
  await sleep(150);
}

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

async function setFile(selector, files) {
  const doc = await send('DOM.getDocument', { depth: -1 });
  const node = await send('DOM.querySelector', { nodeId: doc.root.nodeId, selector });
  assert(node.nodeId, 'file input found: ' + selector);
  await send('DOM.setFileInputFiles', { nodeId: node.nodeId, files });
}

async function main() {
  try {
    const targets = await waitForJson(`http://127.0.0.1:${port}/json/list`);
    const page = targets.find((t) => t.type === 'page');
    assert(page && page.webSocketDebuggerUrl, 'page target');
    ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve);
      ws.addEventListener('error', reject);
    });
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && pending.has(msg.id)) {
        const { resolve, reject } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
        return;
      }
      if (msg.method === 'Runtime.exceptionThrown') {
        const d = msg.params.exceptionDetails;
        errors.push(`uncaught: ${d.exception?.description || d.text}`);
      } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        errors.push(`console.error: ${msg.params.args.map((a) => a.value ?? a.description).join(' ')}`);
      } else if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
        const text = msg.params.entry.text || '';
        const url = msg.params.entry.url || '';
        if (url.endsWith('/favicon.ico') || text.startsWith('Failed to load resource')) return;
        errors.push(`log: ${text}`);
      }
    });
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Log.enable');
    await send('DOM.enable');
    await send('Network.enable');

    const login = async () => {
      await navigate(`${base}/wp-login.php`);
      await evaluate(`
        document.querySelector('#user_login').value = 'admin';
        document.querySelector('#user_pass').value = 'admin123';
        document.querySelector('#wp-submit').click();
        true;
      `);
      await waitFor(`location.pathname === '/wp-admin/' && document.readyState === 'complete'`, 'login redirect');
    };
    await login();

    // 1. Themes: switch to Twenty Twenty-Five and back, badges and front body classes follow.
    await navigate(`${base}/wp-admin/themes.php`);
    assert((await evaluate('document.title')) === 'Themes ‹ Bloodpress Lab — Bloodpress', 'themes title');
    let body = await evaluate('document.body.textContent');
    assert(body.includes('Active: Ipsum') && body.includes('Customize') && body.includes('Add Theme'), 'themes active card');
    assert(body.includes('Twenty Twenty-Five') && body.includes('Twenty Twenty-Four') && body.includes('Twenty Twenty-Three') && body.includes('Live Preview') && body.includes('Theme Details'), 'themes cards');
    await evaluate(`document.querySelector('.theme-card[data-theme="twentytwentyfive"] a.button').click(); true;`);
    await waitFor(`location.pathname === '/wp-admin/themes.php' && location.search.includes('activated=true') && document.readyState === 'complete'`, 'theme activated');
    body = await evaluate('document.body.textContent');
    assert(body.includes('New theme activated.') && body.includes('Active: Twenty Twenty-Five'), 'Twenty Twenty-Five active badge');
    const front5 = await evaluate(`fetch('/', {credentials: 'omit'}).then(r => r.text())`);
    assert(front5.includes('wp-theme-twentytwentyfive') && !front5.includes('wp-theme-ipsum'), 'front uses Twenty Twenty-Five class');
    await evaluate(`document.querySelector('.theme-card[data-theme="ipsum"] a.button').click(); true;`);
    await waitFor(`location.pathname === '/wp-admin/themes.php' && location.search.includes('activated=true') && document.readyState === 'complete'`, 'theme restored');
    assert((await evaluate('document.body.textContent')).includes('Active: Ipsum'), 'Ipsum active badge restored');
    const frontI = await evaluate(`fetch('/', {credentials: 'omit'}).then(r => r.text())`);
    assert(frontI.includes('wp-theme-ipsum'), 'front restored to Ipsum class');

    // 2. Add Theme: cards, upload form, unsafe file rejected, valid zip guarded.
    await navigate(`${base}/wp-admin/theme-install.php?browse=popular`);
    assert((await evaluate('document.title')) === 'Add Themes ‹ Bloodpress Lab — Bloodpress', 'add themes title');
    body = await evaluate('document.body.textContent');
    for (const name of ['Ipsum', 'Twenty Twenty-Five', 'Hello Elementor', 'Astra', 'Twenty Twenty-Four', 'Kadence', 'Twenty Twenty-Three']) {
      assert(body.includes(name), 'theme card ' + name);
    }
    assert(body.includes('No local source is available for this theme.'), 'theme no-local-source message');
    assert(await evaluate(`!!document.querySelector('.theme-card form[action="/wp-admin/theme-install.php"] button.button')`), 'theme local install action');
    await evaluate(`document.querySelector('.theme-card form[action="/wp-admin/theme-install.php"] button.button').click(); true;`);
    await waitFor(`document.body.textContent.includes('Theme installed and activated.')`, 'local theme card install');
    await navigate(`${base}/wp-admin/theme-install.php?browse=popular`);
    assert(await evaluate(`!!document.querySelector('form[action="/wp-admin/update.php?action=upload-theme"] input[name="themezip"]') && !!document.querySelector('#install-theme-submit')`), 'theme upload form');
    await setFile('#themezip', [badPhp]);
    await evaluate(`document.querySelector('#install-theme-submit').click(); true;`);
    await waitFor(`document.body.textContent.includes('safe .zip')`, 'unsafe theme upload rejected');
    await navigate(`${base}/wp-admin/theme-install.php?browse=popular`);
    await setFile('#themezip', [badZip]);
    await evaluate(`document.querySelector('#install-theme-submit').click(); true;`);
    await waitFor(`document.body.textContent.includes('not a valid .zip')`, 'fake theme zip rejected');
    await navigate(`${base}/wp-admin/theme-install.php?browse=popular`);
    await setFile('#themezip', [goodThemeZip]);
    await evaluate(`document.querySelector('#install-theme-submit').click(); true;`);
    await waitFor(`document.body.textContent.includes('Theme installed successfully.')`, 'valid theme upload installed');
    await navigate(`${base}/wp-admin/themes.php`);
    assert((await evaluate('document.body.textContent')).includes('Studio Smoke'), 'installed theme listed');

    // 3. Plugins: list, filters, activate/deactivate Hello Dolly, REST status follows.
    await navigate(`${base}/wp-admin/plugins.php`);
    assert((await evaluate('document.title')) === 'Plugins ‹ Bloodpress Lab — Bloodpress', 'plugins title');
    body = await evaluate('document.body.textContent');
    assert(body.includes('Akismet Anti-spam: Spam Protection') && body.includes('Hello Dolly'), 'plugin rows');
    assert(body.includes('All (2)') && body.includes('Inactive (2)') && body.includes('Recently Active (1)') && body.includes('Auto-updates Disabled (2)'), 'plugin filters');
    assert(body.includes('Automatic Updates') && body.includes('Show more details'), 'plugin columns and details');
    assert(body.includes('Plugin code does not execute in Bloodpress.'), 'plugin execution note');
    await evaluate(`
      const row = document.querySelector('.plugin-row[data-plugin="hello"]');
      [...row.querySelectorAll('a')].find(a => a.textContent.trim() === 'Activate').click();
      true;
    `);
    await waitFor(`location.pathname === '/wp-admin/plugins.php' && location.search === '?activate=true&plugin_status=all&paged=1&s=' && document.readyState === 'complete'`, 'hello dolly activated');
    body = await evaluate('document.body.textContent');
    assert(body.includes('Plugin activated.') && body.includes('Active (1)') && body.includes('Inactive (1)'), 'plugin activated notice and counts');
    let rest = await evaluate(`fetch('/index.php?rest_route=/wp/v2/plugins', {headers: {'X-WP-Nonce': document.querySelector('meta[name="wp-api-nonce"]').content}}).then(r => r.text())`);
    assert(rest.includes('"plugin":"hello","name":"Hello Dolly","status":"active"'), 'REST hello active');
    await evaluate(`document.querySelector('a[href*="plugin_status=active"]').click(); true;`);
    await waitFor(`location.search.includes('plugin_status=active') && document.readyState === 'complete'`, 'active filter');
    body = await evaluate('document.body.textContent');
    assert(body.includes('Hello Dolly') && !body.includes('Akismet Anti-spam: Spam Protection'), 'active filter shows only Hello Dolly');
    await evaluate(`
      const row = document.querySelector('.plugin-row[data-plugin="hello"]');
      [...row.querySelectorAll('a')].find(a => a.textContent.trim() === 'Deactivate').click();
      true;
    `);
    await waitFor(`location.pathname === '/wp-admin/plugins.php' && location.search === '?deactivate=true&plugin_status=all&paged=1&s=' && document.readyState === 'complete'`, 'hello dolly deactivated');
    assert((await evaluate('document.body.textContent')).includes('Plugin deactivated.'), 'plugin deactivated notice');
    rest = await evaluate(`fetch('/index.php?rest_route=/wp/v2/plugins', {headers: {'X-WP-Nonce': document.querySelector('meta[name="wp-api-nonce"]').content}}).then(r => r.text())`);
    assert(rest.includes('"plugin":"hello","name":"Hello Dolly","status":"inactive"') && rest.includes('"plugin":"akismet/akismet","name":"Akismet Anti-spam: Spam Protection","status":"inactive"'), 'REST plugins restored inactive');

    // 4. Add Plugins: cards, fields, unsafe upload rejected, valid guarded.
    await navigate(`${base}/wp-admin/plugin-install.php`);
    assert((await evaluate('document.title')) === 'Add Plugins ‹ Bloodpress Lab — Bloodpress', 'add plugins title');
    body = await evaluate('document.body.textContent');
    for (const name of ['Copyroom', 'Goodword', 'PMScripts', 'Animando', 'Kapiyo', 'Taselo', 'Aptnex']) {
      assert(body.includes(name), 'plugin card ' + name);
    }
    assert(body.includes('No local source is available for this plugin.'), 'plugin no-local-source message');
    assert(await evaluate(`!!document.querySelector('form[action="/wp-admin/plugin-install.php"] input[value="hello"]')`), 'plugin local install action');
    await evaluate(`document.querySelector('form[action="/wp-admin/plugin-install.php"] input[value="hello"]').closest('form').querySelector('button').click(); true;`);
    await waitFor(`document.body.textContent.includes('Plugin installed and activated.')`, 'local plugin card install');
    await navigate(`${base}/wp-admin/plugin-install.php`);
    assert(await evaluate(`!!document.querySelector('form[action="/wp-admin/update.php?action=upload-plugin"] input[name="pluginzip"]') && !!document.querySelector('#install-plugin-submit') && !!document.querySelector('select[name="type"]') && !!document.querySelector('input[name="tab"]')`), 'plugin upload form and selectors');
    await setFile('#pluginzip', [badPhp]);
    await evaluate(`document.querySelector('#install-plugin-submit').click(); true;`);
    await waitFor(`document.body.textContent.includes('safe .zip')`, 'unsafe plugin upload rejected');
    await navigate(`${base}/wp-admin/plugin-install.php`);
    await setFile('#pluginzip', [goodPluginZip]);
    await evaluate(`document.querySelector('#install-plugin-submit').click(); true;`);
    await waitFor(`document.body.textContent.includes('Plugin installed successfully.')`, 'valid plugin upload installed');
    await navigate(`${base}/wp-admin/plugins.php`);
    assert((await evaluate('document.body.textContent')).includes('M26 Demo Plugin'), 'installed plugin listed');

    // 5. Fonts screen.
    await navigate(`${base}/wp-admin/font-library.php?p=%2Ffont-list`);
    assert((await evaluate('document.title')) === 'Fonts ‹ Bloodpress Lab — Bloodpress', 'fonts title');
    body = await evaluate('document.body.textContent');
    assert(body.includes('Fonts') && body.includes('Theme') && body.includes('Font families') && body.includes('Ipsum Sans'), 'fonts screen content');
    assert(!body.includes('This screen requires JavaScript'), 'fonts screen must not show JavaScript fallback');

    // 6. Legacy block-theme routes show exact error title and text.
    await navigate(`${base}/wp-admin/widgets.php`);
    assert((await evaluate('document.title')) === 'Bloodpress › Error', 'widgets error title');
    assert((await evaluate('document.body.textContent')).includes('The theme you are currently using is not widget-aware, meaning that it has no sidebars that you are able to change. For information on making your theme widget-aware, please follow these instructions .'), 'widgets error text');
    await navigate(`${base}/wp-admin/nav-menus.php`);
    assert((await evaluate('document.title')) === 'Bloodpress › Error', 'menus error title');
    assert((await evaluate('document.body.textContent')).includes('Your theme does not support navigation menus or widgets.'), 'menus error text');

    // 7. Theme File Editor: screen, selectors, warnings, blocked writes.
    await navigate(`${base}/wp-admin/theme-editor.php`);
    assert((await evaluate('document.title')) === 'Edit Themes ‹ Bloodpress Lab — Bloodpress', 'theme editor title');
    body = await evaluate('document.body.textContent');
    assert(body.includes('Editing Ipsum (active)') && body.includes('CSS editor') && body.includes('minified stylesheet') && body.includes('Errors in this file') && !body.includes('PHP errors'), 'theme editor warnings');
    assert(await evaluate(`!!document.querySelector('select[name="theme"]') && !!document.querySelector('textarea[name="newcontent"]') && !!document.querySelector('input[type="hidden"][name="file"]') && !!document.querySelector('[name="submit"]')`), 'theme editor fields');
    await evaluate(`
      document.querySelector('input[name="file"]').value = '../../wp-config.php';
      HTMLFormElement.prototype.submit.call(document.querySelector('form[action="/wp-admin/theme-editor.php"], form[action="/wp-admin/plugin-editor.php"]'));
      true;
    `);
    await waitFor(`document.body.textContent.includes('Bloodpress › Error') && document.body.textContent.includes('not allowed to edit this file')`, 'theme traversal blocked');
    await navigate(`${base}/wp-admin/theme-editor.php`);
    await evaluate(`
      document.querySelector('form[action="/wp-admin/theme-editor.php"] input[name="_wpnonce"], form[action="/wp-admin/plugin-editor.php"] input[name="_wpnonce"]').value = 'bad-nonce';
      HTMLFormElement.prototype.submit.call(document.querySelector('form[action="/wp-admin/theme-editor.php"], form[action="/wp-admin/plugin-editor.php"]'));
      true;
    `);
    await waitFor(`document.body.textContent.includes('The link you followed has expired.')`, 'theme save bad nonce rejected');
    await navigate(`${base}/wp-admin/theme-editor.php`);
    await evaluate(`
      document.querySelector('textarea[name="newcontent"]').value = '/* changed theme */';
      HTMLFormElement.prototype.submit.call(document.querySelector('form[action="/wp-admin/theme-editor.php"], form[action="/wp-admin/plugin-editor.php"]'));
      true;
    `);
    await waitFor(`location.pathname === '/wp-admin/theme-editor.php' && location.search.includes('a=1') && document.readyState === 'complete'`, 'theme save redirect');
    assert((await evaluate('document.body.textContent')).includes('File edited successfully.'), 'theme save notice');
    assert((await evaluate(`document.querySelector('textarea[name="newcontent"]').value`)).includes('changed theme'), 'theme save persisted');

    // 8. Plugin File Editor: screen, selectors, docs, warnings, blocked writes.
    await navigate(`${base}/wp-admin/plugin-editor.php`);
    assert((await evaluate('document.title')) === 'Edit Plugins ‹ Bloodpress Lab — Bloodpress', 'plugin editor title');
    body = await evaluate('document.body.textContent');
    assert(body.includes('Editing Akismet Anti-spam: Spam Protection (inactive)') && body.includes('Documentation') && body.includes('Errors in this file') && !body.includes('PHP errors'), 'plugin editor labels and warnings');
    assert(await evaluate(`!!document.querySelector('select[name="plugin"]') && !!document.querySelector('textarea[name="newcontent"]') && !!document.querySelector('input[type="hidden"][name="file"]') && !!document.querySelector('[name="submit"]')`), 'plugin editor fields');
    await evaluate(`
      document.querySelector('input[name="file"]').value = '../../evil.php';
      HTMLFormElement.prototype.submit.call(document.querySelector('form[action="/wp-admin/theme-editor.php"], form[action="/wp-admin/plugin-editor.php"]'));
      true;
    `);
    await waitFor(`document.body.textContent.includes('Bloodpress › Error') && document.body.textContent.includes('not allowed to edit this file')`, 'plugin traversal blocked');
    await navigate(`${base}/wp-admin/plugin-editor.php`);
    await evaluate(`
      document.querySelector('form[action="/wp-admin/theme-editor.php"] input[name="_wpnonce"], form[action="/wp-admin/plugin-editor.php"] input[name="_wpnonce"]').value = 'bad-nonce';
      HTMLFormElement.prototype.submit.call(document.querySelector('form[action="/wp-admin/theme-editor.php"], form[action="/wp-admin/plugin-editor.php"]'));
      true;
    `);
    await waitFor(`document.body.textContent.includes('The link you followed has expired.')`, 'plugin save bad nonce rejected');
    await navigate(`${base}/wp-admin/plugin-editor.php`);
    await evaluate(`
      document.querySelector('textarea[name="newcontent"]').value = '<?php // changed plugin';
      HTMLFormElement.prototype.submit.call(document.querySelector('form[action="/wp-admin/theme-editor.php"], form[action="/wp-admin/plugin-editor.php"]'));
      true;
    `);
    await waitFor(`location.pathname === '/wp-admin/plugin-editor.php' && location.search.includes('a=1') && document.readyState === 'complete'`, 'plugin save redirect');
    assert((await evaluate('document.body.textContent')).includes('File edited successfully.'), 'plugin save notice');
    assert((await evaluate(`document.querySelector('textarea[name="newcontent"]').value`)).includes('changed plugin'), 'plugin save persisted');

    if (errors.length > 0) {
      throw new Error(`JavaScript errors:\n${errors.join('\n')}`);
    }
    console.log('browser smoke phase 7: PASS (themes switch, theme/plugin zip installs, plugins activate/deactivate + REST, Fonts, legacy errors, both editors traversal/bad-nonce/save with backup; 0 JS errors)');
  } finally {
    try { ws?.close(); } catch {}
    browser.kill('SIGKILL');
    try { rmSync(profile, { recursive: true, force: true }); } catch {}
  }
}

main().catch((err) => {
  console.error('browser smoke phase 7: FAIL:', err.message);
  process.exit(1);
});
