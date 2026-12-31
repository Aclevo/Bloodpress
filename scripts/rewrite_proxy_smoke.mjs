// Rewrite-proxy smoke test for Bloodpress pretty permalinks.
// Starts two small rewriting proxies in front of the app:
//   1. /archives/1/ -> /?p=1
//   2. /archives/1/ -> /index.php?p=1
// Both send X-Forwarded-Uri so the app knows the original pretty path.
// Fails if a request redirects, loops, or returns anything other than 200 content.

import http from 'node:http';

const appBase = process.argv[2] || 'http://127.0.0.1:8103';

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

function startProxy(mode) {
  const server = http.createServer(async (req, res) => {
    try {
      const original = req.url || '/';
      const path = original.split('?')[0];
      let upstream = '/';
      if (path === '/archives/1' || path === '/archives/1/') {
        upstream = mode === 0 ? '/?p=1' : '/index.php?p=1';
      } else {
        upstream = original;
      }
      const headers = { 'X-Forwarded-Uri': original };
      const r = await fetch(appBase + upstream, { headers, redirect: 'manual' });
      const body = await r.text();
      res.writeHead(r.status, { 'Content-Type': r.headers.get('content-type') || 'text/plain' });
      res.end(body);
    } catch (err) {
      res.writeHead(502, { 'Content-Type': 'text/plain' });
      res.end(String(err));
    }
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

async function get(url, opts = {}) {
  const r = await fetch(url, { redirect: 'manual', ...opts });
  const body = await r.text();
  return { status: r.status, location: r.headers.get('location') || '', body };
}

async function main() {
  const proxyHome = await startProxy(0);
  const proxyIndex = await startProxy(1);
  const homePort = proxyHome.address().port;
  const indexPort = proxyIndex.address().port;
  try {
    // Proxy mapping 1: pretty path -> /?p=1, must render post with no redirect loop.
    const viaHome = await get(`http://127.0.0.1:${homePort}/archives/1/`);
    assert(viaHome.status === 200, `proxy /?p=1 status ${viaHome.status} location=${viaHome.location}`);
    assert(viaHome.body.includes('Hello world!'), 'proxy /?p=1 did not render post content');

    // Proxy mapping 2: pretty path -> /index.php?p=1, must render post with no redirect loop.
    const viaIndex = await get(`http://127.0.0.1:${indexPort}/archives/1/`);
    assert(viaIndex.status === 200, `proxy /index.php?p=1 status ${viaIndex.status} location=${viaIndex.location}`);
    assert(viaIndex.body.includes('Hello world!'), 'proxy /index.php?p=1 did not render post content');

    // Direct app pretty paths and /index.php front route.
    const pretty = await get(`${appBase}/archives/1`);
    assert(pretty.status === 200 && pretty.body.includes('Hello world!'), 'direct pretty path');
    const prettySlash = await get(`${appBase}/archives/1/`);
    assert(prettySlash.status === 200 && prettySlash.body.includes('Hello world!'), 'direct pretty path with slash');
    const indexPlain = await get(`${appBase}/index.php?p=1`);
    assert(indexPlain.status === 200 && indexPlain.body.includes('Hello world!'), '/index.php?p=1 front route');

    // Plain ?p=1 still redirects once to the pretty path; following it returns 200.
    const redir = await get(`${appBase}/?p=1`);
    assert(redir.status === 301 && redir.location === '/archives/1', `canonical redirect ${redir.status} ${redir.location}`);
    const followed = await get(`${appBase}${redir.location}`);
    assert(followed.status === 200 && followed.body.includes('Hello world!'), 'canonical target');

    // REST still JSON; feed pretty path works.
    const rest = await get(`${appBase}/index.php?rest_route=/`);
    assert(rest.status === 200 && rest.body.includes('"namespaces"'), 'REST root');
    const feed = await get(`${appBase}/feed/`);
    assert(feed.status === 200 && feed.body.includes('<rss'), 'feed pretty path');

    console.log('rewrite proxy smoke: PASS (both proxy mappings render post 200 without redirect loops; direct pretty paths, /index.php?p=1, feed and REST work)');
  } finally {
    proxyHome.close();
    proxyIndex.close();
  }
}

main().catch((err) => {
  console.error('rewrite proxy smoke: FAIL:', err.message);
  process.exit(1);
});
