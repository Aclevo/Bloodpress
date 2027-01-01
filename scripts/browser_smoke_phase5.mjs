// Browser smoke test for the Bloodpress phase 5 slice (Comments and Discussion Settings).
// Uses headless Chromium over the DevTools protocol (no Playwright install needed).

import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const base = process.argv[2] || 'http://127.0.0.1:8095';
const port = 9829 + Math.floor(Math.random() * 200);
const profile = mkdtempSync(join(tmpdir(), 'bp5-chrome-'));
const tinyPng = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000000020001e221bc330000000049454e44ae426082', 'hex');
const pngPath = join(profile, 'spec-pixel.png');
writeFileSync(pngPath, tinyPng);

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

    // 1. Comments feed returns RSS with the right content type
    await navigate(`${base}/`);
    let feed = await evaluate(`
      fetch('/?feed=comments-rss2', {credentials: 'omit'}).then(async x => ({status: x.status, ct: x.headers.get('content-type'), text: await x.text()}))
    `);
    assert(feed.status === 200, 'comments feed 200');
    assert(feed.ct && feed.ct.includes('application/rss+xml') && feed.ct.includes('UTF-8'), 'comments feed content type: ' + feed.ct);
    assert(feed.text.includes('<rss') && feed.text.includes('<title>Comment on Hello world!</title>'), 'comments feed RSS item');

    // 2. Logged-in comment form lacks identity fields, shows profile/logout text and admin links
    await login();
    const nonce = await evaluate(`document.querySelector('meta[name="wp-api-nonce"]').content`);
    assert(nonce && nonce.length === 12, 'REST nonce in admin page');
    await navigate(`${base}/?p=1`);
    let body = await evaluate('document.body.textContent');
    assert(body.includes('Logged in as') && body.includes('admin') && body.includes('Edit your profile') && body.includes('Log out?'), 'logged-in comment form text');
    assert(await evaluate(`!!document.querySelector('#commentform')`), 'logged-in comment form');
    assert(await evaluate(`!document.querySelector('#commentform [name="author"]') && !document.querySelector('#commentform [name="email"]') && !document.querySelector('#commentform [name="url"]')`), 'logged-in form hides identity fields');
    assert(await evaluate(`!!document.querySelector('#commentform [name="_wp_unfiltered_html_comment_disabled"]')`), 'logged-in form has unfiltered html nonce field');
    assert(await evaluate(`!!document.querySelector('.comment-actions a')`) && body.includes('Edit') && body.includes('Reply'), 'admin Edit and Reply links');

    // 2b. Admin REST comment from localhost must not fill the anonymous flood window
    const preAnonRest = await evaluate(`
      (async () => {
        const r = await fetch('/index.php?rest_route=/wp/v2/comments', {method: 'POST', headers: {'X-WP-Nonce': ${JSON.stringify(nonce)}, 'Content-Type': 'application/json'}, body: JSON.stringify({post: 1, content: 'Browser admin REST before anon'})});
        return {status: r.status, text: await r.text()};
      })()
    `);
    assert(preAnonRest.status === 201, 'admin REST comment before anonymous submit: ' + preAnonRest.status);

    // 3. Anonymous form and submit -> pending redirect
    await send('Network.clearBrowserCookies');
    await navigate(`${base}/?p=1`);
    body = await evaluate('document.body.textContent');
    assert(await evaluate(`!!document.querySelector('#commentform [name="author"]') && !!document.querySelector('#commentform [name="email"]') && !!document.querySelector('#commentform [name="url"]')`), 'anonymous form has identity fields');
    assert(body.includes('Leave a Reply') && body.includes('Your email address will not be published. Required fields are marked *') && body.includes('Save my name, email, and website in this browser for the next time I comment.'), 'anonymous form labels and consent');
    assert(await evaluate(`!!document.querySelector('#commentform [name="wp-comment-cookies-consent"]')`), 'cookie consent checkbox');
    await evaluate(`
      document.querySelector('#author').value = 'Browser Anon';
      document.querySelector('#email').value = 'browseranon@example.test';
      document.querySelector('#url').value = 'http://browser.example.test';
      document.querySelector('#comment').value = 'Browser pending comment text';
      document.querySelector('#wp-comment-cookies-consent').checked = true;
      document.querySelector('#submit').click();
      true;
    `);
    await waitFor(`location.search.includes('unapproved=') && location.search.includes('moderation-hash=') && location.hash.startsWith('#comment-') && document.readyState === 'complete'`, 'anonymous comment redirect');
    const loc = await evaluate('location.href');
    assert(loc.includes('/?p=1&unapproved=') && loc.includes('moderation-hash='), 'moderation redirect URL: ' + loc);
    const m = loc.match(/unapproved=(\d+)/);
    assert(m, 'unapproved comment id');
    const pendingId = m[1];
    body = await evaluate('document.body.textContent');
    assert(body.includes('Your comment is awaiting moderation.'), 'moderation notice');
    assert(!body.includes('Browser pending comment text'), 'pending comment is not shown on front');
    assert(!(await evaluate(`!!document.querySelector('.comment-actions')`)), 'anonymous view has no edit controls');

    // 4. Rapid anonymous submit is rate limited (429)
    const rapid = await evaluate(`
      (async () => {
        const fd = new URLSearchParams({comment: 'Rapid browser comment', author: 'Browser Anon', email: 'browseranon@example.test', comment_post_ID: '1', comment_parent: '0'});
        const r = await fetch('/wp-comments-post.php', {method: 'POST', credentials: 'omit', headers: {'Content-Type': 'application/x-www-form-urlencoded'}, body: fd});
        return {status: r.status, text: await r.text()};
      })()
    `);
    assert(rapid.status === 429, 'rapid anonymous submit 429, got ' + rapid.status);
    assert(rapid.text.includes('<title>Comment Submission Failure</title>') && rapid.text.includes('You are posting comments too quickly. Slow down.'), 'rapid failure title and text');

    // 4b. Admin pending detail shows comment text, author details, and moderation actions
    await login();
    await navigate(`${base}/?p=1&unapproved=${pendingId}`);
    body = await evaluate('document.body.textContent');
    assert(await evaluate(`!!document.querySelector('.pending-comment-detail')`), 'pending detail block present');
    assert(body.includes('Browser pending comment text') && body.includes('Browser Anon') && body.includes('browseranon@example.test') && body.includes('http://browser.example.test'), 'pending detail comment and author fields');
    assert(await evaluate(`!!document.querySelector('.pending-comment-detail a[href*="action=approve"]') && !!document.querySelector('.pending-comment-detail a[href*="action=spam"]') && !!document.querySelector('.pending-comment-detail a[href*="action=trash"]')`), 'pending detail moderation actions');

    // 5. Admin comments list shows pending row, counts and bubble; approve it
    await navigate(`${base}/wp-admin/edit-comments.php`);
    assert((await evaluate('document.title')).includes('Comments'), 'Comments screen title');
    assert(await evaluate(`document.querySelectorAll('h1').length === 1 && document.querySelector('h1').textContent.trim() === 'Comments'`), 'Comments screen has one heading');
    body = await evaluate('document.body.textContent');
    assert(body.includes('All') && body.includes('Mine') && body.includes('Pending') && body.includes('Approved') && body.includes('Spam') && body.includes('Trash'), 'comment filters');
    assert(await evaluate(`!!document.querySelector('tr.pending')`), 'pending row has pending class');
    assert(await evaluate(`document.querySelector('tr.pending').textContent.includes('Browser Anon')`), 'pending row shows author');
    assert(await evaluate(`document.querySelector('tr.pending td').textContent.trim() !== ''`), 'pending row check column');
    assert(await evaluate(`!!document.querySelector('.awaiting-mod') && document.querySelector('.awaiting-mod').textContent.trim() === '1' && document.querySelector('.awaiting-mod').title === '1 Comment in moderation'`), 'menu bubble shows 1 Comment in moderation');
    assert(await evaluate(`!!document.querySelector('[name="content"]') && !!document.querySelector('[name="newcomment_author"]') && !!document.querySelector('[name="newcomment_author_email"]') && !!document.querySelector('[name="newcomment_author_url"]')`), 'reply form fields');
    assert(await evaluate(`!!document.querySelector('[name="delete_comments[]"]') && !!document.querySelector('[name="action2"]') && !!document.querySelector('[name="comment_type"]') && !!document.querySelector('[name="s"]')`), 'bulk and filter fields');
    assert(await evaluate(`!!document.querySelector('a[href*="action=approve"]')`), 'approve action link');
    const approveHref = await evaluate(`document.querySelector('a[href*="action=approve"]').getAttribute('href')`);
    await navigate(`${base}${approveHref}`);
    await waitFor(`location.search.includes('approved=1') && document.readyState === 'complete'`, 'approve redirect');
    body = await evaluate('document.body.textContent');
    assert(body.includes('1 comment approved.'), 'approved notice');
    assert(!(await evaluate(`!!document.querySelector('tr.pending')`)), 'no pending row after approve');
    assert(!body.includes('in moderation'), 'no menu bubble after approve');

    // 6. Approved comment appears on front for admin and for visitors
    await navigate(`${base}/?p=1`);
    body = await evaluate('document.body.textContent');
    assert(body.includes('3 responses to “Hello world!”'), 'front heading counts approved comment');
    assert(body.includes('Browser pending comment text'), 'approved comment shown on front');
    assert(await evaluate(`!!document.querySelector('.comment-actions a')`), 'admin sees Edit/Reply on approved comment');
    await send('Network.clearBrowserCookies');
    await navigate(`${base}/?p=1`);
    body = await evaluate('document.body.textContent');
    assert(body.includes('Browser pending comment text') && body.includes('3 responses to “Hello world!”'), 'visitor sees approved comment');
    assert(!(await evaluate(`!!document.querySelector('.comment-actions')`)), 'visitor sees no Edit/Reply controls');

    // 7. REST comment endpoints
    await login();
    const rest = async (method, route, data) => evaluate(`
      (async () => {
        const headers = { 'X-WP-Nonce': ${JSON.stringify(nonce)} };
        if (${JSON.stringify(data)} !== null) headers['Content-Type'] = 'application/json';
        const r = await fetch('/index.php?rest_route=' + ${JSON.stringify(route)}, {
          method: ${JSON.stringify(method)},
          headers,
          body: ${JSON.stringify(data)} !== null ? ${JSON.stringify(data)} : undefined,
        });
        return { status: r.status, headers: Object.fromEntries(r.headers.entries()), text: await r.text() };
      })()
    `);
    let r = await rest('POST', '/wp/v2/comments', JSON.stringify({post: 1, content: 'Browser REST comment'}));
    assert(r.status === 201 && r.headers.location && r.headers.location.includes('/wp/v2/comments/'), 'REST comment create 201: ' + JSON.stringify(r).slice(0, 200));
    assert(r.text.includes('"status":"approved"'), 'REST admin comment approved');
    const restId = JSON.parse(r.text).id;
    r = await rest('POST', '/wp/v2/comments', JSON.stringify({post: 1, content: 'Browser REST comment'}));
    assert(r.status === 409 && r.text.includes('comment_duplicate') && r.text.includes('Duplicate comment detected'), 'REST duplicate 409');
    r = await rest('POST', '/wp/v2/comments', JSON.stringify({post: 1, content: ''}));
    assert(r.status === 400 && r.text.includes('rest_comment_content_invalid') && r.text.includes('Invalid comment content.'), 'REST empty comment 400');
    r = await rest('POST', '/wp/v2/comments', JSON.stringify({post: 99999, content: 'bad post'}));
    assert(r.status === 403 && r.text.includes('rest_comment_invalid_post_id'), 'REST invalid post 403');
    r = await rest('POST', '/wp/v2/comments', JSON.stringify({post: 1, content: 'Browser REST reply', parent: restId}));
    assert(r.status === 201 && r.text.includes('"parent":' + restId), 'REST reply 201');
    r = await rest('POST', '/wp/v2/comments', JSON.stringify({post: 1, content: 'Browser REST held', status: 'hold'}));
    assert(r.status === 201 && r.text.includes('"status":"hold"'), 'REST hold create');
    const heldId = JSON.parse(r.text).id;
    r = await rest('POST', `/wp/v2/comments/${heldId}`, JSON.stringify({status: 'approve'}));
    assert(r.status === 200 && r.text.includes('"status":"approved"'), 'REST hold to approve 200');
    r = await rest('GET', `/wp/v2/comments/${heldId}`, null);
    assert(r.status === 200 && r.text.includes('Browser REST held'), 'REST comment read');
    r = await rest('DELETE', `/wp/v2/comments/${restId}`, null);
    assert(r.status === 200 && r.text.includes('"deleted":true'), 'REST comment delete');


    // 8. Discussion Settings defaults and save
    await navigate(`${base}/wp-admin/options-discussion.php`);
    assert((await evaluate('document.title')).startsWith('Discussion Settings'), 'Discussion Settings title');
    body = await evaluate('document.body.textContent');
    assert(body.includes('Discussion Settings') && body.includes('Avatars') && body.includes('Save Changes'), 'Discussion Settings sections');
    assert(await evaluate(`document.querySelector('[name="thread_comments_depth"]').value`) === '5', 'thread depth default 5');
    assert(await evaluate(`document.querySelector('[name="thread_comments_depth"]').value`) !== '3', 'thread depth initial not 3');
    assert(await evaluate(`document.querySelector('[name="thread_comments"]').checked`) === true, 'thread comments checked');
    assert(await evaluate(`document.querySelector('[name="show_comments_cookies_opt_in"]').checked`) === true, 'cookies opt-in checked');
    assert(await evaluate(`document.querySelector('[name="comment_previously_approved"]').checked`) === true, 'previously approved checked');
    assert(await evaluate(`document.querySelector('[name="comment_registration"]').checked`) === false, 'comment registration unchecked');
    assert(await evaluate(`document.querySelector('[name="comment_moderation"]').checked`) === false, 'comment moderation unchecked');
    assert(await evaluate(`document.querySelector('[name="avatar_rating"][value="G"]').checked`) === true, 'avatar rating G checked');
    assert(await evaluate(`document.querySelector('[name="avatar_default"]').value`) === 'mystery', 'avatar default mystery');
    assert(await evaluate(`!!document.querySelector('[name="moderation_keys"]') && !!document.querySelector('[name="disallowed_keys"]')`), 'moderation and disallowed textareas');
    await evaluate(`
      document.querySelector('[name="thread_comments_depth"]').value = '3';
      document.querySelector('[name="comment_order"]').value = 'desc';
      document.querySelector('[name="avatar_default"]').value = 'retro';
      document.querySelector('[name="comment_registration"]').checked = true;
      document.querySelector('form button[name="submit"]').click();
      true;
    `);
    await waitFor(`location.search.includes('settings-updated=true') && document.readyState === 'complete'`, 'discussion settings saved');
    body = await evaluate('document.body.textContent');
    assert(body.includes('Settings saved.'), 'discussion settings saved notice');
    assert(await evaluate(`document.querySelector('[name="thread_comments_depth"]').value`) === '3', 'thread depth saved 3');
    assert(await evaluate(`document.querySelector('[name="comment_order"]').value`) === 'desc', 'comment order saved desc');
    assert(await evaluate(`document.querySelector('[name="avatar_default"]').value`) === 'retro', 'avatar default saved retro');
    assert(await evaluate(`document.querySelector('[name="comment_registration"]').checked`) === true, 'comment registration saved checked');

    // 9. Registration required hides anonymous form
    await send('Network.clearBrowserCookies');
    await navigate(`${base}/?p=1`);
    body = await evaluate('document.body.textContent');
    assert(body.includes('Sorry, you must be logged in to post a comment.'), 'registration required notice');
    assert(!(await evaluate(`!!document.querySelector('#commentform')`)), 'anonymous form hidden when registration required');

    if (errors.length > 0) {
      throw new Error(`JavaScript errors:\n${errors.join('\n')}`);
    }
    console.log('browser smoke phase 5: PASS (comments feed, anon and logged-in forms, held comment redirect, 429 flood, admin pending row and bubble, approve, front display, REST create/duplicate/empty/bad post/reply/hold/approve/delete, Discussion Settings defaults/save, registration effect; 0 JS errors)');
  } finally {
    try { ws?.close(); } catch {}
    browser.kill('SIGKILL');
    await sleep(200);
    try { rmSync(profile, { recursive: true, force: true }); } catch {}
  }
}

main().catch((err) => {
  console.error('browser smoke phase 5: FAIL:', err.message);
  process.exit(1);
});
