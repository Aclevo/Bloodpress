# M29 unknowns — resolved with WordPress 7.2 evidence

Lab: WordPress 7.2 at `http://127.0.0.1:8088`. Raw captures are in `evidence/w-evidence/m29/`.
This file replaces the earlier guesses where the lab settled them. Still UNKNOWN items say so.

## Summary

| Item | What is now known | What is still UNKNOWN | Raw evidence |
| --- | --- | --- | --- |
| Site Icon | Settings markup, button labels, emitted link sizes, `/favicon.ico` 404, remove keeps attachment and files | Non-square crop/resize rule; validation messages | `m29/site_icon_general_settings.txt`, `m29/site_icon_frontend_and_remove.txt` |
| Application Passwords | Profile UI labels, table columns, REST create/list/introspect/delete, Basic auth, 401 bodies | Profile AJAX action/nonce names; expiry and empty-name validation; list `last_used` refresh | `m29/application_passwords_profile*.txt`, `m29/application_passwords_rest.txt` |
| Fonts | Screen URL, tabs, THEME family list and active counts, REST font collections and families | Activation/save behaviour; front-end CSS or theme.json effect | `m29/fonts_screen.txt`, `m29/fonts_rest.txt` |
| Connectors | Core screen URL, text, provider list/actions; installed OpenAI connector shows `Set up` | Actual API key/OAuth dialog, save action, storage key, outbound calls | `m29/connectors_screen.txt`, `m29/connectors_screen_with_provider.txt` |
| Import | Import screen list and links; WordPress importer upload form, result text, duplicate text, invalid WXR error | Attachments/other item types; author mapping responses; full export-import round trip | `m29/import_*.txt` |

## Site Icon

Observed in `m29/site_icon_general_settings.txt`:

- General Settings has a Site Icon row. The hidden field is `name="site_icon"`.
- The choose button has `id="choose-from-library-button"`, text `Choose a Site Icon`,
  `data-choose-text="Choose a Site Icon"`, `data-update-text="Change Site Icon"`,
  `data-update="Set as Site Icon"`, and `data-size="512"`.
- The remove button has `id="js-remove-site-icon"` and text `Remove Site Icon`.
- Description text: `The Site Icon is what you see in browser tabs, bookmark bars, and within the WordPress mobile apps. It should be square and at least 512 by 512 pixels.`

Observed in `m29/site_icon_frontend_and_remove.txt`:

- WordPress stores the Site Icon as an attachment. A 512x512 upload made original plus
  `150x150` thumbnail and `300x300` medium files.
- With a Site Icon set, the front `<head>` emits these links:
  - `<link rel="icon" ...150x150.png sizes="32x32" />`
  - `<link rel="icon" ...300x300.png sizes="192x192" />`
  - `<link rel="apple-touch-icon" ...300x300.png />` (no `sizes` attribute)
- No 180x180 link is emitted.
- `/favicon.ico` returns 404 both when unset and when set.
- Removing the Site Icon sets option `site_icon` to `0`. The attachment and the original
  and derived files stay on disk.
- Still UNKNOWN: how WordPress crops a non-square image, and the validation messages when
  the image is too small. The media modal crop flow was not driven.

## Application Passwords

Observed in `m29/application_passwords_profile.txt` and `application_passwords_profile_after.txt`:

- Profile section heading is `Application Passwords`.
- Create form label is `New Application Password Name`, placeholder/description
  `Required to create an Application Password, but not to update the user.`, and button
  `Add Application Password`.
- Table columns are `Name`, `Created`, `Last Used`, `Last IP`, `Revoke`.
- Bottom button is `Revoke all application passwords`.
- Reveal template text is `Your new password for <strong>{{ data.name }}</strong> is:`,
  with `Copy`, `Copied!`, and `Be sure to save this in a safe location. You will not be able to retrieve it.`

Observed in `m29/application_passwords_rest.txt`:

- `POST /wp/v2/users/me/application-passwords` with `{"name":"EV App PW"}` returns `201`.
  Body keys are `uuid`, `app_id`, `name`, `created`, `last_used`, `last_ip`, `password`, `_links`.
  - `uuid` is a UUID string.
  - `app_id` is an empty string.
  - `created` is local time text with no `Z` suffix.
  - `last_used` and `last_ip` start as `null`.
  - `password` is 24 letters/digits in 6 groups of 4, separated by spaces.
- `GET .../application-passwords` returns a list and omits `password`.
- Basic auth with the application password returns `200` for `/wp/v2/users/me`.
- `GET .../application-passwords/introspect` returns `last_used` and `last_ip` after use.
- Bad Basic credentials return `401` with `{"code":"rest_not_logged_in","message":"You are not currently logged in.","data":{"status":401}}`.
- `DELETE .../<uuid>` returns `200` with `{"deleted":true,"previous":{...}}`.
- A revoked password then returns the same `401 rest_not_logged_in` body.
- The lab enabled `WP_ENVIRONMENT_TYPE=local` so HTTP creation worked. The earlier plain-HTTP
  `501 application_passwords_disabled` observation stays in the old evidence; this capture
  did not retest it.
- Still UNKNOWN: profile AJAX action and nonce names, empty-name validation text, expiry
  handling, and whether the list endpoint refreshes `last_used` after use.

## Fonts

Observed in `m29/fonts_screen.txt` and `m29/fonts_rest.txt`:

- Fonts screen URL is `/wp-admin/font-library.php?p=%2Ffont-list`.
- The screen is a JS app with tabs `Library`, `Upload`, `Install Fonts`.
- The `THEME` section lists Archivo, Archivo Condensed, Besley, Inter, JetBrains Mono,
  Manrope, STIX Two Text with counts such as `2 of 2 active`, and an `Update` button.
- `/wp/v2/font-families` returns `401` without auth and returns `[]` with auth on this theme.
- `/wp/v2/font-collections` returns the `google-fonts` collection: name `Google Fonts`,
  description `Install from Google Fonts. Fonts are copied to and served from your site.`,
  and a large `font_families` list with `font_family_settings` and categories.
- Still UNKNOWN: how activation is saved, and whether activation changes front-end CSS or
  theme.json output. No activation toggle or save action was captured.

## Connectors

Observed in `m29/connectors_screen.txt` and `m29/connectors_screen_with_provider.txt`:

- Screen URL is `/wp-admin/options-connectors.php` (menu Settings > Connectors).
- Title is `Connectors`. Text: `All of your API keys and credentials are stored here and shared across plugins. Configure once and use everywhere.`
- AI promo text includes `The AI plugin can use your AI connectors to generate featured images, alt text, titles, excerpts and more.` and button `Install the AI plugin`.
- Listed providers: Akismet Anti-spam (`Protect your site from spam.`, action `Activate`),
  Anthropic (`Text generation with Claude.`, `Install`), Google (`Text and image generation with Gemini and Imagen.`, `Install`), OpenAI (`Text and image generation with GPT and Dall-E.`, `Install`).
- Page requests only plugin info from `/wp/v2/plugins/...`. Core exposes no key field, OAuth form, or save endpoint on this screen.
- After the lab installed `ai-provider-for-openai` (lab only), OpenAI text changed to
  `Text, image, embedding and speech generation with GPT and Dall-E.` with a `Set up` button.
- Still UNKNOWN: the `Set up` dialog did not open in the headless capture. API key/OAuth
  flow, save request, option/storage key, and provider network calls are not captured.

## Import

Observed in `m29/import_screen.txt`, `import_step1_form.txt`, `import_run.txt`, `import_results.txt`:

- Import screen lists Blogger, Categories and Tags Converter, LiveJournal, Movable Type and
  TypePad, RSS, Tumblr (each with `Install Now | Details`), and WordPress with `Run Importer`
  pointing to `admin.php?import=wordpress`.
- WordPress step 1 form posts to `admin.php?import=wordpress&step=1&_wpnonce=...` with
  `enctype="multipart/form-data"`:
  file field `import`, hidden `action=save`, hidden `max_file_size=2097152`, submit
  `Upload file and import`. Text includes `Maximum size: 2 MB`.
- First run result: `All done. Have fun! Remember to update the passwords and roles of imported users.`
- Second run on the same WXR: `Post “EV Imported Post” already exists. Page “EV Imported Page” already exists.` then the same done text. No duplicate posts or pages were created.
- Invalid WXR upload returns: `Sorry, there has been an error. This does not appear to be a WXR file, missing/invalid WXR version number`.
- The import created a post, a page, a category, a tag and a comment.
- Still UNKNOWN: attachments and other item types, author mapping response text, and a full
  export-to-import round trip with all fields.
