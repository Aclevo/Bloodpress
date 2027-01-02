// Browser smoke test for the Bloodpress phase 9 slice (Site Health, Updates, About, XML-RPC, protocol).

import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const base = process.argv[2] || 'http://127.0.0.1:8102';
const port = 9929 + Math.floor(Math.random() * 200);
const profile = mkdtempSync(join(tmpdir(), 'bp9-chrome-'));

const browser = spawn('chromium', [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
  `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank',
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

async function waitFor(expr, label, tries = 150) {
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

    await navigate(`${base}/wp-login.php`);
    await evaluate(`
      document.querySelector('#user_login').value = 'admin';
      document.querySelector('#user_pass').value = 'admin123';
      document.querySelector('#wp-submit').click();
      true;
    `);
    await waitFor(`location.pathname === '/wp-admin/' && document.readyState === 'complete'`, 'login redirect');

    // 1. Site Health async check flow.
    await navigate(`${base}/wp-admin/site-health.php`);
    assert((await evaluate('document.title')) === 'Site Health - Status ‹ Bloodpress Lab — Bloodpress', 'site health title');
    assert(await evaluate(`!!document.querySelector('a.nav-tab[href="/wp-admin/site-health.php?tab=info"]')`), 'info tab link');
    await waitFor(`document.querySelector('#health-results').textContent.includes('Should be improved')`, 'site health JS results');
    let health = await evaluate(`document.querySelector('#health-results').textContent`);
    for (const t of ['Should be improved', '0 critical issues', '1 recommended improvement', '6 items with no issues detected', 'Your website does not use HTTPS', 'Your database is writable', 'Your uploads folder is writable', 'Your uploads folder is within its size limit', 'Debug mode is off', 'Your site can perform loopback requests', 'The REST API is reachable', 'Security', 'Performance', 'Application size: ', 'Fonts size: 4.00 B', 'Database size: ', 'Total size: ']) {
      assert(health.includes(t), 'site health result ' + t);
    }
    for (const t of ['PHP', 'SQL server', 'WordPress', 'page cache', 'inactive plugins', 'inactive themes', '48.2 MB', 'The directory does not exist.']) {
      assert(!health.includes(t), 'site health false text ' + t);
    }
    assert(await evaluate(`(() => { const b = document.querySelector('.health-badge'); return !!b && getComputedStyle(b).display === 'inline-block' && parseFloat(getComputedStyle(b).marginLeft) >= 4; })()`), 'site health badge has its own space');
    assert(await evaluate(`getComputedStyle(document.querySelector('#health-js-note')).display === 'none'`), 'no-JS note hidden after checks');
    await navigate(`${base}/wp-admin/site-health.php?tab=info`);
    const info = await evaluate('document.body.textContent');
    for (const t of ['Bloodpress', 'Server', 'Database', 'Uploads', 'Bloodpress version', '7.2', 'Application package version', '0.1.3', 'Blood version', '0.0.30', 'Operating system', 'Kernel version', 'CPU model', 'CPU cores', 'Total memory', 'Free memory', 'Process RAM use', 'Process startup', 'Database engine', 'SQLite 3', 'Database file size', 'Database writable', 'Uploads folder', 'Uploads folder size', 'Uploads folder permissions', 'Uploads folder size limit', 'Site URL scheme', 'HTTP', 'Maximum upload size', '2.0 MB', 'Active theme']) {
      assert(info.includes(t), 'site health info ' + t);
    }
    for (const t of ['PHP', '8.3.38', 'Apache', 'utf8mb4', 'MySQL', 'MariaDB']) {
      assert(!info.includes(t), 'site health info false text ' + t);
    }
    assert(!/(^|[^0-9.])64 MB/.test(info), 'site health info false text 64 MB');

    // 2. Updates screen.
    await navigate(`${base}/wp-admin/update-core.php`);
    assert((await evaluate('document.title')) === 'Bloodpress Updates ‹ Bloodpress Lab — Bloodpress', 'updates title');
    const updates = await evaluate('document.body.textContent');
    for (const t of ['Bloodpress Updates', 'Current version: 7.2', 'You have the latest version of Bloodpress.', 'Plugins', 'Themes', 'Re-install version 7.2']) {
      assert(updates.includes(t), 'updates text ' + t);
    }
    const formInfo = await evaluate(`(() => { const f = document.querySelector('form[action="update-core.php?action=do-core-reinstall"]'); return f ? {v: f.querySelector('[name="version"]').value, l: f.querySelector('[name="locale"]').value, b: !!f.querySelector('button[name="upgrade"]')} : null; })()`);
    assert(formInfo && formInfo.v === '7.2' && formInfo.l === 'en_US' && formInfo.b, 'reinstall form fields');
    const rn = await evaluate(`document.querySelector('form[action="update-core.php?action=do-core-reinstall"] input[name="_wpnonce"]').value`);
    assert(!!rn, 'reinstall nonce present');
    const reinstall = await evaluate(`fetch('update-core.php?action=do-core-reinstall', {method: 'POST', headers: {'Content-Type': 'application/x-www-form-urlencoded'}, body: 'version=7.2&locale=en_US&upgrade=Re-install+Now&_wpnonce=' + encodeURIComponent(document.querySelector('form[action="update-core.php?action=do-core-reinstall"] input[name="_wpnonce"]').value)}).then(r => r.text())`);
    assert(reinstall.includes('Re-install completed successfully.'), 'reinstall success notice');

    // 3. About screen.
    await navigate(`${base}/wp-admin/about.php`);
    assert((await evaluate('document.title')) === 'About ‹ Bloodpress Lab — Bloodpress', 'about title');
    const about = await evaluate('document.body.textContent');
    for (const t of ['Bloodpress 7.2', 'Welcome to Bloodpress 7.2', 'Introducing Ipsum, the next default theme', 'Discover posts differently', 'React on notes', 'Modern icons in admin', 'Performance', 'Accessibility', 'And much more', 'Learn more about Bloodpress 7.2']) {
      assert(about.includes(t), 'about heading ' + t);
    }

    // 4. XML-RPC over browser fetch, plus protocol endpoints and REST abilities.
    const x1 = await evaluate(`fetch('/xmlrpc.php', {method: 'POST', headers: {'Content-Type': 'text/xml'}, body: '<?xml version="1.0"?><methodCall><methodName>demo.sayHello</methodName><params></params></methodCall>'}).then(async r => ({s: r.status, ct: r.headers.get('content-type'), t: await r.text()}))`);
    assert(x1.s === 200 && (x1.ct || '').toLowerCase().includes('text/xml') && x1.t.includes('<string>Hello!</string>'), 'xmlrpc demo.sayHello');
    const x2 = await evaluate(`fetch('/xmlrpc.php', {method: 'POST', headers: {'Content-Type': 'text/xml'}, body: '<?xml version="1.0"?><methodCall><methodName>system.listMethods</methodName><params></params></methodCall>'}).then(r => r.text())`);
    assert((x2.match(/<string>/g) || []).length === 79, 'xmlrpc listMethods count 79');
    const x3 = await evaluate(`fetch('/xmlrpc.php', {method: 'POST', headers: {'Content-Type': 'text/xml'}, body: '<?xml version="1.0"?><methodCall><methodName>wp.getUsersBlogs</methodName><params><param><value><string>bad</string></value></param><param><value><string>bad</string></value></param></params></methodCall>'}).then(r => r.text())`);
    assert(x3.includes('<int>403</int>') && x3.includes('Incorrect username or password.'), 'xmlrpc bad credentials fault');
    const x4body = '<?xml version="1.0"?><methodCall><methodName>wp.getPosts</methodName><params><param><value><int>1</int></value></param><param><value><string>admin</string></value></param><param><value><string>admin123</string></value></param></params></methodCall>';
    const x4 = await evaluate(`fetch('/xmlrpc.php', {method: 'POST', headers: {'Content-Type': 'text/xml'}, body: ${JSON.stringify(x4body)}}).then(r => r.text())`);
    assert(x4.includes('Hello world!') && x4.includes('post_id') && !x4.includes('<fault>'), 'xmlrpc wp.getPosts standard argument order');
    const x5body = '<?xml version="1.0"?><methodCall><methodName>wp.getPost</methodName><params><param><value><int>1</int></value></param><param><value><string>admin</string></value></param><param><value><string>admin123</string></value></param><param><value><int>1</int></value></param></params></methodCall>';
    const x5 = await evaluate(`fetch('/xmlrpc.php', {method: 'POST', headers: {'Content-Type': 'text/xml'}, body: ${JSON.stringify(x5body)}}).then(r => r.text())`);
    assert(x5.includes('Hello world!') && !x5.includes('<fault>'), 'xmlrpc wp.getPost');
    const x6body = '<?xml version="1.0"?><methodCall><methodName>system.multicall</methodName><params><param><value><array><data><value><struct><member><name>methodName</name><value><string>demo.sayHello</string></value></member><member><name>params</name><value><array><data></data></array></value></member></struct></value><value><struct><member><name>methodName</name><value><string>nope.method</string></value></member><member><name>params</name><value><array><data></data></array></value></member></struct></value></data></array></value></param></params></methodCall>';
    const x6 = await evaluate(`fetch('/xmlrpc.php', {method: 'POST', headers: {'Content-Type': 'text/xml'}, body: ${JSON.stringify(x6body)}}).then(r => r.text())`);
    assert(x6.includes('<methodResponse><params>') && x6.includes('<string>Hello!</string>') && x6.includes('<name>faultCode</name>') && !x6.includes('<fault>'), 'xmlrpc system.multicall');
    const ajax = await evaluate(`(() => { const n = document.querySelector('meta[name="heartbeat-nonce"]').content; return fetch('/wp-admin/admin-ajax.php', {method: 'POST', headers: {'Content-Type': 'application/x-www-form-urlencoded'}, body: 'action=heartbeat&_nonce=' + encodeURIComponent(n)}).then(async r => ({s: r.status, ct: r.headers.get('content-type'), t: await r.text()})); })()`);
    assert(ajax.s === 200 && (ajax.ct || '').includes('application/json') && ajax.t.includes('"user_login":"admin"') && ajax.t.includes('"nonce":'), 'admin-ajax heartbeat real JSON');
    const ajaxBad = await evaluate(`fetch('/wp-admin/admin-ajax.php', {method: 'POST', headers: {'Content-Type': 'application/x-www-form-urlencoded'}, body: 'action=heartbeat&_nonce=bad'}).then(async r => ({s: r.status, t: await r.text()}))`);
    assert(ajaxBad.s === 403 && ajaxBad.t === '-1', 'admin-ajax bad nonce refused');
    const abil = await evaluate(`fetch('/index.php?rest_route=/wp-abilities/v1/abilities', {headers: {'X-WP-Nonce': document.querySelector('meta[name="wp-api-nonce"]').content}}).then(r => r.json())`);
    assert(Array.isArray(abil) && abil.length === 7 && abil.some(a => a.name === 'ipsum/get-design-guide'), 'abilities list 7');
    const hdr = await evaluate(`fetch('/', {method: 'GET'}).then(r => ({xp: r.headers.get('x-pingback'), xf: r.headers.get('x-frame-options'), link: r.headers.get('link'), cc: r.headers.get('cache-control')}))`);
    assert((hdr.xp || '').includes('/xmlrpc.php') && hdr.xf === 'SAMEORIGIN' && (hdr.link || '').includes('api.w.org') && (hdr.cc || '').includes('no-cache'), 'front security headers');
    const feed = await evaluate(`fetch('/?feed=rss2').then(r => ({s: r.status, ct: r.headers.get('content-type')}))`);
    assert(feed.s === 200 && (feed.ct || '').includes('application/rss+xml'), 'rss feed content type');
    const embed = await evaluate(`fetch('/?p=1&embed=1').then(r => ({s: r.status, ct: r.headers.get('content-type')}))`);
    assert(embed.s === 200 && (embed.ct || '').includes('text/html'), 'embed route html');
    const opts = await evaluate(`fetch('/index.php?rest_route=/wp/v2/posts', {method: 'OPTIONS'}).then(r => ({s: r.status, ao: r.headers.get('access-control-allow-origin'), am: r.headers.get('access-control-allow-methods')}))`);
    assert(opts.s === 200 && opts.ao && opts.am, 'REST OPTIONS CORS');
    const nonce = await evaluate(`document.querySelector('meta[name="wp-api-nonce"]').content`);
    const htests = await evaluate(`Promise.all(['background-updates','loopback-requests','https-status','dotorg-communication','authorization-header','page-cache'].map(n => fetch('/index.php?rest_route=/wp-site-health/v1/tests/' + n, {headers: {'X-WP-Nonce': ${JSON.stringify('')} + document.querySelector('meta[name="wp-api-nonce"]').content}}).then(r => r.json())))`);
    assert(htests.every(t => t.badge && t.badge.color === 'blue' && (t.badge.label === 'Security' || t.badge.label === 'Performance') && typeof t.actions === 'string' && typeof t.test === 'string'), 'site health test shape and badges');
    assert(htests[4].status === 'recommended' && htests[4].label === 'The authorization header is missing', 'authorization header missing is recommended');

    // 5. Settings side effects rendered in the browser: timezone/date format, avatars, static front page.
    await navigate(`${base}/?p=1`);
    const metaBefore = await evaluate(`document.querySelector('.post-meta').textContent.trim()`);
    await navigate(`${base}/wp-admin/options-general.php`);
    await evaluate(`
      document.querySelector('#timezone_string').value = 'UTC+02:00';
      document.querySelector('input[name="date_format"][value="Y-m-d"]').checked = true;
      document.querySelector('input[name="time_format"][value="H:i"]').checked = true;
      document.querySelector('form button[name="submit"]').click();
      true;
    `);
    await waitFor(`location.search.includes('settings-updated=true') && document.readyState === 'complete'`, 'general settings saved');
    await navigate(`${base}/?p=1`);
    const metaAfter = await evaluate(`document.querySelector('.post-meta').textContent.trim()`);
    assert(/^\d{4}-\d{2}-\d{2} at \d{2}:\d{2}/.test(metaAfter), 'custom date/time and timezone rendered on front: ' + metaAfter);
    assert(metaAfter !== metaBefore, 'date display changed after settings save');
    await navigate(`${base}/wp-admin/edit.php`);
    const adminDate = await evaluate(`document.querySelector('.wp-list-table tbody tr td:nth-child(7)').textContent.trim()`);
    assert(/^\d{4}-\d{2}-\d{2} at \d{2}:\d{2}/.test(adminDate), 'custom date/time rendered in admin list: ' + adminDate);

    await navigate(`${base}/wp-admin/options-discussion.php`);
    await evaluate(`
      document.querySelector('[name="avatar_default"]').value = 'retro';
      document.querySelector('[name="avatar_rating"][value="PG"]').checked = true;
      document.querySelector('[name="show_avatars"]').checked = true;
      document.querySelector('form button[name="submit"]').click();
      true;
    `);
    await waitFor(`location.search.includes('settings-updated=true') && document.readyState === 'complete'`, 'discussion settings saved');
    await navigate(`${base}/?p=1`);
    const avatarBox = await evaluate(`(() => { const el = document.querySelector('svg.avatar[data-avatar-default="retro"][data-avatar-rating="PG"]'); if (!el) return null; const r = el.getBoundingClientRect(); return {w: r.width, h: r.height}; })()`);
    assert(avatarBox && avatarBox.w > 0 && avatarBox.h > 0, 'retro avatar rendered visibly');
    await navigate(`${base}/wp-admin/options-discussion.php`);
    await evaluate(`
      document.querySelector('[name="show_avatars"]').checked = false;
      document.querySelector('form button[name="submit"]').click();
      true;
    `);
    await waitFor(`location.search.includes('settings-updated=true') && document.readyState === 'complete'`, 'discussion settings saved again');
    await navigate(`${base}/?p=1`);
    assert(await evaluate(`!document.querySelector('svg.avatar')`), 'avatars hidden when Show Avatars is off');

    await navigate(`${base}/wp-admin/options-reading.php`);
    await evaluate(`
      document.querySelector('input[name="show_on_front"][value="page"]').checked = true;
      const sel = document.querySelector('#page_on_front');
      const opt = Array.from(sel.options).find(o => o.textContent === 'Sample Page');
      sel.value = opt.value;
      document.querySelector('form button[name="submit"]').click();
      true;
    `);
    await waitFor(`location.search.includes('settings-updated=true') && document.readyState === 'complete'`, 'reading settings saved');
    await navigate(`${base}/`);
    const staticHome = await evaluate('document.body.textContent');
    assert(staticHome.includes('Sample Page') && staticHome.includes('This is a sample page.'), 'static front page rendered on /');
    assert(!staticHome.includes('Welcome to Bloodpress. This is your first post.'), 'posts list hidden on static front');
    await navigate(`${base}/?page_id=2`);
    const pageHit = await evaluate('document.body.textContent');
    assert(pageHit.includes('This is a sample page.'), '?page_id= still works with static front');

    if (errors.length > 0) {
      throw new Error(`JavaScript errors:\n${errors.join('\n')}`);
    }
    console.log('browser smoke phase 9: PASS (Site Health async check flow and Info tab, Updates reinstall form, About headings, XML-RPC list/demo/fault/getPosts/getPost/multicall, admin-ajax, abilities REST, security headers, feeds/embed/CORS, settings side effects: timezone/date formats, avatars, static front page; 0 JS errors)');
  } finally {
    try { ws?.close(); } catch {}
    browser.kill('SIGKILL');
    try { rmSync(profile, { recursive: true, force: true }); } catch {}
  }
}

main().catch((err) => {
  console.error('browser smoke phase 9: FAIL:', err.message);
  process.exit(1);
});
