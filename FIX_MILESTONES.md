# Follow-Up Milestones — Installer Fixes and Parity Fixes

**Source:** Comparison of Bloodpress with the WordPress 7.2 lab (2026-12-31), `CLONE_SPEC.md`, and the evidence packet (`/tmp/bp_evidence/`).
**Scope:** Fix installer defects and behavioral divergences from WordPress. Brand-only differences are out of scope.
**Rules:**
- Keep the Bloodpress brand. Change behavior, status codes, headers, fields, state, and non-brand UI text.
- Do not invent UNKNOWN behavior. Capture WordPress behavior first when a milestone marks an item UNKNOWN.
- Add tests and browser smoke steps for every fix. Keep all existing M1–M9 checkpoints passing.
- Do not silently change `CLONE_SPEC.md`. Record newly captured evidence in the evidence packet and update the UNKNOWN list only when evidence exists.

---

## 1. Exclusions

### 1.1 Brand-only differences — do not change
- `WordPress` vs `Bloodpress` in titles, footers, notices, About/Updates headings, login/register title suffix, and front welcome text.
- `Install Bloodpress` vs `Install WordPress`; `Bloodpress eXtended RSS` vs `WordPress eXtended RSS`.
- WXR filename brand (`.Bloodpress.` vs `.WordPress.`) and generator string `Bloodpress/7.2`.
- Default comment author `A Bloodpress Commenter` and comment text brand.
- Widgets/Menus error page brand title.
- External service names and protocol names that are not the product brand, such as `wordpress_` cookie prefixes, `X-WP-*` headers, and `wordpress_size` protocol keys.

### 1.2 Environment-specific WordPress lab conditions — do not hard-code
- The lab cannot complete loopback requests, has no HTTPS, has no page cache, and has no mail transport.
- The lab has no Apache rewrite rules, so pretty paths return 404 there. Fix rewrite support as an opt-in mode in M20.
- The lab's `/wp-json/` path returns 404 because rewrites are unavailable. Keep it unless the project enables rewrite mode.
- The lab's `Authorization` header test fails due to Apache configuration. Report the real server state instead of copying that failure.

### 1.3 Still UNKNOWN until new evidence is captured
- Installer validation error strings and auto-generated password display.
- Registration submission response, validation, and created-user state.
- Privacy completion/download/erase flow and confirmation e-mail body/token.
- XML-RPC write method results (`wp.*`, `metaWeblog.*`, `mt.*`).
- Direct response for a malformed WXR month value such as `12`.
- WordPress UI actions for comment spam, trash, and inline reply.
- Untested REST routes and behaviors from the 135-route index.

---

## 2. Milestones at a Glance

| Milestone | Name | Main outcome | Checkpoint |
|---|---|---|---|
| M10 | Installer and registration | Installer matches captured flow; registration form and submit are not silent no-ops | `M10`: fresh install + registration tests pass |
| M11 | Login cookies, postpass, front and admin metadata | Cookie names/paths, postpass GET, author title, embed header, admin document titles match | `M11`: auth/front/admin metadata tests pass |
| M12 | REST protocol, headers, index, oEmbed error | REST headers, route index, OPTIONS docs, and oEmbed validation match evidence | `M12`: REST protocol tests pass |
| M13 | REST resource parity | Trash lifecycle, plugin IDs, and template/part slugs match evidence | `M13`: resource contract tests pass |
| M14 | Media upload parity | Upload headers and attachment JSON match evidence | `M14`: upload response tests pass |
| M15 | WXR export | Export headers and month validation match evidence | `M15`: export tests pass |
| M16 | Site Health | Live tests, badges, and directory sizes match evidence | `M16`: Site Health tests + JS smoke pass |
| M17 | Privacy | Request lists split by kind; headings, bulk actions, and action branches work | `M17`: privacy flow tests pass |
| M18 | Comment moderation | Flood counter ignores REST/admin comments; pending detail shows text | `M18`: moderation tests pass |
| M19 | XML-RPC | Standard argument order works; read methods, multicall, and writes match evidence | `M19`: XML-RPC tests pass |
| M20 | Pretty permalinks on a rewriting server | Pretty URLs and `/index.php?p=...` render content without redirect loops | `M20`: rewrite proxy tests pass |
| M21 | Regression gate | All fixes verified with HTTP tests, browser smoke, and differential comparison | `M21`: all checkpoints pass on a clean database |

Suggested order: M10 → M11 → M12 → M13 → M14–M19 → M20 → M21.

---

## 3. Milestone Details

### M10 — Installer and registration

**Files:** `main.blood` (`handle_install_get`, `handle_install_post`, dispatch), `views.blood` (`render_install_language`, `render_install_details`, `render_install_success`, `render_register`), `store.blood` (`install_site`, `seed_base_options`, `DEFAULT_SITEURL`).

**Installer work:**
1. Change the language-step label to `Select a default language`.
2. In installer step 2, make `blog_public` unchecked by default. Remove `checked` from the checkbox. Keep `value="0"`. An unchecked submit stores `blog_public=1`; a checked submit stores `0`.
3. Match the captured step-2 markup and copy:
   - Add the missing `Welcome` heading and intro paragraph before `Information needed`. Apply the Bloodpress brand substitution where the intro names the product.
   - Use the username input id `user_login`; keep the field name `user_name`.
   - Change the label `Confirm Password` to `Repeat Password`.
   - Add the captured help text: username rules, password storage warning, auto-generated password note, e-mail double-check note, and search-engine visibility note.
   - Add `autocomplete="new-password"` and `spellcheck="false"` to both password inputs; add the captured attributes on the e-mail field where applicable.
   - Keep the hidden `language` field, the `pw_weak` checkbox, and the form action `install.php?step=2`.
4. On the success page, never print the password the user typed. Show only the username and `Your chosen password.` for a chosen password. Capture the WordPress auto-generated password display before changing that case; if it cannot be captured, do not echo a password in HTML.
5. Save `siteurl` and `home` from the current request origin (`scheme://Host`) during install instead of the fixed `http://127.0.0.1:8080`. Pass the origin into `install_site`. Keep the reset/seed default configurable for existing tests. Verify generated links, redirects, REST `Location`, media URLs, and export links on a non-8080 port.
6. Do not change brand-only text (`Install Bloodpress`, installer title, `Bloodpress has been installed`, etc.).

**Registration work (R-032):**
1. Add the missing `Register For This Site` notice text.
2. Change the back link text from `← Back to <Site Title>` to `← Go to <Site Title>`.
3. Add missing field attributes from the captured form: `required="required"`, `autocomplete="username"` and `autocapitalize="off"` on `user_login`, `autocomplete="email"` on `user_email`, and the hidden `redirect_to` field. Keep existing names, action, submit label, and confirmation text.
4. Fix the silent POST no-op. Capture WordPress submission behavior from the lab first. Implement the captured result, validation, and user state. If capture is impossible, return a clear notice/validation response instead of an identical 200 form and record the item as UNKNOWN.
5. Keep the confirmation e-mail boundary stubbed per R-185.

**Checkpoint M10:**
- Fresh install on a non-8080 port completes; language label, step-2 copy/fields/help, unchecked visibility checkbox, and success page match evidence (brand-normalized).
- Posting an install form without `blog_public` stores `1`; posting with `blog_public=0` stores `0`.
- Success page does not contain the chosen password; it contains `Your chosen password.`; login with that password succeeds.
- Registration form has the notice, link text, and field attributes; registration POST does not return the same form with no feedback; tests cover capture-based behavior.
- Existing phase 2 installer and registration tests still pass.

---

### M11 — Login cookies, postpass, front and admin metadata

**Files:** `store.blood` (cookie constants/helpers), `main.blood` (login/logout, postpass dispatch, author archive/embed handlers), `views.blood` (auth/register forms, admin document titles).

**Work:**
1. **Login cookies (R-027).** Derive a stable cookie hash from the site URL. Set `wordpress_logged_in_<hash>` and `wordpress_<hash>` (paths `/wp-admin` and `/wp-content/plugins`) and `wordpress_test_cookie`. Add `wp-settings-time-<user_id>` on login. Keep HttpOnly and 2-day/14-day expiry rules. Update test helpers and smoke scripts to read cookie names from the login response or a shared helper instead of hard-coding `wordpress_logged_in_bloodpress`.
2. **Postpass GET (R-047).** `GET /wp-login.php?action=postpass` must return 200 instead of a 302 to `/`. Capture the expected page body from the lab if needed. Keep POST behavior: 302, test cookie, and postpass cookie; wrong password hidden and correct password reveals content.
3. **Author archive title (R-044).** Use the author display name in the document title (`<Display Name> – <Site Title>`), not `Author: <name> – <Site Title>`.
4. **Embed header (R-051).** Add `X-WP-Embed: true` to the embed response header set. Keep the existing content type and body.
5. **Admin document titles.** Match the captured titles:
   - New post document title: `Add Post ‹ <Site Title> — <Brand>`. Keep the visible heading from `CLONE_SPEC.md` / captured evidence (`Add New Post`) unless new evidence says otherwise.
   - Comments list: include the count when comments are listed (`Comments (N) ‹ ...`).
   - Site Editor: `Editor ‹ <Site Title> — <Brand>`, not the `Index ‹ Template ‹ ...` breadcrumb title.

**Checkpoint M11:**
- Login sets cookies with a site-URL-derived hash, correct paths, `wp-settings-time-1`, and both expiry modes; logout clears them.
- `GET /wp-login.php?action=postpass` returns 200; POST postpass checks pass.
- Author archive title is `<Display Name> – <Site Title>`.
- Embed response includes `X-WP-Embed: true`.
- New post, comments list, and Site Editor document titles match captured values, with brand names unchanged.

---

### M12 — REST protocol, headers, index, and oEmbed validation

**Files:** `rest.blood` (route index, response helpers, health/media handlers, oEmbed route), `main.blood` (dispatch).

**Work:**
1. **REST headers.** Send `X-WP-Nonce` on authenticated REST responses where WordPress sends it: Settings, media upload, and Site Health check responses at minimum. Verify against evidence headers and add missing `Allow` and standard REST headers where captured. Keep existing status codes and bodies unchanged.
2. **Route index (R-006, R-174).** The WordPress index has 135 routes; Bloodpress currently lists 49. Add the missing namespaces and route entries from `rest_index.json`, including:
   - `/oembed/1.0/embed`, `/oembed/1.0/proxy`, `/oembed/1.0/providers`
   - `/wp-block-editor/v1`, `/wp-abilities/v1`, `/batch/v1`
   - missing `/wp/v2` routes: search, view-config, pattern-directory/patterns, widgets/widget-types, menus, sidebars, global styles, font families, templates/template-parts autosaves/revisions/lookup, users/me, application-passwords, and other captured routes
   - OPTIONS documents for core resources with captured argument types, defaults, and enums.
   Implement handlers or correct auth/not-found guards for each route. Do not add a route entry that returns `rest_no_route` for its own documented method. For write behavior that is still UNKNOWN, return an explicit documented response and record it in the UNKNOWN list.
3. **oEmbed validation (R-181).** `GET /index.php?rest_route=/oembed/1.0/proxy` without a `url` parameter returns 400 with code `rest_missing_callback_param` and the captured message (`Missing parameter(s): url` or the exact captured form). Keep valid/other error behavior from evidence. It currently returns 200.
4. Re-test existing auth/error contracts: cookie + bad nonce 403 `rest_cookie_invalid_nonce`, anonymous private resource 401, invalid route 404 `rest_no_route`, invalid method 400/404 as captured. Application passwords over HTTP remain 501 when called with a valid nonce (the earlier probe omitted the nonce).

**Checkpoint M12:**
- Settings, media, and Site Health authenticated responses include `X-WP-Nonce`.
- REST root lists the required namespaces and captured route list; every tested route gives its documented 200/201/400/401/403/404, never HTML or 500.
- Core OPTIONS responses include captured `namespace`, `methods`, `endpoints`, `args`, and schema fields.
- `/oembed/1.0/proxy` without `url` returns 400 `rest_missing_callback_param`.
- Existing REST error-catalog tests still pass.

---

### M13 — REST resource parity

**Files:** `rest.blood` (posts/plugins/templates resources), `store.blood` (post status, plugin IDs, theme records), `main.blood` (posts/plugins handling), `views.blood` (plugin links, Site Editor lists), theme fixtures.

**Work:**
1. **Trash lifecycle.** POST/PUT `/wp/v2/posts/<id>` with `status=trash` returns 200 with `"status":"trash"` (currently 400). Restore works. Anonymous `GET /?p=<id>` for a trashed post returns 404 (currently 200); keep admin visibility rules and restore path.
2. **Plugin IDs.** Use `hello` for Hello Dolly in REST, admin links, editor mapping, and tests (`akismet/akismet` stays). Verify the admin plugin Activate link with a valid nonce returns 302 to `plugins.php?activate=true...` and marks the plugin active; REST then reports `hello` active. The earlier 403 probe used `plugin=hello` against a list that exposed `hello-dolly/hello` and may have missed the nonce. Test with the real page link and nonce. Deactivate restores inactive.
3. **Template and template-part slugs.** Match the captured lists:
   - Templates (11): `404`, `archive`, `archive-sidebar`, `index`, `index-sidebar`, `page`, `page-no-title`, `page-sidebar`, `search`, `single`, `single-sidebar`.
   - Template parts (8): `footer`, `footer-wide`, `header`, `header-collapsed`, `header-sticky`, `navigation-overlay`, `search-bar`, `sidebar`.
   Update theme fixtures, REST records, Site Editor lists, template resolution/rendering, and smoke tests. Keep counts 11 and 8. Resolve any template references that currently use the old slugs (`category`, `front-page`, `home`, `comments`, `footer-minimal`, `header-minimal`, `post-meta`, etc.) or map them to the captured slugs.

**Checkpoint M13:**
- Publish → trash → restore → delete works through REST; trashed content returns 404 to visitors.
- Plugin list contains `akismet/akismet` and `hello`; UI activation with a valid nonce succeeds and REST reflects active/inactive.
- REST `/wp/v2/templates` and `/wp/v2/template-parts` return the captured names and counts; Site Editor lists them and rendering still works.

---

### M14 — Media upload parity

**Files:** `rest.blood` (`rest_media`, attachment JSON), `media.blood` (`upload_file`), `main.blood` (admin upload, attachment handlers).

**Work:**
1. **Upload response headers.** Add `X-WP-Upload-Attachment-ID: <id>` on upload creation. Ensure `Location` uses the request/site origin (fixed by M10 for fresh installs). Keep 201, `Location` pointing to `/index.php?rest_route=/wp/v2/media/<id>`, and `Allow: GET, POST` as captured. Include the `X-WP-Nonce` header from M12.
2. **Attachment JSON.** Match the field set and values captured in `actions/media_upload.json`:
   - `slug` and `generated_slug` without the file extension (`spec-pixel`, not `spec-pixel.png`); `title.raw` and `title.rendered` equal the base name.
   - `link` and `permalink_template` equal `<origin>/?attachment_id=<id>`.
   - `description.raw` empty and `description.rendered` containing the captured attachment HTML structure; `caption`, `alt_text`, `media_type`, `mime_type`.
   - `media_details` with `width`, `height`, `file`, `filesize`, `sizes`, and `image_meta` fields.
   - `source_url`, `filename`, `filesize`, `missing_image_sizes`, `exif_orientation`, `image_output_format`, `image_save_progressive`, `image_quality`.
   - `post`, `edit_root`, `class_list`, `author`, `featured_media`, `comment_status`, `ping_status`, `template`, `meta`, and `_links` entries with `targetHints` as captured.
3. Keep anonymous upload 401, PHP upload 500 `rest_upload_sideload_error`, source file fetch byte-exact, and admin upload redirect behavior.

**Checkpoint M14:**
- Upload response includes `X-WP-Upload-Attachment-ID`, `X-WP-Nonce`, and origin-correct `Location`.
- Uploaded PNG JSON matches captured slug, link, description HTML, media details, and field set (brand-normalized).
- Media library, upload screen, edit screen, and byte fetch still pass; invalid type and anonymous cases still fail correctly.

---

### M15 — WXR export

**Files:** `main.blood` (`build_wxr`, `handle_export`), `views.blood` (Export screen).

**Work:**
1. Add the missing `Content-Description: File Transfer` header to export downloads. Keep `Content-Type: text/xml; charset=UTF-8` and `Content-Disposition: attachment; filename=<sanitized-site-name>.<Brand>.<YYYY-MM-DD>.xml`. Do not change the brand portion of the filename.
2. Validate the month filter. The UI offers only `YYYY-MM`. A malformed value such as `12` must not silently return an export with zero items. Capture the WordPress response for a malformed direct request; if it cannot be captured, return a validation notice/400 and record the UNKNOWN case.
3. Keep working export modes and filters: all, posts, pages, media, category/author/status/month filters, valid XML, and posts-only filtered export including the associated attachment (R-211). Keep the Export UI fields and notices.

**Checkpoint M15:**
- Download response includes `Content-Description: File Transfer`, correct content type, and brand-preserved filename pattern.
- Valid month and status/author/category filters return the expected items and attachments; malformed month does not return a silent empty export.
- Export screen and XML validity tests pass; existing phase 8 export tests are updated for the new header.

---

### M16 — Site Health

**Files:** `rest.blood` (Site Health test endpoints), `system.blood` (`site_health_check_lists`, directory sizes, self-request checks), `views.blood` (Site Health screen).

**Work:**
1. **Test response shape.** Each `/wp-site-health/v1/tests/<name>` response includes `label`, `status`, `badge` (`label` = `Security` or `Performance`, `color` = `blue`), `description`, `actions`, and `test` from the evidence. Replace generic `Good`/`Recommended` badges. Align labels, statuses, descriptions, and action links with evidence for:
   - `background-updates` (good, Security)
   - `authorization-header` (recommended when the header is missing, Security, Flush permalinks action; good when present with captured good wording)
   - `https-status` (recommended when HTTP, Security)
   - `dotorg-communication` (good when reachable, Security)
   - `page-cache` (Performance badge; reflects real cache headers)
   - `loopback-requests` (Performance badge; critical when the real self-request fails, good when it succeeds)
2. **Real checks.** Compute results from real server state: HTTPS from the site URL scheme, authorization header support from the request/server, loopback from a real self-request, page cache from real home response headers, background updates and dotorg communication from real state/probe. Do not hard-code the WordPress lab failure categories as normal behavior and do not hard-code success.
3. **Directory sizes.** Add top-level `raw`, per-entry `size`, `debug`, and `raw`, `fonts_size`, and `total_size` to `/wp-site-health/v1/directory-sizes`. Keep `wordpress_size`, `themes_size`, `plugins_size`, `uploads_size`, and `database_size`. For a missing fonts directory, return the captured size/debug text (`The directory does not exist.` and `directory not found`). Measure real folders and the database.
4. Keep the no-JavaScript fallback text (`The Site Health check requires JavaScript.`) and add/progress server-side counts so the page matches captured behavior. Add a browser smoke test with JavaScript enabled to verify counts, groups, badges, and no console errors.
5. Align `/wp-site-health/v1/checks` item labels/statuses with the captured wording; remove wording contradictions between REST tests and server-side lists.

**Checkpoint M16:**
- All six REST test responses match the captured shape, badges, labels, and status logic; missing authorization header returns recommended, not good; real loopback result drives status.
- Directory sizes include `raw`, `fonts_size`, `total_size`, and per-entry `debug`/`raw`, with real values.
- Anonymous `/checks` returns 401; authenticated endpoints return 200.
- Site Health page with JavaScript shows the expected groups/badges and no browser errors; no-JS fallback is unchanged.

---

### M17 — Privacy

**Files:** `main.blood` (`handle_privacy_request`, privacy dispatch), `store.blood` (`create_privacy_request`, `list_privacy_requests`), `views.blood` (privacy export/erase screens).

**Work:**
1. Filter request lists by kind. The export page shows only `export_personal_data` requests; the erase page shows only `remove_personal_data`. They currently show all requests on both pages.
2. Add the missing request-form headings: `Add Data Export Request` on the export page and the matching erase heading from WordPress (`Add Data Erasure Request`, capture if needed). Keep the form fields, hidden action/type, `send_confirmation_email` checkbox, nonce, and `Confirmation request initiated successfully.` notice.
3. Match the captured list controls:
   - Add the filter controls and status/next-step display.
   - Add bulk actions `Resend confirmation requests`, `Mark requests as completed`, and `Delete requests`, with nonces and correct selected-row handling.
   - Replace non-functional `#download`, `#complete`, and `#details` row links with real handlers or clear disabled controls.
   - Branch on the posted hidden `action`: a `complete`/`mark-completed` request must update the selected request, not create another pending request. `resend` stays stubbed per R-185 and shows a clear notice; `delete` removes selected request rows.
4. Capture WordPress completion/download/erase UI where possible. Confirmation e-mail bodies, tokens, download ZIP, and erase completion remain UNKNOWN per R-185; do not invent e-mail content or ZIP contents.
5. Add validation/nonce tests for creation, bulk actions, and invalid nonce.

**Checkpoint M17:**
- Export page lists only export requests; erase page lists only erase requests; after creating 2 export and 1 erase request, each page shows only its own rows.
- Heading and form fields match captured markup; notice appears on success.
- Bulk mark-completed updates status; delete removes rows; complete POST does not create a new request; invalid nonce is rejected.
- Row action links resolve to handlers/disabled states instead of `#`; UNKNOWN flows are documented.

---

### M18 — Comment moderation

**Files:** `main.blood` (comment submission rate limiter, REST/admin comment handlers), `store.blood` (comment queries), `views.blood` (comments list pending detail).

**Work:**
1. **Flood limiter (R-085).** Count only anonymous front-end comment submissions for the rate limit. Do not count REST-created, admin-created, or logged-in admin comments toward the anonymous flood window just because they share the localhost IP. Keep the 429 title/body and `You are posting comments too quickly. Slow down.` when the anonymous limit is hit.
2. **Pending comment detail.** The pending comment view link currently shows an awaiting note but not the comment text. Show the comment content, author name, e-mail, URL, post link, date, and normal moderation actions on the admin pending detail/row. Match the captured comments list fields.
3. Keep verified single and bulk moderation actions working: approve, unapprove, spam, unspam, trash, untrash, delete, quick edit, full edit, inline reply, bulk actions, nonce 403, menu moderation bubble.
4. WordPress UI actions for spam/trash/inline reply remain UNKNOWN; do not invent new behavior for them beyond the existing working implementation.

**Checkpoint M18:**
- Admin REST comments created from localhost, followed immediately by an anonymous front comment, returns 302 to `?p=<id>&unapproved=<id>&moderation-hash=...#comment-<id>`, not 429; a second immediate anonymous post returns 429 with the captured text.
- Pending comment admin view contains the comment text and author details.
- Existing comment moderation action tests still pass.

---

### M19 — XML-RPC

**Files:** `main.blood` (`handle_xmlrpc`, `xmlrpc_methods`, auth/parser helpers).

**Work:**
1. **Argument order and authentication.** Parse each method's credential parameters in its WordPress argument order instead of taking the first two `<string>` values. Standard-order calls must work for `wp.getPosts`, `metaWeblog.getRecentPosts`, `blogger.getUsersBlogs`, and every implemented `wp.*` write method. Keep bad-credential fault 403 with `Incorrect username or password.`.
2. **Read methods.** Fix `wp.getPost` (currently fault 405 despite being listed and `wp.getPosts` working). Check other listed read methods (`wp.getPage`, `wp.getPages`, `wp.getComments`, `mt.getRecentPostTitles`, etc.) against the captured method list and make supported reads work. Unsupported methods keep a clear documented fault.
3. **Multicall.** Implement `system.multicall` (currently fault 404 although listed): accept an array of method call structs and return an array of results/faults, using the same auth and errors as direct calls. Capture WordPress error shaping if needed.
4. **Write methods (R-182 UNKNOWN).** Capture WordPress behavior for `wp.newPost`, `wp.editPost`, `wp.deletePost`, `wp.newPage`, `wp.newComment`, `metaWeblog.newPost`, and `metaWeblog.newMediaObject` in the lab. Implement matching responses and state changes, then test content creation/edit/delete/reply/media. Until evidence is captured, keep the 405 fault for those calls, ensure failed calls never mutate content, and record the UNKNOWN boundary.
5. **Pingback.** Keep the fault behavior for a missing source unless new WordPress evidence shows a difference. Keep the 80-method list and `Content-Type: text/xml; charset=UTF-8`.

**Checkpoint M19:**
- `wp.getPosts`, `metaWeblog.getRecentPosts`, and `blogger.getUsersBlogs` return 200 arrays with standard WordPress argument order; `wp.getPost` returns the post.
- `system.multicall` returns results/faults instead of fault 404.
- Write methods match captured WordPress behavior when evidence is available; with no evidence they return a clear fault and change nothing.
- Bad credentials still fault 403; GET behavior and method list stay correct.

---

### M20 — Pretty permalinks on a rewriting server

**Files:** `main.blood` (dispatch, `/index.php` handling, canonical redirect, `/` front handler), `store.blood` (`post_permalink_path`), `views.blood` (Permalink Settings).

**Work:**
1. **Separate `/index.php` front routes from REST.** If `/index.php` has front query parameters (`p`, `page_id`, `cat`, `tag`, `s`, `author`, `feed`, `sitemap`, `robots`, `embed`), handle it as a front request. Use REST only for `rest_route` or REST paths. `/index.php?p=1` must render the post with 200, not REST index JSON and not auth 403.
2. **Opt-in rewrite mode.** Add a configuration switch (option, environment variable, or documented server setting) for rewrite support. Keep the default no-rewrite behavior from R-206: custom structure produces `/archives/<id>` links, `?p=<id>` returns 301, and direct pretty paths return 404 when rewrite support is off.
3. **Rewrite routing.** In rewrite mode, serve pretty paths for the configured structure (e.g. `/archives/<id>/`) as front routes and skip canonical self-redirects when the current request is an internal rewrite to `/?p=<id>` or `/index.php?p=<id>`. Read the original request target (or a documented proxy header such as `X-Forwarded-Uri`) so a rewritten request does not redirect to itself. Keep plain mode working.
4. **Proxy compatibility.** Verify both rewrite mappings: pretty path → `/?p=<id>` and pretty path → `/index.php?p=<id>`. Both must return 200 post content with no redirect loop. Plain `?p=<id>` still 301s to the pretty path in normal mode. Save/restore Permalink Settings notices and redirects still work; REST at `/index.php?rest_route=/` still returns JSON; `/wp-json/` remains 404 unless rewrite mode explicitly enables it (not required).
5. Add tests for saved custom structure, REST `link`, `?p=1` 301, direct pretty path 404 with rewrite mode off, pretty path 200 in rewrite mode, `/index.php?p=1` 200, and plain restore 200.

**Checkpoint M20:**
- Saving `/archives/%post_id%/` produces `?p=1` 301 to `/archives/1`, direct pretty path 404 when rewrite mode is off, and 200 post content in rewrite mode.
- On a rewriting server, both proxy mappings render post 200 with no redirect loop.
- `/index.php?p=1` renders the post; `/index.php?rest_route=/` still returns REST JSON; plain mode still works.

---

### M21 — Regression gate

**Work:**
1. Update affected existing tests and browser smoke scripts:
   - cookie helpers that hard-code `wordpress_logged_in_bloodpress` (derive from login response or shared helper)
   - plugin tests using `hello-dolly/hello` (use `hello`)
   - template/template-part tests using old slugs
   - installer tests for unchecked `blog_public`, success-page password behavior, and request-origin URL
   - export test for the new `Content-Description` header
   - Site Health badge/status expectations
2. Add focused HTTP and domain regression tests for every changed item in M10–M20.
3. Add browser smoke checks for: installer flow, registration form, media upload, export download header, Site Health with JavaScript enabled, privacy export/erase pages, comments pending detail, Site Editor template lists, and post-new document title.
4. Re-run a brand-normalized differential comparison against the WordPress lab. Ignore brand-only strings, environment-specific lab failures, and UNKNOWN items. Every remaining difference must be fixed or linked to an UNKNOWN entry with a reason.
5. Run the full release walkthrough on a clean database: install → login → publish → comment → media upload → export → privacy request → Site Health → XML-RPC calls → pretty permalink rewrite proxy.
6. Do not edit brand-only strings. Do not change `CLONE_SPEC.md` silently; add new evidence and update the UNKNOWN register with observed data.

**Checkpoint M21:**
- All existing M1–M9 tests and new parity tests pass on a clean database in one run.
- Browser smoke has no uncaught errors on changed screens.
- The differential comparison leaves no unexplained non-brand divergence.
- Test credentials, probe fixtures, and temporary data do not leak into the default seed.
