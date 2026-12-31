// Browser smoke test for the Bloodpress phase 1 slice.
// Uses headless Chromium over the DevTools protocol (no Playwright install needed).
// Tests: home, single post, login, Posts list, post editor.
// Fails on any uncaught JavaScript error or console error.

import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const base = process.argv[2] || 'http://127.0.0.1:8099';
const port = 9229 + Math.floor(Math.random() * 200);
const profile = mkdtempSync(join(tmpdir(), 'bp-chrome-'));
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

async function waitFor(expr, label, tries = 80) {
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
        // A missing favicon is a network 404, not a JavaScript error.
        if (url.endsWith('/favicon.ico') || text.startsWith('Failed to load resource')) return;
        errors.push(`log: ${text}`);
      }
    });
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Log.enable');

    // 1. Home
    await navigate(`${base}/`);
    assert((await evaluate('document.title')) === 'Bloodpress Lab', 'home title');
    assert((await evaluate('document.body.textContent')).includes('Hello world!'), 'home shows Hello world!');
    // 2. Single post (follow the first post link)
    const postHref = await evaluate(`document.querySelector('.post-title a').getAttribute('href')`);
    await navigate(`${base}${postHref}`);
    assert((await evaluate('document.title')) === 'Hello world! – Bloodpress Lab', 'single title');
    assert((await evaluate('document.body.textContent')).includes('Uncategorized'), 'single shows default category');
    const postBody = await evaluate('document.body.textContent');
    assert(postBody.includes('Welcome to Bloodpress'), 'single shows body');

    // 3. Login
    await navigate(`${base}/wp-login.php`);
    assert((await evaluate('document.title')).includes('Log In'), 'login title');
    await evaluate(`
      document.querySelector('#user_login').value = 'admin';
      document.querySelector('#user_pass').value = 'admin123';
      document.querySelector('#wp-submit').click();
      true;
    `);
    await waitFor(`location.pathname === '/wp-admin/' && document.readyState === 'complete'`, 'login redirect');
    assert((await evaluate('document.title')) === 'Dashboard ‹ Bloodpress Lab — Bloodpress', 'dashboard title');
    assert((await evaluate('document.body.textContent')).includes('At a Glance'), 'dashboard shows At a Glance');

    // 4. Posts list
    await navigate(`${base}/wp-admin/edit.php`);
    assert((await evaluate('document.title')) === 'Posts ‹ Bloodpress Lab — Bloodpress', 'posts list title');
    assert((await evaluate('document.body.textContent')).includes('Hello world!'), 'posts list shows seeded post');

    // 5. Post editor
    await navigate(`${base}/wp-admin/post-new.php`);
    assert((await evaluate('document.title')) === 'Add Post ‹ Bloodpress Lab — Bloodpress', 'editor title');
    assert(await evaluate(`!!document.querySelector('#post') && !!document.querySelector('textarea[name=post_content]')`), 'editor form present');
    assert(await evaluate(`document.querySelector('h1').textContent`) === 'Add New Post', 'editor heading');

    if (errors.length > 0) {
      throw new Error(`JavaScript errors:\n${errors.join('\n')}`);
    }
    console.log('browser smoke: PASS (home, single post, login, Posts list, editor; 0 JS errors)');
  } finally {
    try { ws?.close(); } catch {}
    browser.kill('SIGKILL');
    await sleep(200);
    try { rmSync(profile, { recursive: true, force: true }); } catch {}
  }
}

main().catch((err) => {
  console.error('browser smoke: FAIL:', err.message);
  process.exit(1);
});
