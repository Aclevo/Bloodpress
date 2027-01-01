// Browser smoke test for the Bloodpress phase 8 slice (settings, tools, privacy, admin completion).

import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const base = process.argv[2] || 'http://127.0.0.1:8101';
const port = 9929 + Math.floor(Math.random() * 200);
const profile = mkdtempSync(join(tmpdir(), 'bp8-chrome-'));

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
      }
    });
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Log.enable');
    await send('DOM.enable');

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

    // Create a temporary post through REST for permalink, export and bulk action checks.
    const created = await evaluate(`
      fetch('/index.php?rest_route=/wp/v2/posts', {
        method: 'POST',
        headers: {'X-WP-Nonce': document.querySelector('meta[name="wp-api-nonce"]').content, 'Content-Type': 'application/json'},
        body: JSON.stringify({title: 'Phase Eight Smoke Post', content: 'Smoke post body', status: 'publish'})
      }).then(r => r.json());
    `);
    assert(created && created.id > 0, 'created smoke post');
    const postId = created.id;

    // 1. Dashboard, widgets, admin bar, menu map, Screen Options/Help.
    let body = await evaluate('document.body.textContent');
    assert((await evaluate('document.title')) === 'Dashboard ‹ Bloodpress Lab — Bloodpress', 'dashboard title');
    assert(body.includes('Howdy, admin') && body.includes('Edit Site') && !body.includes('Ctrl+K') && await evaluate('!!document.querySelector("#adminbar svg.avatar")'), 'admin bar essentials');
    for (const m of ['Dashboard', 'All Posts', 'Add Post', 'Categories', 'Tags', 'Library', 'Add Media File', 'All Pages', 'Add Page', 'Comments', 'Themes', 'Add Theme', 'Editor', 'Fonts', 'Installed Plugins', 'Add Plugin', 'All Users', 'Add User', 'Profile', 'Available Tools', 'Import', 'Export', 'Site Health', 'Export Personal Data', 'Erase Personal Data', 'Theme File Editor', 'Plugin File Editor', 'General', 'Connectors', 'Writing', 'Reading', 'Discussion', 'Media', 'Permalinks', 'Privacy', 'Collapse Menu']) {
      assert(body.includes(m), 'menu item ' + m);
    }
    assert(body.includes('Thank you for creating with Bloodpress.') && body.includes('Version 7.2'), 'admin footer');
    assert(await evaluate(`(() => { const b = document.querySelector('.site-health-count'); return !!b && getComputedStyle(b).display === 'none' && b.textContent === ''; })()`), 'site health badge hidden with no critical issues');
    for (const w of ['Author rich content with blocks and patterns', 'Customize your entire site with block themes', 'Switch up your site’s look & feel with Styles', 'Dismiss', 'Site Health Status', 'No critical issues', '1 recommended improvement', 'At a Glance', 'Activity', 'Recently Published', 'Recent Comments', 'Quick Draft', 'Bloodpress Events and News', 'The Bloodpress Events and News feeds require JavaScript. An error occurred. Please try again.']) {
      assert(body.includes(w), 'dashboard widget ' + w);
    }
    await evaluate(`document.querySelector('#welcome-dismiss').click(); true;`);
    assert(await evaluate(`getComputedStyle(document.getElementById('dashboard_welcome')).display === 'none'`), 'welcome dismiss hides panel');
    await evaluate(`document.querySelector('.screen-options summary').click(); true;`);
    assert(await evaluate(`document.querySelector('.screen-options').open`), 'screen options opens');
    await evaluate(`
      const box = document.querySelector('input[name="dashboard_right_now"]');
      box.checked = false;
      box.dispatchEvent(new Event('change', {bubbles: true}));
      true;
    `);
    assert(await evaluate(`getComputedStyle(document.getElementById('dashboard_right_now')).display === 'none'`), 'screen options hides widget');
    await evaluate(`document.querySelector('.help-tab summary').click(); true;`);
    assert(await evaluate(`document.querySelector('.help-tab').open && document.querySelector('.help-panel').textContent.includes('Dashboard')`), 'help tab opens');

    // 2. Writing Settings save and persistence.
    await navigate(`${base}/wp-admin/options-writing.php`);
    assert((await evaluate('document.title')) === 'Writing Settings ‹ Bloodpress Lab — Bloodpress', 'writing title');
    body = await evaluate('document.body.textContent');
    assert(body.includes('Writing Settings') && body.includes('Post via email') && body.includes('Update Services'), 'writing sections');
    await evaluate(`
      document.querySelector('select[name="default_post_format"]').value = 'quote';
      document.querySelector('input[name="mailserver_url"]').value = 'mail.smoke.test';
      HTMLFormElement.prototype.submit.call(document.querySelector('form[action="/wp-admin/options.php"]'));
      true;
    `);
    await waitFor(`location.search.includes('settings-updated=true') && document.readyState === 'complete'`, 'writing saved');
    body = await evaluate('document.body.textContent');
    assert(body.includes('Settings saved.'), 'writing saved notice');
    assert(await evaluate(`document.querySelector('input[name="mailserver_url"]').value === 'mail.smoke.test' && document.querySelector('select[name="default_post_format"]').value === 'quote'`), 'writing persisted');

    // 3. Permalink Settings custom edge and plain restore.
    await navigate(`${base}/wp-admin/options-permalink.php`);
    assert((await evaluate('document.title')) === 'Permalink Settings ‹ Bloodpress Lab — Bloodpress', 'permalinks title');
    body = await evaluate('document.body.textContent');
    assert(body.includes('Common Settings') && body.includes('Optional') && await evaluate(`!document.querySelector('input[name="wp_random_base"]') && !!document.querySelector('input[name="category_base"]') && !!document.querySelector('input[name="tag_base"]')`), 'permalink fields');
    assert(body.includes('wp_random_base'), 'permalink random base note');
    assert(await evaluate(`!!document.querySelector('input[name="selection"][value="/archives/%post_id%/"]') && !!document.querySelector('input[name="selection"][value="custom"]')`), 'permalink radios');
    await evaluate(`
      document.querySelector('input[name="selection"][value="custom"]').checked = true;
      document.querySelector('input[name="permalink_structure"]').value = '/archives/%post_id%';
      HTMLFormElement.prototype.submit.call(document.querySelector('form[action="/wp-admin/options-permalink.php"]'));
      true;
    `);
    await waitFor(`location.search.includes('settings-updated=true') && document.readyState === 'complete'`, 'permalink custom saved');
    assert((await evaluate('document.body.textContent')).includes('Permalink structure updated.'), 'permalink notice');
    let restPost = await evaluate(`fetch('/index.php?rest_route=/wp/v2/posts/${postId}', {credentials: 'omit'}).then(r => r.json())`);
    assert(restPost && typeof restPost.link === 'string' && restPost.link.endsWith('/archives/' + postId), 'REST custom link ' + JSON.stringify(restPost));
    let redirectResult = await evaluate(`fetch('/?p=${postId}').then(r => ({status: r.status, url: r.url}))`);
    assert(redirectResult.url.endsWith('/archives/' + postId), 'canonical redirect URL ' + redirectResult.url);
    assert(redirectResult.status === 200, 'pretty path works when rewrite follows structure');
    await navigate(`${base}/wp-admin/options-permalink.php`);
    await evaluate(`
      document.querySelector('input[name="selection"][value=""]').checked = true;
      HTMLFormElement.prototype.submit.call(document.querySelector('form[action="/wp-admin/options-permalink.php"]'));
      true;
    `);
    await waitFor(`location.search.includes('settings-updated=true') && document.readyState === 'complete'`, 'permalink plain saved');
    assert((await evaluate('document.body.textContent')).includes('Permalink structure updated.'), 'plain permalink notice');
    restPost = await evaluate(`fetch('/index.php?rest_route=/wp/v2/posts/${postId}', {credentials: 'omit'}).then(r => r.json())`);
    assert(restPost && typeof restPost.link === 'string' && restPost.link.endsWith('/?p=' + postId), 'REST plain link ' + JSON.stringify(restPost));

    // 4. Privacy Settings: select and create page.
    await navigate(`${base}/wp-admin/options-privacy.php`);
    assert((await evaluate('document.title')) === 'Privacy ‹ Bloodpress Lab — Bloodpress', 'privacy title');
    body = await evaluate('document.body.textContent');
    assert(body.includes('Privacy Settings') && body.includes('The Privacy Settings require JavaScript.'), 'privacy settings text');
    await evaluate(`
      const sel = document.querySelector('select[name="page_for_privacy_policy"]');
      sel.value = '2';
      HTMLFormElement.prototype.submit.call(sel.form);
      true;
    `);
    await waitFor(`location.search.includes('settings-updated=true') && document.readyState === 'complete'`, 'privacy page set');
    assert((await evaluate('document.body.textContent')).includes('Settings saved.'), 'privacy settings saved notice');
    await evaluate(`
      const f = document.querySelector('input[value="create-privacy-page"]').form;
      HTMLFormElement.prototype.submit.call(f);
      true;
    `);
    await waitFor(`location.search.includes('privacy-page-created=true') && document.readyState === 'complete'`, 'privacy page created');
    assert((await evaluate('document.body.textContent')).includes('Privacy Page created successfully.'), 'privacy page created notice');
    assert(await evaluate(`[...document.querySelectorAll('select[name="page_for_privacy_policy"] option')].some(o => o.selected && o.textContent.includes('Privacy Policy'))`), 'created privacy page selected');

    // 5. Connectors, Tools, Import.
    await navigate(`${base}/wp-admin/options-connectors.php`);
    assert((await evaluate('document.title')) === 'Connectors ‹ Bloodpress Lab — Bloodpress', 'connectors title');
    body = await evaluate('document.body.textContent');
    for (const p of ['Akismet Anti-spam', 'Anthropic', 'Google', 'OpenAI']) assert(body.includes(p), 'connector ' + p);
    assert(body.includes('Connect your site to external services.'), 'connectors screen content');
    assert(!body.includes('This screen requires JavaScript'), 'connectors must not show JavaScript fallback');
    await navigate(`${base}/wp-admin/tools.php`);
    assert((await evaluate('document.title')) === 'Tools ‹ Bloodpress Lab — Bloodpress', 'tools title');
    body = await evaluate('document.body.textContent');
    assert(body.includes('Categories and Tags Converter') && body.includes('If you want to convert your categories to tags (or vice versa), use the Categories and Tags Converter available from the Import screen.'), 'tools content');
    await navigate(`${base}/wp-admin/import.php`);
    assert((await evaluate('document.title')) === 'Import ‹ Bloodpress Lab — Bloodpress', 'import title');
    body = await evaluate('document.body.textContent');
    for (const imp of ['Blogger', 'Categories and Tags Converter', 'LiveJournal', 'Movable Type and TypePad', 'RSS', 'Tumblr', 'Bloodpress']) assert(body.includes(imp), 'importer ' + imp);
    assert(body.includes('Only the Bloodpress XML importer works.') && body.includes('Not available') && !body.includes('Install Now'), 'importer note');
    await navigate(`${base}/wp-admin/import.php?importer=bloodpress`);
    assert((await evaluate('document.title')) === 'Import ‹ Bloodpress Lab — Bloodpress', 'importer page title');
    body = await evaluate('document.body.textContent');
    assert(body.includes('Upload file and import') && (await evaluate('!!document.querySelector(\'input[name="import_file"]\')')), 'WXR upload form');
    await navigate(`${base}/wp-admin/plugin-install.php?tab=search&s=WordPress`);
    assert(!(await evaluate('document.body.textContent')).includes('Successfully installed'), 'plugin install page does not fake installation');

    // 6. Export form and WXR downloads.
    await navigate(`${base}/wp-admin/export.php`);
    assert((await evaluate('document.title')) === 'Export ‹ Bloodpress Lab — Bloodpress', 'export title');
    body = await evaluate('document.body.textContent');
    const nowDate = new Date();
    const curMonth = `${nowDate.getUTCFullYear()}-${String(nowDate.getUTCMonth() + 1).padStart(2, '0')}`;
    const nextDate = new Date(Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth() + 1, 1));
    const nextMonth = `${nextDate.getUTCFullYear()}-${String(nextDate.getUTCMonth() + 1).padStart(2, '0')}`;
    for (const f of ['All content', 'Posts', 'Pages', 'Media', 'Download Export File', curMonth, nextMonth, '— Select —']) assert(body.includes(f), 'export label ' + f);
    assert(await evaluate(`!!document.querySelector('input[name="content"][value="all"]:checked') && !!document.querySelector('input[name="download"][value="true"]') && !!document.querySelector('select[name="cat"]') && !!document.querySelector('select[name="post_author"]') && !!document.querySelector('select[name="post_start_date"]') && !!document.querySelector('select[name="post_end_date"]') && !!document.querySelector('select[name="post_status"]') && !!document.querySelector('select[name="page_author"]') && !!document.querySelector('select[name="page_start_date"]') && !!document.querySelector('select[name="page_end_date"]') && !!document.querySelector('select[name="page_status"]') && !!document.querySelector('select[name="attachment_start_date"]') && !!document.querySelector('select[name="attachment_end_date"]')`), 'export fields');
    const download = await evaluate(`
      fetch('/wp-admin/export.php?download=true&content=all').then(async r => {
        const text = await r.text();
        const doc = new DOMParser().parseFromString(text, 'application/xml');
        return {status: r.status, ct: r.headers.get('Content-Type'), cd: r.headers.get('Content-Disposition'), cdesc: r.headers.get('Content-Description'), bad: doc.querySelector('parsererror') !== null, text: text};
      });
    `);
    assert(download.status === 200, 'export status');
    assert(download.ct === 'text/xml; charset=UTF-8', 'export content type ' + download.ct);
    const today = new Date().toISOString().slice(0, 10);
    assert(download.cd === `attachment; filename=bloodpresslab.WordPress.${today}.xml`, 'export disposition ' + download.cd);
    assert(download.cdesc === 'File Transfer', 'export content description ' + download.cdesc);
    assert(!download.bad, 'export XML parses');
    for (const el of ['wxr_version', 'wp:base_site_url', 'wp:base_blog_url', 'wp:author', 'wp:category', 'wp:comment', 'Phase Eight Smoke Post', 'Hello world!', 'Sample Page', 'Privacy Policy']) {
      assert(download.text.includes(el), 'export XML has ' + el);
    }
    const pagesDl = await evaluate(`fetch('/wp-admin/export.php?download=true&content=pages').then(r => r.text())`);
    assert(pagesDl.includes('Sample Page') && !pagesDl.includes('Phase Eight Smoke Post'), 'pages export filters posts');
    const mediaDl = await evaluate(`fetch('/wp-admin/export.php?download=true&content=attachment').then(r => r.text())`);
    assert(mediaDl.includes('<rss version="2.0"') && mediaDl.includes('<wp:wxr_version>1.2</wp:wxr_version>'), 'media export valid XML');
    const badMonth = await evaluate(`fetch('/wp-admin/export.php?download=true&content=posts&post_start_date=12').then(async r => ({s: r.status, t: await r.text()}))`);
    assert(badMonth.s === 200 && badMonth.t.includes('<rss') && !badMonth.t.includes('Invalid date filter. Use the YYYY-MM format.'), 'malformed export month returns XML');

    // 7. Privacy export and erase request creation and pending row.
    await navigate(`${base}/wp-admin/export-personal-data.php`);
    assert((await evaluate('document.title')) === 'Export Personal Data ‹ Bloodpress Lab — Bloodpress', 'privacy export title');
    body = await evaluate('document.body.textContent');
    assert(body.includes('Export Personal Data') && body.includes('This tool helps site owners comply with local laws and regulations by exporting known data for a given user in a .zip file.'), 'privacy export intro');
    assert(await evaluate(`!!document.querySelector('form.wp-privacy-request-form input[name="action"][value="add_export_personal_data_request"]') && !!document.querySelector('form.wp-privacy-request-form input[name="type_of_action"][value="export_personal_data"]') && !!document.querySelector('input[name="send_confirmation_email"][value="1"]:checked')`), 'privacy export form fields');
    body = await evaluate('document.body.textContent');
    assert(body.includes('Add Data Export Request'), 'privacy export heading');
    assert(await evaluate(`!!document.querySelector('select[name="action"] option[value="resend"]') && !!document.querySelector('select[name="action"] option[value="complete"]') && !!document.querySelector('select[name="action"] option[value="delete"]')`), 'privacy export bulk actions');
    await evaluate(`
      document.querySelector('input[name="username_or_email_for_privacy_request"]').value = 'export-smoke@example.test';
      document.querySelector('form.wp-privacy-request-form button[name="submit"]').click();
      true;
    `);
    await waitFor(`document.body.textContent.includes('Confirmation request initiated successfully.')`, 'privacy export notice');
    body = await evaluate('document.body.textContent');
    assert(body.includes('export-smoke@example.test') && body.includes('Pending') && body.includes('Waiting for confirmation') && body.includes('Download personal data') && body.includes('Complete request') && body.includes('Show more details'), 'privacy export row');
    // Follow the confirmation link shown when mail is unavailable.
    const confirmHref = await evaluate(`document.querySelector('a.privacy-confirmation-link') ? document.querySelector('a.privacy-confirmation-link').getAttribute('href') : ''`);
    assert(confirmHref.includes('/wp-login.php?action=confirmaction&request_id='), 'privacy confirmation link shown');
    await navigate(confirmHref.startsWith('http') ? confirmHref : base + confirmHref);
    assert((await evaluate('document.body.textContent')).includes('Thanks for confirming your export request.'), 'privacy confirmation page');
    assert(await evaluate(`(() => { const n = document.querySelector('.notice-success'); return !!n && getComputedStyle(n).borderLeftColor === 'rgb(0, 163, 42)'; })()`), 'privacy confirmation success notice style');
    await navigate(`${base}/wp-admin/erase-personal-data.php`);
    assert((await evaluate('document.title')) === 'Erase Personal Data ‹ Bloodpress Lab — Bloodpress', 'privacy erase title');
    body = await evaluate('document.body.textContent');
    assert(body.includes('Add Data Erasure Request') && await evaluate(`!!document.querySelector('form.wp-privacy-request-form input[name="action"][value="add_remove_personal_data_request"]') && !!document.querySelector('form.wp-privacy-request-form input[name="type_of_action"][value="remove_personal_data"]')`), 'privacy erase form');
    assert(!body.includes('export-smoke@example.test'), 'erase list excludes export requests');
    await evaluate(`
      document.querySelector('input[name="username_or_email_for_privacy_request"]').value = 'erase-smoke@example.test';
      document.querySelector('form.wp-privacy-request-form button[name="submit"]').click();
      true;
    `);
    await waitFor(`document.body.textContent.includes('Confirmation request initiated successfully.')`, 'privacy erase notice');
    body = await evaluate('document.body.textContent');
    assert(body.includes('erase-smoke@example.test') && body.includes('Pending') && body.includes('Waiting for confirmation'), 'privacy erase row');
    assert(!body.includes('export-smoke@example.test'), 'erase list still excludes export requests');
    await navigate(`${base}/wp-admin/export-personal-data.php`);
    body = await evaluate('document.body.textContent');
    assert(body.includes('export-smoke@example.test') && !body.includes('erase-smoke@example.test'), 'export list excludes erase requests');
    // Bulk mark completed, then download the completed export request.
    await evaluate(`
      const row = [...document.querySelectorAll('tr')].find(tr => tr.textContent.includes('export-smoke@example.test'));
      row.querySelector('input[name="request_id[]"]').checked = true;
      const form = row.closest('form.privacy-requests-form');
      form.querySelector('select[name="action"]').value = 'complete';
      form.querySelector('button[name="bulk_action"]').click();
      true;
    `);
    await waitFor(`document.body.textContent.includes('1 request marked as complete.')`, 'privacy bulk complete');
    body = await evaluate('document.body.textContent');
    assert(body.includes('Completed'), 'privacy completed status');
    assert(await evaluate(`!!document.querySelector('tr.status-request-completed a[href*="action=download"]')`), 'privacy download link');
    const privDownload = await evaluate(`
      fetch(document.querySelector('tr.status-request-completed a[href*="action=download"]').getAttribute('href')).then(async r => { const b = new Uint8Array(await r.arrayBuffer()); return {status: r.status, cd: r.headers.get('Content-Disposition'), ct: r.headers.get('Content-Type'), b0: b[0], b1: b[1]}; })
    `);
    assert(privDownload.status === 200 && privDownload.cd.startsWith('attachment; filename=wp-personal-data-file-') && privDownload.cd.endsWith('.zip'), 'privacy download response ' + JSON.stringify(privDownload).slice(0, 200));
    assert(privDownload.ct === 'application/zip' && privDownload.b0 === 80 && privDownload.b1 === 75, 'privacy download is a zip');
    // Bulk delete removes the completed export row.
    await evaluate(`
      const row = [...document.querySelectorAll('tr')].find(tr => tr.textContent.includes('export-smoke@example.test'));
      row.querySelector('input[name="request_id[]"]').checked = true;
      const form = row.closest('form.privacy-requests-form');
      form.querySelector('select[name="action"]').value = 'delete';
      form.querySelector('button[name="bulk_action"]').click();
      true;
    `);
    await waitFor(`document.body.textContent.includes('Selected requests deleted.')`, 'privacy bulk delete');
    body = await evaluate('document.body.textContent');
    assert(!body.includes('export-smoke@example.test'), 'privacy deleted row gone');

    // 8. Posts list filters, quick edit fields, bulk trash and restore.
    await navigate(`${base}/wp-admin/edit.php`);
    assert((await evaluate('document.title')) === 'Posts ‹ Bloodpress Lab — Bloodpress', 'posts title');
    body = await evaluate('document.body.textContent');
    assert(body.includes('Bulk actions') && body.includes('Move to Trash'), 'bulk actions visible');
    assert(await evaluate(`!!document.querySelector('select[name="cat"]') && !!document.querySelector('select[name="m"]') && !!document.querySelector('select[name="author"]') && !!document.querySelector('input[name="s"]') && !!document.querySelector('select[name="action"]') && !!document.querySelector('select[name="action2"]')`), 'posts filters and bulk selects');
    assert(await evaluate(`!!document.querySelector('.quick-edit-row input[name="post_title"]') && !!document.querySelector('.quick-edit-row input[name="post_name"]') && !!document.querySelector('.quick-edit-row input[name="mm"]') && !!document.querySelector('.quick-edit-row input[name="jj"]') && !!document.querySelector('.quick-edit-row input[name="aa"]') && !!document.querySelector('.quick-edit-row input[name="hh"]') && !!document.querySelector('.quick-edit-row input[name="mn"]') && !!document.querySelector('.quick-edit-row select[name="post_author"]') && !!document.querySelector('.quick-edit-row input[name="post_password"]')`), 'quick edit fields');
    await evaluate(`document.querySelectorAll('.quick-edit-row details').forEach(d => { d.open = true; }); true;`);
    assert(await evaluate(`(() => { const f = document.querySelector('.quick-edit-row .quick-edit-form'); const save = [...f.querySelectorAll('.quick-edit-actions button')].find(b => b.textContent.trim() === 'Save'); const cancel = [...f.querySelectorAll('.quick-edit-actions button')].find(b => b.textContent.trim() === 'Cancel'); if (!save || !cancel) return false; const fr = f.getBoundingClientRect(); const sr = save.getBoundingClientRect(); const cr = cancel.getBoundingClientRect(); return Math.abs(cr.right - fr.right) < 4 && Math.abs(cr.top - sr.top) < 2 && sr.left > fr.left + fr.width / 2; })()`), 'quick edit Save and Cancel aligned bottom right');
    assert(await evaluate(`(() => { const i = document.querySelector('.quick-edit-col input[name="post_title"]'); const l = i.closest('label'); const lr = l.getBoundingClientRect(); const ir = i.getBoundingClientRect(); return ir.top >= lr.top && ir.left >= lr.left - 1 && ir.width > 100 && ir.width <= lr.width + 1; })()`), 'quick edit label above its field');
    await evaluate(`document.querySelector('.quick-edit-cancel').click(); true;`);
    assert(await evaluate(`!document.querySelector('.quick-edit-row details').open`), 'quick edit Cancel closes the row');
    await evaluate(`
      const f = document.querySelector('form.list-filters');
      f.querySelector('input[name="s"]').value = 'Phase Eight Smoke';
      f.querySelector('button[name="filter"]').click();
      true;
    `);
    await waitFor(`location.search.includes('s=Phase+Eight+Smoke') && document.readyState === 'complete'`, 'posts search filter');
    body = await evaluate('document.body.textContent');
    assert(body.includes('Phase Eight Smoke Post') && !body.includes('Hello world!'), 'search filter result');
    await evaluate(`
      const row = [...document.querySelectorAll('tr')].find(tr => tr.textContent.includes('Phase Eight Smoke Post'));
      row.querySelector('input[name="post[]"]').checked = true;
      const form = row.closest('form.posts-filter');
      form.querySelector('select[name="action"]').value = 'trash';
      form.querySelector('button[type="submit"]').click();
      true;
    `);
    await waitFor(`location.search.includes('bulk=done') && document.readyState === 'complete'`, 'bulk trash done');
    await navigate(`${base}/wp-admin/edit.php?post_status=trash`);
    body = await evaluate('document.body.textContent');
    assert(body.includes('Phase Eight Smoke Post'), 'bulk trashed post in trash list');
    await evaluate(`
      const row = [...document.querySelectorAll('tr')].find(tr => tr.textContent.includes('Phase Eight Smoke Post'));
      [...row.querySelectorAll('a')].find(a => a.textContent.trim() === 'Restore').click();
      true;
    `);
    await waitFor(`location.pathname === '/wp-admin/post.php' && document.readyState === 'complete'`, 'restore redirect');
    assert((await evaluate('document.title')).startsWith('Edit Post'), 'restore opens editor');

    // 9. Front admin bar and Edit Post on singular.
    await navigate(`${base}/`);
    body = await evaluate('document.body.textContent');
    assert(await evaluate(`[...document.querySelectorAll('a')].filter(a => a.textContent.trim() === 'Sample Page').length === 1`), 'front navigation shows Sample Page once');
    assert(await evaluate(`!!document.querySelector('.admin-bar')`), 'front admin bar exists');
    assert(body.includes('Edit Site') && body.includes('+ New') && body.includes('Comments') && body.includes('Howdy, admin'), 'front admin bar items');
    await navigate(`${base}/?p=1`);
    body = await evaluate('document.body.textContent');
    assert(body.includes('Edit Post') && await evaluate(`!!document.querySelector('.admin-bar')`), 'front single Edit Post');

    if (errors.length > 0) {
      throw new Error(`JavaScript errors:\n${errors.join('\n')}`);
    }
    console.log('browser smoke phase 8: PASS (dashboard widgets/screen options/help/menu, Writing/Permalink/Privacy screens, Connectors/Tools/Import, WXR export download XML, privacy export/erase rows, posts filters/quick edit/bulk restore, front admin bar; 0 JS errors)');
  } finally {
    try { ws?.close(); } catch {}
    browser.kill('SIGKILL');
    try { rmSync(profile, { recursive: true, force: true }); } catch {}
  }
}

main().catch((err) => {
  console.error('browser smoke phase 8: FAIL:', err.message);
  process.exit(1);
});
