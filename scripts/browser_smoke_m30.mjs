// Browser smoke test for milestone M30 (all block types, editor reorder/duplicate/remove,
// preview, revisions diff, and comment admin actions end to end).
// Uses headless Chromium over the DevTools protocol (no Playwright install needed).

import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const base = process.argv[2] || 'http://127.0.0.1:8098';
const port = 9829 + Math.floor(Math.random() * 200);
const profile = mkdtempSync(join(tmpdir(), 'bp30-chrome-'));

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
    await login();

    // 1. Full block editor: all 20 block types, insert, reorder, duplicate, remove, save.
    await navigate(`${base}/wp-admin/post-new.php`);
    await waitFor(`!!document.querySelector('#editor-blocks .editor-block') && document.querySelectorAll('.add-block').length === 20 && document.getElementById('editor-author').options.length >= 1`, 'editor initialized');
    const types = ['paragraph', 'heading', 'quote', 'list', 'image', 'gallery', 'cover', 'columns', 'group', 'separator', 'button', 'embed', 'code', 'table', 'preformatted', 'verse', 'pullquote', 'audio', 'video', 'file'];
    const built = await evaluate(`
      (() => {
        document.querySelector('#editor-title').value = 'Browser M30 Blocks';
        const first = document.querySelector('#editor-blocks .editor-block[data-type="paragraph"] .block-text');
        first.value = 'M30 first paragraph';
        first.dispatchEvent(new Event('input'));
        const vals = {
          paragraph: { text: 'M30 moved paragraph' },
          heading: { text: 'M30 heading text' },
          quote: { text: 'M30 quote text' },
          list: { text: 'M30 item one\\nM30 item two' },
          image: { text: '/wp-content/uploads/m30.png', alt: 'M30 image alt' },
          gallery: { text: '/wp-content/uploads/m30a.png\\n/wp-content/uploads/m30b.png' },
          cover: { text: 'M30 cover text', url: '/wp-content/uploads/cover.png' },
          columns: { text: 'M30 column one\\nM30 column two' },
          group: { text: 'M30 group text' },
          separator: { text: 'M30 separator' },
          button: { text: 'M30 button label', url: '/m30-go' },
          embed: { text: 'https://example.test/m30-embed' },
          code: { text: 'M30 code text' },
          table: { text: 'M30 cell | M30 other' },
          preformatted: { text: 'M30 pre text' },
          verse: { text: 'M30 verse text' },
          pullquote: { text: 'M30 pullquote text' },
          audio: { text: '/wp-content/uploads/m30.mp3' },
          video: { text: '/wp-content/uploads/m30.mp4' },
          file: { text: '/wp-content/uploads/m30.pdf' }
        };
        for (const t of ${JSON.stringify(types)}) {
          document.getElementById('add-' + t).click();
          const blocks = document.querySelectorAll('#editor-blocks .editor-block');
          const b = blocks[blocks.length - 1];
          const ta = b.querySelector('.block-text');
          ta.value = vals[t].text;
          ta.dispatchEvent(new Event('input'));
          if (vals[t].alt) {
            const alt = b.querySelector('.block-alt');
            alt.value = vals[t].alt;
            alt.dispatchEvent(new Event('input'));
          }
          if (vals[t].url) {
            const url = b.querySelector('.block-url');
            url.value = vals[t].url;
            url.dispatchEvent(new Event('input'));
          }
        }
        const before = Array.from(document.querySelectorAll('#editor-blocks .editor-block')).map(b => b.getAttribute('data-type'));
        return { count: before.length, before: before };
      })()
    `);
    assert(built.count === 21, 'expected 21 blocks after inserting all types, got ' + built.count);
    for (const t of types) assert(built.before.includes(t), 'missing block type ' + t);

    // Reorder with Up then Down: move the file block up one and back down.
    await evaluate(`
      (() => {
        const blocks = document.querySelectorAll('#editor-blocks .editor-block');
        blocks[blocks.length - 1].querySelector('.block-up').click();
      })();
      true;
    `);
    let order = await evaluate(`Array.from(document.querySelectorAll('#editor-blocks .editor-block')).map(b => b.getAttribute('data-type'))`);
    assert(built.count === order.length && order[order.length - 2] === 'file' && order[order.length - 1] === 'video', 'move up reorders blocks: ' + order.slice(-3).join(','));
    await evaluate(`
      (() => {
        const blocks = document.querySelectorAll('#editor-blocks .editor-block');
        blocks[blocks.length - 2].querySelector('.block-down').click();
      })();
      true;
    `);
    order = await evaluate(`Array.from(document.querySelectorAll('#editor-blocks .editor-block')).map(b => b.getAttribute('data-type'))`);
    assert(order[order.length - 2] === 'video' && order[order.length - 1] === 'file', 'move down reorders blocks: ' + order.slice(-3).join(','));

    // Duplicate the second paragraph, then remove one copy.
    await evaluate(`
      (() => {
        const blocks = Array.from(document.querySelectorAll('#editor-blocks .editor-block'));
        const target = blocks.find(b => b.querySelector('.block-text') && b.querySelector('.block-text').value === 'M30 moved paragraph');
        target.querySelector('.block-duplicate').click();
      })();
      true;
    `);
    let dupCount = await evaluate(`Array.from(document.querySelectorAll('#editor-blocks .editor-block')).filter(b => b.querySelector('.block-text') && b.querySelector('.block-text').value === 'M30 moved paragraph').length`);
    assert(dupCount === 2, 'duplicate block copies content, got ' + dupCount);
    await evaluate(`
      (() => {
        const blocks = Array.from(document.querySelectorAll('#editor-blocks .editor-block'));
        const target = blocks.find(b => b.querySelector('.block-text') && b.querySelector('.block-text').value === 'M30 moved paragraph');
        target.querySelector('.block-delete').click();
      })();
      true;
    `);
    dupCount = await evaluate(`Array.from(document.querySelectorAll('#editor-blocks .editor-block')).filter(b => b.querySelector('.block-text') && b.querySelector('.block-text').value === 'M30 moved paragraph').length`);
    assert(dupCount === 1, 'remove block removes one copy, got ' + dupCount);

    await evaluate(`
      document.querySelector('#editor-status').value = 'publish';
      document.getElementById('editor-save').click();
      true;
    `);
    await waitFor(`location.pathname === '/wp-admin/post.php' && location.search.includes('action=edit') && location.search.includes('message=publish') && document.readyState === 'complete'`, 'new M30 post saved');
    const postId = new URLSearchParams(await evaluate('location.search')).get('post');
    assert(!!postId, 'post id in edit URL');

    // 2. Front renders every block type without block comments.
    const front = await evaluate(`fetch('/?p=${postId}', {credentials: 'omit'}).then(async r => ({status: r.status, text: await r.text()}))`);
    assert(front.status === 200, 'front 200');
    for (const marker of ['M30 first paragraph', 'M30 moved paragraph', 'M30 heading text', 'M30 quote text', 'M30 item one', 'M30 item two', 'M30 image alt', 'm30b.png', 'M30 cover text', 'M30 column one', 'M30 column two', 'M30 group text', 'wp-block-separator', 'M30 button label', '/m30-go', 'https://example.test/m30-embed', 'M30 code text', 'M30 cell', 'M30 other', 'M30 pre text', 'M30 verse text', 'M30 pullquote text', 'm30.mp3', 'm30.mp4', '/wp-content/uploads/m30.pdf']) {
      assert(front.text.includes(marker), 'front missing block marker: ' + marker);
    }
    assert(!front.text.includes('<!-- wp:'), 'front must not contain block comments');

    // 3. Preview link has a real token and renders logged out.
    await navigate(`${base}/wp-admin/post.php?post=${postId}&action=edit`);
    await waitFor(`document.getElementById('editor-preview') && document.getElementById('editor-preview').getAttribute('href').includes('preview=true')`, 'editor preview link');
    const previewHref = await evaluate(`document.getElementById('editor-preview').getAttribute('href')`);
    assert(previewHref.includes('preview_token='), 'preview link has token: ' + previewHref);
    const preview = await evaluate(`fetch('${previewHref}', {credentials: 'omit'}).then(async r => ({status: r.status, text: await r.text()}))`);
    assert(preview.status === 200 && preview.text.includes('M30 moved paragraph'), 'logged-out preview renders saved post');

    // 4. Revisions: save an edit, list author/date, open diff with added and removed lines.
    await waitFor(`Array.from(document.querySelectorAll('#editor-blocks .block-text')).some(t => t.value === 'M30 moved paragraph')`, 'edit load after save');
    await evaluate(`
      var p = Array.from(document.querySelectorAll('#editor-blocks .editor-block')).find(b => b.querySelector('.block-text') && b.querySelector('.block-text').value === 'M30 moved paragraph').querySelector('.block-text');
      p.value = 'M30 revised paragraph';
      p.dispatchEvent(new Event('input'));
      document.getElementById('editor-save').click();
      true;
    `);
    await waitFor(`document.getElementById('editor-notice').textContent === 'Post saved.' && document.getElementById('editor-revision-count').textContent === 'Revisions 2'`, 'M30 edit saved revision');
    await navigate(`${base}/wp-admin/revision.php?post=${postId}`);
    let body = await evaluate('document.body.textContent');
    assert(body.includes('Revisions for “Browser M30 Blocks”') && body.includes('Author') && body.includes('Date') && body.includes('admin') && body.includes('Compare') && body.includes('Restore'), 'revisions screen lists author, date and actions');
    const compareHref = await evaluate(`(() => { const l = document.querySelectorAll('a[href*="action=diff"]'); return l[l.length - 1].getAttribute('href'); })()`);
    await navigate(`${base}${compareHref.replace(/&amp;/g, '&')}`);
    const diff = await evaluate('document.documentElement.outerHTML');
    assert(diff.includes('Compare Revisions') && diff.includes('diff-added') && diff.includes('diff-removed') && diff.includes('M30 moved paragraph') && diff.includes('M30 revised paragraph'), 'revision diff shows added and removed content');

    // 5. Comment admin actions in the browser, all with nonce from UI links.
    const commentCreate = await evaluate(`
      (async () => {
        const nonce = document.querySelector('meta[name="wp-api-nonce"]').content;
        const r = await fetch('/index.php?rest_route=/wp/v2/comments', {
          method: 'POST',
          headers: {'X-WP-Nonce': nonce, 'Content-Type': 'application/json'},
          body: JSON.stringify({post: 1, content: 'M30 browser comment text', status: 'hold'})
        });
        return {status: r.status, text: await r.text()};
      })()
    `);
    assert(commentCreate.status === 201, 'comment created via REST: ' + commentCreate.text.slice(0, 200));
    const cid = JSON.parse(commentCreate.text).id;
    assert(cid > 0, 'comment id');

    const goCommentAction = async (listQuery, action, expectedMessage, expectedNotice) => {
      await navigate(`${base}/wp-admin/edit-comments.php${listQuery}`);
      const href = await evaluate(`document.querySelector('#comment-${cid} a[href*="action=${action}"]')?.getAttribute('href') || ''`);
      assert(href.includes('_wpnonce='), `comment action link ${action}`);
      await navigate(`${base}${href.replace(/&amp;/g, '&')}`);
      await waitFor(`location.search.includes('${expectedMessage}=1') && document.readyState === 'complete'`, `comment action ${action} redirect`);
      if (expectedNotice) {
        const page = await evaluate('document.body.textContent');
        assert(page.includes(expectedNotice), `comment ${action} notice: ${expectedNotice}`);
      }
    };

    await goCommentAction('', 'approve', 'approved', '1 comment approved.');
    let anonFront = await evaluate(`fetch('/?p=1', {credentials: 'omit'}).then(r => r.text())`);
    assert(anonFront.includes('M30 browser comment text'), 'approved comment shown on front');

    await goCommentAction('', 'unapprove', 'unapproved', '');
    anonFront = await evaluate(`fetch('/?p=1', {credentials: 'omit'}).then(r => r.text())`);
    assert(!anonFront.includes('M30 browser comment text'), 'unapproved comment hidden from front');

    await goCommentAction('', 'spam', 'spammed', '1 comment marked as spam. Undo');
    await navigate(`${base}/wp-admin/edit-comments.php?comment_status=spam`);
    assert(await evaluate(`!!document.querySelector('#comment-${cid} a[href*="action=unspam"]')`), 'spam list offers unspam');

    await goCommentAction('?comment_status=spam', 'unspam', 'unspammed', '1 comment restored from the spam.');
    await navigate(`${base}/wp-admin/edit-comments.php`);
    assert(await evaluate(`!!document.querySelector('#comment-${cid} a[href*="action=trash"]')`), 'comment is approved again after unspam');

    await goCommentAction('', 'trash', 'trashed', '1 comment moved to the Trash. Undo');
    await navigate(`${base}/wp-admin/edit-comments.php?comment_status=trash`);
    assert(await evaluate(`!!document.querySelector('#comment-${cid} a[href*="action=untrash"]')`), 'trash list offers restore');

    await goCommentAction('?comment_status=trash', 'untrash', 'untrashed', '1 comment restored from the Trash.');

    // Inline reply from the comments row posts to admin-ajax.php and returns WP_Ajax_Response XML.
    await navigate(`${base}/wp-admin/edit-comments.php`);
    const inlineReply = await evaluate(`
      (async () => {
        const row = document.getElementById('reply-row-${cid}');
        row.querySelector('[name="content"]').value = 'M30 browser inline reply';
        const form = row.querySelector('form');
        const r = await fetch(form.getAttribute('action'), {method: 'POST', credentials: 'same-origin', headers: {'Content-Type': 'application/x-www-form-urlencoded'}, body: new URLSearchParams(new FormData(form))});
        return {status: r.status, contentType: r.headers.get('content-type') || '', text: await r.text()};
      })()
    `);
    assert(inlineReply.status === 200 && inlineReply.contentType.includes('text/xml'), 'inline reply XML response');
    assert(inlineReply.text.includes('<wp_ajax>') && inlineReply.text.includes("<response action='replyto-comment-") && inlineReply.text.includes('M30 browser inline reply'), 'inline reply XML row');
    await navigate(`${base}/wp-admin/edit-comments.php`);
    body = await evaluate('document.body.textContent');
    assert(body.includes('M30 browser inline reply'), 'inline reply saved and listed');
    anonFront = await evaluate(`fetch('/?p=1', {credentials: 'omit'}).then(r => r.text())`);
    assert(anonFront.includes('M30 browser inline reply'), 'inline reply shown on front');

    if (errors.length > 0) {
      throw new Error(`JavaScript errors:\n${errors.join('\n')}`);
    }
    console.log('browser smoke m30: PASS (all 20 block types, insert/up/down/duplicate/remove, save and front render, preview token logged out, revisions author/date/diff, comment approve/unapprove/spam/unspam/trash/untrash/inline reply; 0 JS errors)');
  } finally {
    try { ws?.close(); } catch {}
    browser.kill('SIGKILL');
    await sleep(200);
    try { rmSync(profile, { recursive: true, force: true }); } catch {}
  }
}

main().catch((err) => {
  console.error('browser smoke m30: FAIL:', err.message);
  process.exit(1);
});
