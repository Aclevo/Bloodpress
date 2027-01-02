<p align="center"><a href="https://github.com/Aclevo/Bloodpress"><img src="assets/blood-header.png" alt="Bloodpress - Blogging, rewritten in Blood." width="100%"></a></p>

# Bloodpress

Bloodpress is a clean-room blog engine written in Blood. It matches the behaviour of WordPress 7.2: pages, responses, headers, data, admin screens and flows. It is not WordPress, is not affiliated with WordPress, and shares no WordPress code.

## What works now

- **Posts and pages:** drafts, publishing, scheduled posts, revisions, compare and restore, previews, categories, tags, post formats and password protection.
- **Media:** uploads, library grid and list views, attachment edit and delete, and a 2 MB upload limit per file.
- **Themes and plugins:** theme switching, theme and plugin zip install, activation, and the theme and plugin file editors with backups.
- **Block editor:** 20 block types, autosave, revisions, Site Editor templates and styles.
- **Comments:** front comment forms, moderation, spam, trash and restore, inline replies and Discussion settings.
- **Admin screens:** dashboard, posts, pages, users, profile, settings, tools, privacy, Site Health, Updates, Import, Export, Site Icon, Application Passwords, Fonts and Connectors.
- **Permalinks:** pretty paths, `?p=` links, feeds, sitemaps and proxy rewriting.
- **REST API:** `/wp-json/` and `index.php?rest_route=`, versioned routes, batch, oEmbed, CORS, OPTIONS and application passwords.
- **XML-RPC:** read and write methods.
- **Privacy tools:** export and erase requests, confirmation mail and pages, ZIP export and erasure of core comment data.
- **Accounts:** installer, login, logout, registration, lost password, reset, profile, and roles for administrator, editor, author, contributor and subscriber.

## Download

Get the latest release from the [GitHub releases page](https://github.com/Aclevo/Bloodpress/releases).

Current release: **v0.1.4** — Linux x86_64:
[bloodpress-v0.1.4-linux-x86_64.tar.gz](https://github.com/Aclevo/Bloodpress/releases/download/v0.1.4/bloodpress-v0.1.4-linux-x86_64.tar.gz)

## How to run it

You need the Blood toolchain, version **0.0.30**, with `blood` on your `PATH`.

From the source tree:

```sh
blood build main.blood --release
```

This writes the binary `./main`. The release package names the same binary `bloodpress`; the commands below use `bloodpress`.

Create and seed a database, then start the server:

```sh
./bloodpress reset blog.db
./bloodpress seed blog.db
./bloodpress serve blog.db
```

`reset` creates the schema and seeds the default site. `seed` adds the default data to an existing empty database.

`serve` listens on port **8080** by default. Pass a port as the third argument to change it:

```sh
./bloodpress serve blog.db 8090
```

The seeded login is `admin`, password `admin123`, e-mail `admin@example.test`. Change it after the first login.

## Run the tests and smoke scripts

```sh
blood check
blood test --all-reaching
blood lint
```

`blood lint` exits 0 and prints advice-level warnings.

The smoke scripts start a fresh server on a local port, use separate databases under `/tmp`, and print `0 JS errors` when they pass. They need `node`, `chromium` and, for two scripts, `sqlite3`. Run all of them:

```sh
for f in scripts/smoke*.sh; do bash "$f"; done
```

The scripts are `scripts/smoke.sh`, `scripts/smoke_phase2.sh` to `scripts/smoke_phase9.sh`, `scripts/smoke_permalinks.sh`, `scripts/smoke_m22.sh` and `scripts/smoke_m30.sh`.

## Put it behind Nginx or Apache

Examples and notes are in [`docs/proxy/`](docs/proxy/):

- [`docs/proxy/nginx.conf.example`](docs/proxy/nginx.conf.example)
- [`docs/proxy/apache.conf.example`](docs/proxy/apache.conf.example)
- [`docs/proxy/README.md`](docs/proxy/README.md)

Both examples use a WordPress-style front-controller rewrite and send the original URL in `X-Forwarded-Uri` (or `X-Original-URL`) so pretty paths and `/wp-json/` work without a redirect loop. Keep the `Host` header unchanged. The proxy must allow request bodies up to 4 MB.

## Configuration

### Database and files

Bloodpress keeps all site data in one SQLite database file. The path is the first argument after `reset`, `seed`, or `serve`. If you omit it, the default is `bloodpress.db`. The file is created on first use.

The app keeps files next to the database path:

- `uploads/` for media, Site Icon files and privacy export ZIP files.
- `wp-content/themes/`, `wp-content/plugins/` and `wp-content/fonts/` for theme, plugin and font data.

The database uses a 5-second busy timeout. When you serve on a port other than 8080, Bloodpress updates a default site URL (`http://127.0.0.1:8080`) to the new port. Set the real site and home URL on the General Settings screen when you use a public address.

### Mail

Mail is off by default. Turn it on in the installer or in Settings > General, Mail section. Send test mail from the same screen.

The Mail section stores the SMTP host, port, encryption (none, STARTTLS or TLS), username, password and From address. The password is saved in the database and is never shown back in the form; leave the field blank to keep the saved password. The SMTP transport supports AUTH PLAIN and AUTH LOGIN, implicit TLS (SMTPS, usually port 465) and STARTTLS (usually port 587).

You can also select a transport with the database option or environment variable below. An environment variable overrides the option when it is not empty.

| Environment variable | Database option | Meaning |
| --- | --- | --- |
| `BLOODPRESS_MAIL_TRANSPORT` | `mail_transport` | `none` (default), `sink`, `sendmail` or `smtp` |
| `BLOODPRESS_MAIL_FROM` | `mail_from` | From address; defaults to `wordpress@<site host>` |
| `BLOODPRESS_MAIL_SINK` | `mail_sink_path` | File path for the `sink` transport |
| `BLOODPRESS_SENDMAIL_PATH` | `mail_sendmail_path` | Sendmail binary; default `/usr/sbin/sendmail` |
| `BLOODPRESS_SMTP_HOST` | `mail_smtp_host` | SMTP host for the `smtp` transport |
| `BLOODPRESS_SMTP_PORT` | `mail_smtp_port` | SMTP port; default `25` (none), `587` (STARTTLS) or `465` (TLS) |
| `BLOODPRESS_SMTP_ENCRYPTION` | `mail_smtp_encryption` | `none` (default), `starttls` or `tls` |
| `BLOODPRESS_SMTP_USERNAME` | `mail_smtp_username` | SMTP login name; leave blank for no login |
| `BLOODPRESS_SMTP_PASSWORD` | `mail_smtp_password` | SMTP password |

TLS uses the repository's unaudited pure-Blood TLS layer and the system trust roots. Certificate checking is basic. See [`docs/mail-setup.md`](docs/mail-setup.md) for details and where to harden it. The `sink` transport appends messages to a file and is useful for tests.

### Other settings

The seeded admin account and password must be changed after first login. Mail-dependent flows (password reset, registration, admin e-mail change, privacy requests and comment moderation notices) need a working mail transport.

## Project layout

- `main.blood` — CLI entry, HTTP routes, and front and admin request handlers.
- `views.blood` — HTML templates and CSS for the front site, admin and login pages.
- `store.blood` — SQLite schema, queries, options, seed and reset data, and content folders.
- `rest.blood` — REST helpers and shared serialization.
- `rest_m27.blood` — REST API handlers, batch, oEmbed, CORS, OPTIONS and stored data routes.
- `rest_data.blood` — REST route index generated from WordPress evidence.
- `rest_m27_patterns.blood` — block pattern data for REST and the editor.
- `mail.blood` — mail composition and the none, sink, sendmail and SMTP transports.
- `media.blood` — media upload checks, storage and file helpers.
- `system.blood` — Site Health checks, server facts and byte formatting.
- `package.blood` — package, dependency and capability definition.
- `*_tests.blood` — unit and browser-backed tests.
- `docs/` — proxy examples and notes on unknowns and captured WordPress 7.2 evidence.
- `evidence/m32/` — raw WordPress 7.2 captures for mail, privacy, XML-RPC, installer, export and comments.
- `scripts/` — smoke scripts and browser assertions.
- `screenshots/` — UI screenshots of the current build.

## Known limits

Some WordPress details were not captured in the reference evidence. Where that happened, Bloodpress makes the smallest reasonable choice and records it in `docs/`. Read those files before you rely on exact parity.

- `docs/m32-evidence.md`: the approved-comment notification mail was not captured and keeps the earlier guess. Privacy erasure covers core WordPress data only, not third-party plugins.
- `docs/m29-unknowns.md`: Site Icon details, application passwords over HTTPS, Fonts, Connectors and Import are partly guessed. Connectors do not call external services.
- `docs/m30-unknowns.md`: block editor labels and markup, revision compare and restore, preview text and tokens, scheduled publishing, comment admin notices and Site Editor text are guessed in places.
- `docs/m31-unknowns.md`: role and capability edges, timezone and daylight saving handling, some date format tokens, avatar rendering (inline SVG instead of Gravatar), comment moderation rules, static front page behaviour and feed details need live WordPress confirmation.
- `docs/rest-unknowns.md`: oEmbed external data, batch response details, CORS policy, OPTIONS schemas, external directory searches, global styles, abilities and some entity routes are partly guessed or use local data only.
- `docs/privacy-unknowns.md` is superseded by `docs/m32-evidence.md`.

- `docs/theme-render.md`: the active theme's `style.css` and static `header.php`/`footer.php` markup are loaded on the front. PHP theme templates, `functions.php` hooks, the WordPress template hierarchy and `theme.json` are not run.

Other limits: mail needs a configured transport. Scheduled publishing runs on the next HTTP request, not in a background worker. External directory and oEmbed calls do not fetch live remote data.

## Screenshots

| | |
|:--:|:--:|
| ![Dashboard](screenshots/dashboard.png) | ![Block editor](screenshots/post-editor.png) |
| ![Themes](screenshots/themes.png) | ![Site Health](screenshots/site-health.png) |

More screenshots are in [`screenshots/`](screenshots/).

## License

Bloodpress is free software under the GNU General Public License, version 2 or later (GPL-2.0-or-later). See [`LICENSE`](LICENSE) for the full license text and <https://www.gnu.org/licenses/gpl-2.0.html> for more information.

This software comes with no warranty.
