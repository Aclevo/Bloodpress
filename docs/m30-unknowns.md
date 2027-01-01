# M30 unknowns — resolved with WordPress 7.2 evidence

Lab: WordPress 7.2 at `http://127.0.0.1:8088`. Raw captures are in `evidence/w-evidence/m30/`.
Earlier guesses are replaced where observed. Remaining gaps stay marked UNKNOWN.

## Summary

| Item | What is now known | What is still UNKNOWN | Raw evidence |
| --- | --- | --- | --- |
| Block editor labels/markup | HTML placeholders and visible labels; block types REST gating and 116 types; block markup round trip | Exact per-block inserter/toolbar strings loaded only in JS | `m30/block_editor_labels.txt`, `m30/block_editor_rest.txt` |
| Revisions/diff/restore | Revision REST fields; server diff classes; restore redirect, revision count, bad nonce 403 | Exact param for comparing two revisions; restore nonce action name | `m30/revisions_*.txt`, `m30/revision_compare_data.txt` |
| Preview | Link has no token; logged-in admin can preview; logged-out preview is refused | Non-admin logged-in preview details | `m30/preview.txt` |
| Scheduling | Future stays future over ~1 minute; near/past dates publish at create; cron event publishes after due | Exact cutoff; missed-schedule UI notices | `m30/scheduling_*.txt` |
| Comments admin | Notices and inline reply captured in `m32`; role access to `edit-comments.php` captured in `m31` | Non-admin comment action permission results | `evidence/m32/comments/`, `m31/roles_http.txt` |
| Site Editor templates | Screen text, `/template` route, template names/descriptions, Add Template, Search | Preview copy and template edit flow | `m30/site_editor_screen.txt`, `m30/site_editor_templates_screen.txt` |

## Block editor

Observed in `m30/block_editor_labels.txt` and `m30/block_editor_rest.txt`:

- Server HTML for `post-new.php` contains `titlePlaceholder:"Add title"` and
  `bodyPlaceholder:"Type / to choose a block"`.
- The HTML has `Image URL`, `Search`, `Blocks`, `Remove`, `Group`, `Preview`, `Publish`,
  `Update`, `Add Media`, `Document`, `Block`, `Settings`, `Saved`.
- The guessed strings `Add paragraph`, `Add heading`, `Add image`, `Add list`, `Add quote`,
  `Image URLs, one per line`, `One column per line`, `One row per line`, `Write title`,
  `Duplicate`, `Move up`, `Move down`, `Ungroup` were not in the server HTML.
- Browser `post-new.php` text includes `Add Post`, `No title`, `· Post`, `Save draft`,
  `Preview(opens in a new tab)`, `Publish`, `Open publish panel`; the link modal has
  `Insert/edit link`, `URL`, `Link Text`, `Open link in a new tab`, `Search`, `Cancel`.
- `/wp/v2/block-types` returns `401` without auth with `rest_block_type_cannot_view` and
  `Sorry, you are not allowed to manage block types.`; with auth it returns 116 blocks with
  name, title and attributes.
- A saved post with `<!-- wp:paragraph -->` markup kept the raw markup and rendered HTML.
- Still UNKNOWN: exact per-block inserter and toolbar labels. WordPress loads those strings
  from JS, not from the server HTML.

## Revisions, diff and restore

Observed in `m30/revisions_compare_restore.txt`, `revisions_restore_and_compare.txt`, `revision_compare_data.txt`:

- REST revisions with `context=view` omit raw fields. `context=edit` returns raw
  `title.raw`, `content.raw`, `excerpt.raw` and keys `_links,author,content,date,date_gmt,excerpt,guid,id,meta,modified,modified_gmt,parent,slug,title`.
- Revision rows have `date` and `date_gmt`, author `0`, parent post id, and slug like
  `<postid>-revision-v1`.
- `revision.php?revision=<id>` returns `200` with title `Revisions ‹ ...` and server-rendered
  diff rows with `diff-added` and `diff-removed` classes.
- Page data has `"from":"0","to":"<revision>"`. Probes with `to=`, `compare=` and `from=`
  did not change the server-rendered from/to pair or diff result. The UI compares revisions
  from client-side data.
- Restore URL is `revision.php?revision=<id>&action=restore&_wpnonce=<nonce>`.
  - Valid GET returns `302` to `post.php?post=<id>&action=edit&message=5&revision=<id>`.
  - Revision count grows from 2 to 3 and content is restored.
  - Bad nonce returns `403` with title `An error occurred.` and message `The link you followed has expired.`
- Still UNKNOWN: exact query parameter WordPress UI uses for two-revision compare, and the
  restore nonce action name. The existing `restore_revision` name was not verified.

## Preview

Observed in `m30/preview.txt`:

- `get_preview_post_link` and the editor preview link use `?p=<id>&preview=true`. The link has
  no preview token.
- Logged-out draft without preview: `404`.
- Logged-in admin with `preview=true`: `200`, draft is shown.
- Logged-out with `preview=true`: `404` with title `Page not found`.
- Logged-out with `preview=true&preview_id=<id>&preview_nonce=<valid>`: `403` with title
  `WordPress › Error` and message `Sorry, you are not allowed to preview drafts.` Wrong
  nonce also gives `403`.
- Published post with `preview=true`: `301`.
- Still UNKNOWN: preview behaviour for logged-in non-admin roles.

## Scheduled publishing

Observed in `m30/scheduling.txt`, `scheduling_threshold.txt`, `scheduling_cron_publish.txt`:

- REST create with `status:future` and a far date (2030) returns `201` with status `future`.
  Logged-out `GET /?p=<id>` before due returns `404`.
- REST create with `status:future` and a past date (2020) returns `201` and publishes at once.
- Near-future threshold test: at `now=12:39:52`, date `+50s` returned `publish`; dates `+70s`
  and `+90s` returned `future`. The cutoff is around one minute; the exact boundary was not
  found.
- `GET /wp-cron.php` after the future date passes changes the post from `future` to `publish`
  (status `200`), and `GET /?p=<id>` then returns `200`.
- A front-page request before or after due does not publish a due future post. The cron
  option holds a `publish_future_post` event with the post id and due timestamp.
- Still UNKNOWN: exact near-future cutoff value and missed-schedule admin notices.

## Comments admin

- The m32 captures in `evidence/m32/comments/` settle action links, redirect flags and notices:
  `1 comment approved.`, `1 comment marked as spam. Undo`,
  `1 comment restored from the spam.`, `1 comment moved to the Trash. Undo`,
  `1 comment restored from the Trash.`. Inline reply posts to `admin-ajax.php` with
  `action=replyto-comment` and returns `WP_Ajax_Response` XML. Empty content returns
  `Please type your comment text.`.
- The earlier guess `Comment approved.` is wrong; use the m32 texts above.
- Role access observed in `m31/roles_http.txt`: `edit-comments.php` returns `200` for
  administrator, editor, author and contributor, and `403` for subscriber.
- Still UNKNOWN: comment action results for non-admin roles. Author and contributor lack
  `moderate_comments` in `m31/role_capabilities.txt`, but the lab did not click action URLs
  as those roles.

## Site Editor templates

Observed in `m30/site_editor_screen.txt` and `m30/site_editor_templates_screen.txt`:

- Site Editor URL is `/wp-admin/site-editor.php`. Page text: `Design`,
  `Customize the appearance of your website using the block editor.`, nav items `Identity`,
  `Styles`, `Pages`, `Navigation`, `Patterns`, `Templates`, `Saved`.
- The Templates route is singular: `/wp-admin/site-editor.php?p=%2Ftemplate`
  (`/wp_template` showed a not-found message).
- Templates list text: `Templates`, `Add Template`, search field with placeholder `Search`,
  `Saved`; cards show template names and descriptions, with `Author` and `Ipsum`.
- Template names seen: All Archives, All Archives Sidebar, Index, Index Sidebar, Page: 404,
  Pages, Pages No Title, Pages Sidebar, Search Results, Single Posts, Single Posts Sidebar.
- Example descriptions: `Displays any archive, including posts by a single author, category, tag, taxonomy, custom post type, and date. This template will serve as a fallback when more specific templates (e.g. Category or Tag) cannot be found.`;
  `Displays when a visitor views a non-existent page, such as a dead link or a mistyped URL.`
- Still UNKNOWN: template preview text and the template edit/save flow labels.
