# M30 unknowns and guessed behaviour

These are the choices made where the milestone did not specify exact text or behaviour.

## Block editor

- Block names and toolbar labels are plain English: Add paragraph, Add heading, and so on for all 20 block types. The editor also uses short labels such as Paragraph, Heading and Gallery on each block.
- Placeholders are simple prompts: "Image URL", "Image URLs, one per line", "One column per line", "One row per line, cells separated by |", "File URL".
- Stored markup uses standard `wp-block-*` classes and `<!-- wp:name -->` comments. The markup is simple and canonical, not a copy of every WordPress variation.
- List and gallery text is one item or URL per line. Columns are one column per line. Table rows are one line per row with `|` between cells.
- The file block uses one text field for both the link URL and the link label; a separate label field was not added.
- Cover and Button have an extra URL field. Image has an extra alt text field. Heading has H1-H6, and List has a Numbered checkbox.
- Duplicate copies the current field values. Remove deletes the block immediately without an undo prompt. Up and Down swap with the neighbour and are disabled at the ends.
- The default new post still starts with one empty paragraph.

## Revisions, diff and restore

- Each create and each update save records a revision of the saved state. Autosaves are separate revisions marked Autosave.
- The Revisions screen shows date, title, author display name, status, Compare and Restore. Dates are the stored UTC date text, not local time.
- Compare is line based. Lines only in the older revision get the `diff-removed` class and lines only in the newer/current state get `diff-added`. Equal lines are shown too.
- Compare without a `to` revision compares the chosen revision with the current post. Passing `to` compares two saved revisions.
- Restore takes the old revision's title, content and other saved fields and saves them as a new current state, so the revision count grows by one. It does not delete newer revisions.
- Restore uses the `restore_revision` nonce. A bad nonce returns 403.

## Preview

- The preview link points at the saved post with `preview=true&preview_token=...`. A new unsaved post has `#` because there is no saved state yet.
- The token is a deterministic hash of the saved post's id, modified date, post date, status, title and content plus the internal preview secret. It is not stored in a new table.
- A valid preview token lets a logged-out visitor read a draft, pending, private or future post. A missing or wrong token is treated as a normal request, so unpublished posts return 404 and published posts stay public.
- The preview page shows the normal single post or page template, not a separate preview toolbar. WordPress-style "Preview Changes" wording was not added.

## Scheduled publishing

- Scheduling uses an **on-request publish check**, not a background worker or cron. Every HTTP request runs `publish_due_posts` after the schema is ready and before routing.
- A `future` post whose stored `post_date` is at or before the current UTC time is changed to `publish`. A future-dated post stays hidden until its date passes.
- A post created as future with a past date stays future in the create response and goes live on the next request.
- The editor date field is sent as the stored date string. Timezone conversion UI and scheduled-missed notifications were not added.

## Comments admin

- Capability for all comment admin actions is `manage_comments`, which only administrators have here. Editors get 403 on the Comments screen and on action URLs, matching the existing phase 2 expectation.
- Actions work by GET links with a `moderate-comment` nonce: approve, unapprove, spam, unspam, trash, untrash. `restore` is accepted as an alias for untrash. A bad nonce returns 403 and changes nothing.
- Unspam and untrash/restore set the comment back to Approved. They do not remember the comment's earlier pending state.
- Notices are: "Comment approved.", "Comment unapproved.", "Comment marked as spam.", "Comment restored.", "Comment moved to Trash.", "Reply added.".
- Inline reply is a POST with the same nonce. The reply is approved immediately, is attached to the parent comment and uses the fields from the form (author, email, URL default to the logged-in user). A bad nonce returns 403 and does not add the reply.
- Anonymous users are redirected to login for admin screens.

## Site Editor templates

- The template editor uses the existing REST `/wp/v2/templates/<slug>` save path. It edits the template content as block markup and shows "Saved." on success, or an error notice on failure.
- Site Editor local template labels and preview text are guessed UI copy.
