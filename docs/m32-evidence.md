# M32 WordPress 7.2 evidence

Lab: WordPress 7.2 on `http://127.0.0.1:8088` with a mail sink mu-plugin that logs mail as JSON. Raw captures are under `evidence/m32/`. Text below says what was captured, what changed in Bloodpress, and what is still missing.

## 1. Mail-dependent screens

Captured (`evidence/m32/mail/`):
- Lost password request: success redirects to `/wp-login.php?checkemail=confirm`, failure stays on the request page. Mail subject and body, 20-character reset key, reset link with `login`, `key`, `action=rp` and `wp_lang`, the reset form fields (`user_login`, `rp_key`, `pass1`, `pass2`, `pw_weak`) and its action.
- Check email notice text, including the login page wording.
- Admin email change: confirmation mail subject/body, 32-hex `adminhash` link, pending-change notice on General Settings, confirmation redirect, and `Administration email updated.` notice.
- Registration: confirmation mail to the admin and login-details mail to the user, redirect and check-email notice.
- New user from Add User: admin notification and user login-details mail with reset link.
- Held comment: moderation mail subject/body with Approve, Trash and Spam links and pending count.

Changed:
- Mail texts, links, keys and notices in `main.blood`, `store.blood` and `views.blood` now match the captures.
- Reset form and lost-password flow use `resetpass`/`rp_key`; general settings pending-change notice and admin email confirmation flow match WordPress.
- Registration and Add User send the captured two mails; held comment mail uses the captured subject, body and action links.

New w-evidence capture (`evidence/w-evidence/mail/approved_comment_notification.txt`):
- Approving a held comment sends the approved-comment mail to the post author (`admin@example.test`).
- Subject: `[Bloodpress Lab] Comment: "EV approve post"`.
- Body starts `New comment on your post "EV approve post"`, then lines `Author:`, `Email:`,
  `URL:`, `Comment:`, then `You can see all comments on this post here:` with the post
  comments URL, `Permalink:` with `#comment-<id>`, `Trash it:` (`comment.php?action=trash&c=<id>#wpbody-content`)
  and `Spam it:` (`comment.php?action=spam&c=<id>#wpbody-content`).
- Headers: `From: "Ev Hold" <wordpress@127.0.0.1>`, `Content-Type: text/plain; charset="UTF-8"`,
  `Reply-To: "evhold@example.test" <evhold@example.test>`.
- The earlier empty `mail/comment_approve_mail.json` was a test where no notice sent; the
  capture above is the real approval mail.

Still missing:
- Nothing for approved-comment notification mail. `mail/approved_comment_mail.txt` stays as
  the earlier empty test log.

## 2. Privacy

Captured (`evidence/m32/privacy/`):
- Confirmation mail subject/body for export and erase, 20-character alphanumeric key, and resend mail.
- Confirmation page success and error pages, including the 500 status and exact error texts for a missing request, a used request and a wrong key.
- Complete and resend notices, including marking a pending request complete and the duplicate pending request guard.
- ZIP filename `wp-personal-data-file-<32 alphanumeric>.zip`, entry order (`export.json`, then `index.html`), the JSON top-level key, groups (`about`, `user`, `comments`), item keys and labels, and the HTML table layout.
- Eraser scope: core WordPress anonymizes matching comments (author `Anonymous`, empty email/url, anonymized IP) and leaves the user account intact.

Changed:
- Privacy mail bodies/subjects, key format and confirmation page status/messages.
- Pending requests can be completed; completed requests cannot be resent; resend rotates the key for pending or confirmed requests; duplicate pending requests are rejected with the captured notice.
- Export JSON and HTML layouts, item keys and ZIP name/entry order match the capture.
- `erase_personal_data_for_email` now anonymizes comments only and does not delete user accounts; completing an erasure sends the captured `Erasure Request Fulfilled` mail.

Still missing:
- Data from third-party privacy plugins/erasers. Only WordPress core data was captured; Bloodpress covers the core scope only. The w-evidence capture adds no new privacy behaviour.

## 3. XML-RPC write methods

Captured (`evidence/m32/xmlrpc/`):
- Responses and resulting content for `wp.newPost`, `wp.editPost`, `wp.deletePost`, `wp.newPage`, `metaWeblog.newPost`, `metaWeblog.newMediaObject` and `wp.newComment`.
- `wp.deletePost` moves the post to the trash (not a permanent delete).
- `wp.newPage` reads `title`, `description` and `page_status`; `post_status` is ignored, so a page is draft unless `page_status` is `publish`.
- `wp.newComment` reads `content` only, uses the logged-in user as author/email/url, approves the comment and returns an integer ID.
- `metaWeblog.newMediaObject` returns the full attachment struct (`attachment_id`, `date_created_gmt`, `parent`, `link`, `title`, `caption`, `description`, `metadata.filesize`, `type`, `alt`, `thumbnail`, `id`, `file`, `url`).

Changed:
- XML-RPC handlers in `main.blood` now follow the captured request keys, statuses, delete-to-trash behaviour and response shapes.

Still missing:
- `pingback.ping` has no captured WordPress evidence in this packet. Bloodpress removed it from the advertised XML-RPC method list instead of keeping a fixed fault. `pingback.extensions.getPingbacks` stays and returns an empty array because no pingbacks are recorded.
- Error codes and messages for `mt.getPostCategories`, `mt.setPostCategories`, `blogger.newPost`, and `wp.getMediaItem` argument-order fixes are based on public WordPress XML-RPC signatures, not new captures.

## 4. Installer failure strings and password display

Captured (`evidence/m32/installer/`):
- Failure texts: empty username `Please provide a valid username.`, invalid username characters, password mismatch, empty email, invalid email. Error markup uses `<p class="message">`.
- Empty site title is accepted.
- Generated password success shows the password in `<code>` with the `Note that password` and `It is a <em>random</em> password...` text. A chosen password shows `<p><em>Your chosen password.</em></p>`.

Changed:
- Installer validation order and strings, empty-title acceptance, and success password display in `main.blood` and `views.blood`.

Still missing:
- Nothing for this area.

## 5. Malformed export month response body

Captured (`evidence/m32/export/`):
- Invalid start month and invalid end month do not return a 400 error page. WordPress returns 200 XML with the normal content type and filename; invalid start behaves like a very early date (content included), invalid end behaves like an empty range (no items).

Changed:
- Export date bounds emulate WordPress `strtotime` behaviour; malformed months return 200 XML with filename `<site>.WordPress.<YYYY-MM-DD>.xml`.

Still missing:
- Nothing for this area.

## 6. Comments admin actions and inline reply

Captured (`evidence/m32/comments/`):
- Row action URLs for approve, unapprove, spam, unspam, trash, untrash and delete; redirect locations and notices (`1 comment approved.`, `1 comment marked as spam. Undo`, `1 comment restored from the spam.`, `1 comment moved to the Trash. Undo`, `1 comment restored from the Trash.`).
- Inline reply form posts to `/wp-admin/admin-ajax.php` with `action=replyto-comment`, `content`, `comment_ID`, `comment_post_ID`, `_ajax_nonce-replyto-comment`, `position`, `mode` and `_wp_unfiltered_html_comment`. The AJAX response is `WP_Ajax_Response` XML with a table row; empty content returns `Please type your comment text.`

Changed:
- Comment row links point to `comment.php?action=...` with WordPress action names; redirect flags and notices match the captures.
- Inline reply form and AJAX handler return the captured XML and handle bad nonce and empty content.

Still missing:
- Nothing for this area.

## Tests and checks

Updated tests: `m23_tests.blood`, `phase2_tests.blood`, `phase5_tests.blood`, `phase8_tests.blood`, `phase9_tests.blood`. Added focused tests for installer failure strings, comment.php actions/inline reply, and privacy mail bodies.

## 7. w-evidence raw files

The new evidence for all listed docs lives in `evidence/w-evidence/`. See
[`docs/w-evidence-summary.md`](w-evidence-summary.md) for the overall table of known items,
still-unknown items, where answers live, and the code changes the evidence implies.
