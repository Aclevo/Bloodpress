# M31 unknowns: roles and settings side effects

These are guesses made without a live WordPress install. Each item needs fresh WordPress evidence before we treat it as exact.

## Roles and refusal

- **Refusal page title and status.** Direct hits by forbidden roles return HTTP 403 with `<title>Bloodpress › Error</title>` and "Sorry, you are not allowed to access this page." WordPress returns 403 for a capability check (with `wp_die`), but the exact `<title>` format in the admin depends on the handler path. Confirm the title and status on each screen, including `options.php` (which redirects for allowed users).
- **Exact capability matrix.** Our `role_can` table is based on the plan and WordPress role defaults. Confirm these against a fresh WordPress install, especially:
  - Author has `edit_pages = false` (we refuse `edit.php?post_type=page` and `post-new.php?post_type=page`).
  - Editor has `upload_files`, `edit-comments.php`, `manage_categories`, and `edit_others_posts` (all allowed).
  - Legacy widgets, menus, about, export/import, privacy tools, site health, updates and themes remain admin-only through `manage_options`.
- **Contributor publish attempt.** We silently downgrade a Contributor's publish status to `pending` on the admin save path. WordPress does not let a Contributor choose `publish` at all (the UI does not offer it and the capability check rejects it); confirm whether fresh WordPress rejects the request or forces `pending`. In REST we return 403 with code `rest_cannot_publish`. Confirm the real REST error code/message.
- **Contributor editing own published post.** We allow own-post edits only for `draft`/`pending` and refuse published posts. Confirm WordPress behavior for a Contributor's own published post (normally impossible to create, but possible after a role change).
- **Authors editing others.** We deny editing another user's post for Author and Contributor. Confirm the REST error code (`rest_cannot_edit`) and the admin refusal page.
- **REST list filtering.** For non-`edit_others_posts` users we filter the REST posts list to their own posts. Confirm whether WordPress filters or returns 403 on the collection endpoint.
- **`post.php` / `edit.php` page checks.** We require `edit_pages` for the Pages list and editor creation. Confirm whether WordPress returns 403 or hides Pages in the menu only (menu hides are visual; direct URL hits are the contract).

## Settings side effects

- **Timezone mapping and DST.** We parse `UTC±HH:MM` offsets and use a small guessed IANA table (UTC, London, Paris/Berlin, New York, Chicago/Denver, Los Angeles, Tokyo, Sydney, etc.). Named zones with DST transitions are approximated with fixed offsets. Confirm current WordPress timezone list and DST handling.
- **Date/time format tokens.** We support PHP-style tokens `F, M, m, n, d, j, Y, y, l, D, H, G, h, g, i, s, a, A`, backslash escapes, and render `<date> at <time>`. Confirm WordPress custom format handling for uncommon tokens (e.g. `S`, `z`, `U`, escaped characters) and the exact separator string used by `the_time`/`get_the_date`.
- **Default formats.** We use `F j, Y` and `g:i a`, matching WordPress defaults. Confirm the date shown in the posts list, single post, comments and feed all use the same configured formats.
- **Avatar rendering.** We render inline SVG avatars keyed by `avatar_default` and `avatar_rating` instead of Gravatar URLs. WordPress uses `get_avatar` with a Gravatar URL and a rating parameter (`G`, `PG`, `R`, `X`). Confirm the default/rating attribute contract and whether `show_avatars=0` removes the `<img>`/SVG everywhere, including the admin bar. Our admin top-bar avatar still uses the initial-letter fallback, so it is not driven by the Discussion settings.
- **Comment moderation rules.** We hold comments that contain any moderation key, any disallowed key, or at least `comment_max_links` links (0 disables). We also hold when `comment_moderation=1` (manual) or `comment_previously_approved=0` for new commenters. Confirm the link counting rule (WordPress counts URLs in comment text and author URL field, and the comparison is `>=` or `>` depending on version) and whether logged-in moderators bypass these rules (we bypass for users with `moderate_comments`).
- **Pending count.** The sidebar pending bubble and dashboard count come from the same query; confirm they match WordPress counts after approving, spamming or trashing a held comment.
- **Static front page.** We set `/` to render the selected page and keep `?page_id=` working. Confirm the exact `front_page` template behavior, whether page comments/trackbacks are disabled on the static front, and whether `?p=` still reaches posts.
- **Feed excerpt length.** We treat Reading `rss_use_excerpt` as full content vs our existing 220-character `excerpt()` truncated with `…`. WordPress uses the `the_excerpt_rss` filter and typically cuts at ~55 words. Confirm the word count and whether HTML is stripped or kept in the feed description.
- **Feed item count.** `posts_per_rss` from Reading is used for feed item count; confirm WordPress caps and defaults.
- **Avatars on admin screens.** Avatars appear in comments admin rows and the front admin bar; other admin lists still show no avatar. Confirm whether WordPress shows avatars in other admin lists under this scope.

## Tests and browser checks

- Role tests assert HTTP status and the refusal page title/body for each role and direct URL.
- Settings tests assert real output changes: static front and `?page_id=`, feed full/excerpt, moderation hold and pending counts, timezone and custom date/time in admin and front, avatars on/off.
- `scripts/browser_smoke_phase9.mjs` adds visual checks for timezone/date formats, avatar settings (`retro` / `PG` and hide), and the static front page.
