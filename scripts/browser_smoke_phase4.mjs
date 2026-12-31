// Browser smoke test for the Bloodpress phase 4 slice (REST API + Media).
// Uses headless Chromium over the DevTools protocol (no Playwright install needed).

import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const base = process.argv[2] || 'http://127.0.0.1:8095';
const port = 9829 + Math.floor(Math.random() * 200);
const profile = mkdtempSync(join(tmpdir(), 'bp4-chrome-'));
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

    // 1. Login as seeded admin and read the REST nonce from admin HTML
    await navigate(`${base}/wp-login.php`);
    await evaluate(`
      document.querySelector('#user_login').value = 'admin';
      document.querySelector('#user_pass').value = 'admin123';
      document.querySelector('#wp-submit').click();
      true;
    `);
    await waitFor(`location.pathname === '/wp-admin/' && document.readyState === 'complete'`, 'login redirect');
    const nonce = await evaluate(`document.querySelector('meta[name="wp-api-nonce"]').content`);
    assert(nonce && nonce.length === 12, 'REST nonce in admin page');

    // 2. REST root index and route docs
    const rest = async (method, route, body, extraHeaders = {}) => evaluate(`
      (async () => {
        const headers = { 'X-WP-Nonce': ${JSON.stringify(nonce)}, ...${JSON.stringify(extraHeaders)} };
        if (${JSON.stringify(body)} !== null) headers['Content-Type'] = 'application/json';
        const r = await fetch('/index.php?rest_route=' + ${JSON.stringify(route)}, {
          method: ${JSON.stringify(method)},
          headers,
          body: ${JSON.stringify(body)} !== null ? ${JSON.stringify(body)} : undefined,
        });
        return { status: r.status, headers: Object.fromEntries(r.headers.entries()), text: await r.text() };
      })()
    `);

    let r = await evaluate(`fetch('/index.php?rest_route=/', {headers: {'X-WP-Nonce': ${JSON.stringify(nonce)}}}).then(async x => ({status: x.status, text: await x.text()}))`);
    assert(r.status === 200 && r.text && r.text.includes('"namespaces":["oembed/1.0","wp/v2","wp-site-health/v1","wp-block-editor/v1","wp-abilities/v1"]'), 'REST root namespaces ' + JSON.stringify(r).slice(0, 300));
    assert(r.text.includes('"/wp/v2/posts"') && r.text.includes('"/batch/v1"'), 'REST root route families');
    assert(r.text.includes('"/wp/v2/search"') && r.text.includes('"/wp/v2/view-config"') && r.text.includes('"/wp-block-editor/v1/url-details"') && r.text.includes('"/oembed/1.0/proxy"') && r.text.includes('"/wp/v2/templates/lookup"'), 'REST root new routes');
    r = await evaluate(`fetch('/index.php?rest_route=/wp/v2/posts', {method: 'OPTIONS'}).then(async x => ({status: x.status, allow: x.headers.get('allow'), text: await x.text()}))`);
    assert(r.status === 200 && r.text.includes('"per_page"') && r.text.includes('"namespace":"wp/v2"') && r.text.includes('"endpoints"') && (r.allow || '').includes('GET'), 'OPTIONS route doc');
    r = await evaluate(`fetch('/index.php?rest_route=/oembed/1.0/proxy', {credentials: 'omit'}).then(async x => ({status: x.status, text: await x.text()}))`);
    assert(r.status === 400 && r.text.includes('rest_missing_callback_param') && r.text.includes('Missing parameter(s): url'), 'oEmbed proxy missing url 400');
    r = await evaluate(`fetch('/index.php?rest_route=/wp/v2/view-config', {credentials: 'omit'}).then(async x => ({status: x.status, text: await x.text()}))`);
    assert(r.status === 400 && r.text.includes('Missing parameter(s): kind, name'), 'view-config validation');

    // 3. Public and private access
    r = await evaluate(`fetch('/index.php?rest_route=/wp/v2/settings', {credentials: 'omit'}).then(async x => ({status: x.status, text: await x.text()}))`);
    assert(r.status === 401 && r.text.includes('rest_forbidden'), 'settings anon 401');
    r = await evaluate(`fetch('/index.php?rest_route=/wp/v2/settings', {headers: {'X-WP-Nonce': 'bad'}}).then(async x => ({status: x.status, text: await x.text()}))`);
    assert(r.status === 403 && r.text.includes('rest_cookie_invalid_nonce'), 'bad nonce 403');

    // 4. Settings validation and clamp
    r = await rest('GET', '/wp/v2/settings', null);
    assert(r.status === 200 && r.text.includes('"title":"Bloodpress Lab"') && r.text.includes('"posts_per_page":10'), 'settings read');
    assert(r.headers['x-wp-nonce'] && r.headers['x-wp-nonce'].length === 12 && r.headers['allow'] === 'GET, POST, PUT, PATCH' && r.headers['x-robots-tag'] === 'noindex', 'authenticated REST headers');
    r = await rest('POST', '/wp/v2/settings', JSON.stringify({ email: 'bad-email' }));
    assert(r.status === 400 && r.text.includes('rest_invalid_email') && r.text.includes('Invalid email address.'), 'settings bad email 400');
    r = await rest('POST', '/wp/v2/settings', JSON.stringify({ posts_per_page: 0 }));
    assert(r.status === 200 && r.text.includes('"posts_per_page":1'), 'settings posts_per_page clamp to 1');
    r = await rest('POST', '/wp/v2/settings', JSON.stringify({ posts_per_page: 10 }));
    assert(r.status === 200 && r.text.includes('"posts_per_page":10'), 'settings restore 10');

    // 5. Posts, pages and terms through REST
    r = await rest('POST', '/wp/v2/posts', JSON.stringify({ title: 'Browser REST Post', content: 'Created over REST', status: 'publish', tags: ['browser-rest'] }));
    assert(r.status === 201 && r.headers.location && r.headers.location.includes('/wp/v2/posts/'), 'REST post create 201');
    const postId = JSON.parse(r.text).id;
    r = await rest('POST', '/wp/v2/posts', JSON.stringify({ title: 'Bad', status: 'bogus' }));
    assert(r.status === 400 && r.text.includes('Invalid parameter(s): status'), 'REST invalid status 400');
    r = await rest('POST', '/wp/v2/posts', JSON.stringify({ title: 'Bad Cat', status: 'publish', categories: [9999] }));
    assert(r.status === 201 && r.text.includes('"categories":[]'), 'REST unknown category accepted with empty categories');
    r = await rest('PATCH', `/wp/v2/posts/${postId}`, JSON.stringify({ title: 'Browser REST Post Edited' }));
    assert(r.status === 200 && r.text.includes('Browser REST Post Edited'), 'REST post update');
    r = await rest('GET', `/wp/v2/posts/${postId}/revisions`, null);
    assert(r.status === 200 && r.text.includes('"parent":' + postId), 'REST revisions read');
    r = await rest('PUT', `/wp/v2/posts/${postId}`, JSON.stringify({ status: 'trash' }));
    assert(r.status === 200 && r.text.includes('"status":"trash"'), 'REST trash via status update');
    assert((await evaluate(`fetch('/?p=${postId}', {credentials: 'omit'}).then(x => x.status)`)) === 404, 'trashed post hidden from visitors');
    r = await rest('PUT', `/wp/v2/posts/${postId}`, JSON.stringify({ status: 'publish' }));
    assert(r.status === 200 && r.text.includes('"status":"publish"'), 'REST restore from trash');
    r = await rest('GET', '/wp/v2/search?search=Hello', null);
    assert(r.status === 200 && r.text.includes('Hello world!'), 'REST search route');
    r = await rest('POST', '/wp/v2/pages', JSON.stringify({ title: 'Browser REST Page', content: 'REST page', status: 'publish' }));
    assert(r.status === 201, 'REST page create');
    const pageId = JSON.parse(r.text).id;
    r = await rest('DELETE', `/wp/v2/pages/${pageId}?force=true`, null);
    assert(r.status === 200 && r.text.includes('"deleted":true'), 'REST page delete');
    r = await rest('POST', '/wp/v2/categories', JSON.stringify({ name: 'Browser REST Cat', slug: 'browser-rest-cat' }));
    assert(r.status === 201 && r.headers.location.includes('/wp/v2/categories/'), 'REST category create');
    const catId = JSON.parse(r.text).id;
    r = await rest('POST', '/wp/v2/categories', JSON.stringify({ name: 'Browser REST Child', parent: catId }));
    assert(r.status === 201 && r.text.includes('"parent":' + catId), 'REST child category create');
    r = await rest('POST', '/wp/v2/tags', JSON.stringify({ name: 'Browser REST Tag', slug: 'browser-rest-tag' }));
    assert(r.status === 201, 'REST tag create');
    const tagId = JSON.parse(r.text).id;
    r = await rest('PATCH', `/wp/v2/categories/${catId}`, JSON.stringify({ name: 'Browser REST Cat Edited' }));
    assert(r.status === 200 && r.text.includes('Browser REST Cat Edited'), 'REST category update');
    r = await rest('DELETE', `/wp/v2/tags/${tagId}?force=true`, null);
    assert(r.status === 200 && r.text.includes('"deleted":true'), 'REST tag delete');
    r = await rest('DELETE', `/wp/v2/categories/${catId}?force=true`, null);
    assert(r.status === 200, 'REST category delete');

    // 6. Users: create temporary, validation, app passwords, list, delete
    r = await rest('POST', '/wp/v2/users', JSON.stringify({ username: 'browsertemp', email: 'browsertemp@example.test', password: 'secret123', roles: ['editor'] }));
    assert(r.status === 201 && r.text.includes('"slug":"browsertemp"') && r.headers.location.includes('/wp/v2/users/'), 'REST user create 201');
    const tempId = JSON.parse(r.text).id;
    r = await rest('POST', '/wp/v2/users', JSON.stringify({ username: 'browsertemp', email: 'other@example.test', password: 'secret123' }));
    assert(r.status === 500 && r.text.includes('existing_user_login'), 'REST duplicate username 500');
    r = await rest('POST', '/wp/v2/users', JSON.stringify({ username: 'badmail2', email: 'nope', password: 'secret123' }));
    assert(r.status === 400 && r.text.includes('rest_invalid_param') && r.text.includes('Invalid email address.'), 'REST user bad email 400');
    r = await rest('POST', '/wp/v2/users', JSON.stringify({ username: 'superhero2', email: 'super2@example.test', password: 'secret123', roles: ['superhero'] }));
    assert(r.status === 400 && r.text.includes('rest_user_invalid_role') && r.text.includes('The role superhero does not exist.'), 'REST user bad role 400');
    r = await rest('POST', `/wp/v2/users/${tempId}/application-passwords`, JSON.stringify({ name: 'smoke' }));
    assert(r.status === 501 && r.text.includes('application_passwords_disabled') && r.text.includes('Application passwords are not available.'), 'REST app passwords 501');
    r = await rest('GET', '/wp/v2/users', null);
    assert(r.status === 200 && r.text.includes('"slug":"browsertemp"') && r.text.includes('browsertemp@example.test'), 'REST admin user list has email');
    const anonList = await evaluate(`fetch('/index.php?rest_route=/wp/v2/users', {credentials: 'omit'}).then(async x => ({status: x.status, text: await x.text()}))`);
    assert(anonList.status === 200 && anonList.text.includes('browsertemp') && !anonList.text.includes('browsertemp@example.test'), 'REST public user list hides email');
    r = await rest('DELETE', `/wp/v2/users/${tempId}`, null);
    assert(r.status === 200 && r.text.includes('"deleted":true'), 'REST user delete 200');

    // 7. Media upload through Media Library screens
    await navigate(`${base}/wp-admin/media-new.php`);
    assert((await evaluate('document.title')).startsWith('Upload Media'), 'Upload Media title');
    let body = await evaluate('document.body.textContent');
    assert(body.includes('Maximum upload file size: 2 MB.'), 'upload size text');
    const doc = await send('DOM.getDocument', { depth: -1 });
    const node = await send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '#async-upload' });
    assert(node.nodeId, 'file input found');
    await send('DOM.setFileInputFiles', { nodeId: node.nodeId, files: [pngPath] });
    await evaluate(`document.querySelector('#html-upload').click(); true;`);
    await sleep(500);
    await waitFor(`location.pathname === '/wp-admin/upload.php' && location.search.includes('uploaded=') && document.readyState === 'complete'`, 'upload redirect');
    assert((await evaluate('document.body.textContent')).includes('Media file uploaded.'), 'uploaded notice');

    // Grid view
    await navigate(`${base}/wp-admin/upload.php`);
    assert((await evaluate('document.title')).startsWith('Media Library'), 'Media Library title');
    body = await evaluate('document.body.textContent');
    assert(body.includes('spec-pixel'), 'grid shows uploaded item');
    assert(body.includes('Drop files to upload') && body.includes('Select Files'), 'drop zone text');
    assert(body.includes('Maximum upload file size: 2 MB.'), 'grid max size text');
    assert(body.includes('Add Media File') && body.includes('All media items') && body.includes('All dates') && body.includes('Bulk select') && body.includes('Search media'), 'grid toolbar');
    assert(body.includes('The grid view for the Media Library requires JavaScript. Switch to the list view.'), 'grid noscript fallback');
    assert(await evaluate(`!!document.querySelector('.media-item img')`), 'grid tile thumbnail image');

    // List view
    await navigate(`${base}/wp-admin/upload.php?mode=list`);
    body = await evaluate('document.body.textContent');
    assert(body.includes('spec-pixel') && body.includes('Author') && body.includes('Uploaded to') && body.includes('Date'), 'list view columns and item');
    assert(body.includes('Delete Permanently') && body.includes('Copy URL') && body.includes('Download file') && body.includes('Attach'), 'list row actions');

    // 8. REST media list, disallowed upload rejection and 2 MB rejection
    r = await rest('GET', '/wp/v2/media', null);
    assert(r.status === 200 && r.text.includes('spec-pixel') && r.text.includes('"mime_type":"image/png"'), 'REST media list');
    const mediaItem = JSON.parse(r.text).find((m) => m.slug.startsWith('spec-pixel'));
    assert(!!mediaItem && mediaItem.source_url.includes('/uploads/'), 'media source URL has uploads path');
    const uploadForm = async (name, type, payload) => evaluate(`
      (async () => {
        const fd = new FormData();
        fd.append('file', new File([${payload}], ${JSON.stringify(name)}, { type: ${JSON.stringify(type)} }));
        const r = await fetch('/index.php?rest_route=/wp/v2/media', { method: 'POST', headers: { 'X-WP-Nonce': ${JSON.stringify(nonce)} }, body: fd });
        return { status: r.status, headers: Object.fromEntries(r.headers.entries()), text: await r.text() };
      })()
    `);
    const restUpload = await uploadForm('smoke-rest.png', 'image/png', `new Uint8Array(${JSON.stringify(Array.from(tinyPng))})`);
    assert(restUpload.status === 201, 'REST media upload 201');
    const restHeaders = Object.fromEntries(Object.entries(restUpload.headers).map(([k, v]) => [k.toLowerCase(), v]));
    const restJson = JSON.parse(restUpload.text);
    assert(restHeaders['x-wp-upload-attachment-id'] === String(restJson.id), 'upload attachment id header');
    assert(restHeaders['x-wp-nonce'] === nonce, 'upload nonce header');
    assert(restHeaders['allow'] === 'GET, POST', 'upload Allow header');
    const siteOrigin = new URL(restJson.source_url).origin;
    assert(restHeaders['location'] === `${siteOrigin}/index.php?rest_route=/wp/v2/media/${restJson.id}`, 'upload origin Location header');
    assert(restJson.slug === 'smoke-rest' && restJson.generated_slug === 'smoke-rest', 'upload slug without extension');
    assert(restJson.title.raw === 'smoke-rest' && restJson.title.rendered === 'smoke-rest', 'upload title base name');
    assert(restJson.link === `${siteOrigin}/?attachment_id=${restJson.id}` && restJson.permalink_template === restJson.link, 'upload attachment link');
    assert(restJson.description.raw === '' && restJson.description.rendered.includes('<p class="attachment"><a href=\'' + siteOrigin + '/wp-content/uploads/') && restJson.description.rendered.includes('<img loading="lazy" decoding="async" width="1" height="1"'), 'upload description HTML');
    assert(restJson.caption.raw === '' && restJson.caption.rendered === '' && restJson.alt_text === '', 'upload caption and alt');
    assert(restJson.media_type === 'image' && restJson.mime_type === 'image/png', 'upload media type');
    const md = restJson.media_details;
    assert(md.width === 1 && md.height === 1 && md.filesize === tinyPng.length && md.file.endsWith('/smoke-rest.png') && md.sizes && typeof md.sizes === 'object', 'upload media details: ' + JSON.stringify(md));
    assert(md.image_meta && md.image_meta.orientation === '0' && Array.isArray(md.image_meta.keywords) && md.image_meta.alt === '', 'upload image meta');
    assert(restJson.filename === 'smoke-rest.png' && restJson.filesize === tinyPng.length && restJson.exif_orientation === 1 && restJson.image_output_format === null && restJson.image_save_progressive === false && restJson.image_quality.default === 82 && Array.isArray(restJson.missing_image_sizes), 'upload file fields');
    assert(restJson.post === null && restJson.edit_root === 0 && restJson.featured_media === 0 && restJson.comment_status === 'open' && restJson.ping_status === 'closed' && restJson.template === '', 'upload post fields');
    assert(Array.isArray(restJson.class_list) && restJson.class_list.includes('attachment') && restJson.class_list.includes('type-attachment'), 'upload class list');
    assert(Array.isArray(restJson._links.self) && restJson._links.self[0].targetHints.allow.join(',') === 'GET,POST,PUT,PATCH,DELETE', 'upload self link targetHints');
    assert(restJson._links.collection && restJson._links.about && restJson._links.author && restJson._links.replies && restJson._links.curies, 'upload links');
    const restDel = await rest('DELETE', `/wp/v2/media/${restJson.id}?force=true`, null);
    assert(restDel.status === 200 && restDel.text.includes('"deleted":true'), 'REST uploaded media delete');
    let up = await uploadForm('spec-bad.php', 'application/x-httpd-php', 'new Uint8Array(10)');
    assert(up.status === 500 && up.text.includes('rest_upload_sideload_error') && up.text.includes('Sorry, you are not allowed to upload this file type.'), 'disallowed upload 500 sideload error');
    up = await uploadForm('huge.png', 'image/png', 'new Uint8Array(2097153)');
    assert(up.status === 413 && up.text.includes('maximum upload size of 2 MB'), '2 MB upload limit enforced');

    // 9. Attachment details edit via admin screen (empty title shows clear error, then save)
    await navigate(`${base}/wp-admin/post.php?post=${mediaItem.id}&action=edit`);
    assert((await evaluate('document.body.textContent')).includes('Edit Media'), 'attachment edit screen');
    await evaluate(`
      document.querySelector('#post_title').value = '';
      document.querySelector('form[action="/wp-admin/post.php"] button[type=submit]').click();
      true;
    `);
    await sleep(300);
    await waitFor(`document.readyState === 'complete'`, 'empty title save');
    assert((await evaluate('document.body.textContent')).includes('Title is required.'), 'empty title error message');
    await evaluate(`
      document.querySelector('#post_title').value = 'Edited Pixel';
      document.querySelector('#attachment_alt').value = 'Alt text';
      document.querySelector('#post_excerpt').value = 'Caption text';
      document.querySelector('form[action="/wp-admin/post.php"] button[type=submit]').click();
      true;
    `);
    await sleep(300);
    await waitFor(`location.search.includes('updated=true') && document.readyState === 'complete'`, 'attachment save redirect');
    body = await evaluate('document.body.textContent');
    assert(body.includes('Media details updated.'), 'attachment details saved notice');
    assert(await evaluate(`document.querySelector('#post_title').value`) === 'Edited Pixel', 'attachment title saved');
    assert(await evaluate(`document.querySelector('#attachment_alt').value`) === 'Alt text', 'attachment alt saved');
    assert(await evaluate(`fetch(${JSON.stringify(new URL(mediaItem.source_url).pathname)}).then(r => r.status)`) === 200, 'uploaded file is served');

    // 10. Media Settings defaults and save
    await navigate(`${base}/wp-admin/options-media.php`);
    assert((await evaluate('document.title')).startsWith('Media Settings'), 'Media Settings title');
    body = await evaluate('document.body.textContent');
    assert(body.includes('Image sizes') && body.includes('Uploading Files') && body.includes('Save Changes'), 'Media Settings sections');
    assert(await evaluate(`document.querySelector('#thumbnail_size_w').value`) === '150', 'thumbnail default 150');
    assert(await evaluate(`document.querySelector('#medium_size_w').value`) === '300', 'medium default 300');
    assert(await evaluate(`document.querySelector('#large_size_w').value`) === '1024', 'large default 1024');
    assert(await evaluate(`document.querySelector('#thumbnail_crop').checked`) === true, 'thumbnail crop checked');
    assert(await evaluate(`document.querySelector('input[name="uploads_use_yearmonth_folders"]').checked`) === true, 'yearmonth checked');
    await evaluate(`
      document.querySelector('#thumbnail_size_w').value = '200';
      document.querySelector('#medium_size_w').value = '400';
      document.querySelector('form button[name="submit"]').click();
      true;
    `);
    await sleep(300);
    await waitFor(`location.search.includes('settings-updated=true') && document.readyState === 'complete'`, 'media settings saved');
    body = await evaluate('document.body.textContent');
    assert(body.includes('Settings saved.'), 'media settings saved notice');
    assert(await evaluate(`document.querySelector('#thumbnail_size_w').value`) === '200', 'thumbnail saved 200');

    // 11. Media Library still shows item after details edit; then delete through link
    await navigate(`${base}/wp-admin/upload.php?mode=list`);
    assert((await evaluate('document.body.textContent')).includes('Edited Pixel'), 'list shows edited title');
    const delHref = await evaluate(`document.querySelector('a[href*="action=delete"]').getAttribute('href')`);
    await navigate(`${base}${delHref}`);
    await waitFor(`location.search.includes('deleted=true') && document.readyState === 'complete'`, 'media delete redirect');
    assert((await evaluate('document.body.textContent')).includes('Media file deleted.'), 'media deleted notice');
    assert(!(await evaluate('document.body.textContent')).includes('Edited Pixel'), 'deleted item gone from library');

    if (errors.length > 0) {
      throw new Error(`JavaScript errors:\n${errors.join('\n')}`);
    }
    console.log('browser smoke phase 4: PASS (REST index/OPTIONS/auth/errors, posts/pages/terms/users/settings REST, media upload, disallowed and 2 MB rejection, grid/list views, media edit, media settings, delete; 0 JS errors)');
  } finally {
    try { ws?.close(); } catch {}
    browser.kill('SIGKILL');
    await sleep(200);
    try { rmSync(profile, { recursive: true, force: true }); } catch {}
  }
}

main().catch((err) => {
  console.error('browser smoke phase 4: FAIL:', err.message);
  process.exit(1);
});
