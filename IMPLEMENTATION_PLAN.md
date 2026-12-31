# Implementation Plan — WordPress 7.2 Clean-Room Clone

**Source:** `CLONE_SPEC.md`
**Goal:** Build the clone in small, testable phases. Each phase ends with a hard checkpoint.
**Rule:** Build only confirmed behavior from `CLONE_SPEC.md`. Keep UNKNOWN items out of acceptance tests. Use original code, styles, icons, and assets.

---

## 1. How to Use This Plan

- **Smallest usable first slice:** Phase 1. It lets one administrator log in, write a post, publish it, and let a visitor read it.
- **Checkpoint:** A checkpoint passes only when the listed automated HTTP/domain tests and the browser walkthrough pass. Do not start the next phase until it passes.
- **Requirement IDs:** `R-nnn` refer to `CLONE_SPEC.md`. A requirement is assigned to the phase where it is completed. Many requirements begin earlier as partial work; only the completing phase is listed in the traceability table.
- **UNKNOWN behavior:** Do not invent it. Build a stub or hide the control. Record the gap in the project tracker and revisit only with new evidence.
- **Stack choice:** This plan is stack-neutral. Pick the language, database, template system, and test runner in Phase 0. Use server-rendered pages for admin/front and add JavaScript only where the spec needs it.
- **Scope discipline:** Add menu items and links only when their screens work. Hide unfinished features behind a feature flag or a disabled control.
- **Clean-room rule:** Do not copy WordPress source, CSS, scripts, icons, or theme/plugin assets. Match behavior and required text, not protected implementation or visual assets.

---

## 2. Milestones at a Glance

| Phase | Name | Main outcome | Checkpoint |
|---|---|---|---|
| 0 | Foundation | Stack chosen, schema, seed, routing, test harness | `G0`: skeleton runs and tests pass |
| 1 | **Smallest usable slice** | Admin logs in, writes and publishes a post; visitor reads it | `M1`: publish-and-read demo passes |
| 2 | Install, accounts, roles, General Settings | Fresh install, full auth flow, users, roles, registration toggle | `M2`: account/access matrix passes |
| 3 | Full publishing model | Pages, statuses, password, taxonomies, revisions, search, archives, Reading Settings | `M3`: editorial state matrix passes |
| 4 | REST API and media | JSON API foundation, nonce auth, error catalog, media library/uploads | `M4`: API/media contract passes |
| 5 | Comments | Front forms, moderation, REST comments, Discussion Settings | `M5`: comment moderation flow passes |
| 6 | Block editor and Site Editor | Real block editor, revisions UI, block-theme editing | `M6`: edit-and-render/template flow passes |
| 7 | Appearance, themes, plugins | Theme switch, plugin activation, install screens, editors | `M7`: theme/plugin state flow passes |
| 8 | Settings, tools, privacy, admin completion | Remaining settings, WXR export, privacy requests, full admin shell | `M8`: export/privacy/settings flow passes |
| 9 | Site Health, updates, protocols, release | Site Health, Updates, About, XML-RPC, REST extras, full regression | `M9`: release-candidate checklist passes |

---

## 3. Phase Details

### Phase 0 — Foundation

**Goal:** Create a running skeleton with a data model, routing, seed command, and test harness. No user-facing feature is complete yet.

**Work:**
1. Choose the stack. It needs server-rendered pages, JSON responses, cookie sessions, file upload, CLI seed/migrations, and a test runner.
2. Design the logical storage model from the spec: users, posts (all post types/statuses), terms, comments, options, media metadata, revisions. Internal table names are free; do not try to copy the WordPress schema.
3. Define ID/slug rules, UTC dates, option storage, error envelope, notice format, CSRF/nonce tokens, password hashing, cookie attributes, and capability checks.
4. Create the route map for front, admin, auth, REST, feeds, and XML-RPC. Create original base layouts for admin and front. Do not copy assets.
5. Add migrations, a seed command for development, HTTP test helpers, and a browser smoke-test setup.
6. Set up a fixture reset command so checkpoints run from a known database state.

**Checkpoint G0:**
- Migrations run on an empty database.
- Seed creates an admin user, default category, and one `Hello world!` post.
- `/` renders a placeholder front page. `/wp-admin/` redirects to `/wp-login.php`.
- Test command runs and passes a database round-trip test and one HTTP test.
- No external service is required.

**Completes:** `R-008`. (Conventions for `R-170` and `R-184` start here and finish in Phase 9.)

---

### Phase 1 — Smallest Usable Slice: Publish and Read a Post

**Goal:** One administrator can log in, write a post, publish it, and a visitor can read it. This is the first usable product.

**Scope:**
- Use the developer seed command only. Do not build the web installer yet.
- Seed an administrator, `Uncategorized` category, and one `Hello world!` post.
- Build basic login (username or email plus password), logout, and a cookie session. Keep full cookie lifetime rules for Phase 2.
- Build a minimal admin shell: top bar, dashboard with a post count, Posts list, and a simple post form.
- The post form has: title, body text, slug, status (`draft` or `publish`), date, Save/Publish, and edit existing post. Use a plain textarea as a temporary editor; Phase 6 replaces it with the block editor.
- Assign the default category on create. Generate the slug from the title when empty. Validate status and required title/content rules needed by the spec.
- Build the front page: original Ipsum-like header, latest published posts newest first, and single post at `/?p=<id>` with title, date, category, and body.
- Show the front admin bar only for logged-in administrators, with site name, `+ New`, and account/logout links.
- Drafts return 404 to visitors and do not appear on the front page. Admin direct `/?p=<id>` works for drafts, pending, future, and private posts.
- Unknown post IDs return 404 with the spec's `Page not found.` message and search form.
- Use plain permalinks only: generated links are `/?p=<id>`.

**Explicit non-goals for Phase 1:** installer, registration, lost password, REST API, pages, custom taxonomies, comments, media, settings screens, themes, plugins, block editor, WXR, XML-RPC, Site Health. Keep these menu items hidden or disabled.

**Work packages:**
- **1A:** Session cookie, login/logout, admin route guard, dialogs/notices.
- **1B:** Posts data service, list screen, simple editor, draft/publish transition.
- **1C:** Public home, single post, 404, admin bar, original theme layout.
- **1D:** Seed reset, HTTP tests, browser smoke test, demo script.

**Checkpoint M1 — must pass before Phase 2:**
1. Reset database and seed. Login with the seeded admin succeeds; wrong password returns the spec error text; logout clears the session.
2. Admin creates a draft post with title, body, and generated slug. Visitor gets 404 on `/?p=<id>` and does not see it on `/`. Admin opens `/?p=<id>` and gets 200; Posts list shows the draft.
3. Admin publishes the post. Visitor sees it on `/` newest first, and `/?p=<id>` returns 200 with title, date, default category, and body.
4. Unknown ID `/?p=99999` returns 404 with the captured `Page not found.` text and a search form.
5. Logged-out requests to `/wp-admin/` redirect to login. Non-admin access is not possible yet because only one admin exists.
6. Automated tests assert status codes, cookie `HttpOnly`, draft privacy, newest-first ordering, and slug generation.
7. Browser smoke test has no uncaught JavaScript errors on home, single post, login, Posts list, and editor.

**Requirement note:** Completes `R-009`, `R-014`, `R-019`, `R-040`, `R-041`, `R-045`, `R-055`, `R-060`, and `R-161`. Starts partial work on `R-001`, `R-002`, `R-003`, `R-007`, `R-015`, `R-016`, `R-020`, `R-025`–`R-029`, `R-063`–`R-069`, `R-072`, `R-073`, and `R-160`.

---

### Phase 2 — Installer, Accounts, Roles, and General Settings

**Goal:** A fresh site can be installed by a browser user. Login, logout, registration state, users, roles, and General Settings match the spec.

**Scope:**
- Installer flow at `/wp-admin/install.php`: language step, details form, success page. Validate required fields; seed default content on success.
- Complete login: username/email, empty-field and wrong-password errors, normal session, `Remember Me` 14-day lifetime, cookie names/paths/HttpOnly/test cookie, login redirects.
- Logout guard: valid nonce logs out and redirects to `loggedout=true`; missing/bad nonce returns 403 confirmation page with logout link.
- Lost-password request: form and both error strings (unknown account, mail failure). Stub the mail adapter; do not invent reset tokens or e-mail bodies (UNKNOWN).
- Registration: disabled redirect/error; enabled registration form with fields and text from spec. Keep e-mail confirmation stubbed and mark submit/confirmation behavior UNKNOWN until confirmed.
- Users: list with filters/columns/actions, Add User form, Profile screen fields and save, role labels, capability checks.
- Access control: subscriber login lands on profile; dashboard and profile return 200; admin list/settings/plugins/users/upload return 403 for subscriber. Implement least-privilege rules for Editor, Author, Contributor; label unverified cases UNKNOWN in tests.
- General Settings: all fields/defaults, `options.php` save protocol, `settings-updated=true`, notices, registration toggle, invalid e-mail/URL validation, and the observed partial-post reset behavior.
- Preserve the Phase 1 demo. No regression in publish-and-read.

**Checkpoint M2:**
- Browser install from empty database works through all three steps and creates the seeded site.
- Auth matrix passes: valid login, wrong password, empty username, empty password, e-mail login, remember-me expiry, valid/invalid logout nonce, lost-password good/bad account messages.
- Toggle registration in General Settings: disabled redirects with the error; enabled shows the registration form; disabling restores the redirect.
- Create a subscriber and editor. Subscriber access matrix returns 200 for dashboard/profile and 403 for the protected admin screens. Profile edit saves and persists.
- General Settings saves title/tagline/URL/e-mail/role/language/timezone/date/time/week fields and persists defaults. Partial POST follows the spec edge case; complete POST preserves values.
- Existing M1 tests still pass.

**Completes:** `R-010`, `R-020`, `R-021`–`R-032`, `R-099`, `R-100`, `R-102`, `R-103`, `R-130`–`R-133`, `R-172`, `R-191`, `R-195`, and `R-205`.

---

### Phase 3 — Full Publishing Model

**Goal:** The site supports the full post/page content model, except block editing, media, comments, and REST.

**Scope:**
- Pages: hierarchical parent/child, page list/editor, parent selector, order, page template field. Keep the temporary plain editor until Phase 6.
- Post lifecycle: draft, pending, future, private, publish, trash, restore, permanent delete. Enforce status enum and visibility rules. Unknown category on create is accepted with an empty category list.
- Password-protected posts: hidden state, post-password form, `wp-postpass_*` cookie, wrong password stays hidden, correct password reveals body.
- Categories and Tags screens: add/edit fields, parent category, description, slug, posts count, search, list. REST term creation comes in Phase 4; this phase builds storage/UI.
- Post formats: standard default plus Quote/format label behavior observed on post 9; format classes on the front.
- Revisions and autosaves: store revision/autosave records; show `Revisions N` in editor sidebar; basic list/restore. Compare UI can wait for Phase 6.
- Search (`/?s=`), category/tag/author archives, 404 state, body classes for search/archives, empty category rendering.
- Reading Settings: front display mode, static page fields, posts per page, posts per RSS, feed full-text/excerpt, search-engine visibility. Implement post feeds (RSS2, Atom, RDF), robots, and sitemap basics. Comments feed and full oEmbed completion wait for later phases.
- Author archive and Users list post-count link.

**Checkpoint M3:**
- Post state-machine tests match Section 8.1 of the spec: create draft/pending/future/private/password; publish; trash; restore; permanent delete; invalid status 400; invalid category 201 with empty categories.
- Anonymous and admin direct-view visibility rules pass for every status. Password flow tests wrong and correct cookies.
- Page parent/child navigation appears on the front; Pages list/editor persist parent and order.
- Categories/tags create and list; child category archive, tag archive, author archive, and search return 200 with the matching items; empty search and unknown post states behave as specified.
- Reading Settings default/save tests pass; `posts_per_page` applies; post feeds return the documented content types; sitemap index and robots return 200.
- Revision count and basic restore pass; existing M1/M2 tests still pass.

**Completes:** `R-013`, `R-042`–`R-044`, `R-046`, `R-047`, `R-052`, `R-054`, `R-070`, `R-072`–`R-075`, `R-105`, `R-137`, `R-160`, `R-197`, `R-202`, and `R-207`.

---

### Phase 4 — REST API Foundation and Media

**Goal:** Expose the documented JSON API foundation and add media uploads/library. This also prepares the data services needed by the block editor.

**Scope:**
- REST root index with route families and namespaces; JSON responses; OPTIONS route docs; pagination (`page`, `per_page`, `context`) and collection shapes.
- Cookie + nonce authentication for private requests; bad nonce 403. Error envelope `{code, message, data.status}` with the observed error catalog.
- Public/private access matrix: public lists return 200; private resources 401 without auth; authenticated reads/writes 200/201. Unauthorized post create returns 401 `rest_cannot_create`.
- Resources: posts/pages/terms CRUD, user create/delete/validation, settings read/update, media upload/list, revision/autosave read.
- User REST validation: duplicate username 500, invalid e-mail 400, invalid role 400, temporary user create/delete 200/201, application-password request 501.
- Settings REST: schema/defaults, invalid e-mail 400, `posts_per_page=0` clamped to 1, restore to 10.
- Media Settings screen and defaults/save. Media Library grid and list views, Upload Media screen, upload validation, year/month folders, image size generation, max 2 MB behavior, attachment metadata, and basic details editing with clear error messages.
- Keep the temporary post/page editor until Phase 6; it may use the new domain services. No block editor yet.

**Checkpoint M4:**
- `GET /index.php?rest_route=/` returns the documented route families. OPTIONS returns route docs.
- Error contract tests pass for 400/401/403/404/409/500/501 cases assigned to this phase, including bad nonce, invalid status, invalid category, bad e-mail, invalid role, duplicate username, invalid upload, and app passwords.
- Create/read/update/delete posts, pages, and terms through REST; create/delete a temporary user; user list respects permissions.
- Settings tests: invalid e-mail 400; `posts_per_page=0` → 1; restore 10; public GET 401/authenticated GET 200.
- Upload PNG succeeds with 201 and metadata; upload PHP returns 500 `rest_upload_sideload_error`; stored path uses year/month; grid and list views show the item; 2 MB limit is enforced.
- Existing checkpoints M1–M3 still pass.

**Completes:** `R-004`, `R-006`, `R-012`, `R-067`–`R-069`, `R-076`–`R-081`, `R-101`, `R-104`, `R-134`, `R-135`, `R-139`, `R-144`, `R-173`–`R-177`, `R-186`, `R-190`, `R-198`–`R-200`, `R-203`, and `R-204`.

---

### Phase 5 — Comments and Discussion Settings

**Goal:** Add the complete comment flow: visitor forms, moderation, REST comments, and Discussion Settings.

**Scope:**
- Front comment display with author, date, body, threaded reply relationship, and logged-in admin reply/edit links.
- Anonymous comment form fields, required rules, cookie consent checkbox, and submit to `/wp-comments-post.php`. Logged-in admin form shows profile/logout text and only the comment field.
- Comment state machine: approved admin create, held anonymous comment, approve via REST/UI, reply with parent, duplicate 409 for REST/admin, anonymous flood 429 HTML failure page, empty content 400, invalid post 403.
- Admin Comments screen: filters, counts, columns, pending highlight/red border and menu bubble, reply/quick-edit forms, moderation actions.
- Discussion Settings screen with all fields/defaults from spec. Apply settings that affect forms and moderation. Keep notification e-mail delivery stubbed.
- Comment REST endpoints: create/list/update/delete, hold/approve status, reply parent, validation errors. Complete comments feed and logged-in/out comment rendering.

**Checkpoint M5:**
- Anonymous form submit within the flood window redirects to `?p=<id>&unapproved=<comment-id>&moderation-hash=...#comment-<id>` and creates a pending comment.
- Admin list shows the pending row and count bubble. Approve it and verify it appears on the front.
- Rapid anonymous submit returns 429 with the failure title/text. REST duplicate returns 409; empty comment 400; invalid post 403; reply returns 201.
- Logged-in comment form lacks identity fields and displays profile/logout text; anonymous form has all fields.
- Discussion Settings defaults/save pass; comments feed returns RSS; existing checkpoints pass.

**Completes:** `R-048`–`R-050`, `R-082`–`R-086`, `R-138`, `R-196`, `R-201`, and `R-208`.

---

### Phase 6 — Block Editor and Site Editor

**Goal:** Replace the temporary editor with the observed block editor. Add the Site Editor and the Ipsum block-theme model.

**Scope:**
- Block editor for posts and pages: title, content blocks, save/publish, sidebar fields (status, date, slug, author, template, discussion, revisions, trash), categories/tags, featured image, excerpt.
- Implement the core block set needed by observed content and theme output: paragraph, heading, quote, list, image, and basic layout/group blocks. Keep block HTML canonical and handle malformed input without losing content.
- Sidebar actions: preview link, save, revisions panel, autosave, move to trash. Editor load performs the observed REST reads for templates, notes/comments, media, and users.
- New post and new page screens; no-JavaScript fallback with the exact required message.
- Site Editor screen: title/layout, left navigation (`Design`, `Identity`, `Styles`, `Pages`, `Navigation`, `Patterns`, `Templates`, `Saved`), resize hint, template/part/pattern lists, global styles editing and save.
- Build original default block theme with the observed theme structure: 11 templates, 8 template parts, pattern library entries, navigation, and body classes such as `wp-theme-ipsum`. Use original designs; do not copy theme files.
- Notes: keep the editor's note query and minimal note display; interactive reactions remain UNKNOWN and are not an acceptance test.
- Revision compare/restore UI can finish here. Keep legacy Widgets/Menus error screens for Phase 7.

**Checkpoint M6:**
- Open a published post in the block editor; add a heading and paragraph, save; the front renders the new content. Draft/publish/trash, categories, tags, excerpt, and featured image work from the sidebar.
- New post and new page create and save with the editor. The no-JS fallback shows the required message.
- Autosave creates/updates an autosave record; revisions list shows the count; restore works.
- Site Editor loads with the left navigation. It lists 11 templates, 8 template parts, and patterns. Edit a template part (for example header/footer), save, and verify the front changes. Save a global style change and verify front CSS output.
- Editor performs expected REST requests and handles a failing request with a clear notice.
- Existing checkpoints M1–M5 still pass.

**Completes:** `R-065`, `R-066`, `R-071`, `R-090`, `R-220`, and `R-221`.

---

### Phase 7 — Appearance, Themes, and Plugins

**Goal:** Complete Appearance and Plugins screens, including theme switch and plugin activation.

**Scope:**
- Themes screen: 4 themes (active Ipsum plus Twenty Twenty-Five, Twenty Twenty-Four, Twenty Twenty-Three), active badge, details, activate, live preview link, customize link, search, Add Theme.
- Theme activation via admin link: 302 with `activated=true`; front uses the new theme and body class changes; switching back restores Ipsum.
- Add Themes screen: browse/filter/search cards and upload form; implement safe upload handling. External install/update and live preview behavior that the spec marks UNKNOWN stay guarded and documented.
- Fonts screen: layout, `Theme` context, and JavaScript-required message; full font management behavior stays UNKNOWN beyond confirmed shell.
- Legacy routes under block theme: `widgets.php` and `nav-menus.php` return the exact error titles/texts from spec.
- Theme File Editor: screen, selectors, editor field, warnings, save guard. Implement path validation; file saving may stay gated until behavior is confirmed.
- Plugins screen: 2 plugins, filters, columns, bulk controls, Activate/Deactivate links for Hello Dolly and Akismet. REST plugin list reflects status; fixture note about REST activation failure is documented, not hidden.
- Add Plugins screen: browse cards, search/filter, upload form. Plugin File Editor: active/inactive selector, file selector, warnings, guarded save. Install/update/delete/auto-update flows remain guarded unless confirmed.

**Checkpoint M7:**
- Theme switch test: Ipsum → Twenty Twenty-Five → Ipsum changes front body class and returns 200; active badge follows.
- Add Theme screen lists the required themes and shows the upload form; upload rejects unsafe files.
- Plugins list shows both required inactive plugins; filters update; Activate/Deactivate Hello Dolly changes state through 302 links and REST listing shows the status; restore inactive.
- Theme/Plugin editors open with correct headings, selectors, and warning text; blocked writes fail safely without path traversal.
- Fonts screen shows required fallback; widgets/menus show exact error strings.
- Existing checkpoints pass.

**Completes:** `R-053`, `R-087`–`R-089`, and `R-091`–`R-098`.

---

### Phase 8 — Settings, Tools, Export/Import, Privacy, Admin Completion

**Goal:** Finish settings, data tools, privacy workflows, and the full admin shell.

**Scope:**
- Writing Settings: Post via email fields/defaults, default category/format, Update Services. Actual mail posting stays UNKNOWN.
- Permalink Settings: all common/custom/optional fields including `wp_random_base`. Save custom `/archives/%post_id%` and plain empty structure. Implement generated links, `?p=` canonical redirect, and `settings-updated` redirect. Reproduce the lab edge where pretty path returns 404 without rewrite support; add optional rewrite support only if configured.
- Privacy Settings screen: create/select policy page with `Create` and `Use This Page`; current selection and options.
- Connectors screen: provider sections (`Akismet Anti-spam`, `Anthropic`, `Google`, `OpenAI`) and JavaScript-required fallback; no invented provider authentication.
- Tools screen and Import screen: required text and seven importer entries with Install/Details links. Importer execution remains UNKNOWN and must not fake success.
- Export screen and WXR: all/posts/pages/media modes; filters; `YYYY-MM` month selects; status/author/category options; download response headers/filename; valid WXR XML channel/items/posts/pages/comments/metadata/terms/attachments; filtered export includes associated attachment per evidence; date-filter tests.
- Privacy Export/Erase screens: forms, hidden actions/types, success notice, request rows with Pending/next step/actions. Confirmation/download/erase completion stays UNKNOWN; stub e-mail and record the boundary.
- Complete admin shell: top bar with `Edit Site`, comment counts, `+ New`, `Edit Post`, account; full left menu; footer; notices; Screen Options/Help tabs; Dashboard widgets (Welcome cards, Site Health Status, At a Glance, Activity, Quick Draft, Events/News with JS fallback); Posts list filters/quick edit/bulk actions/screen options; new WP 7.2 chrome (`Ctrl+K` hint, modern icon set using original icons).
- General/Reading/Writing/Discussion/Media/Permalinks/Privacy settings persistence keys all covered; security headers/cookies verified where not done earlier.
- Existing settings pages keep consistent save protocol and notices.

**Checkpoint M8:**
- All remaining settings screens load, show defaults, save via `options.php`/permalink form, show notices, and persist after reload. Permalink plain/custom links and redirects match spec; missing-field General Settings edge still passes from M2.
- Export: `content=all`, `content=posts`, filtered posts with category/author/month/status, and pages/media return valid XML with correct headers and filename. Channel/item elements include required WXR fields; attachment inclusion and date filters pass.
- Privacy: export and erase request creation returns `Confirmation request initiated successfully.`; list shows Pending, `Waiting for confirmation`, and actions. UI creation of policy page works or is cleanly gated only if JS state blocks.
- Import lists all seven importers and required links; clicking Install/Details does not fake installation of unavailable importers.
- Dashboard widgets, menu map, admin bar on front/admin, Screen Options/Help, Posts list filters/quick edit/bulk actions pass browser and HTTP tests.
- Existing checkpoints pass.

**Completes:** `R-011`, `R-015`–`R-018`, `R-061`–`R-064`, `R-110`–`R-120`, `R-136`, `R-140`–`R-143`, `R-206`, `R-210`, `R-211`, `R-222`, `R-223`, and `R-225`.

---

### Phase 9 — Site Health, Updates, About, Protocol Completion, Release

**Goal:** Finish remaining screens and network compatibility, then run the full release-candidate audit.

**Scope:**
- Site Health Status: async check flow, initial JavaScript-required text, `Should be improved` with critical/recommended/passed groups; Info tab basic sections; REST test endpoints (`background-updates`, `loopback-requests`, `https-status`, `dotorg-communication`, `authorization-header`, `page-cache`, directory sizes). In local lab conditions, show the same environment-specific failure categories without hard-coding them as normal production behavior.
- Updates screen: current version text, latest-version message, Plugins/Themes sections, re-install form; no destructive update action by default.
- About screen: WP 7.2 headings and links as observed; original content presentation.
- Complete front route surface from R-001: feeds, sitemap index, robots, embed, oEmbed routes; complete submission endpoints from R-002; finish admin screen coverage R-003.
- REST extras: abilities list (7 abilities), batch route minimal behavior or documented UNKNOWN, CORS/preflight handling, public REST access, collection shapes, admin-ajax compatibility endpoint if needed by legacy-style requests.
- XML-RPC: method list including 80 captured names, `demo.sayHello` → `Hello!`, bad creds fault 403 `Incorrect username or password.`, XML content type. Writing methods may stay limited to confirmed behavior and be documented.
- Form conventions matrix and security headers/cache headers; status-code catalog; nonce checks across forms, REST, logout; cookie rules.
- E-mail boundary: central mail adapter with stubbed failure; all UNKNOWN e-mail flows documented, no guessed templates.
- Admin-ajax endpoint: exists and accepts posts; action names remain UNKNOWN, so implement only needed internal actions.
- Full regression: every checkpoint test, browser walkthrough of every admin menu, fresh install → publish → comment → media → theme/plugin → export → privacy → Site Health. Update `CLONE_SPEC.md`? No: record deviations in the UNKNOWN tracker, not by changing the spec silently.

**Checkpoint M9 — Release Candidate:**
- All tests from M1–M8 pass on a clean database in one run.
- Fresh install, login/logout, create/publish all content types, comment moderation, media upload, theme switch, plugin activation/deactivation, settings save, WXR export, privacy request, Site Health, Updates, and About all pass browser walkthrough.
- Protocol contract tests pass: REST root/OPTIONS/error catalog/auth matrix, XML-RPC list/demo/fault, feeds/sitemap/robots/embed content types, form-encoded endpoints, cookie/nonce checks, security/cache headers.
- No uncaught browser errors on primary screens; no secret values in HTML/logs; no test fixture data leaks into the default seed.
- UNKNOWN register is reviewed. Every gap is either explicitly accepted as deferred or has new evidence and a follow-up ticket.

**Completes:** `R-001`, `R-002`, `R-003`, `R-005`, `R-007`, `R-051`, `R-150`–`R-153`, `R-170`, `R-171`, `R-178`–`R-185`, `R-187`, `R-209`, and `R-224`.

---

## 4. Cross-Cutting Work Rules

1. **Data migrations are additive.** Never rewrite old migrations. Each phase adds only what it needs.
2. **Services before screens.** Put status transitions, permissions, validation, and visibility in one domain layer. Admin screens, REST, comments, and feeds call the same layer.
3. **Test from the spec.** Turn each requirement's evidence into HTTP/domain tests where possible. Use the spec's observed status codes, messages, fields, and redirects as assertions.
4. **Keep one seed and one reset path.** Checkpoints must start from a clean known state. Test fixture content must not become default seed content.
5. **Security checks at every phase.** Escape output, validate input, use CSRF/nonces on state changes, keep cookies HttpOnly, check capabilities server-side, reject unsafe uploads, and block path traversal in file editors.
6. **UNKNOWN gate.** Before implementing an UNKNOWN behavior, check whether the phase needs it. If not, defer. If the UI needs a placeholder, show a clear disabled state and log the gap.
7. **Original visual work.** Build original CSS, icons, templates, and sample content. Match required labels, order, state, and accessibility behavior, not WordPress assets.
8. **No premature optimization.** Build the simplest correct implementation for the phase. Add caching or background jobs only when a checkpoint needs them.

---

## 5. Suggested Execution Order Within Each Phase

1. Write or update the requirement checklist for the phase.
2. Add data model/migrations and domain tests.
3. Add server routes/forms and permission checks.
4. Add UI screens and notices.
5. Add REST/protocol pieces if the phase owns them.
6. Run automated tests and browser smoke.
7. Tag the phase checkpoint only when every listed condition passes.
8. Record new UNKNOWN findings and keep the next phase blocked until the checkpoint is green.

---

## 6. Traceability Matrix — All Requirements

Each of the 169 requirement IDs in `CLONE_SPEC.md` is assigned to exactly one completing phase below. Some IDs start as partial work in earlier phases as noted in Phase 1.

| Phase | Count | Requirement IDs completed |
|---|---:|---|
| 0 — Foundation | 1 | R-008 |
| 1 — Smallest usable slice | 9 | R-009, R-014, R-019, R-040, R-041, R-045, R-055, R-060, R-161 |
| 2 — Installer, accounts, roles, General Settings | 26 | R-010, R-020, R-021, R-022, R-023, R-024, R-025, R-026, R-027, R-028, R-029, R-030, R-031, R-032, R-099, R-100, R-102, R-103, R-130, R-131, R-132, R-133, R-172, R-191, R-195, R-205 |
| 3 — Full publishing model | 19 | R-013, R-042, R-043, R-044, R-046, R-047, R-052, R-054, R-070, R-072, R-073, R-074, R-075, R-105, R-137, R-160, R-197, R-202, R-207 |
| 4 — REST API and media | 30 | R-004, R-006, R-012, R-067, R-068, R-069, R-076, R-077, R-078, R-079, R-080, R-081, R-101, R-104, R-134, R-135, R-139, R-144, R-173, R-174, R-175, R-176, R-177, R-186, R-190, R-198, R-199, R-200, R-203, R-204 |
| 5 — Comments | 12 | R-048, R-049, R-050, R-082, R-083, R-084, R-085, R-086, R-138, R-196, R-201, R-208 |
| 6 — Block editor and Site Editor | 6 | R-065, R-066, R-071, R-090, R-220, R-221 |
| 7 — Appearance, themes, plugins | 12 | R-053, R-087, R-088, R-089, R-091, R-092, R-093, R-094, R-095, R-096, R-097, R-098 |
| 8 — Settings, tools, privacy, admin completion | 31 | R-011, R-015, R-016, R-017, R-018, R-061, R-062, R-063, R-064, R-110, R-111, R-112, R-113, R-114, R-115, R-116, R-117, R-118, R-119, R-120, R-136, R-140, R-141, R-142, R-143, R-206, R-210, R-211, R-222, R-223, R-225 |
| 9 — Site Health, updates, protocols, release | 23 | R-001, R-002, R-003, R-005, R-007, R-051, R-150, R-151, R-152, R-153, R-170, R-171, R-178, R-179, R-180, R-181, R-182, R-183, R-184, R-185, R-187, R-209, R-224 |

**Total:** 169 requirements assigned. No requirement is duplicated or unassigned.
