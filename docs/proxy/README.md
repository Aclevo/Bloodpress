# Running Bloodpress behind a reverse proxy

Bloodpress can sit behind Nginx or Apache. The proxy receives the public
request and forwards it to the Bloodpress app on a private port.

## What the rewrite does

Both example configs use the same WordPress-style rule:

- Nginx: `try_files $uri $uri/ /index.php?$args;`
- Apache: `RewriteCond %{REQUEST_FILENAME} !-f`, `RewriteCond %{REQUEST_FILENAME} !-d`,
  `RewriteRule ^ /index.php [L]`

If the browser asks for a real file, the proxy serves it. If not, the proxy
sends the request to `/index.php` and keeps the query string. This lets
pretty paths such as `/archives/1/`, `/sample-page/`, `/category/news/`,
`/feed/` and `/wp-json/wp/v2/posts` reach the app.

## The original URL header (no redirect loop)

After the rewrite, the app sees the path `/index.php`. By itself that is not
enough: the app would think every request is the front controller and render
the homepage, or redirect `/?p=1` to the pretty path and get rewritten back
to `/index.php?p=1` again in a loop.

The proxy must send the original request URL to the app in one of these
headers:

- `X-Forwarded-Uri: $request_uri` (Nginx)
- `RequestHeader set X-Forwarded-Uri "%{REQUEST_URI}s"` (Apache)

Bloodpress accepts `X-Forwarded-Uri` or `X-Original-URL` (either one, if it
starts with `/`). When the upstream path is `/index.php`, the app restores
the path from that header before routing. Put the header on the same proxied
location as `proxy_pass` / `ProxyPass`, as the example configs do.

Also send `Host` unchanged (`proxy_set_header Host $http_host;` in Nginx and
`ProxyPreserveHost On` in Apache). The app uses `Host` to build absolute
redirects and links, and `X-Forwarded-Proto` to detect HTTPS.

## Static files and uploads

Bloodpress serves `/wp-content/uploads/...` itself from the uploads folder
next to the database. Do not point the proxy's document root at the app
folder unless you also copy those files there. Proxy `/wp-content/uploads/`
to the app like any other path.

The app accepts request bodies up to 4 MB. The Nginx example sets
`client_max_body_size 4m;` so uploads reach the app.
