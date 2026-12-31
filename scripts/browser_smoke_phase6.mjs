// Browser smoke test for the Bloodpress phase 6 slice (block editor and Site Editor).
// Uses headless Chromium over the DevTools protocol (no Playwright install needed).

import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const base = process.argv[2] || 'http://127.0.0.1:8094';
const port = 9829 + Math.floor(Math.random() * 200);
const profile = mkdtempSync(join(tmpdir(), 'bp6-chrome-'));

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
const requests = [];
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
      } else if (msg.method === 'Network.requestWillBeSent') {
        requests.push(msg.params.request.url);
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

    // 1. No-JS fallback shows the exact required message.
    await send('Emulation.setScriptExecutionDisabled', { value: true });
    await navigate(`${base}/wp-admin/post-new.php`);
    const noJsBody = await evaluate('document.body.textContent');
    assert(noJsBody.includes('The block editor requires JavaScript. Please enable JavaScript in your browser settings, or install the Classic Editor plugin.'), 'no-JS fallback text');
    assert(await evaluate(`!!document.querySelector('#editor-root') && !!document.querySelector('#block-editor-fallback')`), 'no-JS editor markup present');
    await send('Emulation.setScriptExecutionDisabled', { value: false });
    await send('Page.reload', { ignoreCache: true });
    await sleep(300);
    await waitFor(`document.readyState === 'complete'`, 'reload after no-JS check');

    // Upload one media item so the editor media list has a featured image choice.
    const nonce = await evaluate(`document.querySelector('meta[name="wp-api-nonce"]').content`);
    assert(nonce && nonce.length === 12, 'REST nonce present');
    const mediaUpload = await evaluate(`
      (async () => {
        const b64 = '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000000020001e221bc330000000049454e44ae426082';
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const fd = new FormData();
        fd.append('file', new File([bytes], 'browser6.png', { type: 'image/png' }));
        fd.append('title', 'Browser6 Pixel');
        const r = await fetch('/index.php?rest_route=/wp/v2/media', { method: 'POST', headers: { 'X-WP-Nonce': document.querySelector('meta[name="wp-api-nonce"]').content }, body: fd });
        return { status: r.status, text: await r.text() };
      })()
    `);
    assert(mediaUpload.status === 201, 'media upload 201: ' + mediaUpload.text.slice(0, 200));
    const mediaId = JSON.parse(mediaUpload.text).id;
    assert(mediaId > 0, 'media id');

    // 2. New post editor load performs expected REST reads and shows 0 errors.
    requests.length = 0;
    await navigate(`${base}/wp-admin/post-new.php`);
    await waitFor(`!!document.querySelector('#editor-blocks .editor-block') && document.getElementById('editor-featured').options.length > 1 && document.getElementById('editor-author').options.length >= 1`, 'editor initialized');
    await sleep(400);
    const reqJoined = requests.join('\n');
    assert(reqJoined.includes('/wp/v2/templates'), 'editor requests templates');
    assert(reqJoined.includes('/wp/v2/comments') && reqJoined.includes('type=note') && reqJoined.includes('status=all'), 'editor requests notes comments');
    assert(reqJoined.includes('/wp/v2/media'), 'editor requests media');
    assert(reqJoined.includes('/wp/v2/users'), 'editor requests users');
    assert(await evaluate(`getComputedStyle(document.getElementById('block-editor-fallback')).display === 'none'`), 'fallback hidden with JS');

    // Add heading and paragraph blocks, sidebar fields, publish.
    await evaluate(`
      document.querySelector('#editor-title').value = 'Browser Phase6 Post';
      const paras = document.querySelectorAll('#editor-blocks .editor-block[data-type="paragraph"] .block-text');
      paras[0].value = 'Browser phase6 paragraph body';
      paras[0].dispatchEvent(new Event('input'));
      document.getElementById('add-heading').click();
      const heads = document.querySelectorAll('#editor-blocks .editor-block[data-type="heading"]');
      const hta = heads[heads.length - 1].querySelector('.block-text');
      hta.value = 'Browser phase6 heading';
      hta.dispatchEvent(new Event('input'));
      document.querySelector('#editor-status').value = 'publish';
      document.querySelector('#editor-tags').value = 'browser6tag';
      document.querySelector('#editor-excerpt').value = 'Browser excerpt six';
      document.querySelector('#editor-comment-status').value = 'closed';
      document.querySelector('#editor-featured').value = '${mediaId}';
      true;
    `);
    await evaluate(`document.getElementById('editor-save').click(); true;`);
    await waitFor(`location.pathname === '/wp-admin/post.php' && location.search.includes('action=edit') && location.search.includes('message=publish') && document.readyState === 'complete'`, 'new post saved');
    const postId = new URLSearchParams(await evaluate('location.search')).get('post');
    assert(!!postId, 'post id in edit URL');
    await waitFor(`document.getElementById('editor-featured').value === '${mediaId}' && document.getElementById('editor-excerpt').value === 'Browser excerpt six' && document.getElementById('editor-comment-status').value === 'closed'`, 'sidebar fields persisted');
    let body = await evaluate('document.body.textContent');
    assert(body.includes('Post published.'), 'published notice');
    await waitFor(`document.getElementById('editor-revision-count').textContent === 'Revisions 1'`, 'revision count after create');

    // Front shows canonical block HTML.
    await navigate(`${base}/?p=${postId}`);
    const front1 = await evaluate(`({ h2: document.querySelector('.entry-content h2') ? document.querySelector('.entry-content h2').textContent : '', p: document.querySelector('.entry-content p') ? document.querySelector('.entry-content p').textContent : '', html: document.querySelector('.entry-content').innerHTML })`);
    assert(front1.h2 === 'Browser phase6 heading', 'front heading rendered: ' + JSON.stringify(front1));
    assert(front1.p === 'Browser phase6 paragraph body', 'front paragraph rendered: ' + JSON.stringify(front1));
    assert(!front1.html.includes('<!-- wp:'), 'front has no block comments');
    body = await evaluate('document.body.textContent');
    assert(body.includes('browser6tag'), 'front shows saved tag');

    // Verify saved REST fields include category, tags, excerpt, featured media.
    const savedRest = await evaluate(`fetch('/index.php?rest_route=/wp/v2/posts/${postId}&context=edit', {headers: {'X-WP-Nonce': '${nonce}'}}).then(r => r.text())`);
    const savedJson = JSON.parse(savedRest);
    assert(savedJson.featured_media === mediaId, 'saved featured_media');
    assert(savedJson.excerpt.rendered === 'Browser excerpt six', 'saved excerpt');
    assert(savedJson.comment_status === 'closed', 'saved comment_status');
    assert(savedJson.tags.length > 0, 'saved tags');
    assert(savedJson.categories.length > 0, 'saved categories');

    // 3. Edit, save, autosave (create + update same record), revisions list and restore.
    await navigate(`${base}/wp-admin/post.php?post=${postId}&action=edit`);
    await waitFor(`!!document.querySelector('#editor-blocks .editor-block[data-type="paragraph"] .block-text') && document.getElementById('editor-title').value === 'Browser Phase6 Post'`, 'edit initialized');
    await evaluate(`
      var p = document.querySelector('#editor-blocks .editor-block[data-type="paragraph"] .block-text');
      p.value = 'Browser phase6 updated paragraph';
      p.dispatchEvent(new Event('input'));
      document.getElementById('editor-save').click();
      true;
    `);
    await waitFor(`document.getElementById('editor-notice').textContent === 'Post saved.' && document.getElementById('editor-revision-count').textContent === 'Revisions 2'`, 'post updated');
    await evaluate(`
      var p = document.querySelector('#editor-blocks .editor-block[data-type="paragraph"] .block-text');
      p.value = 'Browser phase6 autosave one';
      p.dispatchEvent(new Event('input'));
      document.getElementById('editor-autosave').click();
      true;
    `);
    await waitFor(`document.getElementById('editor-notice').textContent === 'Autosave saved.' && document.getElementById('editor-revision-count').textContent === 'Revisions 3'`, 'autosave created');
    await evaluate(`
      var p = document.querySelector('#editor-blocks .editor-block[data-type="paragraph"] .block-text');
      p.value = 'Browser phase6 autosave two';
      p.dispatchEvent(new Event('input'));
      document.getElementById('editor-autosave').click();
      true;
    `);
    await sleep(400);
    await waitFor(`document.getElementById('editor-revision-count').textContent === 'Revisions 3'`, 'autosave updated same record');
    assert(await evaluate(`document.querySelectorAll('#editor-revisions .editor-revision').length === 3`), 'revisions list shows 3 records');
    assert(await evaluate(`document.querySelectorAll('#editor-revisions .revision-restore').length === 2`), 'revisions list has restore buttons');
    assert(await evaluate(`document.querySelector('#editor-revisions').textContent.includes('Autosave')`), 'revisions list shows autosave');

    // Restore the oldest normal revision (the initial create content).
    await evaluate(`
      const buttons = document.querySelectorAll('#editor-revisions .revision-restore');
      buttons[buttons.length - 1].click();
      true;
    `);
    await waitFor(`location.pathname === '/wp-admin/post.php' && location.search.includes('message=restored') && document.readyState === 'complete'`, 'revision restored');
    assert((await evaluate('document.body.textContent')).includes('Revision restored.'), 'restored notice');
    await navigate(`${base}/?p=${postId}`);
    assert((await evaluate('document.body.textContent')).includes('Browser phase6 paragraph body'), 'front shows restored content');

    // 4. Draft then publish from sidebar.
    await navigate(`${base}/wp-admin/post.php?post=${postId}&action=edit`);
    await waitFor(`!!document.querySelector('#editor-blocks .editor-block')`, 'editor ready for status');
    await evaluate(`document.querySelector('#editor-status').value = 'draft'; document.getElementById('editor-save').click(); true;`);
    await waitFor(`(async () => { const t = await fetch('/index.php?rest_route=/wp/v2/posts/${postId}&context=edit', {headers: {'X-WP-Nonce': '${nonce}'}}).then(r => r.text()); return JSON.parse(t).status === 'draft'; })()`, 'saved as draft');
    const anonDraft = await evaluate(`fetch('/?p=${postId}', {credentials: 'omit'}).then(r => r.status)`);
    assert(anonDraft === 404, 'draft hidden from anonymous front: ' + anonDraft);
    await navigate(`${base}/wp-admin/post.php?post=${postId}&action=edit`);
    await waitFor(`!!document.querySelector('#editor-blocks .editor-block')`, 'editor ready for publish');
    await evaluate(`document.querySelector('#editor-status').value = 'publish'; document.getElementById('editor-save').click(); true;`);
    await waitFor(`(async () => { const t = await fetch('/index.php?rest_route=/wp/v2/posts/${postId}&context=edit', {headers: {'X-WP-Nonce': '${nonce}'}}).then(r => r.text()); return JSON.parse(t).status === 'publish'; })()`, 'saved as published');
    const anonPub = await evaluate(`fetch('/?p=${postId}', {credentials: 'omit'}).then(r => r.status)`);
    assert(anonPub === 200, 'published visible on front');

    // New page via block editor.
    await navigate(`${base}/wp-admin/post-new.php?post_type=page`);
    assert((await evaluate('document.title')).startsWith('Add New Page'), 'new page title');
    await waitFor(`!!document.querySelector('#editor-blocks .editor-block')`, 'page editor ready');
    await evaluate(`
      document.querySelector('#editor-title').value = 'Browser Phase6 Page';
      var p = document.querySelector('#editor-blocks .editor-block[data-type="paragraph"] .block-text');
      p.value = 'Browser phase6 page body';
      p.dispatchEvent(new Event('input'));
      document.querySelector('#editor-status').value = 'publish';
      document.getElementById('editor-save').click();
      true;
    `);
    await waitFor(`location.pathname === '/wp-admin/post.php' && location.search.includes('action=edit') && location.search.includes('message=publish') && document.readyState === 'complete'`, 'new page saved');
    const pageId = new URLSearchParams(await evaluate('location.search')).get('post');
    assert(!!pageId, 'page id');
    await navigate(`${base}/?page_id=${pageId}`);
    assert((await evaluate('document.body.textContent')).includes('Browser phase6 page body'), 'new page front content');

    // 5. Trash from sidebar.
    await navigate(`${base}/wp-admin/post.php?post=${postId}&action=edit`);
    await waitFor(`!!document.getElementById('editor-trash') && !!document.querySelector('#editor-blocks .editor-block')`, 'editor ready for trash');
    await evaluate(`document.getElementById('editor-trash').click(); true;`);
    await waitFor(`document.getElementById('editor-notice').textContent === 'Moved to trash.'`, 'moved to trash');
    const anonTrash = await evaluate(`fetch('/?p=${postId}', {credentials: 'omit'}).then(r => r.status)`);
    assert(anonTrash === 404, 'trashed post hidden from front: ' + anonTrash);

    // 6. Site Editor loads with left navigation, counts, part editing and global styles.
    await navigate(`${base}/wp-admin/site-editor.php`);
    assert((await evaluate('document.title')) === 'Index ‹ Template ‹ Bloodpress Lab ‹ Editor — Bloodpress', 'site editor title: ' + (await evaluate('document.title')));
    const seClasses = await evaluate('document.body.className');
    assert(seClasses.includes('site-editor-php') && seClasses.includes('block-editor-page') && seClasses.includes('wp-theme-ipsum'), 'site editor body classes: ' + seClasses);
    body = await evaluate('document.body.textContent');
    assert(body.includes('Design') && body.includes('Customize the appearance of your website using the block editor.'), 'site editor Design nav');
    assert(body.includes('Identity') && body.includes('Styles') && body.includes('Pages') && body.includes('Navigation') && body.includes('Patterns') && body.includes('Templates') && body.includes('Saved'), 'site editor nav items');
    assert(body.includes('Use left and right arrow keys to resize the canvas. Hold shift to resize in larger increments.'), 'canvas resize hint');
    await waitFor(`document.querySelectorAll('#site-templates li').length === 11 && document.querySelectorAll('#site-parts li').length === 8 && document.querySelectorAll('#site-patterns li').length === 120`, 'site editor REST lists', 160);
    assert((await evaluate(`document.getElementById('template-count').textContent`)) === '11', 'template count 11');
    assert((await evaluate(`document.getElementById('part-count').textContent`)) === '8', 'part count 8');
    assert((await evaluate(`document.getElementById('pattern-count').textContent`)) === '120', 'pattern count 120');
    const templateText = await evaluate(`document.getElementById('site-templates').textContent`);
    for (const slug of ['404', 'archive', 'archive-sidebar', 'index', 'index-sidebar', 'page', 'page-no-title', 'page-sidebar', 'search', 'single', 'single-sidebar']) {
      assert(templateText.includes('(' + slug + ')'), 'site editor template slug ' + slug);
    }
    const partText = await evaluate(`document.getElementById('site-parts').textContent`);
    for (const slug of ['footer', 'footer-wide', 'header', 'header-collapsed', 'header-sticky', 'navigation-overlay', 'search-bar', 'sidebar']) {
      assert(partText.includes('data-slug="' + slug + '"') || (await evaluate(`!!document.querySelector('.part-edit[data-slug="${slug}"]')`)), 'site editor part slug ' + slug);
    }

    await evaluate(`document.querySelector('.part-edit[data-slug="header"]').click(); true;`);
    await waitFor(`document.getElementById('part-editor').style.display === 'block' && document.getElementById('part-content').value.includes('Ideas, stories, and notes.')`, 'header part loaded');
    await evaluate(`
      document.getElementById('part-content').value = '<!-- wp:paragraph --><p>Browser Header Marker</p><!-- /wp:paragraph -->';
      document.getElementById('part-save').click();
      true;
    `);
    await waitFor(`document.getElementById('part-status').textContent === 'Saved.'`, 'header part saved');
    const homeAfterPart = await evaluate(`fetch('/', {credentials: 'omit'}).then(r => r.text())`);
    assert(homeAfterPart.includes('Browser Header Marker'), 'front shows saved header part');

    await evaluate(`
      document.getElementById('style-accent').value = '#0055aa';
      document.getElementById('style-save').click();
      true;
    `);
    await waitFor(`document.getElementById('site-editor-notice').textContent === 'Global styles saved.'`, 'global styles saved');
    const homeAfterStyle = await evaluate(`fetch('/', {credentials: 'omit'}).then(r => r.text())`);
    assert(homeAfterStyle.includes('--accent:#0055aa'), 'front CSS output uses saved global style');

    // 7. Failing request shows a clear editor notice and the editor still works.
    await send('Network.setBlockedURLs', { urls: ['*wp/v2/users*'] });
    await navigate(`${base}/wp-admin/post-new.php`);
    await waitFor(`document.getElementById('editor-notice') && getComputedStyle(document.getElementById('editor-notice')).display !== 'none' && document.getElementById('editor-notice').textContent.includes('Could not load users')`, 'failing request notice');
    await send('Network.setBlockedURLs', { urls: [] });
    assert(await evaluate(`!!document.getElementById('editor-blocks') && !!document.getElementById('editor-save')`), 'editor usable after failed request');

    if (errors.length > 0) {
      throw new Error(`JavaScript errors:\n${errors.join('\n')}`);
    }
    console.log('browser smoke phase 6: PASS (block editor, no-JS fallback, autosave/revisions/restore, Site Editor, parts/styles, REST reads, failure notice; 0 JS errors)');
  } finally {
    try { ws?.close(); } catch {}
    browser.kill('SIGKILL');
    try { rmSync(profile, { recursive: true, force: true }); } catch {}
  }
}

main().catch((err) => {
  console.error('browser smoke phase 6: FAIL:', err.message);
  process.exit(1);
});
