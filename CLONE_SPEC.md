# CLONE_SPEC.md — Clean-Room Behavioral Specification for WordPress 7.2

**Status:** Black-box specification prepared from HTTP, browser, and network observations only. No WordPress source code, theme files, plugin files, or bundled assets were read or copied.
**Date of study:** 2026-12-31
**Subject:** A single-site, fresh WordPress 7.2 installation in English (`en_US`) with the default `ipsum` block theme, the bundled inactive plugins Akismet Anti-spam 5.7.2 and Hello Dolly 1.7.2, and disposable test content.

---

## 0. How to Read This Spec

- **Requirement** IDs use `R-nnn`. Each requirement ends with an evidence citation in brackets.
- **UNKNOWN** marks a behavior that was not confirmed. Do not treat UNKNOWN items as implemented requirements.
- Evidence keys such as `REA-ADMIN` and `CAP-STATE` refer to the evidence index in Section 2. Captured artifacts live under `/tmp/bp_evidence/`.
- Disposable test credentials, test e-mail addresses, and test post passwords are deliberately omitted or redacted. The base URL `http://127.0.0.1:8088` is the disposable laboratory address; a clone may use any origin.
- UI strings are quoted only as behavioral evidence. Build original markup, CSS, icons, and assets. Do not copy WordPress code or assets.

### 0.1 Environment observed

| Property | Observed value | Evidence |
|---|---|---|
| WordPress version | 7.2 (`Version 7.2` footer; admin body classes `branch-7-2 version-7-2`) | `REA-ADMIN: settle_dashboard`; `REA-POP: settle_media_grid` |
| Web server / PHP | `Apache/2.4.72 (Debian)`, `PHP/8.3.38` | `CAP-STATE: states/protected_anon.hdr` |
| Database | MariaDB 10.11 using the `wordpress` database, provisioned for the lab | Lab setup; internal schema UNKNOWN |
| Front-end theme | `ipsum`, active; `wp-theme-ipsum` body class | `REA-POP: settle_front_populated`; REST `/wp/v2/themes/ipsum` → 200 `active` |
| Bundled inactive themes | `twentytwentyfive`, `twentytwentyfour`, `twentytwentythree` | `REA-ADMIN: settle_themes`; REST theme records |
| Bundled inactive plugins | `akismet/akismet` (Akismet Anti-spam 5.7.2), `hello` (Hello Dolly 1.7.2) | `REA-POP: settle_plugins_list`; `CAP-REST: rest/plugins_auth.json` |
| Permalink mode | Plain (`permalink_structure` empty) | `REA-ADMIN: settle_settings_permalinks`; REST post links contain `?p=ID` |
| REST root | `http://127.0.0.1:8088/index.php?rest_route=/` (135 routes) | `CAP-REST: rest_index.json` |
| Initial content | `Hello world!` post, `Sample Page`, draft `Privacy Policy` page (ID 3), one approved default comment | `REA-ADMIN: settle_front_logged_in`; `CAP-EXPORT: export_all_get.out`; REST settings `page_for_privacy_policy=3` |

### 0.2 Environment-specific conditions (not clone requirements by themselves)

These conditions shaped observed error behavior. A clone must implement the normal behavior; treat the observed failure as environment-specific and mark alternate behavior UNKNOWN.

1. Pretty permalinks are not rewritten by Apache in this lab. `/archives/9/` returns 404, `/wp-json/` returns 404, and `/index.php?rest_route=/...` is used instead. `CAP-FORMS: permalink_custom_post.hdrs`; `CAP-EXTRA: misc probe`.
2. The WordPress container cannot reach its own published host address `127.0.0.1:8088`. Loopback HTTP checks fail with cURL error 7. `CAP-HEALTH`; `REA-POP: settle_site_health_live`.
3. Mail transport fails. Password-reset and lost-password requests show the “could not be sent” error; confirmation e-mail bodies, links, and tokens are UNKNOWN. `CAP-AUTH: auth/lost_good.html`; `CAP-PRIVACY`; `CAP-EXTRA`.
4. Application Passwords are disabled over plain HTTP and return 501. HTTPS behavior is UNKNOWN. `CAP-USERS: users/app_pass_sub.hdr` → 501.
5. The lab has no HTTPS and no page cache; Site Health reports those as recommendations. `CAP-HEALTH`; `REA-POP: settle_site_health_live`.
6. The browser requested `/favicon.ico` and got 404 because no Site Icon was set. `REA-POP` console events, step 0.
7. WordPress.org browse lists for Add Theme and Add Plugin loaded, but installation, upload, update, and deletion flows were not executed. `REA-ADMIN: settle_theme_install`, `settle_plugin_install`.

---

## 1. Scope

### 1.1 In scope

- Fresh single-site installation, login/logout, password reset request, registration-disabled and registration-enabled states.
- Front-end pages rendered by the active `ipsum` theme: home, single post, page, search, archive, 404, password-protected post, comment form, feeds, sitemap, robots, embeds.
- Complete admin menu and the screens observed for: Dashboard, Posts, Media, Pages, Comments, Appearance, Plugins, Users, Tools, Settings, Updates, About, Profile.
- Block editor for posts and pages; Site Editor for a block theme; Theme File Editor and Plugin File Editor screens.
- Public and authenticated REST API behavior, XML-RPC, admin-ajax endpoint use, cookies and nonces, form posts, redirects, uploads, and WXR export.
- Validation, error strings, status codes, and state transitions explicitly captured.

### 1.2 Out of scope or not exercised

- WordPress source, database SQL schema, PHP classes/functions, bundled assets, and theme/plugin internals: UNKNOWN (black-box limitation).
- Multisite, non-English locales other than the language selector options, alternate themes' full rendering, plugin-specific settings pages, and third-party service integrations beyond the Connectors list.
- WP-CLI, command palette (`Ctrl+K`), Notes interactions, and other WP 7.2 features visible only as labels/requests: UNKNOWN.

---

## 2. Evidence Index

All captured artifacts are in `/tmp/bp_evidence/`. REA artifacts are JSON browser-scenario captures with normalized DOM, accessibility data, screenshots, console, and network events.

| Key | Artifact | ID / contents |
|---|---|---|
| `REA-LOGIN` | `rea_login_dashboard.json` | `ev_1e95f222662ce3171f395e60474ae891bc0ef8b5e19a3135f7cf8d830b06ff37`; login and dashboard; steps `fill_user`, `fill_pass`, `submit`, `dashboard_ready`, `settle`; screenshot `dashboard.png` |
| `REA-ADMIN` | `rea_admin_inventory.json` | `ev_7dec7dba76bf3ae471dfc446d0e5d4a2682ceec6a090966eca609e6771158afb`; 75 steps covering 35 admin/front screens; compact extraction `admin_inventory_compact.txt`; step IDs `page_*` / `settle_*` |
| `REA-EDITORS` | `rea_editors.json` | `ev_f6b74287330b157d230d1d6d34e643e2b7a45ebe9f557476e2e102d60e766eab`; post/page editors, Site Editor, legacy widgets/menus routes; screenshots `settle_post_new.png`, `settle_page_new.png`, `settle_site_editor.png` |
| `REA-POP` | `rea_populated.json` | `ev_d21777704499922d3321fa5219d0a16154ffbc34862c9188c06e63249415c85a`; 14 populated front/admin screens; screenshots in `pop_*.png` |
| `REA-AJAX` | `rea_ajax.json` | `ev_2424514631adfb5bc3154c254756560cddbee073c8ebd2fa28470ca27d7f99c9`; network capture of posts list, media grid, Site Health |
| `CAP-REST` | `rest_index.json`, `rest/*.json`, `rest/*.hdr` | REST root, routes, OPTIONS schemas, authenticated/unauthorized resource responses, error bodies |
| `CAP-STATE` | `states/`, `statechanges/` | Post status lifecycle, password protection, REST settings changes, plugin/theme switches |
| `CAP-AUTH` | `auth/` | Installer, login errors, cookies, lost password, registration-disabled, logout |
| `CAP-USERS` | `users/` | Users, roles, subscriber access, application password error |
| `CAP-COMMENTS` | `comments/` | Comment create/hold/approve/reply/duplicate/flood flows |
| `CAP-EXPORT` | `export/` | WXR export XML and headers; all, posts-only, filtered |
| `CAP-HEALTH` | `health/` | Site Health REST test responses and directory sizes |
| `CAP-PUBLIC` | `public/` | Feeds, sitemap, robots, embed, oEmbed, 404, archives |
| `CAP-UNAUTH` | `unauth/` | Unauthenticated REST responses, bad nonce, OPTIONS route document |
| `CAP-FORMS` | `forms/` | General settings, registration, permalink saves, restored settings |
| `CAP-PRIVACY` | `privacy/` | Export Personal Data page |
| `CAP-ACTIONS` | `actions/` | Category/tag/page/media/post/revision/autosave captures |
| `CAP-XMLRPC` | `xmlrpc/` | XML-RPC method list, demo call, fault |
| `CAP-INSTALL` | `install_get.hdr`, `install_lang_post.hdr`, `install_step1.html`, `install_step2.html`, `install_submit.hdr`, `install_success.html` | Installer flow |
| `CAP-EXTRA` | `extra_probes.txt` | Extra live probes: logout guard, post-password cookie tests, auth text, general defaults |

---

## 3. System Model

### 3.1 Entry points

- **R-001 Front controller.** Serve public pages from `/` and query parameters: `/?p=<post-id>`, `/?page_id=<page-id>`, `/?cat=<id>`, `/?tag=<slug>`, `/?s=<query>`, `/?author=<id>`, `/?feed=rss2|atom|rdf|comments-rss2`, `/?sitemap=index`, `/?robots=1`, and `/?embed=1`. Verified: front `/` 200; `/?p=9` 200; `/archives/9/` 404 in this lab; feeds/sitemap/robots 200. `[E: REA-POP: settle_front_populated, settle_single_post_comments; CAP-PUBLIC: public/*.hdr; CAP-FORMS: permalink_custom_post.hdrs; CAP-EXTRA: misc probe]`
- **R-002 Authentication and submission endpoints.** Serve `/wp-login.php` (login, registration, lost password, logout, post-password form handler), `/wp-comments-post.php` (anonymous comment form action), `/xmlrpc.php`, `/wp-admin/admin-ajax.php`, and `/wp-admin/install.php`. `[E: REA-LOGIN; CAP-EXTRA; CAP-INSTALL; REA-POP: settle_single_post_comments DOM comment form; CAP-XMLRPC; REA-AJAX]`
- **R-003 Admin application.** Serve the admin as server-rendered PHP screens under `/wp-admin/` with JavaScript enhancement. Requests without a valid login redirect or return 403 depending on screen and role. `[E: REA-ADMIN; CAP-USERS: users/sub_*.hdr; CAP-AUTH]`
- **R-004 REST API.** Serve JSON at `/index.php?rest_route=/<route>` when plain permalinks are active. The lab's `/wp-json/` path returns 404 because rewrites are unavailable. `[E: CAP-REST: rest_index.json; REA-POP console/network; CAP-FORMS: permalink_custom_post.hdrs; CAP-EXTRA: misc probe]`
- **R-005 Admin-ajax endpoint.** Admin list screens post to `/wp-admin/admin-ajax.php` during normal loading (observed on the Posts list and Media grid). Action parameter names and request bodies were not captured, so individual actions are UNKNOWN. `[E: REA-AJAX: steps 6 and 10 POST admin-ajax.php; REA-POP network step 15/17 POST 200 admin-ajax.php]`
- **R-006 REST root index.** `GET /index.php?rest_route=/` returns 200 with 135 routes and namespaces `oembed/1.0`, `wp/v2`, `wp-site-health/v1`, `wp-block-editor/v1`, `wp-abilities/v1`; routes include `/batch/v1`, `/oembed/1.0`, `/oembed/1.0/embed`, `/oembed/1.0/proxy`, `/wp/v2/posts`, and `/wp/v2/posts/(?P<id>[\d]+)`. `[E: CAP-REST: rest_index.json]`

### 3.2 Resource and persistence model

- **R-007 Observable resources.** Persist and expose these logical resources: posts, pages, attachments/media, revisions, autosaves, categories, tags, comments (including `note` type queries from the block editor), users, settings/options, themes, plugins, templates, template parts, global styles, patterns, menus, sidebars/widgets, font families, and abilities. `[E: CAP-REST: rest_index.json, rest/*_auth.json; REA-POP: post_edit network; REST `/wp/v2/comments?type=note` call in network]`
- **R-008 Persistence visibility.** The internal database tables, columns, indexes, option serialization, and cache keys were not observed and are UNKNOWN. A clone needs equivalent persistence for the fields and options in Sections 5–8; it does not need to reproduce WordPress's SQL schema. `[E: Black-box scope; CAP-REST schemas; CAP-FORMS field names]`
- **R-009 Integer IDs and slugs.** Resources use integer IDs exposed in REST (`id`), URLs (`?p=9`, `?page_id=10`), and admin (`post=9`, attachment `12`, category `3`, child category `4`, tag `5`, user `2`/`3`, comment IDs, privacy page `3`). Slugs are URL-safe strings (`spec-probe-post`, `bad2`). `[E: CAP-ACTIONS: actions/ids.txt, post_create.json, page_create.json, cat_create.json, tag_create.json, media_upload.json; CAP-STATE; CAP-USERS]`
- **R-010 Options save protocol.** Admin settings forms POST to `options.php` (or `options-permalink.php` for permalinks) with hidden `option_page`, `action=update`, `_wpnonce`, and `_wp_http_referer` fields. On success, the response is 302 to the settings page with `?settings-updated=true`; the followed page shows the saved state. `[E: CAP-FORMS: general_enable_reg_post.hdrs, general_enable_reg_final.html, permalink_custom_post.hdrs, permalink_plain_post.hdrs; REA-ADMIN: settle_settings_*]`
- **R-011 Settings persistence keys.** Persist the HTML field names observed on settings screens as option keys: `blogname`, `blogdescription`, `site_icon`, `siteurl`, `home`, `new_admin_email`, `users_can_register`, `default_role`, `WPLANG`, `timezone_string`, `date_format`, `time_format`, `start_of_week`, `default_category`, `default_post_format`, `mailserver_url`, `mailserver_port`, `mailserver_login`, `mailserver_pass`, `default_email_category`, `ping_sites`, `show_on_front`, `page_on_front`, `page_for_posts`, `posts_per_page`, `posts_per_rss`, `rss_use_excerpt`, `blog_public`, `default_pingback_flag`, `default_ping_status`, `default_comment_status`, `require_name_email`, `comment_registration`, `close_comments_for_old_posts`, `close_comments_days_old`, `show_comments_cookies_opt_in`, `thread_comments`, `thread_comments_depth`, `page_comments`, `comments_per_page`, `default_comments_page`, `comment_order`, `comments_notify`, `moderation_notify`, `wp_notes_notify`, `comment_moderation`, `comment_previously_approved`, `comment_max_links`, `moderation_keys`, `disallowed_keys`, `show_avatars`, `avatar_rating`, `avatar_default`, `thumbnail_size_w`, `thumbnail_size_h`, `thumbnail_crop`, `medium_size_w`, `medium_size_h`, `large_size_w`, `large_size_h`, `uploads_use_yearmonth_folders`, `permalink_structure`, `category_base`, `tag_base`, `wp_random_base`, and `page_for_privacy_policy`. Exact serialized storage types are UNKNOWN for fields that the HTML form encodes as checkboxes/radios. `[E: CAP-FORMS form extraction; REA-ADMIN: compact inventory `FIELDS`; CAP-FORMS general/permalink pages]`
- **R-012 Upload storage.** Uploads are stored under year/month folders by default (`uploads_use_yearmonth_folders` checked). The captured PNG URL includes month/year and generated image sizes. `[E: REA-ADMIN: settle_settings_media; CAP-ACTIONS: actions/media_upload.json; REA-POP: settle_media_grid]`
- **R-013 Excerpts and revisions persistence.** Post 9 had revisions ID 13 and an autosave ID 14; the editor sidebar reported `Revisions 2`. Revisions and autosaves are exposed as post sub-resources. Their restore/compare UI behavior was not exercised and is UNKNOWN. `[E: CAP-ACTIONS: post_revisions.json, post_autosave.json, post_autosaves.json; REA-POP: settle_post_edit]`

---

## 4. Global Admin Shell and Navigation

- **R-014 Admin shell.** Every admin screen has a top bar, left navigation, main content area, notices, and footer text `Thank you for creating with WordPress.` plus `Version 7.2`. Screen option/help tabs appear where captured. `[E: REA-ADMIN screenshots/DOM; REA-POP: pop_media_grid.png, pop_comments_list.png, pop_site_health_live.png]`
- **R-015 Top admin bar.** Contains the WordPress logo, site name link to the site, `Edit Site` for the block theme, a comments bubble with pending/approved count, `+ New`, and `Edit Post` on singular front-end views. On the right: account display with avatar and `Howdy, <display-name>`. Admin screens in WP 7.2 also show a search control with `Ctrl+K` hint. Command-palette behavior is UNKNOWN. `[E: REA-POP: settle_single_post_comments screenshot, pop_media_grid.png; REA-ADMIN: settle_dashboard; CAP-EXTRA: admin bar logout link]`
- **R-016 Left menu map (administrator, block theme).** Dashboard; Posts (`All Posts`, `Add Post`, `Categories`, `Tags`); Media (`Library`, `Add Media File`); Pages (`All Pages`, `Add Page`); Comments; Appearance (`Themes`, `Add Theme`, `Editor`, `Fonts`); Plugins (`Installed Plugins`, `Add Plugin`); Users (`All Users`, `Add User`, `Profile`); Tools (`Available Tools`, `Import`, `Export`, `Site Health`, `Export Personal Data`, `Erase Personal Data`, `Theme File Editor`, `Plugin File Editor`); Settings (`General`, `Connectors`, `Writing`, `Reading`, `Discussion`, `Media`, `Permalinks`, `Privacy`); `Collapse Menu`. Count bubbles appear for comments and Site Health issues (e.g. `Comments 1`, `Site Health 2` in popped state). `[E: REA-POP: pop_media_grid.png, pop_comments_list.png, pop_site_health_live.png; REA-ADMIN: compact NAV/HEAD fields]`
- **R-017 Admin bar on front end.** Logged-in front views show a dark admin bar above the theme header with site name, `Edit Site`, comment bubble, `+ New`, `Edit Post` on a single post, and account avatar/name. Anonymous front views omit it. `[E: REA-POP: settle_front_populated, settle_single_post_comments screenshot; REA-ADMIN: settle_front_logged_in]`
- **R-018 Screen Options/Help.** List and settings screens expose `Screen Options` and `Help` tabs with columns/fields and contextual text. Their toggle/open state is browser-side; persistence of chosen columns is UNKNOWN. `[E: REA-ADMIN: compact FIELDS/HELP text; REA-POP: pop_comments_list.png]`
- **R-019 Footer.** Admin footer shows `Thank you for creating with WordPress.` and `Version 7.2`. Front theme footer varies with theme; Ipsum front capture did not show a footer before the viewport bottom. `[E: REA-POP: pop_media_grid.png, pop_comments_list.png; REA-ADMIN: settle_settings_general]`
- **R-020 Admin notices and validation.** Validation or status messages render in notice areas above content (e.g. settings saved, invalid e-mail/URL, `Permalink structure updated.`). Success state is also signaled by `?settings-updated=true` on admin settings redirects. `[E: CAP-FORMS: general_enable_reg_final.html, permalink_plain_final.html; REA-ADMIN: compact NOTE fields]`

---

## 5. Installer and Authentication State Machines

### 5.1 Fresh installation

- **R-021 Installer start.** An uninstalled site serving `/wp-admin/install.php` returns 200, title `WordPress › Installation`, and a language form (`action="?step=1"`, method POST, select `language` with 140+ locale options including `English (United States)`). `[E: CAP-INSTALL: install_get.hdr, install_lang_post.hdr, install_step1.html]`
- **R-022 Installer details.** After language selection, installer step 2 has form `action="install.php?step=2"` method POST with fields `weblog_title`, `user_name`, `admin_password`, `admin_password2`, `pw_weak` checkbox, `admin_email`, `blog_public` checkbox value `0`, `Submit` = `Install WordPress`, hidden `language=en_US`. Visible help says usernames may contain alphanumerics, spaces, underscores, hyphens, periods, and `@`; passwords may be left empty and one will be generated. `[E: CAP-INSTALL: install_step2.html]`
- **R-023 Installation completion.** Successful submission returns 200 title `WordPress › Installation` with heading/text `Success!`, `WordPress has been installed. Thank you, and enjoy!`, fields showing `Username` (the chosen admin username), `Password` with `Your chosen password.`, and a `Log In` link. Installer validation error strings and failure paths were not captured: UNKNOWN. `[E: CAP-INSTALL: install_submit.hdr, install_success.html]`
- **R-024 Fresh-site seed.** A fresh install creates the initial post `Hello world!`, page `Sample Page`, draft privacy page `Privacy Policy` (ID 3, selected as `page_for_privacy_policy`), default category `Uncategorized` (ID 1), and a default approved comment on `Hello world!` by `A WordPress Commenter`. The default front page displays latest posts. `[E: CAP-REST: rest/settings_auth.json; CAP-EXPORT: export_all_get.out; CAP-PUBLIC: public/*.hdr; REA-ADMIN: settle_front_logged_in; REA-POP: pop_comments_list.png]`

### 5.2 Login, cookies, and logout

- **R-025 Login screen.** `GET /wp-login.php` returns 200, title `Log In ‹ <Site Title> — WordPress`; fields include username/e-mail, password, `Remember Me`, submit `Log In`, lost-password link, and site link. The REA scenario filled `#user_login`, `#user_pass`, and clicked `#wp-submit`; success navigated to `/wp-admin/`. `[E: REA-LOGIN: fill_user, fill_pass, submit, dashboard_ready; CAP-AUTH: auth/wrong_pw.html; CAP-EXTRA]`
- **R-026 Login success.** Valid credentials return 302 to `/wp-admin/` (or redirect target); both username and e-mail address were accepted for login. `[E: CAP-AUTH: login_normal.hdr, email_login.hdr; REA-LOGIN: submit]`
- **R-027 Cookie names/attributes/expiry.** Login sets `wordpress_logged_in_<hash>`, `wordpress_<hash>` (paths `/wp-admin` and `/wp-content/plugins`), and `wordpress_test_cookie`; cookies are HttpOnly. Normal login expiry for logged-in authentication is 2 days; checking `Remember Me` extends it to 14 days. Exact cookie hash derives from site URL: UNKNOWN implementation detail, but stable per site. `[E: CAP-AUTH: normal_cookie.txt, remember_cookie.txt, login_normal.hdr, login_remember.hdr]`
- **R-028 Login errors.** Failed logins return 200 on `/wp-login.php` with:
  - `Error: The password you entered for the username <username> is incorrect. Lost your password?`
  - `Error: The username field is empty.`
  - `Error: The password field is empty.`
  `[E: CAP-AUTH: auth/wrong_pw.html, empty_user.html, empty_pass.html; CAP-EXTRA]`
- **R-029 Logout guard.** The admin-bar logout link includes `_wpnonce`. A logout request without a valid nonce returns 403, title `You are attempting to log out of <Site Title>`, text `You are attempting to log out of <Site Title>`, `Do you really want to log out?`, and a `log out` link carrying the nonce. A valid logout redirects to `/wp-login.php?loggedout=true&wp_lang=en_US`. The earlier capture `auth/logout_get.hdr` shows the 302 after a valid session logout; the no-nonce and bad-nonce 403 probes are saved in `CAP-EXTRA`. `[E: CAP-EXTRA; CAP-AUTH: auth/logout_get.hdr]`
- **R-030 Lost password request.** `GET /wp-login.php?action=lostpassword` shows `Lost Password`, explanatory text, and username/e-mail field. POST with an unknown account returns 200 `Error: There is no account with that username or email address.` POST with a valid account returns 200 `Error: The email could not be sent. Your site may not be correctly configured to send emails. Get support for resetting your password.` in this lab. The reset e-mail body, token, expiry, and reset form are UNKNOWN because mail could not be sent. `[E: CAP-AUTH: lost_get.hdr, lost_bad.html, lost_good.html; CAP-EXTRA]`
- **R-031 Registration disabled.** With `users_can_register` unset, `GET/POST /wp-login.php?action=register` redirects 302 to `/wp-login.php?registration=disabled`; that page shows `Error: User registration is currently not allowed.` `[E: CAP-AUTH: register.hdr, register_follow.hdr; CAP-EXTRA]`
- **R-032 Registration enabled.** With `users_can_register=1`, `GET /wp-login.php?action=register` returns 200, title `Registration Form ‹ <Site Title> — WordPress`, heading `Registration Form`, fields `user_login` (text), `user_email` (email), hidden `redirect_to`, submit `wp-submit` labeled `Register`, and text `Registration confirmation will be emailed to you.` plus `Log in | Lost your password?` and site link. Registration submission, validation, created-user state, and confirmation e-mail are UNKNOWN (not submitted). `[E: CAP-FORMS: register_enabled.html; CAP-FORMS: general_enable_reg_post.hdrs]`

---

## 6. Front-End Behavior (Ipsum Theme)

- **R-040 Home/latest posts.** `GET /` returns 200 with body classes including `home blog logged-in wp-theme-ipsum` for a logged-in admin. Site title links home. Navigation shows `Sample Page` and a parent page with child dropdown (`Spec Probe Page`). Posts render newest first as cards with title, date, categories, excerpt/content preview, and comment summary links such as `3 comments on Spec Probe Post · Join the conversation on Spec Probe Post ›` or `Be the first to comment on ... ›`. Private posts are visible to a logged-in administrator with title prefix `Private: `. Protected posts show a `Protected: ` title and a password form teaser. `[E: REA-POP: settle_front_populated DOM/screenshot; CAP-ACTIONS: actions/post_view.html, page_view.html, cat_view.html, tag_view.html]`
- **R-041 Single post.** `GET /?p=9` returns 200, title `Spec Probe Post – Bloodpress Lab`. It displays post title, `December 31, 2026 · Spec Category`, block content, `Tags: Spec Tag`, `Written by bpadmin`, comments heading `3 responses to “Spec Probe Post”`, comment list with author/date and `Edit`/`Reply` links when logged in, and `Leave a Reply` form. Body classes include `single single-post postid-9 single-format-quote wp-theme-ipsum`. `[E: REA-POP: settle_single_post_comments DOM/screenshot]`
- **R-042 Page rendering and hierarchy.** Pages exist as a parent/child tree (page ID 10 parent, ID 11 child). Front navigation displays the parent with a child dropdown. Search results include pages. Page body classes include the page slug/ID in single-page views per theme markup; exact full body-class list for pages was not printed, so treat additional classes as UNKNOWN. `[E: CAP-ACTIONS: actions/page_create.json, page_child.json, actions/page_view.html; REA-POP: settle_front_populated, settle_search_results; REA-EDITORS: settle_page_new]`
- **R-043 Search.** `GET /?s=Probe` returns 200, title `Search Results for “Probe” – Bloodpress Lab`, heading `Search results for: “Probe”`. It returns matching post `Spec Probe Post` and page `Spec Probe Page`, each with date, category (for the post), excerpt, and `Read more ›` link. Empty-result search capture exists at `CAP-ACTIONS: actions/search_none.html`; exact empty-result strings are UNKNOWN here. `[E: REA-POP: settle_search_results; CAP-ACTIONS: actions/search_probe.html, search_none.html]`
- **R-044 Archive routes.** Category, tag, and author archive routes return 200 HTML. Plain query/route specifics depend on permalinks; pretty archive paths were not verified because rewrites are absent. `[E: CAP-PUBLIC: public/cat.hdr, public/author.hdr; CAP-ACTIONS: cat_view.html, tag_view.html, author_view.html]`
- **R-045 Not-found page.** Unknown post ID `/?p=99999` returns HTTP 404, HTML title `Page not found – Bloodpress Lab`, heading `Page not found.`, body `The page you are looking for doesn't exist, or it has been moved. Please try searching using the form below.`, and a search form. Body class includes `error404`. `[E: REA-POP: settle_not_found; CAP-PUBLIC: public/404.hdr]`
- **R-046 Password-protected post, hidden state.** Anonymous `GET /?p=19` returns 200 with title visible (`Spec Protected – Bloodpress Lab`), prefix `Protected: `, text `This content is password-protected. To view it, please enter the password below.`, and a form with `post_password` input. Protected body content and marker are absent. The form posts to `/wp-login.php?action=postpass`. `[E: CAP-STATE: states/protected_anon.html, protected_anon.hdr; CAP-EXTRA]`
- **R-047 Post-password cookie flow.** Posting `post_password` to `/wp-login.php?action=postpass` returns 302 to the referring post (e.g. `/?p=19`) and sets `wordpress_test_cookie` and `wp-postpass_<hash>`. A wrong password still sets a `wp-postpass_*` cookie, but the subsequent `GET /?p=19` remains hidden and still shows the password form. A correct password clears the form and reveals the body. Cookie value is a password hash; exact algorithm is UNKNOWN and not needed. `[E: CAP-EXTRA; CAP-STATE: states/protected_post_bad.hdr, protected_post_ok.hdr, protected_wrong.html]`
- **R-048 Comment display.** On post 9, approved comments render with author, date, content, and `Edit`/`Reply` links for logged-in administrators; a threaded reply displays `In reply to <author>` and an indented/semantic reply relationship. The heading uses `N responses to “<title>”`. Pending comments are not shown as approved responses to visitors; the admin list shows them separately. `[E: REA-POP: settle_single_post_comments DOM/screenshot; REA-POP: pop_comments_list.png; CAP-COMMENTS]`
- **R-049 Anonymous comment form.** Form `id=commentform` class `comment-form`, method POST to `/wp-comments-post.php`; fields: required textarea `comment`, required text `author`, required email `email`, optional text `url`, checkbox `wp-comment-cookies-consent` value `yes` labeled `Save my name, email, and website in this browser for the next time I comment.`, submit `submit` labeled `Post Comment`, hidden `comment_post_ID=9` and `comment_parent=0`. Text: `Leave a Reply`, `Your email address will not be published. Required fields are marked *`, `Name`, `Email`, `Website`. `[E: CAP-EXTRA: comment area anon probe; REA-POP: settle_single_post_comments; CAP-FORMS form extraction]`
- **R-050 Logged-in comment form.** Form has only required `comment` textarea plus hidden `comment_post_ID`, `comment_parent`, and `_wp_unfiltered_html_comment_disabled` nonce; text `Logged in as <username>. Edit your profile. Log out?`. No name/email/URL fields. `[E: CAP-EXTRA: comment area admin probe; REA-POP: settle_single_post_comments DOM]`
- **R-051 Feed, sitemap, robots, embed endpoints.**
  - `/?feed=rss2` → 200 `application/rss+xml; charset=UTF-8`.
  - `/?feed=comments-rss2` → 200 `application/rss+xml; charset=UTF-8`.
  - `/?feed=atom` → 200 `application/atom+xml; charset=UTF-8`.
  - `/?feed=rdf` → 200 `application/rdf+xml; charset=UTF-8`.
  - `/?sitemap=index` → 200 `application/xml; charset=UTF-8`; `/?sitemap=posts` → 404 HTML in plain mode.
  - `/?robots=1` → 200 `text/plain; charset=utf-8`.
  - Embed post capture (`public/embed_post.hdr`) returns 200 HTML; the exact embed URL form was not retained, so route syntax is UNKNOWN. The oEmbed providers route returned 404 JSON in this environment; REST oEmbed routes `/oembed/1.0/embed` and `/oembed/1.0/proxy` exist in the route index. Exact feed item fields and pretty sitemap subroutes are UNKNOWN. `[E: CAP-PUBLIC: public/feed_*.hdr, sitemap.hdr, sitemap_posts.hdr, robots.hdr, embed_post.hdr, oembed_providers.hdr; CAP-REST: rest_index.json]`
- **R-052 Feed content setting.** Reading Settings controls feed content via `rss_use_excerpt` (default `0` = `Full text`; `1` = `Excerpt`). Feed item rendering details beyond the default capture are UNKNOWN. `[E: REA-ADMIN: settle_settings_reading; CAP-EXTRA: rss excerpt labels]`
- **R-053 Theme-switch rendering.** Switching active theme to Twenty Twenty-Five changes front body class from `wp-theme-ipsum` to `wp-theme-twentytwentyfive` and returns 200; switching back restores `wp-theme-ipsum`. `[E: CAP-STATE: statechanges/front_ipsum.hdr, front_tt5.hdr, front_changed.hdr, theme_activate_ui.hdr, theme_back_ui.hdr]`
- **R-054 Theme search and archives body classes.** Search body classes include `search search-results`; 404 includes `error404`. Home/single classes are listed in R-040/R-041. `[E: REA-POP: settle_search_results, settle_not_found, settle_front_populated, settle_single_post_comments]`
- **R-055 Front-end scripts/styles.** Front pages include WordPress core scripts/styles, theme styles, block styles, and emoji/embed scripts as observed in network. Do not copy them; clone only needs equivalent functional behavior and original assets. Specific script versions/hashes are implementation details, not requirements. `[E: REA-POP network; screenshots]`

---

## 7. Admin Screens and Behavior

### 7.1 Dashboard

- **R-060 Dashboard URL/title.** `GET /wp-admin/` returns 200, title `Dashboard ‹ <Site Title> — WordPress`. `[E: REA-LOGIN: settle; REA-ADMIN: settle_dashboard]`
- **R-061 Dashboard widgets.** Render a Welcome panel with four feature cards (`Author rich content with blocks and patterns`, `Customize your entire site with block themes`, `Switch up your site’s look & feel with Styles`, plus dismissal), `Site Health Status`, `At a Glance`, `Activity` (`Recently Published`, `Recent Comments`), `Quick Draft`, and `WordPress Events and News`. In this lab Events/News displayed `The WordPress Events and News feeds require JavaScript. An error occurred. Please try again.` `[E: REA-ADMIN: settle_dashboard, compact dashboard HEAD/NOTE/FIELDS]`
- **R-062 Dashboard screen options.** Checkboxes hide `dashboard_site_health`, `dashboard_right_now`, `dashboard_activity`, `dashboard_quick_press`, `dashboard_primary`; widget forms include Quick Draft `post_title`, `content`, `save`, comment reply `replycontent`, and Events location `community-events-location`. Submitting Quick Draft or Events location was not exercised: UNKNOWN. `[E: REA-ADMIN: compact dashboard FIELDS; settle_dashboard]`

### 7.2 Posts and Pages

- **R-063 Posts list screen.** `GET /wp-admin/edit.php` returns 200, title `Posts ‹ <Site Title> — WordPress`; filters include status links, search, category dropdown `cat`, month dropdown `m`, author, bulk actions, and filter button. Columns can include author, categories, tags, comments, date via Screen Options. Forms include `posts-filter`, `adv-settings`, quick-edit fields (`post_title`, `post_name`, `mm`, `jj`, `aa`, `hh`, `mn`, `post_author`, `post_password`). `[E: REA-ADMIN: settle_posts_list, compact posts_list; REA-POP: settle_posts_list_pop, screenshot pop_posts_list_pop.png]`
- **R-064 Posts list behavior.** Populated list loaded via admin-ajax and displayed the created posts. Exact quick-edit, row-action hover, bulk action, filter, search, pagination, and trash/restore clicks were not all exercised; treat those UI mechanics as UNKNOWN where not confirmed by REST/API evidence. `[E: REA-POP: settle_posts_list_pop DOM; REA-AJAX: step 6; CAP-STATE]`
- **R-065 Post editor screen.** `GET /wp-admin/post.php?post=9&action=edit` returns 200, title `Edit Post “Spec Probe Post” ‹ <Site Title> — WordPress`, body classes include `block-editor-page`, `post-php`, `post-type-post`. The block editor shows title `Spec Probe Post`, `Preview`, `Save`, categories, tags, featured image, excerpt, status `Published`, date, slug, author, template `Single Posts`, discussion `Open`, `Revisions 2`, and `Move to trash`. Text shows `6 words, 1 minute read time. Last edited 9 minutes ago.` The fallback text is `The block editor requires JavaScript. Please enable JavaScript in your browser settings, or install the Classic Editor plugin.` The editor issues REST GETs for comments (including `type=note`), templates, media, and users. `[E: REA-POP: settle_post_edit DOM/screenshot pop_post_edit.png and network events; REA-EDITORS: settle_post_new]`
- **R-066 New post/page editor.** `GET /wp-admin/post-new.php` returns 200 `Add New Post` block editor; `GET /wp-admin/post-new.php?post_type=page` returns 200 `Add New Page`. Both require JavaScript for the editor canvas. `[E: REA-EDITORS: page_post_new/settle_post_new, page_page_new/settle_page_new; screenshots settle_post_new.png, settle_page_new.png]`
- **R-067 REST post schema.** Observed `OPTIONS /wp/v2/posts` schema fields: `date`, `date_gmt`, `guid`, `id`, `link`, `modified`, `modified_gmt`, `slug`, `status`, `type`, `password`, `permalink_template`, `generated_slug`, `class_list`, `title`, `content`, `author`, `excerpt`, `featured_media`, `comment_status`, `ping_status`, `format`, `meta`, `sticky`, `template`, `categories`, `tags`. Create returns 201 with `Location: .../wp/v2/posts/<id>`. `[E: CAP-REST: rest/options_posts.json; CAP-ACTIONS: actions/post_create.hdr/json, post_update.json]`
- **R-068 Post create/update validation.** Invalid status in REST returns 400 `rest_invalid_param`, message `Invalid parameter(s): status`, detail `status is not one of publish, future, draft, pending, and private.` An unknown category ID does not reject creation: the created post (`Bad2`, ID 20) returned 201 with `categories: []`. `[E: CAP-STATE: states/invalid_status.json, states/invalid_category.json; CAP-FORMS post create JSON]`
- **R-069 Post list row/content fields.** Observed post objects include rendered and raw `title`, `content`, `excerpt`, `guid`, `link`, `slug`, `status`, `type`, `format`, `author`, `featured_media`, `comment_status`, `ping_status`, `sticky`, `template`, `meta.footnotes`, `categories`, `tags`, `class_list`, and `_links`. A clone should expose equivalent fields in REST. `[E: CAP-STATE: states/invalid_category.json; CAP-REST: rest/options_posts.json; CAP-ACTIONS: actions/post_create.json]`
- **R-070 Pages list and editor.** `GET /wp-admin/edit.php?post_type=page` returns 200 `Pages`; Quick Edit adds `post_parent`, `menu_order`, and `keep_private`. Page editor uses the same block editor with page-specific parent/order/template controls. `[E: REA-ADMIN: settle_pages_list, compact pages_list; REA-EDITORS: settle_page_new; REA-POP: settle_posts_list_pop (shared list shell)]`
- **R-071 Revisions and autosaves.** Revisions and autosaves are separate resources referenced by post; the editor reports `Revisions 2`. Creating an autosave/revision via REST is captured at `post_autosave`/`post_revisions`. Restore, compare, and UI autosave timing are UNKNOWN. `[E: CAP-ACTIONS: post_revisions.json, post_autosave.json, post_autosaves.json; REA-POP: settle_post_edit]`
- **R-072 Post format.** Post 9 has `format: "quote"` and the front body class `single-format-quote`; WXR exports a `post_format` term `Quote`. Default post format is `Standard` (`default_post_format` value `0`). `[E: REA-POP: settle_single_post_comments; CAP-EXPORT: export_all_get.out; CAP-FORMS: options-writing]`
- **R-073 Default categories/tags.** Posts may have categories and tags; term lists include `Spec Category` (ID 3) with child `Spec Child` (ID 4), and `Spec Tag` (ID 5). Uncategorized category is ID 1. `[E: CAP-ACTIONS: cat_create.json, cat_child.json, tag_create.json, ids.txt; CAP-EXPORT]`

### 7.3 Categories and Tags

- **R-074 Taxonomy list screens.** `GET /wp-admin/edit-tags.php?taxonomy=category` and `...taxonomy=post_tag` return 200, titles `Categories` and `Tags`. Screens provide Add form (`tag-name`, `slug`, `parent` for categories, `description`, submit `Add New Category`/`Add New Tag`), search, bulk actions, and columns name/description/slug/posts. `[E: REA-ADMIN: settle_categories, settle_tags, compact categories/tags]`
- **R-075 Term creation.** REST term creation returns 201 with `Location` headers: category ID 3, child category ID 4 (parent relationship), tag ID 5. Front term archives return 200. Delete/edit UI flows were not exercised: UNKNOWN. `[E: CAP-ACTIONS: cat_create.hdr/json, cat_child.hdr/json, tag_create.hdr/json; CAP-PUBLIC: public/cat.hdr]`

### 7.4 Media

- **R-076 Media Library grid.** `GET /wp-admin/upload.php` returns 200, title `Media Library`. Grid requires JavaScript (`The grid view for the Media Library requires JavaScript. Switch to the list view.` fallback). Populated view shows uploaded item `spec-pixel` as a tile, toolbar (`Add Media File`, list/grid switcher, `All media items`, `All dates`, `Bulk select`, `Search media`), Help, and Screen Options. Uploader drop zone text: `Drop files to upload`, `Select Files`, `Maximum upload file size: 2 MB.` `[E: REA-POP: settle_media_grid screenshot pop_media_grid.png; REA-ADMIN: settle_media_library, compact media_library FIELDS; REA-AJAX: step 10]`
- **R-077 Media list view.** `GET /wp-admin/upload.php?mode=list` returns 200 with a table view: columns include Author, Uploaded to, Date; filters type (`All media items`, Images, Audio, Video, Documents, Spreadsheets, Archives, Unattached, Mine), date, bulk select, search; row actions described as Edit, Delete Permanently, View, Copy URL, Download file, Attach. `[E: REA-POP: settle_media_list DOM; REA-ADMIN: settle_media_library, settle_media_add]`
- **R-078 Upload screen.** `GET /wp-admin/media-new.php` returns 200 title `Upload Media`; form `id=file-form` method POST to itself with file input `async-upload` and submit `html-upload`; maximum upload size is 2 MB in this lab. `[E: REA-ADMIN: settle_media_add, compact media_add; REA-POP: settle_media_grid]`
- **R-079 Media upload validation.** Multipart upload of a valid PNG to `/wp/v2/media` returns 201 with attachment metadata and `Location` header. Upload of `spec-bad.php` returns 500 `rest_upload_sideload_error` with message `Sorry, you are not allowed to upload this file type.` File type and size limits are enforced server-side; exact MIME allowlist and size-over-limit message are UNKNOWN. `[E: CAP-ACTIONS: actions/media_upload.hdr/json, media_bad.hdr/json; REA-ADMIN: media_add/settings_media]`
- **R-080 Attachment data.** Attachment ID 12 (`spec-pixel`, post type `attachment`, status `inherit`) appears in Media Library, REST `/wp/v2/media`, and WXR export with 2 postmeta entries. Its upload URL includes year/month storage. Metadata edit (alt text, caption, title), deletion, and attachment details modal save were not exercised: UNKNOWN. `[E: CAP-ACTIONS: actions/media_upload.json; CAP-REST: rest/media.json; REA-POP: settle_media_grid; CAP-EXPORT: export_all_get.out]`
- **R-081 Media modal/quick edit.** Help text describes an Attachment Details dialog with preview, quick edits that auto-save, previous/next navigation, and delete; exact dialog markup/behavior was not captured: UNKNOWN. `[E: REA-POP: settle_media_grid help text; REA-ADMIN: compact media_library]`

### 7.5 Comments

- **R-082 Comments admin list.** `GET /wp-admin/edit-comments.php` returns 200, title `Comments`. Populated view shows filter links `All (5) | Mine (2) | Pending (1) | Approved (4) | Spam (0) | Trash (0)`, search, bulk actions, comment type filter, columns Author/Comment/In response to/Submitted on, and row actions. Pending row has a red left border and pale warning background; menu bubble shows `1 Comment in moderation`. `[E: REA-POP: settle_comments_list screenshot pop_comments_list.png; REA-ADMIN: settle_comments, compact comments]`
- **R-083 Comment moderation fields.** The comments list provides reply/quick-edit forms with `replycontent`, `newcomment_author`, `newcomment_author_email`, `newcomment_author_url`, hidden `comment_ID`, `comment_post_ID`, `status`, bulk `delete_comments[]`, `action2`, `comment_type`, `s`. UI approval, spam, trash, quick-edit, and inline reply submissions were not all exercised; REST status changes were confirmed (hold → approve 200). `[E: REA-ADMIN: compact comments FIELDS; CAP-COMMENTS: comments_hold.json, approve.json]`
- **R-084 Comment create via REST.** Creating a comment returns 201 with `Location .../wp/v2/comments/<id>`. Empty content returns 400 `rest_comment_content_invalid` (`Invalid comment content.`). A nonexistent post returns 403 `rest_comment_invalid_post_id` (`Sorry, you are not allowed to create this comment without a post.`). Duplicate content by admin returns 409 `comment_duplicate` (`Duplicate comment detected; it looks as though you&#8217;ve already said that!`). A reply can set `parent` to an existing comment and returns 201. `[E: CAP-COMMENTS: comment_admin.json, comment_empty.json, comment_bad_post.json, dup_admin.json, reply.json]`
- **R-085 Anonymous comment moderation flow.** Submitting the front-end form within the rate window returned 302 to `/?p=9&unapproved=5&moderation-hash=<hash>#comment-5`; the comment was held (pending) and shown in the admin Pending row. A second immediate anonymous attempt returned 429 with HTML title `Comment Submission Failure` and text `You are posting comments too quickly. Slow down.` A bare duplicate attempt also returned 429 in the captured sequence. Exact flood interval is UNKNOWN. `[E: CAP-COMMENTS: anon_comment.hdr/html, anon_comment2.hdr, dup_comment.hdr/html; CAP-EXTRA]`
- **R-086 Comment state machine.** `new → approved` immediately for logged-in admin REST create; `new → hold (pending)` for anonymous moderated comment; `hold → approve` via REST status update 200; `new → duplicate error 409` for duplicate; rate-limited `429`. Spam/trash transitions via UI were not captured: UNKNOWN. `[E: CAP-COMMENTS: comment_admin.json, comment_hold.json, comments_hold.json, approve.json, dup_admin.json, anon_comment.hdr, dup_comment.hdr]`

### 7.6 Appearance: Themes, Site Editor, Fonts, Widgets/Menus

- **R-087 Themes screen.** `GET /wp-admin/themes.php` returns 200, title `Themes`; shows total `4`, active theme marked `Active: Ipsum` with `Customize`, and inactive themes `Twenty Twenty-Five`, `Twenty Twenty-Four`, `Twenty Twenty-Three` each with `Activate`, `Live Preview`, and `Theme Details`. Header has `Add Theme` and search. `[E: REA-ADMIN: settle_themes, compact themes; REA-POP: settle_themes_list; CAP-REST: rest/themes_auth.json]`
- **R-088 Theme activation.** Activating an inactive theme via its admin link returns 302 to `/wp-admin/themes.php?activated=true`; front end then uses that theme (verified `wp-theme-twentytwentyfive` and back to `wp-theme-ipsum`). REST theme records show `status: active|inactive`. An unconfirmed REST activation attempt returned 404; use admin-link flow as verified behavior and mark REST activation details UNKNOWN. `[E: CAP-STATE: statechanges/theme_activate_ui.hdr, theme_back_ui.hdr, front_changed.hdr, front_tt5.hdr, front_ipsum.hdr; CAP-REST: rest/themes_auth.json; CAP-EXTRA: REST theme probes]`
- **R-089 Add Themes screen.** `GET /wp-admin/theme-install.php?browse=popular` returns 200, title `Add Themes`, filter tabs, search, theme cards including `Ipsum`, `Twenty Twenty-Five`, `Hello Elementor`, `Astra`, `Twenty Twenty-Four`, `Kadence`, `Twenty Twenty-Three`, and upload form to `update.php?action=upload-theme` with file field `themezip` and submit `install-theme-submit`. The screen requires JavaScript for full installer behavior; install/upload/preview flows are UNKNOWN. `[E: REA-ADMIN: settle_theme_install, compact theme_install]`
- **R-090 Site Editor.** `GET /wp-admin/site-editor.php` returns 200, title `Index ‹ Template ‹ <Site Title> ‹ Editor — WordPress`, body classes include `site-editor-php block-editor-page wp-theme-ipsum`. Visible navigation: `Design`, `Customize the appearance of your website using the block editor.`, `Identity`, `Styles`, `Pages`, `Navigation`, `Patterns`, `Templates`, `Saved`; canvas includes `Use left and right arrow keys to resize the canvas. Hold shift to resize in larger increments.` REST exposes 11 templates, 8 template parts, 120 patterns, global styles, menus, sidebars/widgets, and font families for the theme. Editing/saving templates, global styles, navigation, or patterns was not exercised: UNKNOWN. `[E: REA-EDITORS: settle_site_editor, screenshot settle_site_editor.png; CAP-REST: rest/templates_auth.json, template_parts_auth.json, patterns_auth.json, global_styles_auth.json, menus_auth.json, sidebars_auth.json, widgets_auth.json, font_families_auth.json]`
- **R-091 Legacy Widgets route with block theme.** `GET /wp-admin/widgets.php` returns an error screen titled `WordPress › Error` with text `The theme you are currently using is not widget-aware, meaning that it has no sidebars that you are able to change. For information on making your theme widget-aware, please follow these instructions .` `[E: REA-EDITORS: settle_widgets_route]`
- **R-092 Legacy Menus route with block theme.** `GET /wp-admin/nav-menus.php` returns an error screen titled `WordPress › Error` with text `Your theme does not support navigation menus or widgets.` `[E: REA-EDITORS: settle_menus_route]`
- **R-093 Fonts screen.** `GET /wp-admin/font-library.php?p=%2Ffont-list` returns 200, title `Fonts ‹ <Site Title> — WordPress`, heading `Fonts` and a `Theme` context label; the screen says `This screen requires JavaScript. Enable JavaScript in your browser settings and reload the page.` Font list actions/settings are UNKNOWN. `[E: REA-ADMIN: settle_fonts, compact fonts]`
- **R-094 Theme File Editor.** `GET /wp-admin/theme-editor.php` returns 200, title `Edit Themes`; displays `Editing Ipsum (active)`, file selector `theme`, textarea `newcontent`, hidden `file`, submit `submit`, and warning notices including the CSS editor tip, minified stylesheet warning, and PHP error-save template text. No file was saved or edited. Save validation/error behavior is UNKNOWN. `[E: REA-ADMIN: settle_theme_editor, compact theme_editor]`

### 7.7 Plugins and Plugin Editor

- **R-095 Plugins screen.** `GET /wp-admin/plugins.php` returns 200, title `Plugins`; populated screen shows `All (2) | Inactive (2) | Recently Active (1) | Auto-updates Disabled (2)`, table columns including Plugin, Description, Automatic Updates, and rows `Akismet Anti-spam: Spam Protection` and `Hello Dolly` with `Activate | Delete | Show more details`. Bulk actions: Activate, Deactivate, Update, Delete, Enable Auto-updates, Disable Auto-updates. `[E: REA-POP: settle_plugins_list DOM; REA-ADMIN: settle_plugins, compact plugins]`
- **R-096 Plugin lifecycle via admin links.** Activating Hello Dolly returns 302 to `/wp-admin/plugins.php?activate=true&plugin_status=all&paged=1&s=`; deactivating returns analogous 302 with `deactivate=true`. REST plugin listing reports both plugins `inactive` in the restored state. A REST activation attempt for plugin `hello` returned 404 (`plugins_api_failed`); a bad status returned 400. REST activation/deactivation is not confirmed as usable; mark details UNKNOWN. `[E: CAP-STATE: statechanges/plugin_activate_ui.hdr, plugin_deactivate_ui.hdr, plugin_activate.hdr, plugin_badstatus.hdr; CAP-REST: rest/plugins_auth.json; REST plugins verify]`
- **R-097 Add Plugins screen.** `GET /wp-admin/plugin-install.php` returns 200, title `Add Plugins`, tabs/filters/search, plugin cards from the directory (e.g. Copyroom, Goodword, PMScripts, Animando, Kapiyo, Taselo, Aptnex), and upload form to `update.php?action=upload-plugin` with file field `pluginzip`, submit `install-plugin-submit`, hidden `tab`, search `s`, type select. Install/upload/activate-from-card flows are UNKNOWN. `[E: REA-ADMIN: settle_plugin_install, compact plugin_install]`
- **R-098 Plugin File Editor.** `GET /wp-admin/plugin-editor.php` returns 200, title `Edit Plugins`; `Editing Akismet Anti-spam: Spam Protection (inactive)`, plugin selector `plugin`, file selector, docs list, textarea `newcontent`, hidden `file`, submit `submit`, and PHP-error-save notice template. No edit was saved; save validation/error behavior is UNKNOWN. `[E: REA-ADMIN: settle_plugin_editor, compact plugin_editor]`

### 7.8 Users, Roles, Profile

- **R-099 Users list.** `GET /wp-admin/users.php` returns 200, title `Users`; columns Username, Name, Email, Role, Posts; filters All/Administrator/Editor/Author/Contributor/Subscriber (unused roles not listed in filter). Row actions include Edit, Delete, View, Send password reset; admin row has Edit/View. Populated list: `bpadmin` (Administrator, 5 posts), `speceditor` (Editor, 0 posts), `specsub` (Subscriber, 0 posts). `[E: REA-POP: settle_users_list DOM; REA-ADMIN: settle_users, compact users]`
- **R-100 Add User screen.** `GET /wp-admin/user-new.php` returns 200, title `Add User`; form `id=createuser` fields `user_login`, `email`, `first_name`, `last_name`, `url`, `pass1`, `pass2`, `pw_weak`, `send_user_notification`, `role`, submit `createuser`. Creating via UI was not exercised; REST user creation verifies data path. `[E: REA-ADMIN: settle_user_new, compact user_new; CAP-USERS]`
- **R-101 User REST create/delete/validation.** REST user create returns 201 with `Location .../wp/v2/users/<id>` (subscriber ID 2, editor ID 3, temporary ID 4). Delete returns 200. Duplicate username returns 500 `existing_user_login` (`Sorry, that username already exists!`). Invalid e-mail returns 400 `rest_invalid_param` with `Invalid email address.` Invalid role returns 400 `rest_user_invalid_role` (`The role superhero does not exist.`). `[E: CAP-USERS: user_sub.hdr, user_editor.hdr, temp_create.hdr, temp_delete.hdr, user_dup.json, user_bad_email.json, user_bad_role.json]`
- **R-102 Roles and role-based access.** Roles observed: Administrator, Editor, Author, Contributor, Subscriber. New-user default role is `Subscriber`. A logged-in Subscriber is redirected after login to `/wp-admin/profile.php`; `/wp-admin/` (Dashboard) and `/wp-admin/profile.php` return 200; `/wp-admin/options-general.php`, `/wp-admin/plugins.php`, `/wp-admin/users.php`, `/wp-admin/edit.php` (posts), `/wp-admin/edit-comments.php`, and `/wp-admin/upload.php` return 403. Editor-specific permissions were not tested: UNKNOWN. `[E: CAP-USERS: sub_login.hdr, sub_admin.hdr, sub_profile.hdr, sub_options.hdr, sub_plugins.hdr, sub_users.hdr, sub_edit.hdr, sub_edit_comments.hdr, sub_upload.hdr; CAP-FORMS: general default_role]`
- **R-103 Profile screen.** `GET /wp-admin/profile.php` returns 200, title `Profile`; sections `Personal Options`, `Name`, `Contact Info`, `About Yourself`, `Account Management`, `Application Passwords`; form `id=your-profile` action self with fields `syntax_highlighting`, `comment_shortcuts`, `admin_bar_front`, `infinite_scrolling`, `admin_color` radios, `locale`, `user_login`, `first_name`, `last_name`, `nickname`, `display_name`, `email`, `url`, `description`, `pass1`, `pass2`, `pw_weak`, hidden `user_id`, submit `submit`, plus nonce/color fields. Saving profile/password changes was not exercised: UNKNOWN. `[E: REA-ADMIN: settle_profile, compact profile; CAP-USERS: user_profile/sub_profile]`
- **R-104 Application Passwords.** Requesting an application password for subscriber ID 2 over HTTP returned 501 `application_passwords_disabled` (`Application passwords are not available.`). HTTPS authorization flow is UNKNOWN. `[E: CAP-USERS: app_pass_sub.hdr; CAP-USERS probe app_pass_sub]`
- **R-105 Author archive and posts count.** `/author/...` or author query returns 200, and Users list Posts count links to the author's posts. Users list showed 5 posts for `bpadmin`. `[E: CAP-PUBLIC: public/author.hdr; CAP-ACTIONS: author_view.html; REA-POP: settle_users_list]`

### 7.9 Tools, Import, Export, Privacy

- **R-110 Tools screen.** `GET /wp-admin/tools.php` returns 200, title `Tools`, heading `Tools`; shows `Categories and Tags Converter` with text `If you want to convert your categories to tags (or vice versa), use the Categories and Tags Converter available from the Import screen.` `[E: CAP-EXTRA live probe `/wp-admin/tools.php` 200; REA-ADMIN: settle_tools]`
- **R-111 Import screen.** `GET /wp-admin/import.php` returns 200, title `Import`; text `If you have posts or comments in another system, WordPress can import those into this site. To get started, choose a system to import from below:`. Listed importers: `Blogger`, `Categories and Tags Converter`, `LiveJournal`, `Movable Type and TypePad`, `RSS`, `Tumblr`, `WordPress`; each has `Install Now | Details` links. Footer text points to plugin directory if missing. Running an importer or installing one was not exercised: UNKNOWN. `[E: CAP-EXTRA live probe `/wp-admin/import.php` 200; REA-ADMIN: settle_import]`
- **R-112 Export form.** `GET /wp-admin/export.php` returns 200, title `Export`, heading `Export`; radio `content` values `all` (checked), `posts`, `pages`, `attachment`; filters:
  - Posts: `cat`, `post_author`, `post_start_date`, `post_end_date`, `post_status`.
  - Pages: `page_author`, `page_start_date`, `page_end_date`, `page_status`.
  - Media: `attachment_start_date`, `attachment_end_date`.
  - Hidden `download=true`; submit value `Download Export File`.
  - Date selects use `YYYY-MM` option values (e.g. `2026-12`, `2027-01`) plus `0` = `— Select —`.
  - Status options: `0` All, `publish` Published, `future` Scheduled, `draft` Draft, `pending` Pending, `private` Private. Author options: `0` All, `1` bpadmin.
  `[E: CAP-EXTRA live probe `/wp-admin/export.php`; REA-ADMIN: settle_export, compact export; CAP-EXPORT: export_posts_filtered.hdr]`
- **R-113 WXR download response.** Export requests return 200 with `Content-Type: text/xml; charset=UTF-8` and `Content-Disposition: attachment; filename=<sanitized-site-name>.WordPress.<YYYY-MM-DD>.xml` (observed `bloodpresslab.WordPress.2026-12-31.xml`). `[E: CAP-EXPORT: export_all_get.hdr, export_posts_get.hdr, export_posts_filtered.hdr; CAP-EXTRA]`
- **R-114 WXR format.** Root `<rss version="2.0">`; channel contains `title`, `link`, `description`, `pubDate`, `language`, `wxr_version`, `base_site_url`, `base_blog_url`, `author`, exported `category`/`tag`/`term` entries, and `generator`. Each `<item>` can contain `title`, `link`, `pubDate`, `dc:creator`, `guid`, `description`, `content:encoded`, `excerpt:encoded`, `wp:post_id`, `wp:post_date`, `wp:post_date_gmt`, `wp:post_modified`, `wp:post_modified_gmt`, `wp:comment_status`, `wp:ping_status`, `wp:post_name`, `wp:status`, `wp:post_parent`, `wp:menu_order`, `wp:post_type`, `wp:post_password`, `wp:is_sticky`, term `<category>` elements (`domain` = `category`, `post_tag`, `post_format`, `wp_theme`, etc.), `<wp:postmeta>`, and `<wp:comment>`. Attachments use `wp:post_type=attachment`, `wp:status=inherit`, and metadata entries. `[E: CAP-EXPORT: export_all_get.out, export_posts_only.out, export_posts_filtered.out]`
- **R-115 WXR export item selection (observed fixture).** `content=all` exported 14 items: 4 published posts, 1 pending post, 1 future post, 1 private post, 3 published pages, 1 draft page (`Privacy Policy`), 1 `wp_navigation` (`Main`), 1 `wp_global_styles` (`Custom Styles`, terms `wp_theme=ipsum`), and 1 attachment. `content=posts` exported 8 items: all 7 posts (published/pending/future/private, including protected post) plus attachment ID 12. A filtered posts request `content=posts&cat=3&post_author=1&post_start_date=2026-12&post_end_date=2026-12&post_status=publish` returned 2 items: `Spec Probe Post` (ID 9) and `spec-pixel` (attachment 12). Include related attachments for matched posts; exact attachment filter rule is UNKNOWN. Counts depend on site content and are not fixed defaults. `[E: CAP-EXPORT: export_all_get.out, export_posts_only.out, export_posts_filtered.out]`
- **R-116 Import/export round trip.** Not performed; exact WXR import behavior, ID remapping, duplicate handling, and attachment download are UNKNOWN. `[E: REA-ADMIN: settle_import; CAP-EXPORT]`
- **R-117 Privacy — Export Personal Data screen.** `GET /wp-admin/export-personal-data.php` returns 200, title `Export Personal Data`, heading `Export Personal Data`, intro text `This tool helps site owners comply with local laws and regulations by exporting known data for a given user in a .zip file.` Form `class=wp-privacy-request-form` method POST to self: required text `username_or_email_for_privacy_request`, checkbox `send_confirmation_email` value `1` (checked) labeled `Send personal data export confirmation email.`, submit `submit` value `Send Request`, hidden `action=add_export_personal_data_request`, hidden `type_of_action=export_personal_data`, `_wpnonce`, `_wp_http_referer`. `[E: CAP-PRIVACY: privacy/export_page.html; REA-ADMIN: settle_privacy_export, compact privacy_export]`
- **R-118 Privacy — Erase Personal Data screen.** `GET /wp-admin/erase-personal-data.php` returns 200, title `Erase Personal Data`; headings `Add Data Erasure Request`, fields identical in shape with hidden `action=add_remove_personal_data_request`, hidden `type_of_action=remove_personal_data`, `_wpnonce`. `[E: REA-ADMIN: settle_privacy_erase, compact privacy_erase; CAP-FORMS: privacy_erase_post.hdrs; CAP-EXTRA]`
- **R-119 Privacy request creation.** Submitting either request form returns 200 with notice `Confirmation request initiated successfully.` The request list row shows the e-mail address, actions `Download personal data` / `Downloading data...` / `Download personal data again` / `Download failed. Retry` / `Complete request` / `Show more details`, status `Pending`, relative age (e.g. `24 seconds ago`), next step `Waiting for confirmation`, and `Complete request`. List has filters (All/Pending/Confirmed/Completed/Cancelled/Failed) and Screen Options columns email/status/created_timestamp/next_steps. Confirmation link, email body, request completion, cancellation, download ZIP contents, and erasure behavior are UNKNOWN. `[E: CAP-FORMS: privacy_export_post.hdrs, privacy_erase_post.hdrs; CAP-PRIVACY: privacy/export_page.html; CAP-STATE; CAP-EXTRA]`
- **R-120 Privacy settings screen.** `GET /wp-admin/options-privacy.php` returns 200, title `Privacy`, heading `Privacy`, section `Privacy Settings`; requires JavaScript (`The Privacy Settings require JavaScript.`). Form actions present: `create-privacy-page` with submit `Create`; `set-privacy-page` with select `page_for_privacy_policy` (options `0 — Select —`, `3 Privacy Policy` selected, `2 Sample Page`, `10 Spec Probe Page`, `11 Spec Child Page`) and submit `Use This Page`. Creating/selecting a policy page through this UI was not exercised; current value is page 3. `[E: CAP-EXTRA: options-privacy probe; REA-ADMIN: settle_settings_privacy, compact settings_privacy; CAP-REST: rest/settings_auth.json]`

### 7.10 Settings Screens

- **R-130 General Settings fields.** `GET /wp-admin/options-general.php` returns 200, title `General Settings`; sections/fields: Site Title `blogname`, Tagline `blogdescription`, Site Icon controls, WordPress Address (URL) `siteurl`, Site Address (URL) `home`, Administration Email Address `new_admin_email` (note: confirmation e-mail required before active), Membership `users_can_register` labeled `Anyone can register`, New User Default Role `default_role`, Site Language `WPLANG`, Timezone `timezone_string`, Date Format radios + custom, Time Format radios + custom, Week Starts On `start_of_week`, submit `Save Changes` to `options.php` (`option_page=general`). `[E: REA-ADMIN: settle_settings_general, compact settings_general; CAP-EXTRA live probe options-general.php; CAP-FORMS]`
- **R-131 General Settings defaults.** Fresh defaults observed: Site Title `Bloodpress Lab`, Tagline empty, default role `subscriber/Subscriber`, language select English (United States) (selected value empty string; 140 options), timezone select displayed `UTC+0` with 474 options and REST `timezone` empty, date format `F j, Y` with custom field same, time format `g:i a`, start of week `Monday` (`1`), date radio choices `F j, Y`, `Y-m-d`, `m/d/Y`, `d/m/Y`, `d.m.Y`, custom; time choices `g:i a`, `g:i A`, `H:i`, custom. `[E: CAP-EXTRA; CAP-REST: rest/settings_auth.json; CAP-FORMS: general page fields]`
- **R-132 General Settings registration toggle.** POST `option_page=general` with `users_can_register=1` saves and enables the registration screen; omitting the checkbox disables it and restores the redirect to `registration=disabled`. `[E: CAP-FORMS: general_enable_reg_post.hdrs/final, general_disable_reg_post.hdrs, register_enabled.html; CAP-AUTH: register_follow.hdr]`
- **R-133 General Settings partial-post edge.** A POST to `options.php` with `option_page=general` that omitted `siteurl`, `home`, `new_admin_email`, `WPLANG`, `timezone_string`, date/time formats, and `start_of_week` returned 302 `settings-updated=true`, displayed notices `The email address entered did not appear to be a valid email address. Please enter a valid email address.`, `The WordPress address you entered did not appear to be a valid URL. Please enter a valid URL.`, and `The Site address you entered did not appear to be a valid URL. Please enter a valid URL.`, and reset date/time/start_of_week fields to empty/0. A client must submit the complete field set; do not treat omitted fields as “leave unchanged.” Site URL/e-mail remained usable after this test. `[E: CAP-FORMS: general_enable_reg_post.hdrs, general_enable_reg_final.html, settings_after_forms.json; CAP-FORMS: settings_fix.hdr/json]`
- **R-134 General Settings REST validation.** REST settings POST with invalid e-mail returns 400 `rest_invalid_param` (`Invalid parameter(s): email`, detail `Invalid email address.`, code `rest_invalid_email`). `posts_per_page=0` was accepted (200) and clamped to `1`; restoring `posts_per_page=10` returned 200. `[E: CAP-STATE: statechanges/settings_bad_email.hdr/json, settings_bad_posts.hdr/json, settings_restore.hdr, settings_restore2.hdr; CAP-REST: rest/options_settings.json, rest/settings_auth.json]`
- **R-135 REST settings schema/defaults.** `OPTIONS /wp/v2/settings` schema keys: `title`, `description`, `url`, `email`, `timezone`, `date_format`, `time_format`, `start_of_week`, `language`, `use_smilies`, `default_category`, `default_post_format`, `posts_per_page`, `show_on_front`, `page_on_front`, `page_for_posts`, `page_for_privacy_policy`, `default_ping_status`, `default_comment_status`, `site_logo`, `site_icon`. Schema defaults include `language: en_US`, `use_smilies: true`, `posts_per_page: 10`; fresh actual values: title `Bloodpress Lab`, description empty, url base, email admin address, timezone empty, date `F j, Y`, time `g:i a`, start_of_week `1`, language `en_US` in the fresh capture, use_smilies true, default_category 1, default_post_format `"0"`, posts_per_page 10, show_on_front `posts`, page_on_front 0, page_for_posts 0, page_for_privacy_policy 3, ping status `open`, comment status `open`, site_logo null, site_icon 0. After the partial form test, REST `language` returned empty string while the General screen still showed English (United States); exact en_US normalization is UNKNOWN. `[E: CAP-REST: rest/options_settings.json, rest/settings_auth.json; CAP-FORMS: settings_after_forms.json; CAP-EXTRA]`
- **R-136 Writing Settings.** `GET /wp-admin/options-writing.php` returns 200, title `Writing Settings`; sections `Writing Settings`, `Post via email`, `Update Services`. Fields/defaults: `default_category=1` (Uncategorized; select with 3 options), `default_post_format` Standard (`0`, 10 format options), `mailserver_url=mail.example.com`, `mailserver_port=110`, `mailserver_login=login@example.com`, `mailserver_pass` blank password, `default_email_category` Uncategorized, `ping_sites=https://rpc.pingomatic.com/`, submit `Save Changes`. Post-by-email behavior and validation are UNKNOWN. `[E: CAP-EXTRA live probe options-writing.php; REA-ADMIN: settle_settings_writing, compact settings_writing]`
- **R-137 Reading Settings.** `GET /wp-admin/options-reading.php` returns 200, title `Reading Settings`; fields: `show_on_front` radio `posts` checked vs static page; `page_on_front` and `page_for_posts` selects (0 `— Select —` first, pages available); `posts_per_page=10` labeled archive page count; `posts_per_rss=10`; `rss_use_excerpt` radio `0` Full text checked / `1` Excerpt; `blog_public` checkbox value `0` (unchecked = allow search engines) labeled `Discourage search engines from indexing this site`. Static front page and feed excerpt behavior beyond defaults are UNKNOWN. `[E: CAP-EXTRA live probe options-reading.php; REA-ADMIN: settle_settings_reading, compact settings_reading]`
- **R-138 Discussion Settings defaults.** `GET /wp-admin/options-discussion.php` returns 200, title `Discussion Settings`; sections `Discussion Settings`, `Avatars`. Observed defaults and controls:
  - Checked: `default_pingback_flag=1`, `default_ping_status=open`, `default_comment_status=open`, `require_name_email=1`, `show_comments_cookies_opt_in=1`, `thread_comments=1` with `thread_comments_depth=5`, `comments_notify=1`, `moderation_notify=1`, `wp_notes_notify=1`, `comment_previously_approved=1`, `show_avatars=1`.
  - Unchecked: `close_comments_for_old_posts` (days field `close_comments_days_old=14`), `comment_registration`, `page_comments` (`comments_per_page=50`, `default_comments_page=newest`, `comment_order=asc`), `comment_moderation`.
  - Other fields: `comment_max_links=2`, empty `moderation_keys`, empty `disallowed_keys`, `avatar_rating=G`, `avatar_default=mystery`, submit `Save Changes`.
  - Labels/avatar section: `Avatars`; avatar rating radio options include G; default avatar choices include Mystery. Saving changes and effects beyond observed defaults are UNKNOWN. `[E: CAP-EXTRA live probe options-discussion.php; REA-ADMIN: settle_settings_discussion, compact settings_discussion]`
- **R-139 Media Settings.** `GET /wp-admin/options-media.php` returns 200, title `Media Settings`; sections `Image sizes`, `Uploading Files`. Defaults: `thumbnail_size_w=150`, `thumbnail_size_h=150`, `thumbnail_crop=1` checked; `medium_size_w=300`, `medium_size_h=300`; `large_size_w=1024`, `large_size_h=1024`; `uploads_use_yearmonth_folders=1` checked; submit `Save Changes`. `Maximum upload file size: 2 MB` is shown on Media upload/grid; exact server limit source is UNKNOWN. `[E: CAP-EXTRA live probe options-media.php; REA-ADMIN: settle_settings_media, compact settings_media; REA-POP: settle_media_grid]`
- **R-140 Permalink Settings.** `GET /wp-admin/options-permalink.php` returns 200, title `Permalink Settings`; sections `Common Settings`, `Optional`. Radio `selection` options (in order): plain empty value (checked default), `/%year%/%monthnum%/%day%/%postname%/`, `/%year%/%monthnum%/%postname%/`, `/archives/%post_id%/`, `/%postname%/`, `custom`; text `permalink_structure`; optional `category_base`, `tag_base`, `wp_random_base`; form action `options-permalink.php`, method POST, `_wpnonce`, `_wp_http_referer`; submit `Save Changes`. `[E: CAP-EXTRA live probe options-permalink.php; CAP-FORMS: permalink form extraction; REA-ADMIN: settle_settings_permalinks, compact settings_permalinks]`
- **R-141 Permalink save/custom structure edge.** Saving custom `/archives/%post_id%` returns 302 `...options-permalink.php?settings-updated=true`; REST post link becomes `http://127.0.0.1:8088/archives/9`; `/archives/9/` returns 404; `/?p=9` returns 301 to `/archives/9`. Saving plain (empty `permalink_structure`) returns 302 and followed page notice `Permalink structure updated.`; post link returns `http://127.0.0.1:8088/?p=9`. Working rewrite behavior for pretty URLs is UNKNOWN; the generated-link/canonical-redirect behavior is confirmed. `[E: CAP-FORMS: permalink_custom_post.hdrs, permalink_plain_post.hdrs, permalink_plain_final.html; CAP-FORMS permalink_custom redirect probe]`
- **R-142 Connectors screen.** `GET /wp-admin/options-connectors.php` returns 200, title `Connectors`; headings `Connectors`, provider cards/sections `Akismet Anti-spam`, `Anthropic`, `Google`, `OpenAI`; note `This screen requires JavaScript. Enable JavaScript in your browser settings and reload the page.` Provider settings, authentication, and save behavior are UNKNOWN. `[E: REA-ADMIN: settle_settings_connectors, compact settings_connectors]`
- **R-143 Privacy Settings.** Covered by R-120. `[E: REA-ADMIN: settle_settings_privacy; CAP-EXTRA]`
- **R-144 REST settings update/access.** Unauthenticated `GET /wp/v2/settings` returns 401 `rest_forbidden` (`Sorry, you are not allowed to do that.`); authenticated returns 200. `[E: CAP-UNAUTH: unauth/get_settings.hdr/json; CAP-REST: rest/settings_auth.json]`

### 7.11 Site Health, Updates, About

- **R-150 Site Health screen.** `GET /wp-admin/site-health.php` returns 200, title `Site Health - Status`; tabs `Status` and `Info`; status headline `Site Health` and rating `Should be improved` after JavaScript tests complete. The page initially says `The Site Health check requires JavaScript.` and live-DOM shows `2 critical issues`, `5 recommended improvements`, `21 items with no issues detected` in this lab. `[E: REA-POP: settle_site_health_live screenshot pop_site_health_live.png; REA-ADMIN: settle_site_health, compact site_health]`
- **R-151 Site Health checks observed.**
  - Critical in lab: `The REST API encountered an error` (cURL error 7 to `http://127.0.0.1:8088` loopback) and `Your site could not complete a loopback request`.
  - Recommended in lab: `You should remove inactive plugins` (Security), `You should remove inactive themes` (Security), `A scheduled event has failed` (Performance), `Your website does not use HTTPS` (Security), `Unable to detect the presence of page cache` (Performance).
  - Passed examples: `Your version of WordPress (7.2) is up to date`, `Your site is running a recommended version of PHP (8.3.38)`, `Required and recommended modules are installed`, `PHP default timezone is valid`.
  - REST test resources captured: `background-updates`, `loopback-requests`, `https-status`, `dotorg-communication`, `authorization-header`, `page-cache`, and directory sizes. Directory sizes response includes `wordpress_size`, `themes_size`, `plugins_size`, `uploads_size`, `database_size`.
  - Info tab fields, copy-export button behavior, and running tests without JS are UNKNOWN. `[E: CAP-HEALTH: health/*.hdr; REA-POP: settle_site_health_live DOM/screenshot; CAP-EXTRA]`
- **R-152 Updates screen.** `GET /wp-admin/update-core.php` returns 200, title `WordPress Updates`; text `Current version: 7.2`, `You have the latest version of WordPress.`, sections `Plugins`, `Themes`; reinstall form to `update-core.php?action=do-core-reinstall` with hidden `version`, `locale`, submit `upgrade`. Triggering reinstall/update was not done: UNKNOWN. `[E: REA-ADMIN: settle_updates, compact updates]`
- **R-153 About screen.** `GET /wp-admin/about.php` returns 200, title `About`; headings `WordPress 7.2`, `Welcome to WordPress 7.2`, `Introducing Ipsum, the next default theme`, `Discover posts differently`, `React on notes`, `Modern icons in admin`, `Performance`, `Accessibility`, `And much more`, `Learn more about WordPress 7.2`. These are WP 7.2 feature highlights; detailed Notes/reactivity behavior is UNKNOWN. `[E: REA-ADMIN: settle_about, compact about]`

---

## 8. States and Transitions

### 8.1 Post lifecycle

| From / action | Request | Result | Evidence |
|---|---|---|---|
| Create draft | REST create, `status=draft` | 201, post ID 15, draft exists | `CAP-STATE: states/draft_create.hdr` |
| Draft → published | REST update `status=publish` | 200, visible on front | `CAP-STATE: states/draft_publish.hdr, front_changed.hdr` |
| Published → trash | REST update `status=trash` | 200, moved to trash | `CAP-STATE: states/draft_trash.hdr` |
| Trash → restore | REST update status back | 200, restored | `CAP-STATE: states/draft_restore.hdr` |
| Trash → permanent delete | REST DELETE with force | 200, deleted | `CAP-STATE: states/draft_delete.hdr` |
| Create pending | REST create `status=pending` | 201, post ID 16 | `CAP-STATE: states/pending_create.hdr` |
| Create future | REST create `status=future` | 201, post ID 17 | `CAP-STATE: states/future_create.hdr` |
| Create private | REST create `status=private` | 201, post ID 18 | `CAP-STATE: states/private_create.hdr` |
| Create password-protected | REST create with password, publish | 201, post ID 19 | `CAP-STATE: states/password_create.hdr/json` |
| Create with invalid status | REST create invalid status | 400 `rest_invalid_param` | `CAP-STATE: states/invalid_status.hdr/json` |
| Create with unknown category | REST create invalid category ID | 201, `categories: []`, post ID 20 | `CAP-STATE: states/invalid_category.hdr/json` |

- **R-160 Anonymous visibility.** Draft, pending, future, private, and unknown content return 404 anonymously. Logged-in administrators can open draft, pending, future, and private posts directly by ID (200) in the live visibility probe. `[E: CAP-STATE: states/draft_anon.html, pending_anon.html, future_anon.html, private_anon.html; CAP-EXTRA: visibility probe; REA-POP: settle_front_populated]`
- **R-161 Published visibility.** Published and password-unlocked posts return 200 on front; private posts are labeled `Private: ` for logged-in administrators. `[E: REA-POP: settle_front_populated; CAP-STATE: states/protected_*]`

### 8.2 Comment state machine

| From / action | Result | Evidence |
|---|---|---|
| Logged-in admin REST create | 201 approved comment | `CAP-COMMENTS: comment_admin.hdr/json` |
| REST create with `status=hold` | 201 held comment ID 3 | `CAP-COMMENTS: comment_hold.hdr/json, comments_hold.json` |
| REST reply with `parent` | 201 reply ID 4 (`In reply to ...`) | `CAP-COMMENTS: reply.hdr/json; REA-POP: pop_comments_list.png` |
| Hold → approve | 200 status approved | `CAP-COMMENTS: approve.hdr/json` |
| Duplicate admin comment | 409 `comment_duplicate` | `CAP-COMMENTS: dup_admin.hdr/json` |
| Anonymous form within flood window | 302 to post with `unapproved=<id>&moderation-hash=<hash>#comment-<id>`; row held/pending | `CAP-COMMENTS: anon_comment2.hdr; CAP-EXTRA` |
| Anonymous rapid submit | 429 HTML `Comment Submission Failure` / `You are posting comments too quickly. Slow down.` | `CAP-COMMENTS: anon_comment.hdr/html, dup_comment.hdr/html` |
| Empty content REST | 400 `rest_comment_content_invalid` | `CAP-COMMENTS: comment_empty.hdr/json` |
| Missing/invalid post REST | 403 `rest_comment_invalid_post_id` | `CAP-COMMENTS: comment_bad_post.hdr/json` |

### 8.3 Plugin/theme state machine

| Action | Result | Evidence |
|---|---|---|
| Activate Hello Dolly via admin link | 302 `plugins.php?activate=true&plugin_status=all&paged=1&s=`; plugin active until deactivated | `CAP-STATE: statechanges/plugin_activate_ui.hdr` |
| Deactivate Hello Dolly via admin link | 302 `plugins.php?deactivate=true...`; returns inactive | `CAP-STATE: statechanges/plugin_deactivate_ui.hdr; REST plugins verify` |
| REST activate plugin `hello` | 404 `plugins_api_failed` (not confirmed usable) | `CAP-STATE: statechanges/plugin_activate.hdr; CAP-EXTRA` |
| Invalid plugin status REST | 400 | `CAP-STATE: statechanges/plugin_badstatus.hdr` |
| Activate inactive theme via admin link | 302 `themes.php?activated=true`; front uses new theme | `CAP-STATE: statechanges/theme_activate_ui.hdr, front_tt5.hdr` |
| Reactivate Ipsum via admin link | 302 `themes.php?activated=true`; front uses Ipsum | `CAP-STATE: statechanges/theme_back_ui.hdr, front_ipsum.hdr` |

### 8.4 Privacy request state machine

| Step | Observed result | Evidence |
|---|---|---|
| Create export request | 200 notice `Confirmation request initiated successfully.` | `CAP-FORMS: privacy_export_post.hdrs/html; CAP-EXTRA` |
| Create erase request | 200 notice `Confirmation request initiated successfully.` | `CAP-FORMS: privacy_erase_post.hdrs/html` |
| Initial request row | Status `Pending`, next step `Waiting for confirmation`, download action visible | `CAP-FORMS` / privacy list probe |
| Confirmed/Completed/Cancelled/Failed | Not exercised: UNKNOWN | — |

### 8.5 Permalink and Site Health state changes

| Trigger | Observed result | Evidence |
|---|---|---|
| Save custom `/archives/%post_id%` | 302 `settings-updated=true`; REST link `/archives/9`; `/?p=9` → 301 `/archives/9`; `/archives/9/` → 404 in lab | `CAP-FORMS: permalink_custom_post.hdrs; CAP-EXTRA` |
| Save plain empty structure | 302; notice `Permalink structure updated.`; REST link `/?p=9` | `CAP-FORMS: permalink_plain_post.hdrs, permalink_plain_final.html` |
| Site Health page without JS | `The Site Health check requires JavaScript.` | `REA-ADMIN: settle_site_health` |
| Site Health after JS | `Should be improved`, 2 critical / 5 recommended / 21 passed in lab | `REA-POP: settle_site_health_live` |

---

## 9. Network Protocols, Formats, and Error Behavior

### 9.1 HTTP conventions and headers

- **R-170 Status code usage.** Observed: 200 normal HTML/JSON/XML/feeds; 201 REST create with `Location`; 301 canonical redirect after permalink change; 302 login/logout/plugin/theme/settings/comment-form redirects; 400 invalid REST param/comment content; 401 REST auth/permission; 403 invalid nonce, invalid comment post, subscriber admin restrictions, logout without nonce; 404 missing routes/posts/pretty URLs; 409 duplicate comment; 429 comment flood; 500 invalid upload type (wrapped as `rest_upload_sideload_error`), duplicate username (REST); 501 application passwords disabled over HTTP. `[E: CAP-STATE; CAP-COMMENTS; CAP-USERS; CAP-UNAUTH; CAP-AUTH; CAP-FORMS; CAP-EXTRA]`
- **R-171 Security/cache headers.** Typical front response headers include `X-Powered-By: PHP/8.3.38`, `X-Pingback: http://<host>/xmlrpc.php`, `Expires: Wed, 11 Jan 1984 05:00:00 GMT`, `Cache-Control: no-cache, must-revalidate, max-age=0, no-store, private`, `Link: <.../index.php?rest_route=/>; rel="https://api.w.org/"`, `Link: <.../wp/v2/posts/19>; rel="alternate"; title="JSON"; type="application/json"`, `X-Frame-Options: SAMEORIGIN`, `Content-Security-Policy: frame-ancestors 'self'`, and `Referrer-Policy: strict-origin-when-cross-origin`. Clone should send equivalent functional headers where applicable. `[E: CAP-STATE: states/protected_anon.hdr; CAP-ACTIONS headers]`
- **R-172 Cookie attributes.** Auth cookies HttpOnly; `wp-postpass_<hash>` path `/`; `wordpress_test_cookie` path `/`; session/logged-in cookies paths as R-027. `[E: CAP-AUTH: normal_cookie.txt, remember_cookie.txt; CAP-EXTRA]`

### 9.2 REST protocol and error catalog

- **R-173 REST request format.** Use query parameter or path routes under `/index.php?rest_route=/...`; JSON request/response bodies; authenticated private requests use the logged-in cookie jar plus `X-WP-Nonce` header. A fresh admin nonce was captured at `/tmp/bp_evidence/nonce.txt`. Without a valid nonce, cookie-authenticated requests return 403 `rest_cookie_invalid_nonce` (`Cookie check failed`). `[E: CAP-UNAUTH: unauth/badnonce.hdr/json; CAP-REST authenticated captures; REA-POP network]`
- **R-174 REST OPTIONS.** An OPTIONS request captured for `/wp/v2/posts` returns a route definition JSON with `namespace`, `methods`, `endpoints`, argument descriptions/types/enums/defaults, and schema; schemas were captured for posts, pages, comments, media, users, plugins, themes, settings, templates. `[E: CAP-UNAUTH: unauth/options.body; CAP-REST: rest/options_*.json]`
- **R-175 REST error shape.** Errors are JSON objects with `code`, `message`, and `data.status` (plus optional `data.params` / `data.details`). Observed codes/messages/statuses:

| Status | Code | Message / detail | Evidence |
|---|---|---|---|
| 400 | `rest_invalid_param` | `Invalid parameter(s): status` / `Invalid parameter(s): email`, detail `Invalid email address.` (`rest_invalid_email`) | `CAP-STATE: invalid_status.json, settings_bad_email.json` |
| 400 | `rest_comment_content_invalid` | `Invalid comment content.` | `CAP-COMMENTS: comment_empty.json` |
| 400 | `rest_user_invalid_role` | `The role superhero does not exist.` | `CAP-USERS: user_bad_role.json` |
| 400 | `rest_missing_callback_param` | `Missing parameter(s): kind, name` | `CAP-REST: rest/view_config.json` |
| 401 | `rest_cannot_create` | `Sorry, you are not allowed to create posts as this user.` | `CAP-UNAUTH: unauth/post_create.json` |
| 401 | `rest_forbidden` | `Sorry, you are not allowed to do that.` | `CAP-UNAUTH: unauth/get_settings.json; CAP-REST: settings.json, abilities.json` |
| 401 | `rest_cannot_read` | `Sorry, you are not allowed to access font families.` | `CAP-REST: rest/font_families.json` |
| 401 | `rest_cannot_read_global_styles` | `Sorry, you are not allowed to access the global styles on this site.` | `CAP-REST: rest/global_styles.json` |
| 401 | `rest_cannot_view` | `Sorry, you are not allowed to view menus.` / `...registered block patterns.` | `CAP-REST: rest/menus.json, patterns.json` |
| 401 | `rest_cannot_view_plugins` | `Sorry, you are not allowed to manage plugins for this site.` | `CAP-REST: rest/plugins.json` |
| 401 | `rest_cannot_view_themes` | `Sorry, you are not allowed to view themes.` | `CAP-REST: rest/themes.json` |
| 401 | `rest_cannot_manage_widgets` | `Sorry, you are not allowed to manage widgets on this site.` | `CAP-REST: rest/sidebars.json, widgets.json` |
| 401 | `rest_cannot_manage_templates` | `Sorry, you are not allowed to access the templates on this site.` | `CAP-REST: rest/templates.json, template_parts.json` |
| 403 | `rest_cookie_invalid_nonce` | `Cookie check failed` | `CAP-UNAUTH: unauth/badnonce.json` |
| 403 | `rest_comment_invalid_post_id` | `Sorry, you are not allowed to create this comment without a post.` | `CAP-COMMENTS: comment_bad_post.json` |
| 404 | `rest_no_route` | `No route was found matching the URL and request method.` | `CAP-UNAUTH: unauth/get_bad_route.json; CAP-REST: rest/view_config_auth.json` |
| 404 | `rest_post_invalid_id` | `Invalid post ID.` | `CAP-UNAUTH: unauth/get_missing.json` |
| 409 | `comment_duplicate` | `Duplicate comment detected; it looks as though you&#8217;ve already said that!` | `CAP-COMMENTS: dup_admin.json` |
| 500 | `rest_upload_sideload_error` | `Sorry, you are not allowed to upload this file type.` | `CAP-ACTIONS: actions/media_bad.json` |
| 500 | `existing_user_login` | `Sorry, that username already exists!` (`data: null`) | `CAP-USERS: user_dup.json` |
| 501 | `application_passwords_disabled` | `Application passwords are not available.` | `CAP-USERS: app_pass_sub.json` |
| 404 | `plugins_api_failed` | REST activation attempt for plugin `hello` | `CAP-STATE: statechanges/plugin_activate.hdr` |

- **R-176 Public REST resources.** Unauthenticated GET returns 200 for posts, pages, comments, users, categories, tags, types, taxonomies, statuses, media. It returns 401 for settings, themes, plugins, templates, template parts, global styles, patterns, menus, sidebars, widgets, font families, abilities. `[E: CAP-UNAUTH: unauth/*.hdr/json; CAP-REST: rest/*.hdr]`
- **R-177 REST collection pagination/shape.** Route documents captured for posts, pages, comments, media, users, plugins, themes, settings, templates include pagination args (`page` default 1, `per_page` default 10, min 1 max 100) and `context` values `view|embed|edit` on post collections. `[E: CAP-REST: rest/options_posts.json, options_pages.json, options_comments.json, options_media.json, options_users.json, options_plugins.json, options_themes.json, options_settings.json, options_templates.json]`
- **R-178 WP 7.2 abilities.** Authenticated abilities listing returned 7 abilities: `core/get-site-info`, `core/get-user-info`, `core/get-environment-info`, `core/settings-get`, `core/users-query`, `core/content-query`, `ipsum/get-design-guide`. Unauthenticated listing is 401 `rest_forbidden`. Ability invocation endpoint/protocol is UNKNOWN (not exercised). `[E: CAP-REST: rest/abilities_auth.json, rest/abilities.json; REA-ADMIN: settle_about; CAP-EXTRA]`
- **R-179 Batch endpoint.** `/batch/v1` exists in the REST index; request/response behavior was not exercised: UNKNOWN. `[E: CAP-REST: rest_index.json]`
- **R-180 CORS/preflight.** An OPTIONS route document was captured, but explicit CORS response headers (`Access-Control-Allow-Origin`, etc.) were not preserved. Exact CORS behavior is UNKNOWN. `[E: CAP-UNAUTH: unauth/options.body; CAP-EXTRA]`
- **R-181 Embed/oEmbed.** REST index exposes `/oembed/1.0/embed` and `/oembed/1.0/proxy`; direct provider route returned 404 JSON in this plain-permalink lab. Embed post HTML returned 200. Exact oEmbed discovery HTML and provider list are UNKNOWN. `[E: CAP-REST: rest_index.json; CAP-PUBLIC: public/embed_post.hdr, public/oembed_providers.hdr]`

### 9.3 XML-RPC

- **R-182 XML-RPC.** `POST /xmlrpc.php` accepts XML-RPC and returns `Content-Type: text/xml; charset=UTF-8`. `system.listMethods` returns an array including `system.multicall`, `system.listMethods`, `system.getCapabilities`, `demo.addTwoNumbers`, `demo.sayHello`, `pingback.ping`, `mt.*`, `metaWeblog.*`, and `wp.*`; the captured list has 80 method names (`xmlrpc/listmethods.xml`). `demo.sayHello` returns `<string>Hello!</string>`. A bad call with invalid credentials returns a fault with `faultCode` 403 and `faultString` `Incorrect username or password.`. Writing content over XML-RPC was not exercised: UNKNOWN. `[E: CAP-XMLRPC: xmlrpc/listmethods.hdr/xml, sayhello.hdr/xml, badcall.hdr/xml; CAP-EXTRA]`

### 9.4 Admin-ajax and form protocols

- **R-183 Admin-ajax.** Browser loads of the Posts list and Media grid issued `POST /wp-admin/admin-ajax.php` with HTTP 200. Request bodies/action names were not captured; clone may use its own async mechanism unless exact admin-ajax compatibility is required. Treat action names UNKNOWN. `[E: REA-AJAX: steps 6, 10; REA-POP network]`
- **R-184 Form conventions.** HTML forms use method POST or GET as captured:
  - Settings: POST `options.php` / `options-permalink.php` with `option_page`, `action=update`, nonce, referer.
  - Login: POST `/wp-login.php` with login/password/remember/redirect.
  - Comments: POST `/wp-comments-post.php` with `comment`, `author`, `email`, `url`, `wp-comment-cookies-consent`, `comment_post_ID`, `comment_parent`, submit.
  - Post password: POST `/wp-login.php?action=postpass` with `post_password`.
  - Privacy: POST to current privacy page with hidden action/type and nonce.
  - Export: GET `/wp-admin/export.php?download=true&content=...`.
  `[E: REA-LOGIN; CAP-FORMS; REA-ADMIN; CAP-EXTRA; CAP-PRIVACY; CAP-EXPORT]`

### 9.5 Email, Application Passwords, and external communication

- **R-185 Email-dependent features are unverified.** Lost password, new admin e-mail confirmation, registration confirmation, comment notifications, user creation notification, privacy confirmation, and privacy completion/download e-mails could not deliver mail. Error text for lost password and privacy request creation was captured, but message bodies, links, tokens, expiry, and retry behavior are UNKNOWN. `[E: CAP-AUTH: auth/lost_good.html; CAP-FORMS: privacy_export_post.hdrs; CAP-EXTRA]`
- **R-186 Application Passwords.** HTTP request to create an application password returns 501 `application_passwords_disabled` (`Application passwords are not available.`). HTTPS behavior and UI flow are UNKNOWN. `[E: CAP-USERS: users/app_pass_sub.hdr]`
- **R-187 Site Health external tests.** Site Health contacted WordPress.org (`dotorg-communication` 200) and tested loopback, background updates, HTTPS, authorization header, and page cache through `/wp-site-health/v1` routes. Directory sizes were returned with keys `wordpress_size`, `themes_size`, `plugins_size`, `uploads_size`, `database_size`. Exact remote protocol payloads are UNKNOWN. `[E: CAP-HEALTH: health/*.hdr; REA-POP: settle_site_health_live network]`

---

## 10. Permissions and Capability Matrix (Observed)

| Resource / screen | Anonymous | Subscriber | Administrator | Evidence |
|---|---|---|---|---|
| Front published content | 200 | 200 | 200 | `CAP-PUBLIC`; `REA-POP` |
| Draft content front | 404 | not tested | 404 captured | `CAP-STATE`; summary probes |
| Pending/future/private front | 404 | not tested | 200 | `CAP-STATE`; `REA-POP` |
| REST public lists (posts/pages/comments/users/media/terms) | 200 | not tested | 200 | `CAP-UNAUTH`; `CAP-REST` |
| REST private resources (settings/themes/plugins/templates/etc.) | 401 | not tested | 200 | `CAP-UNAUTH`; `CAP-REST` |
| REST create post | 401 `rest_cannot_create` | not tested | 201 | `CAP-UNAUTH`; `CAP-ACTIONS` |
| `/wp-admin/` Dashboard | redirect to login | 200 | 200 | `CAP-USERS: sub_admin.hdr` |
| `/wp-admin/profile.php` | redirect | 200 | 200 | `CAP-USERS: sub_profile.hdr` |
| `/wp-admin/options-general.php`, plugins, users, posts, comments, upload | redirect/403 | 403 | 200 | `CAP-USERS: sub_*.hdr`; `REA-ADMIN` |

- **R-190 Nonce/cookie authorization.** Cookie-authenticated REST requires a valid nonce; invalid nonce returns 403 even with a valid login cookie. Admin action links/forms carry nonces; missing logout nonce returns 403 confirmation page. `[E: CAP-UNAUTH: unauth/badnonce.json; CAP-EXTRA; CAP-AUTH]`
- **R-191 Editor/author/contributor permissions.** Not exercised except creation of an Editor user and the role labels; exact screen/REST permissions for Editor, Author, and Contributor are UNKNOWN. `[E: CAP-USERS: user_editor.hdr; REA-ADMIN: settle_user_new, settle_users; CAP-FORMS: general default_role options]`

---

## 11. Edge Cases and Validation Summary

- **R-195 Empty login fields.** Empty username and empty password produce distinct error strings and remain on `/wp-login.php` with 200. `[E: CAP-AUTH: empty_user.html, empty_pass.html; CAP-EXTRA]`
- **R-196 Duplicate comment vs flood.** Admin duplicate returns 409 `comment_duplicate`; rapid anonymous duplicate/flood returns 429 HTML `Comment Submission Failure`. A clone should distinguish REST duplicate from rate limit. `[E: CAP-COMMENTS: dup_admin.json, dup_comment.hdr/html, anon_comment.hdr/html]`
- **R-197 Invalid category does not fail post create.** Post creation with an unknown category ID returns 201 and empty `categories` array. `[E: CAP-STATE: states/invalid_category.json]`
- **R-198 Invalid status fails.** Post creation with an invalid status fails 400 with the allowed status enum in the error detail. `[E: CAP-STATE: states/invalid_status.json]`
- **R-199 Invalid upload type.** PHP upload is rejected with HTTP 500 `rest_upload_sideload_error`; clone should surface a clear file-type error. `[E: CAP-ACTIONS: actions/media_bad.json]`
- **R-200 Duplicate username.** REST user create duplicate returns 500 `existing_user_login`, not 409. `[E: CAP-USERS: user_dup.json]`
- **R-201 Empty/invalid comment post.** REST comment with empty content returns 400; missing/invalid post returns 403. `[E: CAP-COMMENTS: comment_empty.json, comment_bad_post.json]`
- **R-202 Wrong post password.** Sets a postpass cookie but does not reveal content; correct password reveals content. `[E: CAP-EXTRA; CAP-STATE: protected_wrong.html, protected_post_bad.hdr, protected_post_ok.hdr]`
- **R-203 Missing/bad nonce.** REST cookie auth with bad nonce returns 403 `rest_cookie_invalid_nonce`; logout without nonce returns 403 confirmation page. `[E: CAP-UNAUTH: unauth/badnonce.json; CAP-EXTRA]`
- **R-204 Settings numeric clamp.** `posts_per_page=0` is accepted and stored as 1, not rejected. `[E: CAP-STATE: settings_bad_posts.json; CAP-FORMS: settings_restore.hdr]`
- **R-205 Partial general settings POST.** Omitting fields in an `option_page=general` POST resets omitted date/time/week fields and triggers validation notices for blank e-mail/URL fields; submit complete forms. `[E: CAP-FORMS: general_enable_reg_post.hdrs, general_enable_reg_final.html, settings_after_forms.json]`
- **R-206 Pretty permalink without rewrites.** Custom structure generates `/archives/9` links and 301s `?p=9` to that path, but the lab server returns 404 for `/archives/9/`; plain mode continues to work with `?p=9`. `[E: CAP-FORMS: permalink_custom_post.hdrs; CAP-EXTRA]`
- **R-207 Empty categories/terms on new posts.** Post 20 `Bad2` appears on the front without a category label and exports with no category terms. `[E: CAP-STATE: invalid_category.json; REA-POP: settle_front_populated; CAP-EXPORT: export_all_get.out]`
- **R-208 Front-end comments and login state.** Anonymous comment form shows identity fields; logged-in admin form hides them and shows profile/logout links. Logged-in admin sees comment `Edit`/`Reply` links; anonymous view does not show edit controls. `[E: CAP-EXTRA; REA-POP: settle_single_post_comments]`
- **R-209 Site Health async.** Status counts only appear after JavaScript tests complete; without JS the screen shows the “requires JavaScript” message. `[E: REA-ADMIN: settle_site_health; REA-POP: settle_site_health_live]`
- **R-210 WXR date filter format.** Export date selects use `YYYY-MM`; arbitrary values such as `12` are not offered options. Filtered export uses the matching month range and status/author/taxonomy filters. `[E: CAP-EXTRA export probe; CAP-EXPORT: export_posts_filtered.out]`
- **R-211 Filtered export includes attachment.** A posts-only filtered export for post 9 returned the post and attachment 12; include associated attachment entries with matching posts; exact association/filter rule is UNKNOWN. `[E: CAP-EXPORT: export_posts_filtered.out]`

---

## 12. WP 7.2-Specific Features Observed

- **R-220 Default theme Ipsum.** Active theme slug `ipsum`; About highlights `Introducing Ipsum, the next default theme`; front body classes `wp-theme-ipsum`; 11 templates and 8 template parts exposed over REST/theme data. `[E: REA-ADMIN: settle_about; REA-POP: settle_front_populated; CAP-REST: rest/templates_auth.json, template_parts_auth.json]`
- **R-221 Notes.** About highlights `React on notes`; Discussion Settings includes checked `wp_notes_notify`; block editor asks REST for comments with `type=note&status=all`. Interactive notes UI and notification behavior are UNKNOWN. `[E: REA-ADMIN: settle_about; CAP-FORMS: discussion fields; REA-POP: post_edit network]`
- **R-222 New admin chrome.** About highlights `Modern icons in admin`; admin bar includes a search control with `Ctrl+K` hint in 7.2 screenshots. Exact command-palette actions are UNKNOWN. `[E: REA-ADMIN: settle_about; REA-POP: pop_media_grid.png]`
- **R-223 Connectors and Fonts.** Settings → Connectors lists Akismet Anti-spam, Anthropic, Google, OpenAI; Appearance → Fonts exists; both require JavaScript for full UI. Details UNKNOWN. `[E: REA-ADMIN: settle_settings_connectors, settle_fonts]`
- **R-224 Abilities API surface.** `/wp-abilities/v1` namespace exists and authenticated abilities list returned seven abilities; details/invocation UNKNOWN. `[E: CAP-REST: rest/abilities_auth.json, rest/abilities.json; rest_index.json]`
- **R-225 Random base field.** Permalink Settings includes an optional `wp_random_base` field alongside category/tag bases. Its semantics are UNKNOWN (not exercised). `[E: REA-ADMIN: settle_settings_permalinks; CAP-EXTRA]`

---

## 13. UNKNOWN Register

Each item below is **UNKNOWN** and must not be treated as confirmed behavior:

1. Exact internal database schema, table/column/index names, option serialization, transients, cron storage, file-system layout beyond `/wp-content/uploads` URLs. Reason: no source/DB access (black box).
2. Full behavior of installer validation failures, database connection errors, and re-running the installer after installation. Reason: only successful install captured.
3. Mail-dependent flows: lost-password e-mail body/token/reset form, new-admin-e-mail confirmation, registration confirmation, user notification, comment notifications, privacy confirmation/download/erase completion, e-mail failure retries. Reason: mail transport failed; no mail capture.
4. Application Passwords over HTTPS; REST authentication via Application Passwords; profile Application Passwords management UI. Reason: HTTP returned 501.
5. Working pretty-permalink rewrite behavior, `/wp-json/` routing, sitemap subroutes, oEmbed provider discovery/list, and any server configuration differences. Reason: lab lacks rewrite support; `/wp-json/` and sitemap posts returned 404.
6. Exact CORS/preflight headers and cross-origin behavior. Reason: only an OPTIONS route document was captured.
7. REST `/batch/v1`, ability invocation, and untested routes/HTTP methods/parameters among the 135 indexed routes. Reason: only selected endpoints exercised.
8. Full block editor interactions: block insertion/editing beyond capture, pattern insertion, global styles saving, template/template-part editing, navigation editing in Site Editor, revision compare/restore, autosave restore, preview, publish scheduling UI, sticky/password/private UI toggles, classic fallback. Reason: mostly screen/load probes.
9. Admin list interactions: row hover actions, Quick Edit save, bulk actions, status/search/date/author filters, screen option persistence, pagination, list view toggles. Reason: only forms and populated views captured; admin-ajax actions not captured.
10. Comments UI actions: approve/reply/quick edit/spam/trash via admin screen, comment pagination/navigation, comment editing screen, pingbacks/trackbacks, notes reactions. Reason: REST moderation and list view captured; many UI controls not clicked.
11. Media details modal, alt text/caption/title editing, attachment edit screen, media deletion, attaching/unattaching, copy URL/download behavior, list/grid view switch behavior. Reason: only upload and list/grid loads captured.
12. Theme installation/upload/preview/customize/live preview, theme file editor save and validation, plugin installation/upload/update/delete/auto-update, plugin editor save and validation, Hello Dolly lyric effect, Akismet settings/behavior. Reason: not exercised.
13. Fonts and Connectors settings, saving, authentication, and data storage. Reason: screens require JS and were not interacted with.
14. Site Health Info tab, copy/export output, individual troubleshooting actions, and behavior with JavaScript disabled. Reason: only Status tab and REST checks captured.
15. Import execution, importer installation, WXR round trip, Categories and Tags Converter, upload/download of WXR, duplicate/ID remapping behavior. Reason: not exercised.
16. Privacy confirmation e-mail flow, completing/cancelling requests, downloading export ZIP, erasing data, status filters and bulk actions. Reason: only request creation/list row captured.
17. User creation UI, password reset UI/e-mail, user deletion/reassignment, Editor/Author/Contributor permissions, profile save/password changes, application password UI, infinite scrolling option effect, admin color scheme appearance. Reason: only REST creation/validation, profile fields, and subscriber 403s captured.
18. Static front page and posts page behavior, feed excerpt behavior changes, post-by-email, update services/ping behavior, comment moderation rules/keywords, avatar display variations, date/time format custom values, timezone/DST effects. Reason: defaults and some validation captured; changed-setting behaviors not exercised.
19. Custom permalink rewrite behavior with a working server; `wp_random_base` behavior; canonical redirects for all post types/archives. Reason: no rewrite support; only post 9 plain/custom tested.
20. XML-RPC write methods (`wp.*`, `metaWeblog.*`, `mt.*`, pingback) and authentication over XML-RPC beyond `demo.sayHello` and bad-credentials fault. Reason: only listMethods, demo call, and fault captured.
21. Front-end feed/sitemap full XML content, search with no results exact text, archive titles, category/tag/author archive pagination, theme footer/header details beyond screenshots, responsive/mobile behavior, browser back/forward state, and accessibility tree differences. Reason: not fully inspected.
22. Admin-ajax action names/payloads; command palette (`Ctrl+K`); admin Notes UI; screen option persistence; any localStorage/sessionStorage or client-side state. Reason: not captured.
23. Behavior under load, concurrent edits, security hardening beyond observed headers/nonces, and multi-user real-time changes. Reason: out of scope.

---

## 14. Post-Study Restoration Check

Before this spec was finalized, the lab state was restored and rechecked:

- Active theme: `ipsum` (`REST /wp/v2/themes/ipsum` → 200 `active`; `twentytwentyfive` → 200 `inactive`). `[E: REST verify probe; REA-POP front body class]`
- Plugins: `akismet/akismet` inactive, `hello` inactive (`GET /wp/v2/plugins` → 200). `[E: REST plugins verify probe]`
- Site title `Bloodpress Lab`, description empty, email admin address, posts_per_page 10, date format `F j, Y`, time format `g:i a`, start_of_week 1, show_on_front `posts`, comment/ping status `open`. `[E: CAP-FORMS: settings_fix.json; REST verify probe]`
- Permalinks: plain `?p=9`; `/archives/9/` 404 and `/wp-json/` 404 remain environment-specific. `[E: CAP-FORMS: permalink_plain_final.html; REST verify probe]`
- `users_can_register` disabled again (registration route redirects to `registration=disabled`). `[E: CAP-FORMS: general_disable_reg_post.hdrs; CAP-AUTH: register_follow.hdr]`
- Test fixture content (posts 9–20, pages 10–11, media 12, comments, users 2–3, categories 3–4, tag 5, privacy requests) remains in the disposable lab only. It is evidence context, not seed data for a clean clone.
