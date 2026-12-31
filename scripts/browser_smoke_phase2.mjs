// Browser smoke test for the Bloodpress phase 2 slice.
// Uses headless Chromium over the DevTools protocol (no Playwright install needed).
// Tests: installer (3 steps), login, General Settings + registration toggle,
// Add User, Users list, Profile save, logout nonce, subscriber redirect and 403.
// Fails on any uncaught JavaScript error or console error.

import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const base = process.argv[2] || 'http://127.0.0.1:8098';
const port = 9429 + Math.floor(Math.random() * 200);
const profile = mkdtempSync(join(tmpdir(), 'bp2-chrome-'));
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

async function submitAndWait(selector, label) {
  await evaluate(`document.querySelector(${JSON.stringify(selector)}).click(); true;`);
  await waitFor(`document.readyState === 'complete'`, label);
  await sleep(150);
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

    // 1. Installer language step
    await navigate(`${base}/wp-admin/install.php`);
    assert((await evaluate('document.title')) === 'Bloodpress › Installation', 'installer title');
    assert(await evaluate(`!!document.querySelector('form[action="?step=1"] select[name=language]')`), 'language form present');
    assert((await evaluate(`document.querySelectorAll('select[name=language] option').length`)) >= 140, '140+ locales');
    assert((await evaluate(`document.querySelector('label[for=language]').textContent`)) === 'Select a default language', 'language label');

    // 2. Installer details step
    await submitAndWait('form[action="?step=1"] button[type=submit]', 'language submit');
    assert((await evaluate('document.title')) === 'Bloodpress › Installation', 'installer step 2 title');
    assert(await evaluate(`!!document.querySelector('form[action="install.php?step=2"]')`), 'details form present');
    assert((await evaluate(`document.querySelector('h1').textContent`)) === 'Welcome', 'welcome heading');
    assert(await evaluate(`!!document.querySelector('input[name=blog_public][value="0"]')`), 'visibility checkbox present');
    assert((await evaluate(`document.querySelector('input[name=blog_public]').checked`)) === false, 'visibility unchecked by default');
    assert(await evaluate(`!!document.querySelector('#user_login[name=user_name]')`), 'username id');
    assert((await evaluate(`document.querySelector('label[for=admin_password2]').textContent`)) === 'Repeat Password', 'repeat password label');
    assert(await evaluate(`document.querySelector('#admin_password').getAttribute('autocomplete') === 'new-password' && document.querySelector('#admin_password').getAttribute('spellcheck') === 'false'`), 'password attributes');
    await evaluate(`
      document.querySelector('#weblog_title').value = 'Browser Site';
      document.querySelector('#user_login').value = 'browseradmin';
      document.querySelector('#admin_password').value = 'pass12345';
      document.querySelector('#admin_password2').value = 'pass12345';
      document.querySelector('#admin_email').value = 'browser@example.test';
      true;
    `);
    await submitAndWait('form[action="install.php?step=2"] button[type=submit]', 'details submit');

    // 3. Installer success
    await waitFor(`document.body.textContent.includes('Success!')`, 'install success');
    const successText = await evaluate('document.body.textContent');
    assert(successText.includes('Bloodpress has been installed. Thank you, and enjoy!'), 'success text');
    assert(successText.includes('browseradmin'), 'success username');
    assert(successText.includes('Your chosen password.'), 'success password text');
    assert(!successText.includes('pass12345'), 'success hides chosen password');
    assert(await evaluate(`!!document.querySelector('a[href="/wp-login.php"]')`), 'login link');

    // 4. Login as installed admin
    await navigate(`${base}/wp-login.php`);
    await evaluate(`
      document.querySelector('#user_login').value = 'browseradmin';
      document.querySelector('#user_pass').value = 'pass12345';
      document.querySelector('#wp-submit').click();
      true;
    `);
    await waitFor(`location.pathname === '/wp-admin/' && document.readyState === 'complete'`, 'admin login redirect');
    assert((await evaluate('document.title')) === 'Dashboard ‹ Browser Site — Bloodpress', 'dashboard title');
    let body = await evaluate('document.body.textContent');
    assert(body.includes('Settings') && body.includes('Users'), 'admin menu shows Users and Settings');

    // 5. General Settings: defaults, save, enable registration
    await navigate(`${base}/wp-admin/options-general.php`);
    assert((await evaluate('document.title')) === 'General Settings ‹ Browser Site — Bloodpress', 'settings title');
    assert((await evaluate(`document.querySelector('#blogname').value`)) === 'Browser Site', 'seeded title');
    await evaluate(`
      document.querySelector('#blogdescription').value = 'Browser Tagline';
      document.querySelector('input[name=users_can_register]').checked = true;
      document.querySelector('form button[name=submit]').click();
      true;
    `);
    await sleep(400);
    await waitFor(`location.search.includes('settings-updated=true') && document.readyState === 'complete'`, 'settings saved redirect');
    body = await evaluate('document.body.textContent');
    assert(body.includes('Settings saved.'), 'settings saved notice');
    assert((await evaluate(`document.querySelector('#blogdescription').value`)) === 'Browser Tagline', 'tagline persisted');

    await navigate(`${base}/wp-login.php?action=register`);
    assert((await evaluate('document.title')) === 'Registration Form ‹ Browser Site — Bloodpress', 'registration form title');
    body = await evaluate('document.body.textContent');
    assert(body.includes('Register For This Site'), 'registration notice');
    assert(body.includes('Registration confirmation will be emailed to you.'), 'registration text');
    assert(body.includes('← Go to Browser Site'), 'registration back link');
    assert(await evaluate(`document.querySelector('#user_login').getAttribute('autocomplete') === 'username' && document.querySelector('#user_login').getAttribute('autocapitalize') === 'off' && document.querySelector('#user_login').getAttribute('required') === 'required'`), 'username attributes');
    assert(await evaluate(`document.querySelector('#user_email').getAttribute('autocomplete') === 'email' && document.querySelector('#user_email').getAttribute('required') === 'required'`), 'email attributes');
    assert(await evaluate(`!!document.querySelector('#registerform input[name=redirect_to]')`), 'redirect_to field');
    await evaluate(`
      document.querySelector('#user_login').value = 'browser-reg';
      document.querySelector('#user_email').value = 'browser-reg@example.test';
      document.querySelector('#wp-submit').click();
      true;
    `);
    await waitFor(`location.search.includes('checkemail=registered') && document.readyState === 'complete'`, 'registration submit redirect');
    body = await evaluate('document.body.textContent');
    assert(body.includes('Registration complete. Please check your email, then visit the'), 'registration complete notice');

    // 6. Disable registration again
    await navigate(`${base}/wp-admin/options-general.php`);
    await evaluate(`
      document.querySelector('input[name=users_can_register]').checked = false;
      document.querySelector('form button[name=submit]').click();
      true;
    `);
    await sleep(400);
    await waitFor(`location.search.includes('settings-updated=true') && document.readyState === 'complete'`, 'settings saved redirect 2');
    await navigate(`${base}/wp-login.php?action=register`);
    await waitFor(`location.search.includes('registration=disabled')`, 'registration disabled redirect');
    assert((await evaluate('document.body.textContent')).includes('Error: User registration is currently not allowed.'), 'registration disabled error');

    // 7. Add subscriber via Add User form
    await navigate(`${base}/wp-admin/user-new.php`);
    assert((await evaluate('document.title')) === 'Add User ‹ Browser Site — Bloodpress', 'add user title');
    await evaluate(`
      document.querySelector('#user_login').value = 'browser-sub';
      document.querySelector('#email').value = 'browser-sub@example.test';
      document.querySelector('#first_name').value = 'Browser';
      document.querySelector('#pass1').value = 'subpass123';
      document.querySelector('#pass2').value = 'subpass123';
      document.querySelector('#role').value = 'subscriber';
      document.querySelector('#createuser').submit();
      true;
    `);
    await sleep(300);
    await waitFor(`location.pathname === '/wp-admin/users.php' && document.readyState === 'complete'`, 'users list after create');
    body = await evaluate('document.body.textContent');
    assert(body.includes('browser-sub'), 'users list shows new user');
    assert(body.includes('Subscriber'), 'users list shows role label');

    // 8. Profile edit saves
    await navigate(`${base}/wp-admin/profile.php`);
    assert((await evaluate('document.title')) === 'Profile ‹ Browser Site — Bloodpress', 'profile title');
    await evaluate(`
      document.querySelector('#first_name').value = 'Edited';
      document.querySelector('#display_name').value = 'Browser Admin';
      document.querySelector('#your-profile button[name=submit]').click();
      true;
    `);
    await sleep(300);
    await waitFor(`location.search.includes('updated=true') && document.readyState === 'complete'`, 'profile saved redirect');
    await navigate(`${base}/wp-admin/profile.php`);
    assert((await evaluate(`document.querySelector('#first_name').value`)) === 'Edited', 'profile first name persisted');
    assert((await evaluate(`document.querySelector('#display_name').value`)) === 'Browser Admin', 'profile display name persisted');

    // 9. Logout via admin bar nonce link
    const logoutHref = await evaluate(`document.querySelector('#adminbar a[href*="action=logout"]').getAttribute('href')`);
    assert(logoutHref.includes('_wpnonce='), 'logout link has nonce');
    await navigate(`${base}${logoutHref}`);
    await waitFor(`location.search.includes('loggedout=true')`, 'logout redirect');
    assert((await evaluate('document.body.textContent')).includes('You are now logged out.'), 'logged out notice');

    // 10. Subscriber login lands on profile and protected screens are 403
    await navigate(`${base}/wp-login.php`);
    await evaluate(`
      document.querySelector('#user_login').value = 'browser-sub';
      document.querySelector('#user_pass').value = 'subpass123';
      document.querySelector('#wp-submit').click();
      true;
    `);
    await waitFor(`location.pathname === '/wp-admin/profile.php' && document.readyState === 'complete'`, 'subscriber login redirect');
    assert((await evaluate('document.title')) === 'Profile ‹ Browser Site — Bloodpress', 'subscriber profile title');
    await navigate(`${base}/wp-admin/`);
    assert((await evaluate('document.title')) === 'Dashboard ‹ Browser Site — Bloodpress', 'subscriber dashboard allowed');
    await navigate(`${base}/wp-admin/options-general.php`);
    assert((await evaluate('document.body.textContent')).includes('Sorry, you are not allowed to access this page.'), 'subscriber settings 403');
    await navigate(`${base}/wp-admin/users.php`);
    assert((await evaluate('document.body.textContent')).includes('Sorry, you are not allowed to access this page.'), 'subscriber users 403');

    if (errors.length > 0) {
      throw new Error(`JavaScript errors:\n${errors.join('\n')}`);
    }
    console.log('browser smoke phase 2: PASS (installer 3 steps, login, settings, registration toggle, add user, users list, profile, logout nonce, subscriber redirect and 403s; 0 JS errors)');
  } finally {
    try { ws?.close(); } catch {}
    browser.kill('SIGKILL');
    await sleep(200);
    try { rmSync(profile, { recursive: true, force: true }); } catch {}
  }
}

main().catch((err) => {
  console.error('browser smoke phase 2: FAIL:', err.message);
  process.exit(1);
});
