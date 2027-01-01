# w-evidence summary — WordPress 7.2 lab

Evidence-only job on branch `docs/w-evidence` (base `ea067a4`). The lab used disposable
containers `bp-wp` (WordPress 7.2, `http://127.0.0.1:8088`) and `bp-db` (MariaDB 10.11).
Mail was captured by a lab-only mu-plugin, not by repo code. No WordPress files are in the
repo. Raw captures are text files under `evidence/w-evidence/`.

## Known, unknown and where to look

| Area | What is now known | What is still UNKNOWN | Where the answer lives |
| --- | --- | --- | --- |
| Mail | Approved-comment mail goes to the post author on approval, with exact subject/body/headers | None for this mail | `evidence/w-evidence/mail/approved_comment_notification.txt`, `docs/m32-evidence.md` |
| Privacy | No new privacy behaviour in this capture; M32 core scope still valid | Third-party privacy plugins/erasers | `docs/m32-evidence.md`, `docs/privacy-unknowns.md` |
| M29 Site Icon | Settings markup/labels; link sizes 32/192/apple-touch; no 180 link; `/favicon.ico` 404; remove keeps files | Non-square crop/resize rule; size validation messages | `docs/m29-unknowns.md`, `evidence/w-evidence/m29/site_icon_*.txt` |
| M29 Application Passwords | Profile UI; REST create/list/introspect/delete; Basic auth; 401 bodies | Profile AJAX nonce/actions; expiry; empty-name validation; list `last_used` refresh | `docs/m29-unknowns.md`, `evidence/w-evidence/m29/application_passwords_*.txt` |
| M29 Fonts | Screen URL/tabs/THEME list; REST font collections/families | Activation/save; front CSS or theme.json effect | `docs/m29-unknowns.md`, `evidence/w-evidence/m29/fonts_*.txt` |
| M29 Connectors | Core screen URL/text/provider list; installed provider shows `Set up` | Provider setup dialog, API key/OAuth, save/storage, outbound calls | `docs/m29-unknowns.md`, `evidence/w-evidence/m29/connectors_*.txt` |
| M29 Import | Screen links; WXR upload form; result, duplicate and invalid-WXR text; created post/page/term/comment | Attachments/other item types; author mapping text; full export-import round trip | `docs/m29-unknowns.md`, `evidence/w-evidence/m29/import_*.txt` |
| M30 Block editor | Placeholders, visible labels, REST block-types gating/116 types, block markup round trip | Exact per-block inserter/toolbar labels | `docs/m30-unknowns.md`, `evidence/w-evidence/m30/block_editor_*.txt` |
| M30 Revisions | REST edit raw fields; server diff classes; restore 302/revision count; bad nonce 403 | Two-revision compare param; restore nonce action name | `docs/m30-unknowns.md`, `evidence/w-evidence/m30/revision*.txt` |
| M30 Preview | Link has no token; logged-in admin preview 200; logged-out preview 404/403 | Non-admin logged-in preview details | `docs/m30-unknowns.md`, `evidence/w-evidence/m30/preview.txt` |
| M30 Scheduling | Future over ~1 min stays `future`; near/past date publishes at create; cron publishes at due | Exact cutoff; missed-schedule notices | `docs/m30-unknowns.md`, `evidence/w-evidence/m30/scheduling_*.txt` |
| M30 Comments admin | M32 action links/notices and inline reply; screen access for author/contributor/editor | Non-admin comment action permission results | `docs/m30-unknowns.md`, `evidence/m32/comments/`, `evidence/w-evidence/m31/roles_http.txt` |
| M30 Site Editor | Screen text; `/template` route; template names/descriptions; Add Template/Search | Preview copy and template edit/save flow | `docs/m30-unknowns.md`, `evidence/w-evidence/m30/site_editor_*.txt` |
| M31 Roles | Full caps; screen statuses; refusal title/messages; REST codes; contributor forced publish stays `pending`; own published edit 403 | Non-admin comment action checks | `docs/m31-unknowns.md`, `evidence/w-evidence/m31/role*.txt`, `roles_http.txt`, `refusal_messages.txt`, `contributor_*.txt` |
| M31 Timezone/DST | 473 named zones; no `gmt_offset` select; Paris CET/CEST; `<time>` offset; feed pubDate UTC | Posts list and comments admin date display | `docs/m31-unknowns.md`, `evidence/w-evidence/m31/timezone_*.txt` |
| M31 Date tokens | Defaults; `S`, `z`, `U`, `c`, `r`, escapes; ` at ` separator | None for tested tokens | `docs/m31-unknowns.md`, `evidence/w-evidence/m31/date_tokens_and_formats.txt` |
| M31 Avatars | Gravatar URL/default/rating contract; `show_avatars=0` removes images; admin screen locations | Exact admin-bar SVG fallback markup | `docs/m31-unknowns.md`, `evidence/w-evidence/m31/avatar*.txt` |
| M31 Moderation | Content-only link count `>=`; moderation/previous approval; keys; disallowed trash; admin bypass; 429 flood text | `comment_max_links=0`; disallowed key outside content | `docs/m31-unknowns.md`, `evidence/w-evidence/m31/moderation_rules_clean.txt` |
| M31 Settings pages | Pending counts match; static front body classes/no comment form; feed excerpt/full/default/count | None for tested cases; feed cap above 100 | `docs/m31-unknowns.md`, `evidence/w-evidence/m31/*.txt` |
| REST oEmbed | `/providers` 404; auth-required proxy; YouTube/Vimeo live data; unknown URL 404; local embed | Full trusted provider set; cache expiry | `docs/rest-unknowns.md`, `evidence/w-evidence/rest/oembed_*.txt` |
| REST Batch/CORS | 207; decoded JSON objects; item headers; schema; any Origin reflected with credentials; no Origin omits ACAO | `require-all-validate` abort on validation error; OPTIONS without Origin | `docs/rest-unknowns.md`, `evidence/w-evidence/rest/batch_*.txt` |
| REST OPTIONS/directories/global styles/abilities/export | Schemas, live directory data, gating errors, global styles malformed 400, abilities list/categories/missing 404, export zip headers/entries, entity route shapes | Other validation branches; full ability outputs; full entity lists | `docs/rest-unknowns.md`, `evidence/w-evidence/rest/*.txt` |
| M26 Editors/Install/Update | Exact nonce names; save redirect/notice/no `.bak`; wrong nonce 200 notice; upload forms; error/success/overwrite strings; core re-install form/result/URL/cleanup | Unsafe archive checks; unwritable-file text; re-install failure notice/result option | `M26_NOTES.md`, `evidence/w-evidence/m26/*.txt` |

## Implied code changes (not made)

These changes follow from the observed evidence. Do not treat unknown items as settled.

### M29

1. Site Icon: emit `<link rel="icon" sizes="32x32">` from the 150x150 attachment, `<link rel="icon" sizes="192x192">` from the 300x300 attachment, and `<link rel="apple-touch-icon">` without `sizes` from the 300x300 attachment; remove the guessed 180x180 icon link.
2. Site Icon: return 404 for `/favicon.ico` even when a Site Icon is set; remove the guessed `/favicon.ico` serving path.
3. Site Icon: store original plus 150x150 and 300x300 derived files; on remove set option `site_icon` to 0 and keep the attachment and derived files. Match General Settings button ids/data attributes and description text.
4. Application Passwords: change response shape to `uuid` (UUID), `app_id` empty string, local `created` with no `Z`, 6 groups of 4 password characters, and `_links.self`. Omit `password` from list. Add `introspect` with `last_used`/`last_ip`. Use the captured 401 `rest_not_logged_in` body for bad/revoked credentials and `{"deleted":true,"previous":{...}}` for delete. Match profile labels, table columns, reveal text and `Revoke all application passwords`.
5. Fonts: move the screen to `/wp-admin/font-library.php?p=%2Ffont-list` with tabs `Library`, `Upload`, `Install Fonts` and `THEME` family list/active counts/`Update`; gate `/wp/v2/font-families` to auth and return `[]` for a theme without custom families; add the `google-fonts` collection shape. Leave activation save/front-end behaviour unknown.
6. Connectors: change screen to `/wp-admin/options-connectors.php`, Settings > Connectors menu, and the captured text/provider names/descriptions/actions. Core shows no API key field or save endpoint; remove the local connected-flag save guess unless a later capture supports it. Leave provider setup/auth UNKNOWN.
7. Import: list the real importer plugins with `Install Now | Details` links and WordPress `Run Importer`; use the captured step 1 form fields/action/max size, result text, duplicate text and invalid-WXR error; create post/page/category/tag/comment and skip existing posts/pages with the captured message. Leave attachments and author mapping unknown.

### M30

8. Block editor: use `Add title` and `Type / to choose a block`; use `Insert/edit link`, `URL`, `Link Text`, `Open link in a new tab`, `Image URL`, `Save draft`, `Preview(opens in a new tab)`, `Open publish panel`; stop claiming the unobserved `Add paragraph` and per-line placeholder strings as WordPress copy. Keep `wp:paragraph` block markup. Gate `/wp/v2/block-types` with `401 rest_block_type_cannot_view` and the captured message.
9. Revisions: expose raw fields for `context=edit`; use slug `<postid>-revision-v1` and author 0; restore returns `302` to `post.php?post=<id>&action=edit&message=5&revision=<id>`; bad nonce returns `403` with `An error occurred.` / `The link you followed has expired.`; compare diff rows use `diff-added`/`diff-removed`.
10. Preview: remove the preview token from preview links; use `?p=<id>&preview=true`. Allow logged-in users who can edit the post to preview; make logged-out preview return 404 or 403 with the captured message; redirect published-post preview with 301.
11. Scheduling: replace the on-request publish check with a scheduled `publish_future_post`-style event. Keep a future post hidden (404) before due; publish on the scheduled event after due; publish immediately in the create response when the date is in the past or within about one minute of now.
12. Comments admin: use the M32 notice texts (`1 comment approved.` and so on) and inline reply AJAX shape; let author, contributor and editor open `edit-comments.php` (200) instead of blocking with an admin-only screen check. Confirm the non-admin action guard from a new capture before changing it.
13. Site Editor: use the singular `/template` route; use the captured screen text, template names/descriptions, `Add Template`, `Search`, `Author`/`Ipsum` and `Saved`.

### M31

14. Roles: update role caps from `m31/role_capabilities.txt`; change the refusal title to `WordPress › Error`; use the exact per-screen refusal messages; keep Author pages 403, Author own posts 200 and other posts 403, Contributor own pending 200 and own published 403; keep contributor forced admin publish as `pending` after 302 `message=8`.
15. Roles REST: keep author/contributor list filtered to own posts (contributor returns `[]` with `context=edit`); return `403 rest_forbidden_context` for subscriber `context=edit`; use `rest_cannot_edit`, `rest_cannot_publish`, `rest_cannot_create` with captured messages; allow author/editor publish and deny contributor publish.
16. Timezone/DST: replace fixed guessed offsets with the 473 named `timezone_string` options and real DST rules for zones such as `Europe/Paris` (winter +01:00, summer +02:00); remove the `gmt_offset` select from General Settings to match WordPress 7.2; render `<time datetime="...offset">` for posts; render feed `pubDate` in RFC 2822 UTC.
17. Date tokens: add `S`, `z`, `U`, `c`, `r` and backslash escapes to the formatter; use the ` at ` separator observed in the custom format output; keep defaults `F j, Y` and `g:i a`.
18. Avatars: replace inline SVG avatars with Gravatar URLs (`secure.gravatar.com/avatar/<hash>?s=<size>&d=<default>&r=<rating>`), 2x `srcset`, `avatar avatar-<size> photo` class, and the observed default/rating mappings (`mm`, `blank`, omitted `d`, `retro`, `r=g`/`r=pg`). With `show_avatars=0`, remove avatar images on all admin screens and the admin bar, using the SVG icon fallback. Show avatars on comments, users, plugins, posts list, dashboard and the front admin bar.
19. Moderation: count links in comment content only, not the author URL; hold when link count `>= comment_max_links`; hold on `comment_moderation=1`; apply previous-approved rule to new commenters; hold on `moderation_keys` in content, author name or email; trash on `disallowed_keys` in content; let moderators bypass; add the 429 flood response text.
20. Static front page: add `home`, `wp-singular`, `page-template-default`, `page`, `page-id-<id>` body classes; suppress comment form and pingback on the static front even when the page allows them; keep `?page_id=` and `?p=` working.
21. Feeds: cut excerpt at about 55 words, strip HTML, end with `[&#8230;]`; in full mode keep the excerpt in `<description>` and add `<content:encoded>` with HTML; keep default 10 items and apply `posts_per_rss` without the guessed low cap.

### REST

22. oEmbed: keep `/oembed/1.0/providers` as 404 `rest_no_route`; make `/oembed/1.0` a namespace index; require auth for `/oembed/1.0/proxy` with `401 rest_forbidden` and the captured message; return live-shaped YouTube/Vimeo data and iframes when available, `404 oembed_invalid_url` / `Not Found` for unknown URLs, and the rich local embed shape with `data-secret`.
23. Batch: return `207 Multi-Status`; decode item bodies as JSON objects; include only item headers (`Allow` or `[]`); accept only `POST/PUT/PATCH/DELETE` items (GET returns 400 with the captured message); enforce maxItems 25 and `validation` enum; return item validation errors with `rest_invalid_param`, `params`, `details`.
24. CORS: reflect any `Origin` with `Access-Control-Allow-Credentials: true`, the captured methods list and `Vary: Origin`; omit `Access-Control-Allow-Origin` on GET without `Origin` instead of returning `*`; mirror this on OPTIONS preflight.
25. OPTIONS/directories: publish the captured `block-directory/search` and `pattern-directory/patterns` arg schemas, block-directory item schema, pattern-directory auth `401 rest_pattern_directory_cannot_view` message, live directory item fields, and empty `args: []` for export. Add `kind`/`name` required args and schemas for `entity-actions`/`entity-fields`.
26. Global styles: return the captured revisions list shape and theme variations shape; validate non-object `settings`/`styles` with `400 rest_invalid_param` and `rest_invalid_type` details; keep accepted writes behavior.
27. Abilities: return the captured ability/category key shapes and 7 core abilities; use `404 rest_ability_not_found` / `Ability not found.` for a missing ability. Leave per-ability outputs and permission error body as UNKNOWN.
28. Export/navigation/entity: require auth with `401 rest_cannot_export_templates` and `rest_cannot_create` messages; return export `Content-Disposition: attachment; filename=<theme>.zip` and `Content-Type: application/zip`; return navigation fallback `{"id":5,"_links":{...}}`; use `400 rest_missing_callback_param` with `Missing parameter(s): kind, name`; return `kind`, `name`, `actions`/`fields`, `script_modules` and the captured action/field keys.

### M26

29. Editor nonces: set plugin editor action to `edit-plugin_<plugin>`, theme editor to `edit-theme_<stylesheet>_<file>`, plugin upload to `plugin-upload`, theme upload to `theme-upload`.
30. Editor save: redirect to `plugin-editor.php?a=1&plugin=...&file=...` or `theme-editor.php?a=1&theme=...&file=...`; show `File edited successfully.`; create no `.bak`; on wrong nonce return HTTP 200 with `There was an error while trying to update the file. You may need to fix something and try updating again. nonce_failure`, not a 403 expired page.
31. Upload: use action URLs `update.php?action=upload-plugin` / `upload-theme`, fields `pluginzip` / `themezip`, submit names `install-plugin-submit` / `install-theme-submit` with value `Install Now`; use the captured plugin/theme error and success strings; accept a folder such as `Bad Folder`; show the overwrite screen for an existing slug.
32. Core re-install: use the form action `update-core.php?action=do-core-reinstall`, fields `version`, `locale`, submit `upgrade` with value `Re-install version <version>`, and the captured progress/success text; download the official `https://downloads.wordpress.org/release/wordpress-<version>-no-content.zip` URL; clean the temporary `wp-content/upgrade/` files; remove the guessed `bloodpress_update_url` source and `bloodpress_last_core_reinstall` result record unless a later capture supports them. Leave failure text UNKNOWN.

### Mail

33. Send the approved-comment notification to the post author when a held comment is approved, with the captured subject `[<site name>] Comment: "<post title>"`, body lines and Trash/Spam links, and From/Reply-To/Content-Type headers.
