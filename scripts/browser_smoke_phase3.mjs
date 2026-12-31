// Browser smoke test for the Bloodpress phase 3 slice.
// Uses headless Chromium over the DevTools protocol (no Playwright install needed).
// Tests: categories/tags, post formats/tags/categories, pages parent/child, revisions,
// trash/restore, Reading Settings, password-protected post, archives and search.
// Fails on any uncaught JavaScript error or console error.

import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const base = process.argv[2] || 'http://127.0.0.1:8097';
const port = 9629 + Math.floor(Math.random() * 200);
const profile = mkdtempSync(join(tmpdir(), 'bp3-chrome-'));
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
    throw new Error(`evaluate failed: ${expression}: ${res.exceptionDetails.text}`);
  }
  return res.result.value;
}

async function waitFor(expr, label, tries = 100) {
  for (let i = 0; i < tries; i++) {
    if (await evaluate(expr)) return;
    await sleep(100);
  }
  throw new Error(`timed out waiting for: ${label}`);
}

async function navigate(url) {
  await send('Page.navigate', { url });
  await waitFor(`document.readyState === 'complete'`, `load ${url}`);
  await sleep(120);
}

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

async function main() {
  try {
    await waitForJson(`http://127.0.0.1:${port}/json/version`);
    const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true });
      ws.addEventListener('error', reject, { once: true });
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
    await send('Network.enable');

    // 1. Login as seeded admin
    await navigate(`${base}/wp-login.php`);
    await evaluate(`
      document.querySelector('#user_login').value = 'admin';
      document.querySelector('#user_pass').value = 'admin123';
      document.querySelector('#wp-submit').click();
      true;
    `);
    await waitFor(`location.pathname === '/wp-admin/' && document.readyState === 'complete'`, 'login redirect');

    // 2. Create a category
    await navigate(`${base}/wp-admin/edit-tags.php?taxonomy=category`);
    assert((await evaluate('document.title')).startsWith('Categories'), 'categories title');
    await evaluate(`
      document.querySelector('input[name="tag-name"]').value = 'Browser Cat';
      document.querySelector('input[name="slug"]').value = 'browser-cat';
      document.querySelector('textarea[name="description"]').value = 'Browser category description';
      document.querySelector('form[action*="taxonomy"] button[name="submit"]').click();
      true;
    `);
    await sleep(300);
    await waitFor(`location.search.includes('created=true') && document.readyState === 'complete'`, 'category created');
    assert((await evaluate('document.body.textContent')).includes('Browser Cat'), 'category listed');

    // 3. Create a tag
    await navigate(`${base}/wp-admin/edit-tags.php?taxonomy=post_tag`);
    assert((await evaluate('document.title')).startsWith('Tags'), 'tags title');
    await evaluate(`
      document.querySelector('input[name="tag-name"]').value = 'Browser Tag';
      document.querySelector('input[name="slug"]').value = 'browser-tag';
      document.querySelector('form[action*="taxonomy"] button[name="submit"]').click();
      true;
    `);
    await sleep(300);
    await waitFor(`location.search.includes('created=true') && document.readyState === 'complete'`, 'tag created');
    assert((await evaluate('document.body.textContent')).includes('Browser Tag'), 'tag listed');

    // 4. Create a published post with category, tag and quote format
    await navigate(`${base}/wp-admin/post-new.php`);
    const catId = await evaluate(`
      (() => {
        const sel = document.querySelector('#post_category');
        for (const o of sel.options) { if (o.textContent === 'Browser Cat') return o.value; }
        return '';
      })()
    `);
    assert(catId !== '', 'category option present');
    await evaluate(`
      document.querySelector('#title').value = 'Browser Phase3 Post';
      document.querySelector('#content').value = 'Browser marker body one';
      document.querySelector('#post_status').value = 'publish';
      document.querySelector('#post_format').value = 'quote';
      document.querySelector('#post_category').value = ${JSON.stringify(catId)};
      document.querySelector('#tags-input').value = 'Browser Tag';
      document.querySelector('#post button[name="save"]').click();
      true;
    `);
    await sleep(400);
    await waitFor(`location.pathname === '/wp-admin/post.php' && location.search.includes('action=edit') && document.readyState === 'complete'`, 'post saved');
    const postId = new URLSearchParams(await evaluate('location.search')).get('post');
    assert(!!postId, 'post id in url');
    let body = await evaluate('document.body.textContent');
    assert(body.includes('Post published.'), 'post published notice');
    assert(body.includes('Revisions 1'), 'revisions count after create');

    // 5. Edit post content, autosave, check revisions page
    await evaluate(`
      document.querySelector('#content').value = 'Browser marker body two';
      document.querySelector('#post button[name="save"]').click();
      true;
    `);
    await sleep(400);
    await waitFor(`location.search.includes('message=publish') && document.readyState === 'complete'`, 'post updated');
    await evaluate(`
      [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Save Autosave').click();
      true;
    `);
    await sleep(400);
    await waitFor(`location.search.includes('message=autosaved') && document.readyState === 'complete'`, 'autosave saved');
    body = await evaluate('document.body.textContent');
    assert(body.includes('Revisions 3'), 'revisions count after edit and autosave');
    await navigate(`${base}/wp-admin/revision.php?post=${postId}`);
    const revBody = await evaluate('document.body.textContent');
    assert(revBody.includes('Revisions for “Browser Phase3 Post”'), 'revisions page heading');
    assert(revBody.includes('Autosave'), 'revisions page shows autosave');
    const restoreHref = await evaluate(`document.querySelector('a[href*="action=restore"]').getAttribute('href')`);
    await navigate(`${base}${restoreHref}`);
    await waitFor(`location.pathname === '/wp-admin/post.php' && location.search.includes('message=restored')`, 'revision restored');
    assert((await evaluate('document.body.textContent')).includes('Revision restored.'), 'restored notice');

    // 6. Front single post, archives and search
    await navigate(`${base}/?p=${postId}`);
    let cls = await evaluate('document.body.className');
    assert(cls.includes('single-format-quote'), 'quote format body class');
    body = await evaluate('document.body.textContent');
    assert(body.includes('Browser Cat'), 'single shows category');
    assert(body.includes('Browser Tag'), 'single shows tag');
    await navigate(`${base}/?cat=${catId}`);
    assert((await evaluate('document.body.textContent')).includes('Browser Phase3 Post'), 'category archive shows post');
    await navigate(`${base}/?tag=browser-tag`);
    assert((await evaluate('document.body.textContent')).includes('Browser Phase3 Post'), 'tag archive shows post');
    await navigate(`${base}/?s=Browser+Phase3`);
    body = await evaluate('document.body.textContent');
    assert(body.includes('Search results for: “Browser Phase3”'), 'search heading');
    assert(body.includes('Read more ›'), 'search read more link');
    await navigate(`${base}/?author=1`);
    assert((await evaluate('document.body.textContent')).includes('Browser Phase3 Post'), 'author archive shows post');

    // 7. Pages parent and child
    await navigate(`${base}/wp-admin/post-new.php?post_type=page`);
    assert((await evaluate('document.title')).startsWith('Add New Page'), 'new page title');
    await evaluate(`
      document.querySelector('#title').value = 'Browser Parent Page';
      document.querySelector('#content').value = 'Parent page body';
      document.querySelector('#post_status').value = 'publish';
      document.querySelector('#post button[name="save"]').click();
      true;
    `);
    await sleep(400);
    await waitFor(`location.pathname === '/wp-admin/post.php' && location.search.includes('action=edit') && document.readyState === 'complete'`, 'parent page saved');
    const parentId = new URLSearchParams(await evaluate('location.search')).get('post');

    await navigate(`${base}/wp-admin/post-new.php?post_type=page`);
    await evaluate(`
      document.querySelector('#title').value = 'Browser Child Page';
      document.querySelector('#content').value = 'Child page body';
      document.querySelector('#post_status').value = 'publish';
      document.querySelector('#post_parent').value = ${JSON.stringify(parentId)};
      document.querySelector('#menu_order').value = '3';
      document.querySelector('#page_template').value = 'full-width';
      document.querySelector('#post button[name="save"]').click();
      true;
    `);
    await sleep(400);
    await waitFor(`location.pathname === '/wp-admin/post.php' && location.search.includes('action=edit') && document.readyState === 'complete'`, 'child page saved');
    const childId = new URLSearchParams(await evaluate('location.search')).get('post');

    await navigate(`${base}/wp-admin/edit.php?post_type=page`);
    assert((await evaluate('document.title')).startsWith('Pages'), 'pages list title');
    body = await evaluate('document.body.textContent');
    assert(body.includes('Browser Parent Page') && body.includes('Browser Child Page'), 'pages list shows pages');

    await navigate(`${base}/?page_id=${parentId}`);
    body = await evaluate('document.body.textContent');
    assert(body.includes('Browser Parent Page') && body.includes('Parent page body'), 'parent page renders');
    assert((await evaluate('document.body.className')).includes('page-id-' + parentId), 'page body class');

    await navigate(`${base}/`);
    body = await evaluate('document.body.textContent');
    assert(body.includes('Browser Parent Page') && body.includes('Browser Child Page'), 'front nav shows parent and child');
    assert(await evaluate(`!!document.querySelector('.main-navigation ul.children a')`), 'child page in children dropdown');

    // 8. Trash and restore post
    await navigate(`${base}/wp-admin/post.php?post=${postId}&action=edit`);
    const trashHref = await evaluate(`document.querySelector('a[href*="action=trash"]').getAttribute('href')`);
    await navigate(`${base}${trashHref}`);
    await waitFor(`location.search.includes('message=trashed') && document.readyState === 'complete'`, 'post trashed');
    let anonStatus = await evaluate(`fetch('/?p=${postId}', {redirect: 'manual'}).then(r => r.status)`);
    assert(anonStatus === 404, 'trashed post 404 on front');
    const untrashHref = await evaluate(`document.querySelector('a[href*="action=untrash"]').getAttribute('href')`);
    await navigate(`${base}${untrashHref}`);
    await waitFor(`location.search.includes('message=untrashed') && document.readyState === 'complete'`, 'post restored');
    anonStatus = await evaluate(`fetch('/?p=${postId}').then(r => r.status)`);
    assert(anonStatus === 200, 'restored post 200 on front');

    // 9. Reading Settings save and posts_per_page
    await navigate(`${base}/wp-admin/options-reading.php`);
    assert((await evaluate('document.title')).startsWith('Reading Settings'), 'reading title');
    await evaluate(`
      document.querySelector('#posts_per_page').value = '1';
      document.querySelector('form button[name="submit"]').click();
      true;
    `);
    await sleep(400);
    await waitFor(`location.search.includes('settings-updated=true') && document.readyState === 'complete'`, 'reading saved');
    assert((await evaluate('document.body.textContent')).includes('Settings saved.'), 'reading saved notice');
    await navigate(`${base}/`);
    const cardCount = await evaluate(`document.querySelectorAll('article.post-card').length`);
    assert(cardCount === 1, `home shows 1 post with posts_per_page=1 (got ${cardCount})`);

    // 10. Password-protected post, anonymous view
    await navigate(`${base}/wp-admin/post.php?post=${postId}&action=edit`);
    await evaluate(`
      document.querySelector('#post_password').value = 'sesame';
      document.querySelector('#post button[name="save"]').click();
      true;
    `);
    await sleep(400);
    await waitFor(`location.search.includes('message=publish') && document.readyState === 'complete'`, 'password saved');
    await send('Network.clearBrowserCookies');
    await navigate(`${base}/?p=${postId}`);
    body = await evaluate('document.body.textContent');
    assert((await evaluate('document.title')).includes('Protected:'), 'protected title');
    assert(body.includes('This content is password-protected. To view it, please enter the password below.'), 'protected notice');
    assert(!body.includes('Browser marker body'), 'protected body hidden');
    await evaluate(`
      document.querySelector('input[name="post_password"]').value = 'wrong';
      document.querySelector('form.password-form button[type=submit]').click();
      true;
    `);
    await sleep(400);
    await waitFor(`document.readyState === 'complete'`, 'wrong password submit');
    body = await evaluate('document.body.textContent');
    assert(body.includes('This content is password-protected.'), 'wrong password stays locked');
    await evaluate(`
      document.querySelector('input[name="post_password"]').value = 'sesame';
      document.querySelector('form.password-form button[type=submit]').click();
      true;
    `);
    await sleep(400);
    await waitFor(`document.readyState === 'complete'`, 'correct password submit');
    body = await evaluate('document.body.textContent');
    assert(body.includes('Browser marker body'), 'correct password reveals body');

    if (errors.length > 0) {
      throw new Error(`JavaScript errors:\n${errors.join('\n')}`);
    }
    console.log('browser smoke phase 3: PASS (categories/tags, post format/tags, pages parent/child, revisions, trash/restore, reading settings, password post, archives, search; 0 JS errors)');
  } finally {
    try { ws?.close(); } catch {}
    browser.kill('SIGKILL');
    await sleep(200);
    try { rmSync(profile, { recursive: true, force: true }); } catch {}
  }
}

main().catch((err) => {
  console.error('browser smoke phase 3: FAIL:', err.message);
  process.exit(1);
});
