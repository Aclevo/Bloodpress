# Gap Milestones — Remaining Bloodpress Gaps After M21

**Source:** Read-only gap report of local `main` at `445c8de`, compared with the saved WordPress 7.2 evidence and `CLONE_SPEC.md`.
**Scope:** Turn the remaining gaps into buildable milestones. Continue the milestone numbering after M21.
**Rules:**
- Do not invent WordPress behavior. If an item is marked UNKNOWN, capture the WordPress behavior first and record the evidence before implementing.
- Keep the Bloodpress brand. Brand-only changes stay out of scope.
- Add focused HTTP tests, domain tests, and browser smoke checks for each completed milestone. Keep existing tests and smoke scripts passing.
- Leave `FIX_MILESTONES.md`, `GAP_MILESTONES.md`, and `screenshots/` untracked until the work is committed.
- Several milestones are independent and can run in parallel in separate worktrees off `main`. Watch shared files such as `main.blood`, `views.blood`, and `rest.blood`; merge carefully and avoid editing the same files in parallel when possible.

---

## Milestones at a Glance

| Milestone | Title | Main outcome |
|---|---|---|
| M22 | Admin broken forms and list UI fixes | Quick Edit, Quick Draft, Recent Comments, Events and News, list columns, bubbles, and Screen Options work or clearly do not lose data |
| M23 | Mail transport, notifications, lost password, and registration | Mail can be configured and sent; lost password, admin e-mail confirmation, notifications, and registration mail work |
| M24 | Privacy completion | Privacy request mail, resend, completion, download ZIP, and erase behavior match WordPress or documented UNKNOWN limits |
| M25 | Permalink controls, base URLs, and `/wp-json/` routing | Rewrite mode has an admin control; base options affect URLs; `/wp-json/` routes when enabled |
| M26 | Theme/plugin editors, install, and updates | File editor saves, zip install works or has a clear captured response, and update reinstall does real work |
| M27 | REST batch, empty routes, fixtures, oEmbed, CORS, and OPTIONS | Batch requests, indexed routes, fixtures, oEmbed, CORS, and OPTIONS docs are complete or explicitly guarded |
| M28 | Site Health real probes and admin-ajax | Site Health uses real server/network checks and admin-ajax dispatches actions correctly |
| M29 | Site Icon, Application Passwords, Fonts, Connectors, and Import | Missing admin screens are implemented; Import runs a real importer or a captured response |
| M30 | Block editor depth, revisions, and comment admin actions | Editor blocks, previews, scheduling, revisions, Site Editor editing, and comment admin actions match captured WordPress behavior |
| M31 | Permissions and settings side effects | Editor/Author/Contributor permissions and settings side effects are verified against WordPress evidence |
| M32 | Uncaptured WordPress behavior and evidence capture | Fresh WordPress lab evidence is captured for all pure-UNKNOWN items before implementation |

---

## Milestone Details

### M22 — Admin broken forms and list UI fixes

**What is missing and done:** Several working admin screens post to handlers that ignore the body or reject the request. Quick Edit on the Posts list saves to `/wp-admin/post.php` without `_wpnonce` and returns 403, and it does not read the mm/jj/aa/hh/mn date boxes. Dashboard Quick Draft posts to `/wp-admin/post-new.php`, but the handler ignores the body and the draft is lost. Dashboard Recent Comments reply posts to `/wp-admin/edit-comments.php` without a nonce and returns 403. Dashboard Events and News has a location form that posts to `/wp-admin/index.php` with no handler. The Posts list Tags column is always empty and the Comments column is always 0, comment count bubbles are simplified, and Screen Options are not persisted. "Done" means each form uses the right handler, nonce, and fields; saved data appears in the list; columns and bubbles show real values; and Screen Options survive navigation or have a clearly captured behavior.

**Likely files/areas:** `main.blood` (admin dispatch and handlers for `post.php`, `post-new.php`, `edit-comments.php`, `index.php`, list tables), `views.blood` (Posts list columns, Quick Edit row, dashboard widgets, comment bubbles, Screen Options markup), `store.blood` (draft creation, quick-edit save, comment counts, tag queries), `scripts/browser_smoke_phase*.mjs`.

**Checks:**
- HTTP/browser check: Quick Edit save with valid nonce returns success and updates title, slug, date, status, categories, and tags.
- HTTP/browser check: Quick Draft submit creates a draft and shows it after reload.
- HTTP/browser check: Recent Comments reply with a valid nonce creates a comment; missing or bad nonce returns 403.
- HTTP/browser check: Events and News location change persists or follows captured WordPress behavior.
- Browser check: Posts list Tags and Comments columns show real values; count bubbles update after moderation.
- Browser check: Screen Options show/hide columns and persist across reload if captured.
- Existing phase 1–9 smoke scripts still pass with 0 JS errors.

**UNKNOWN:** WordPress UI actions for comment spam, trash, and inline reply, and Screen Options persistence details need fresh evidence.

---

### M23 — Mail transport, notifications, lost password, and registration

**What is missing and done:** `send_mail_stub` always returns false and is never called, so no mail leaves the site. Lost password always fails, saving a new admin e-mail has no confirmation step, and Discussion/comment notification checkboxes do nothing. WordPress lab mail also failed, so outward mail behavior is only partly known. "Done" means there is a real configurable mail transport with a testable test mode, lost password sends a usable reset link when mail works, admin e-mail changes use the captured confirmation flow, notification checkboxes control mail, and registration submission creates the user with the captured mail/response behavior.

**Likely files/areas:** `mail.blood` or new mail module, `store.blood` (options, users, password reset tokens, notifications), `main.blood` (lost password, profile e-mail change, comment/registration handlers), `views.blood` (settings and notices), `CLONE_SPEC.md` evidence notes.

**Checks:**
- Unit/integration test: a configured local mail sink captures messages; unconfigured mail returns the captured failure result without crashing.
- HTTP test: lost password request with a valid user queues a reset message and the reset link changes the password; invalid user follows captured response.
- HTTP test: admin e-mail change sends confirmation and does not switch until confirmed, matching captured flow.
- HTTP test: comment notification and new-user notification checkboxes enable/disable messages.
- HTTP/browser check: registration submit validation and created-user state match captured behavior.
- Browser smoke: login/profile/lost-password screens show no JS errors.

**UNKNOWN:** WordPress lab mail delivery failed, so outward mail bodies, headers, failure notices, registration validation strings, and confirmation token details need fresh WordPress evidence. Capture with a working mail sink if possible.

---

### M24 — Privacy completion

**What is missing and done:** Creating a privacy request sends no mail, Resend says mail is unavailable, Complete marks the request complete immediately, download returns JSON instead of a WordPress ZIP, and Erase anonymizes comments only. The specification marks several of these flows UNKNOWN. "Done" means privacy request creation and resend use the mail transport, completion follows captured WordPress state and confirmation steps, download produces the captured ZIP export or documented response, and erase follows captured WordPress erasure behavior, without invented content.

**Likely files/areas:** `main.blood` (privacy request, resend, complete, download, erase handlers), `store.blood` (privacy requests, user/comment data export and erase), `views.blood` (privacy screens and notices), `scripts/browser_smoke_phase8.mjs`.

**Checks:**
- HTTP test: creating export/erase request queues confirmation mail through M23 transport.
- HTTP test: Resend queues mail again or returns captured notice; invalid nonce is rejected.
- HTTP test: Mark Complete updates the selected request and does not add another request.
- HTTP test: download response headers, filename, and ZIP structure match captured evidence.
- HTTP test: erase removes/anonymizes the captured fields across comments, users, and order/meta data as WordPress does.
- Browser smoke: privacy pages remain error-free.

**UNKNOWN:** Confirmation e-mail body/token, download ZIP contents and filenames, completion flow, and full erasure scope need fresh WordPress lab evidence. Do not invent them.

---

### M25 — Permalink controls, base URLs, and `/wp-json/` routing

**What is missing and done:** Pretty permalinks are controlled only by the database option `rewrite_support`, with no admin control and default off, and `/wp-json/` is never routed. `category_base`, `tag_base`, and `wp_random_base` are saved but never used in URLs, and `wp_random_base` has no clear meaning. "Done" means Permalink Settings exposes an admin control for rewrite mode with the captured/default behavior, base options change generated category and tag URLs where WordPress uses them, `wp_random_base` is removed or given the captured meaning, `/wp-json/` routes REST when rewrite mode is enabled, and canonical redirects for archives follow captured behavior.

**Likely files/areas:** `main.blood` (front dispatch, `/wp-json/` and rewrite handling, canonical redirects, Permalink Settings save), `store.blood` (rewrite options, term links, permalink builders), `views.blood` (Permalink Settings controls), `scripts/smoke_permalinks.sh`.

**Checks:**
- HTTP test: toggling rewrite mode in admin changes routing with the expected notice and persisted option.
- HTTP test: `category_base` and `tag_base` appear in category/tag links and archive URLs; term pages resolve correctly.
- HTTP test: with rewrite mode on, `/wp-json/` returns REST JSON and `/wp-json/wp/v2/posts` works; with mode off it keeps captured 404 behavior.
- HTTP test: `?p=1` canonical redirect, pretty paths, `/index.php?p=1`, plain mode, and both proxy mappings still pass.
- HTTP test: archive canonical redirects return expected status and `Location`.
- `scripts/smoke_permalinks.sh` passes.

**UNKNOWN:** Exact WordPress `wp_random_base` meaning and canonical redirect behavior for every archive type need evidence. `/wp-json/` behavior on a rewriting server is partly UNKNOWN from the lab.

---

### M26 — Theme/plugin editors, install, and updates

**What is missing and done:** Theme File Editor and Plugin File Editor saves return 403 with `File saving is disabled in this phase.`. Theme and plugin zip upload install returns `not available in this phase`, and Add Theme/Add Plugin have no install action. Updates re-install shows a notice only. "Done" means file editors validate nonces and save editable theme/plugin files with the captured guards, zip install extracts and activates/installs a valid theme or plugin with captured errors for bad archives, and Updates re-install performs the captured reinstall action or returns the captured result.

**Likely files/areas:** `main.blood` (theme-editor.php, plugin-editor.php, theme-install.php, plugin-install.php, update.php handlers and zip extraction), `store.blood` (theme/plugin records, file writes, update state), `views.blood` (editors, install screens, update rows), `scripts/browser_smoke_phase7.sh`/`.mjs`.

**Checks:**
- HTTP/browser test: Theme and Plugin File Editor load a file, reject bad nonce, save valid changes, and reject disallowed files.
- HTTP test: valid theme zip upload installs and can be activated; valid plugin zip upload installs; invalid zip and oversized file return captured errors.
- Browser test: Add Theme and Add Plugin install forms submit and show success or error notices.
- HTTP test: Updates re-install performs the captured update request and records the result.
- Existing phase 7 smoke passes with 0 JS errors.

**UNKNOWN:** Theme/plugin install/update/delete/preview responses and exact editor file restrictions need fresh WordPress lab evidence.

---

### M27 — REST batch, empty routes, fixtures, oEmbed, CORS, and OPTIONS

**What is missing and done:** REST `/batch/v1` returns `{"responses":[]}` for any POST. Many of the 135 indexed routes are empty stubs, including widgets, sidebars, icons, icon-collections, font-collections, menu-locations, wp_pattern_category, entity-actions, entity-fields, block-types, pattern-directory, block-directory, blocks, navigation, menu-items, wp-block-editor url-details, `/export`, and `/navigation-fallback`; abilities `run` returns 501. Fixtures are fixed: menus always one "Primary", font families always two, patterns are 120 generated entries, global styles save only 4 fields, and theme/plugin/user/settings payloads expose subsets. oEmbed embed/proxy are stubs, and `/oembed/1.0/providers` is not registered (the lab also returned 404, so it may match). CORS is hard-coded to wildcard, and OPTIONS documents lack args for routes without evidence. "Done" means batch honors subrequests, every indexed route has a real handler or a documented guard that never returns an empty stub by mistake, fixtures derive from stored data, captured payload fields are present, oEmbed matches captured responses, CORS reflects the captured origin rules, and OPTIONS includes captured args.

**Likely files/areas:** `rest.blood` (route dispatch, batch, oEmbed, CORS, OPTIONS builders, resource handlers), `store.blood` (menus, fonts, patterns, global styles, themes, plugins, users, settings), `views.blood` (REST-driven admin screens), `phase4_tests.blood`/`phase9_tests.blood`.

**Checks:**
- HTTP test: `/batch/v1` POST runs multiple valid and failing subrequests and returns matching per-request status and body.
- HTTP test: each indexed route returns its documented status/body or explicit auth/not-found guard; abilities `run` returns the captured result, not 501 unless evidence says so.
- HTTP test: creating a second menu or changing fonts/patterns/global styles is reflected in REST, editor, and front output.
- HTTP test: global styles save accepts all captured fields and round-trips.
- HTTP test: theme/plugin/user/settings payloads include captured fields.
- HTTP test: oEmbed embed/proxy/providers match captured behavior; proxy missing `url` keeps captured 400.
- HTTP test: CORS `Origin` behavior and preflight headers match evidence; OPTIONS args match evidence where captured.
- Existing REST phase 4/9 tests pass.

**UNKNOWN:** Untested REST routes and parameters, exact CORS policy for non-default origins, and `/oembed/1.0/providers` behavior need fresh WordPress evidence. Routes with no captured args remain UNKNOWN.

---

### M28 — Site Health real probes and admin-ajax

**What is missing and done:** Site Health loopback and page-cache tests run in-process, and the dotorg communication test makes no network probe. `admin-ajax.php` returns `"0"` for every action. "Done" means Site Health loopback performs a real self-request with timeout and captures failure/success, page-cache reads real response headers, dotorg communication performs a real network probe or returns captured offline behavior, and admin-ajax dispatches registered actions (including Site Health, heartbeat, and existing UI actions) with correct auth, nonce, response types, and errors.

**Likely files/areas:** `system.blood` (loopback, page cache, dotorg, Site Health tests/info), `rest.blood` (Site Health endpoints and admin-ajax if routed there), `main.blood` (admin-ajax dispatch and action registry), `views.blood` (Site Health screen, admin-ajax consumers).

**Checks:**
- HTTP test: loopback status reflects a real local request result; blocked/failing loopback returns critical/recommended as captured.
- HTTP test: page-cache status reads actual cache headers from the home response.
- HTTP test: dotorg test performs a real probe and reports reachable/unreachable without hard-coded success.
- HTTP test: admin-ajax actions such as heartbeat, Site Health, and existing UI hooks return captured JSON/HTML; unknown action returns captured `"0"`/400 behavior.
- Browser smoke: Site Health JS shows real groups, badges, counts, and 0 console errors.
- Existing Site Health and phase 9 tests pass.

**UNKNOWN:** Site Health Info tab details and exact admin-ajax response shapes for less common actions need WordPress evidence.

---

### M29 — Site Icon, Application Passwords, Fonts, Connectors, and Import

**What is missing and done:** The Site Icon setting is missing and no favicon link is rendered from `site_icon`. The profile Application Passwords UI is missing and shows `not available in this phase`. Fonts and Connectors screens are shells, and Import runs no importer. "Done" means Site Icon can be selected, stored, removed, and rendered as the favicon link; Application Passwords can be created, listed, named, revoked, and used for REST authentication with captured UI; Fonts and Connectors screens expose configured data and saved settings; and Import runs a captured WordPress importer or returns the captured importer screen/result.

**Likely files/areas:** `main.blood` (customize/site-icon options, profile application passwords, fonts/connectors/import handlers), `store.blood` (site icon attachment, app passwords, fonts, connectors, import data), `views.blood` (Site Identity, profile app passwords, Fonts/Connectors, Tools Import), `rest.blood` (application passwords and font endpoints), `scripts/browser_smoke_phase7.sh`/`phase8.sh`.

**Checks:**
- HTTP/browser test: set Site Icon, verify option/attachment, favicon link on front/admin, and remove behavior.
- HTTP test: create application password, verify one-time display, list, revoke, and REST Basic auth success/failure; invalid nonce rejected.
- Browser test: profile shows Application Passwords UI instead of the disabled notice.
- HTTP/browser test: Fonts and Connectors screens load and save supported settings/events.
- Browser/HTTP test: Import screen and importer run follow captured WordPress behavior.

**UNKNOWN:** Importer execution and detailed Fonts/Connectors flows need fresh WordPress evidence. Application password edge cases (expiry, names, REST errors) should be captured before finalizing.

---

### M30 — Block editor depth, revisions, and comment admin actions

**What is missing and done:** The block editor is simplified to paragraph, heading, quote, list, image, and group blocks, and revision compare/restore, preview, scheduling, and Site Editor template editing are UNKNOWN. Comment admin UI actions also need evidence. "Done" means the editor supports the captured block set and interactions, preview and scheduling follow captured flows, revision compare/restore uses real saved revisions, Site Editor template editing persists changes, and comment admin actions match captured WordPress behavior.

**Likely files/areas:** `main.blood` (editor REST/admin endpoints, revisions, preview, scheduling, comments actions), `rest.blood` (block editor routes, revisions, autosaves, preview), `store.blood` (revisions, post meta, templates, comments), `views.blood` (block editor JS/markup, revision screens, Site Editor, comments admin).

**Checks:**
- Browser test: each captured block type can insert, edit, save, and render on the front.
- HTTP/browser test: preview returns the right post view; scheduling sets future status and publishes when due.
- HTTP test: revision list, compare, and restore change/restore the captured fields.
- Browser test: Site Editor edits and saves a template/template part.
- Browser test: comment approve/unapprove/spam/unspam/trash/untrash/reply/quick-edit actions match captured status and messages.
- No JS errors in editor/comment smoke checks.

**UNKNOWN:** Block editor depth, revision compare/restore UI, preview/scheduling specifics, Site Editor template editing, and comments admin UI actions need fresh WordPress lab evidence before claiming parity.

---

### M31 — Permissions and settings side effects

**What is missing and done:** Editor, Author, and Contributor permissions are not tested against WordPress. Settings side effects are also partly UNKNOWN, including static front page behavior, feed excerpt length, comment moderation rules, avatars, timezone, and custom date formats. "Done" means each role's admin/REST access matrix is tested against captured WordPress capabilities, and each setting change produces the captured front/admin output and side effects.

**Likely files/areas:** `main.blood` (capability guards, Reading/Discussion/Settings handlers), `rest.blood` (role/capability checks), `store.blood` (front page, comments moderation, avatars, timezone, date formats, feed options), `views.blood` (settings screens, front rendering, feeds), tests/smoke scripts.

**Checks:**
- HTTP test matrix: Administrator, Editor, Author, Contributor, and Subscriber access to posts/pages/media/comments/tools/settings/users/REST endpoints matches captured WordPress status codes and notices.
- HTTP/browser test: static front page setting changes home output and pagination.
- HTTP test: feed excerpt length/options affect feed output.
- HTTP/unit test: moderation rules (hold keywords, comments, links) hold or approve as captured.
- Browser/HTTP test: avatar setting, timezone, and custom date/time formats affect stored/rendered dates and avatar URLs.
- Existing auth and settings tests still pass.

**UNKNOWN:** Exact permission matrices, role-specific validation text, and settings side-effect details need fresh WordPress lab evidence.

---

### M32 — Uncaptured WordPress behavior and evidence capture

**What is missing and done:** Several areas are implemented as guesses and cannot be finished properly without fresh WordPress 7.2 evidence. This milestone is the evidence gate before implementation of any remaining pure-UNKNOWN item. "Done" means the team has captured and recorded WordPress behavior for each item below, updated the evidence packet and UNKNOWN register, and then split or completed the implementation with tests.

**Areas involved:** WordPress 7.2 lab and evidence packet (`/tmp/bp_evidence/` or the project evidence location), `CLONE_SPEC.md`, all Bloodpress source areas named in the earlier milestones.

**Evidence to capture first:**
- XML-RPC write methods (`wp.*`, `metaWeblog.*`, `mt.*`) responses and state changes.
- Registration submit form validation strings, response, and mail behavior.
- Installer failure strings and auto-generated password display.
- Malformed WXR export month response body.
- Block editor depth, revision compare/restore, preview, scheduling, and Site Editor editing details.
- Comments admin UI actions for spam, trash, inline reply, and pending detail.
- Role permission matrices for Editor, Author, and Contributor.
- Settings side effects: static front page, feed excerpt, moderation rules, avatars, timezone, custom date formats.
- Site Health Info tab, weather/news widget, notes reactions, command palette search hint, admin colour schemes, script/style output, feed XML details, archive pagination, and responsive behavior.
- Importer execution, theme/plugin install/update/delete/preview, media details modal/grid switching, Screen Options persistence, canonical redirects for all archives, `/wp-json/` routing edge cases, and untested REST routes/parameters.

**Checks:**
- Evidence files exist for every UNKNOWN item above and show request, response, and state.
- The UNKNOWN register is updated with captured evidence or an explicit reason it remains unavailable.
- Each captured item has an implementation milestone or direct fix with HTTP/domain/browser tests.
- No code is changed to guess behavior before evidence is captured.

**UNKNOWN:** Everything listed in this milestone is UNKNOWN until captured from WordPress.
