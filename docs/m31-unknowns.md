# M31 unknowns — resolved with WordPress 7.2 evidence

Lab: WordPress 7.2 at `http://127.0.0.1:8088`. Raw captures are in `evidence/w-evidence/m31/`.
Observed results replace the earlier role and settings guesses. Remaining gaps stay UNKNOWN.

## Summary

| Item | What is now known | What is still UNKNOWN | Raw evidence |
| --- | --- | --- | --- |
| Roles and refusal | Full role caps; direct URL statuses; refusal title/messages; REST codes; contributor forced publish becomes `pending`; own published edit 403 | Non-admin comment action checks | `m31/role_capabilities.txt`, `roles_http.txt`, `refusal_messages.txt`, `contributor_*.txt` |
| Timezone and DST | 473 named zones; no `gmt_offset` select; Paris CET/CEST offsets; `<time>` with offset | Posts list and comments admin date display | `m31/timezone_options.txt`, `timezone_format_outputs.txt` |
| Date tokens | Defaults and token outputs including `S`, `z`, `U`, `c`, `r`, escapes; ` at ` separator | None for tested tokens | `m31/date_tokens_and_formats.txt` |
| Avatars | Gravatar URL contract, defaults/ratings, `show_avatars=0` removes images on front and admin screens | Exact admin-bar SVG fallback markup | `m31/avatar_rendering.txt`, `avatars_admin_screens.txt` |
| Moderation rules | Link count uses content only and holds at `>=`; manual moderation; previous approval; keys; admin bypass; 429 flood text | `comment_max_links=0`; disallowed key outside content | `m31/moderation_rules_clean.txt` |
| Pending count | Dashboard and `pending-count` match after approve/spam/trash | None for tested actions | `m31/pending_counts.txt` |
| Static front page | `/` renders chosen page with home/page body classes; no comment form or pingback on front; `?page_id=` and `?p=` work | None for tested case | `m31/static_front_page.txt` |
| Feeds | Excerpt ~55 words without HTML; full mode adds `content:encoded`; default 10 items; 500 setting returns all 18 items | Cap above 100; HTML cutting details | `m31/feed_excerpt.txt`, `static_front_and_feeds.txt` |

## Roles and refusal

Observed in `m31/role_capabilities.txt` and `roles_http.txt`:

- Administrator has all listed caps. Editor has `upload_files`, `edit-comments.php` access,
  `manage_categories`, `edit_others_posts`, `edit_pages`, `moderate_comments`, but lacks
  `manage_options`, `list_users`, `edit_users`.
- Author has `edit_posts`, `edit_published_posts`, `publish_posts`, `upload_files`,
  `delete_posts`, `delete_published_posts`, but lacks `edit_pages` and `edit_others_posts`.
- Contributor has `edit_posts`, `delete_posts`, `read` only. Contributor lacks `publish_posts`,
  `upload_files`, `edit_published_posts`, `moderate_comments`.
- Subscriber has `read` only.
- HTTP results:
  - Author: `edit.php` 200 (own rows only), `post-new.php` 200, pages list/new 403,
    `edit-comments.php` 200, `upload.php` 200, `options-general.php`/`plugins.php`/`themes.php`/`import.php`/`options-privacy.php` 403, `users.php` 403, `tools.php?page=export` 404, other user's `post.php` 403, own posts `post.php` 200.
  - Contributor: `edit.php` 200 (own rows only), `post-new.php` 200, pages 403,
    `edit-comments.php` 200, `upload.php` 403, other user's `post.php` 403.
  - Contributor own pending post `post.php` 200; own published post `post.php` 403
    (`WordPress › Error`, `Sorry, you are not allowed to edit this item.`).
  - Editor: posts/pages 200, `edit-comments.php` 200, `upload.php` 200, `options-general.php`/`users.php` 403.
  - Subscriber: posts, pages, comments, upload, options, users all 403.
- Refusal title is `WordPress › Error` (HTML `WordPress &rsaquo; Error`), not Bloodpress.
  Messages: generic `Sorry, you are not allowed to access this page.`; page list/new
  `You need a higher level of permission. Sorry, you are not allowed to edit posts in this post type.`;
  `post.php` other item `Sorry, you are not allowed to edit this item.`; `users.php`
  `You need a higher level of permission. Sorry, you are not allowed to list users.`
- REST results:
  - Author list `context=edit` returns only own post ids, `200`; editing admin post returns
    `403` `rest_cannot_edit` and `Sorry, you are not allowed to edit this post.`; create
    publish works and update own draft to publish works.
  - Contributor list `context=edit` returns `200` with `ids=[]`; editing others returns
    `403 rest_cannot_edit`; creating with `status=publish` returns `403 rest_cannot_publish`
    and `Sorry, you are not allowed to publish posts in this post type.`
  - Subscriber list `context=edit` returns `403 rest_forbidden_context` and
    `Sorry, you are not allowed to edit posts in this post type.`; create returns
    `403 rest_cannot_create`.
  - Editor list returns all posts; edit others returns `200`; create/update publish work.
- Contributor forced publish on the admin path (`post.php` with `post_status=publish&publish=Publish` on own draft) returns `302` to `post.php?post=79&action=edit&message=8`; DB status becomes `pending`. The edit screen has no publish button.
- Still UNKNOWN: comment action URLs for non-admin roles.

## Timezone mapping and DST

Observed in `m31/timezone_options.txt` and `timezone_format_outputs.txt`:

- General Settings has `<select id="timezone_string" name="timezone_string">` with 473 named
  zone options grouped by continent. No `gmt_offset` select was found on the WordPress 7.2
  General page. Description text mentions a city or a UTC offset.
- With `Europe/Paris`: `2026-01-15 12:00 UTC` renders as `13:00 CET (+01:00)`;
  `2026-07-15 12:00 UTC` renders as `14:00 CEST (+02:00)`. DST is applied.
- Single post `<time>` element: `<time datetime="2026-07-15T12:00:00+02:00">July 15, 2026 at 12:00 pm</time>`
  with date format `F j, Y \a\t g:i a`.
- Feed `<pubDate>` uses RFC 2822 UTC, for example `Fri, 01 Jan 2027 12:35:33 +0000`, not the
  configured display format.
- REST `date` and `date_gmt` were both `2026-07-15T12:00:00` in this capture.
- Still UNKNOWN: posts list and comments admin date display. Those rows were not captured.

## Date/time format tokens

Observed in `m31/date_tokens_and_formats.txt`:

- Defaults: `date_format=F j, Y`, `time_format=g:i a`.
- Tokens work: `F M m n d j Y y l D H G h g i s a A S z U c r` and backslash escapes.
- Sample values for `2026-03-08 07:05:09 UTC`: `S=>th`, `z=>66`, `U=>1772953509`,
  `c=>2026-03-08T07:05:09+00:00`, `r=>Sun, 08 Mar 2026 07:05:09 +0000`, `\e\s\c=>esc`.
- `get_the_date` gives `March 8, 2026`; `get_the_time` gives `7:05 am`.
- Custom format `F j, Y \a\t g:i a` gives `March 8, 2026 at 7:05 am`.
- Stored `post_date` and `post_date_gmt` were both `2026-03-08 07:05:09` for that UTC test.

## Avatars

Observed in `m31/avatar_rendering.txt` and `avatars_admin_screens.txt`:

- Defaults: `avatar_default=mystery`, `avatar_rating=G`, `show_avatars=1`.
- `get_avatar` returns a Gravatar `<img>`:
  `https://secure.gravatar.com/avatar/<hash>?s=<size>&d=<default>&r=<rating>`.
  - `mystery` uses `d=mm`; `blank` uses `d=blank`; `gravatar_default` omits `d`; `identicon`, `wavatar`, `monsterid`, `retro`, `robohash` use their names.
  - Rating `G` uses `r=g`; `PG` uses `r=pg`.
  - `srcset` adds a 2x URL, and class is `avatar avatar-<size> photo`.
- With `show_avatars=0`, Gravatar image count is 0 on comments, users, plugins, dashboard,
  posts list and front admin bar. The admin bar shows an SVG icon instead.
- With avatars on, images appear on `edit-comments.php`, `users.php`, `plugins.php`,
  `edit.php`, `index.php`, and the front admin bar. The earlier guess that only comments and
  the bar show avatars is wrong.
- Still UNKNOWN: full admin-bar SVG fallback markup.

## Comment moderation rules

Observed in `m31/moderation_rules_clean.txt` (HTTP comment submissions; status `1` approved,
`0` held, `trash` trashed):

- Links are counted in comment content only. The author URL field is not counted.
- With `comment_max_links=2`: 0 links approved; 2 or 3 content links held; 1 content link plus
  author URL approved; 0 content links plus author URL approved.
- With `comment_max_links=1`: 1 content link held; 0 content plus author URL approved;
  1 content plus author URL held. The hold condition is count `>=` the limit.
- `comment_moderation=1` holds a plain comment. With `comment_previously_approved=1`,
  a new commenter is held; a commenter with an approved comment is approved when
  `comment_moderation=0` and held when `comment_moderation=1`.
- `moderation_keys` match in content, author name, or author email holds the comment.
- `disallowed_keys` match in content moves the comment to `trash`.
- A logged-in administrator comment with a moderation key and 3 links is approved (moderator bypass).
- Comment flood guard returns `429 Too Many Requests` with
  `Comment Submission Failure You are posting comments too quickly. Slow down.`
- Still UNKNOWN: `comment_max_links=0` behaviour, and disallowed keys in author name or email.

## Pending count

Observed in `m31/pending_counts.txt`: dashboard `Comments in moderation` count and comments
screen `pending-count` started at 19 and matched after approve (18), spam (17), trash (16).

## Static front page

Observed in `m31/static_front_page.txt`:

- With `show_on_front=page` and `page_on_front=76`, `GET /` returns `200` with the page marker
  and body classes `home wp-singular page-template-default page page-id-76 ...`.
- The static front page has no comment form and no `rel=pingback`, although page 76 has
  `comment_status=open` and `ping_status=open` in the DB.
- `GET /?page_id=76` returns `200` with the page; `GET /?p=77` returns `200` for a post.

## Feeds

Observed in `m31/feed_excerpt.txt` and `static_front_and_feeds.txt`:

- `GET /?feed=rss2` returns `200`.
- Default `posts_per_rss=10`; setting 3 returns 3 items; setting 500 returned all 18 available
  items (no cap below 100 observed).
- With `rss_use_excerpt=1`, `<description>` is the excerpt: about 56 words, no HTML, ends with
  `[&#8230;]`. `content:encoded` is absent.
- With `rss_use_excerpt=0`, `<description>` stays the same excerpt, and `<content:encoded>` is
  added (647 chars with `<p>` in the test).
- Still UNKNOWN: cap above 100 items and exact HTML cutting rules.
