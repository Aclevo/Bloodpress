# M24 Privacy unknowns

The WordPress 7.2 evidence packet marked most privacy completion flows UNKNOWN.
Bloodpress now implements complete flows, but some exact details are guesses.
Each item below is UNKNOWN until fresh WordPress evidence is captured.

## Things we guessed

- **Confirmation e-mail body and token.** WordPress did not send lab mail, so
  the subject, body text, and token format are unknown. Bloodpress sends a
  short plain-text e-mail with a confirmation link. The link is:
  `/wp-login.php?action=confirmaction&request_id=ID&confirm_key=KEY`.
  The key is a random 48-character hex token stored per request.
- **Mail failure notice.** When mail is not available, the admin screen shows
  the confirmation link as an info notice. WordPress may instead queue the
  message or show a different error. The stored request is kept in both cases.
- **Resend behaviour.** Resend makes a new token, invalidates the old link, and
  tries the mail transport again. The success and failure notice strings are
  guessed.
- **Confirmation success page.** The page text after a user confirms a request
  is guessed. It is shown on `/wp-login.php?action=confirmaction`. A bad key or
  a wrong request ID returns 403 with `Invalid confirmation link.`
- **Complete request step.** Completing a pending request is refused with
  `The request must be confirmed before it can be completed.` A confirmed
  export request becomes downloadable. A confirmed erase request runs the
  eraser first. WordPress may show different notices or states.
- **Download ZIP layout and filename.** WordPress 5.4+ writes `index.html` and
  `export.json` into the ZIP, but the exact item keys and the download filename
  were not captured. Bloodpress writes `index.html` (summary with table of
  contents) and `export.json` (groups with `group_id`, `group_label`, `items`,
  `item_id`, `data` name/value pairs). The attachment filename is guessed as
  `wp-personal-data-export-ID.zip`. The download is allowed only after the
  request is confirmed or completed.
- **Export contents.** Bloodpress exports the user profile when an account
  matches the e-mail address, and all comments with that e-mail address.
  Bloodpress has no order or user-meta tables, so no such data is exported.
- **Erasure scope.** WordPress calls registered erasers; the exact fields the
  lab erased were not captured. Bloodpress anonymizes comments that match the
  e-mail address or a matching user account: author becomes `Anonymous`, and
  e-mail, URL, IP address, and user ID are cleared. Comment content is kept.
  Non-administrator accounts with that e-mail address are deleted and their
  sessions removed; their posts and revisions move to the administrator
  account. Administrator accounts are not deleted; their personal profile
  fields are cleared and their e-mail becomes `erased-ID@example.invalid`.
  Bloodpress has no order or meta tables to erase.
- **Status and next-step labels.** The existing screen labels are kept. The
  confirmed state still shows the captured pending next-step text because the
  real WordPress text for confirmed rows is UNKNOWN.

## What to capture next

Capture with a working WordPress mail sink: request creation mail, confirmation
link and page, resend mail and notices, Complete request states and mail,
download response headers and ZIP entries, and the full database diff after an
erasure request completes.
