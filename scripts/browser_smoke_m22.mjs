// Browser smoke test for milestone M22: admin forms and list UI fixes.
// Covers Quick Draft, Dashboard Recent Comments reply, Events location,
// Posts list Quick Edit, Tags/Comments columns, comment bubbles and Screen Options persistence.

import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const base = process.argv[2] || 'http://127.0.0.1:8103';
const port = 10029 + Math.floor(Math.random() * 200);
const profile = mkdtempSync(join(tmpdir(), 'bp22-chrome-'));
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

    // 1. Quick Draft submit creates a draft and shows it after reload.
    await evaluate(`
      document.querySelector('#quick_post_title').value = 'Browser Quick Draft';
      document.querySelector('#quick_content').value = 'Draft body from dashboard';
      document.querySelector('#dashboard_quick_press button[name="save"]').click();
      true;
    `);
    await waitFor(`location.pathname === '/wp-admin/' && location.search.includes('draft=saved') && document.readyState === 'complete'`, 'quick draft redirect');
    await navigate(`${base}/wp-admin/`);
    let body = await evaluate('document.body.textContent');
    assert(body.includes('Browser Quick Draft'), 'quick draft visible after reload');

    // 2. Dashboard Recent Comments reply with a valid nonce creates a comment.
    assert(await evaluate(`!!document.querySelector('.dashboard-reply textarea[name="replycontent"]')`), 'dashboard reply form present');
    await evaluate(`
      const f = document.querySelector('.dashboard-reply');
      f.querySelector('textarea[name="replycontent"]').value = 'Browser dashboard reply';
      f.querySelector('button[type="submit"]').click();
      true;
    `);
    await waitFor(`location.pathname === '/wp-admin/edit-comments.php' && location.search.includes('message=reply') && document.readyState === 'complete'`, 'dashboard reply redirect');
    body = await evaluate('document.body.textContent');
    assert(body.includes('Browser dashboard reply'), 'dashboard reply created comment');

    // 3. Events and News location saves and persists across reload.
    await navigate(`${base}/wp-admin/`);
    await evaluate(`
      document.querySelector('#community-events-location').value = 'Lyon, France';
      document.querySelector('#community-events-location').closest('form').querySelector('button[type="submit"]').click();
      true;
    `);
    await waitFor(`location.pathname === '/wp-admin/' && location.search.includes('message=location-saved') && document.readyState === 'complete'`, 'location redirect');
    await navigate(`${base}/wp-admin/`);
    assert(await evaluate(`document.querySelector('#community-events-location').value === 'Lyon, France'`), 'location persists after reload');

    // 4. Dashboard Screen Options hide widget immediately and persist across reload.
    assert(await evaluate(`!!document.querySelector('input[name="dashboard_right_now"]')`), 'dashboard screen option exists');
    await evaluate(`
      document.querySelector('.screen-options summary').click();
      const box = document.querySelector('input[name="dashboard_right_now"]');
      box.checked = false;
      box.dispatchEvent(new Event('change', {bubbles: true}));
      true;
    `);
    assert(await evaluate(`getComputedStyle(document.getElementById('dashboard_right_now')).display === 'none'`), 'screen option hides widget immediately');
    await sleep(400);
    await navigate(`${base}/wp-admin/`);
    assert(await evaluate(`getComputedStyle(document.getElementById('dashboard_right_now')).display === 'none'`), 'hidden widget persists after reload');
    assert(await evaluate(`!document.querySelector('input[name="dashboard_right_now"]').checked`), 'unchecked option persists after reload');
    assert(await evaluate(`getComputedStyle(document.getElementById('dashboard_site_health')).display !== 'none'`), 'other widget stays visible');

    // 5. Posts list shows tags and real comment counts, and Quick Edit saves.
    await navigate(`${base}/wp-admin/edit.php`);
    body = await evaluate('document.body.textContent');
    assert(body.includes('Hello world!'), 'posts list shows hello world');
    assert(await evaluate(`!!document.querySelector('td.col-comments .comment-count-approved')`), 'comments column shows real count');
    const formSel = `Array.from(document.querySelectorAll('.quick-edit-row form')).find(f => f.querySelector('input[name="post_id"]').value === '1')`;
    await evaluate(`
      const form = ${formSel};
      form.querySelector('input[name="post_title"]').value = 'Hello Quick Edited';
      form.querySelector('input[name="post_name"]').value = 'hello-quick-edited';
      form.querySelector('input[name="mm"]').value = '02';
      form.querySelector('input[name="jj"]').value = '03';
      form.querySelector('input[name="aa"]').value = '2027';
      form.querySelector('input[name="hh"]').value = '04';
      form.querySelector('input[name="mn"]').value = '05';
      form.querySelector('input[name="tags"]').value = 'Smoke Tag';
      form.querySelector('select[name="post_status"]').value = 'draft';
      form.querySelector('button[type="submit"]').click();
      true;
    `);
    await waitFor(`location.pathname === '/wp-admin/edit.php' && location.search.includes('message=updated') && document.readyState === 'complete'`, 'quick edit redirect');
    await navigate(`${base}/wp-admin/edit.php`);
    body = await evaluate('document.body.textContent');
    assert(body.includes('Hello Quick Edited'), 'quick edit updates title');
    assert(body.includes('Smoke Tag'), 'quick edit updates tags and list shows Tags column');
    assert(body.includes('Draft'), 'quick edit updates status');
    assert(await evaluate(`document.querySelector('tr td.col-date').textContent.includes('February 3, 2027')`), 'quick edit updates date boxes');

    // Create a pending comment through REST, then approve it and check the bubble updates.
    await evaluate(`
      fetch('/index.php?rest_route=/wp/v2/comments', {
        method: 'POST',
        headers: {'X-WP-Nonce': document.querySelector('meta[name="wp-api-nonce"]').content, 'Content-Type': 'application/json'},
        body: JSON.stringify({post: 1, content: 'Pending smoke comment', status: 'hold'})
      }).then(r => r.json());
    `);
    await navigate(`${base}/wp-admin/edit.php`);
    assert(await evaluate(`Array.from(document.querySelectorAll('td.col-comments .awaiting-mod')).some(e => e.textContent.trim() === '1')`), 'pending comment bubble shown in list');
    await navigate(`${base}/wp-admin/edit-comments.php`);
    await evaluate(`
      const row = Array.from(document.querySelectorAll('tr.comment-row')).find(r => r.textContent.includes('Pending smoke comment'));
      row.querySelector('.row-actions a').click();
      true;
    `);
    await waitFor(`location.search.includes('message=approved') && document.readyState === 'complete'`, 'approve comment redirect');
    await navigate(`${base}/wp-admin/edit.php`);
    assert(await evaluate(`Array.from(document.querySelectorAll('td.col-comments .comment-count-approved')).some(e => Number(e.textContent.trim()) >= 2)`), 'comment count bubble updates after moderation');
    assert(await evaluate(`document.querySelectorAll('td.col-comments .awaiting-mod').length === 0`), 'pending bubble clears after moderation');

    // 6. Posts list Screen Options hide a column and persist across reload.
    await evaluate(`
      document.querySelector('.screen-options summary').click();
      const box = document.querySelector('input[name="col_tags"]');
      box.checked = false;
      box.dispatchEvent(new Event('change', {bubbles: true}));
      true;
    `);
    assert(await evaluate(`getComputedStyle(document.querySelector('th.col-tags')).display === 'none'`), 'screen option hides Tags column immediately');
    await sleep(400);
    await navigate(`${base}/wp-admin/edit.php`);
    assert(await evaluate(`getComputedStyle(document.querySelector('th.col-tags')).display === 'none'`), 'hidden Tags column persists after reload');
    assert(await evaluate(`!document.querySelector('input[name="col_tags"]').checked`), 'hidden column checkbox persists');
    assert(await evaluate(`getComputedStyle(document.querySelector('th.col-title')).display !== 'none'`), 'other columns stay visible');

    if (errors.length > 0) {
      throw new Error(`JavaScript errors:\n${errors.join('\n')}`);
    }
    console.log('browser smoke m22: PASS (quick draft, dashboard reply, events location, dashboard screen options, posts quick edit, tags/comments columns and bubbles, list screen options; 0 JS errors)');
  } finally {
    try { ws?.close(); } catch {}
    browser.kill('SIGKILL');
    try { rmSync(profile, { recursive: true, force: true }); } catch {}
  }
}

main().catch((err) => {
  console.error(err?.stack || String(err));
  process.exit(1);
});
