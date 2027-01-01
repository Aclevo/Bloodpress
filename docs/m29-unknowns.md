# M29 unknowns

Items below had no captured WordPress evidence. The M29 code makes the smallest
reasonable choice so the feature works. Capture fresh WordPress 7.2 evidence
before claiming exact parity.

## Site Icon

- Exact General Settings Site Icon markup, button labels, and validation messages
  were not captured.
- The captured evidence does not show which favicon link sizes WordPress emits.
  This code emits `rel="icon"` links for 32x32 and 180x180 plus an
  `apple-touch-icon` at 180x180.
- The crop and resize rule for non-square images was not captured. This code
  requires a PNG, stores the original as an attachment, and resizes to 32x32 and
  180x180 when the PNG decoder supports the file. Otherwise it stores the
  original bytes for both sizes.
- `/favicon.ico` behavior with a Site Icon set was not captured. This code serves
  the 32x32 icon when set and returns 404 when unset (matching the captured 404
  when no icon was set).
- Remove behavior (option cleared, attachment kept, old derived files left on
  disk) was not captured.

## Application Passwords

- HTTPS REST behavior, the profile management UI, one-time password display,
  and revocation responses were not captured; HTTP returned 501 for creation.
- Password format, JSON field names, id format (this code uses a random hex
  `app_id`), and list/delete response shapes are guesses based on public
  WordPress docs, not captured output.
- Names, expiry, last-used updates, and REST error codes/messages after creation
  are UNKNOWN.
- HTTPS detection in this clone uses `X-Forwarded-Proto: https` or
  `X-Forwarded-Ssl: on` because the local test server is plain HTTP.
- The exact REST 401/403 bodies for bad Basic credentials and revoked passwords
  were not captured.
- Application password creation over plain HTTP keeps the captured 501
  `application_passwords_disabled` response.

## Fonts

- Fonts screen markup, activation controls, and save behavior were UNKNOWN.
  This code lists the installed Ipsum Sans and Ipsum Serif families and stores
  activation state in the `active_font_families` option. Whether activation must
  change front-end CSS or theme.json output is UNKNOWN and not implemented.

## Connectors

- Connectors authentication, API keys, OAuth flow, and save behavior were
  UNKNOWN. This code only saves a local connected/disconnected flag per provider
  with a nonce. No external service request is made.

## Import

- Importer execution, result text, duplicate handling, and WXR round trips were
  UNKNOWN.
- The Bloodpress importer uploads a WXR file in the existing export format. It
  creates posts and pages, categories, tags, excerpts, post formats, and
  comments. Existing slugs are skipped. Attachments and other item types are
  skipped and counted as skipped. Comment parents are flattened to 0.
- Blogger, Categories and Tags Converter, LiveJournal, Movable Type and TypePad,
  RSS, and Tumblr importers are not available in this phase; the screen says so.
