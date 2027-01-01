# M26 Notes — Theme/Plugin Editors, Install, and Updates

WordPress 7.2 lab evidence is now captured under `evidence/w-evidence/m26/`.
The earlier UNKNOWN items are settled as below. Remaining gaps stay marked UNKNOWN.

## Summary

| Item | What is now known | What is still UNKNOWN | Raw evidence |
| --- | --- | --- | --- |
| Editor nonce actions | Plugin editor `edit-plugin_<plugin>`; theme editor `edit-theme_<stylesheet>_<file>` | None | `m26/editor_nonces_and_save.txt` |
| Editor save result | Valid save 302 with `?a=1`, notice `File edited successfully.`, no `.bak`; wrong nonce 200 with `nonce_failure` notice | None | `m26/editor_nonces_and_save.txt` |
| Upload forms/nonces | Actions `update.php?action=upload-plugin` and `upload-theme`; nonces `plugin-upload` and `theme-upload`; field names and submit buttons | None | `m26/editor_and_upload_forms.txt`, `editor_nonces_and_save.txt` |
| Upload validation/success | Exact plugin/theme error and success strings; nested/bad folder name accepted; existing slug overwrite screen | Unsafe-file archive tests | `m26/install_upload_results.txt` |
| Re-install | Form action/fields; POST result text; download URL; upgrade dir cleaned | Failure notice text; any result option | `m26/update_core_page.txt`, `m26/core_reinstall.txt` |

## Editor nonce action names and save

Observed in `m26/editor_and_upload_forms.txt` and `editor_nonces_and_save.txt`:

- Plugin editor form posts to `plugin-editor.php` with hidden `nonce` (not `_wpnonce`),
  `action=update`, `file`, `plugin`, and textarea `newcontent`. Nonce action is
  `edit-plugin_<plugin>` (matched for `edit-plugin_evtest/evtest.php`).
- Theme editor form posts to `theme-editor.php` with hidden `nonce`, `action=update`, `file`,
  `theme`, and textarea `newcontent`. Nonce action is
  `edit-theme_<stylesheet>_<file>` (matched for `edit-theme_evtheme_style.css`).
- Valid plugin save returns `302` to
  `plugin-editor.php?a=1&plugin=evtest/evtest.php&file=evtest/evtest.php`.
  Valid theme save returns `302` to
  `theme-editor.php?a=1&theme=evtheme&file=style.css`.
  Both show notice `File edited successfully.` and create no `.bak` file.
- Wrong editor nonce returns `200` (not 403) with notice
  `There was an error while trying to update the file. You may need to fix something and try updating again. nonce_failure`.
  It does not show `The link you followed has expired.`
- The edited file must be writable by the web server user; the lab chowned it to `www-data`.
- Still UNKNOWN: exact unwritable-file error text on save.

## Upload forms and nonce actions

Observed in `m26/editor_and_upload_forms.txt` and `editor_nonces_and_save.txt`:

- Plugin upload form: action `update.php?action=upload-plugin`, hidden `_wpnonce`,
  hidden `_wp_http_referer`, file field `pluginzip`, submit `install-plugin-submit` with value `Install Now`.
  Nonce action is `plugin-upload`.
- Theme upload form: action `update.php?action=upload-theme`, hidden `_wpnonce`,
  hidden `_wp_http_referer`, file field `themezip`, submit `install-theme-submit` with value `Install Now`.
  Nonce action is `theme-upload`.
- The earlier guesses `upload-plugin` and `upload-theme` were reversed; WordPress uses
  `plugin-upload` and `theme-upload`.

## Install success and error strings

Observed in `m26/install_upload_results.txt`:

- Plugin with no header, no PHP file, or nested folder:
  `The package could not be installed. No valid plugins were found. Plugin installation failed.`
- Theme missing `style.css`:
  `The package could not be installed. The theme is missing the style.css stylesheet. Theme installation failed.`
- Theme with `style.css` but no `Theme Name` header:
  `The package could not be installed. The style.css stylesheet does not contain a valid theme header. Theme installation failed.`
- A theme zip with folder `Bad Folder` installed successfully; the lab saw no folder-name
  rejection for that name.
- Clean plugin success text:
  `Plugin installed successfully. Activate Plugin Go to Plugin Installer`
- Clean theme success text:
  `Theme installed successfully. Live Preview Live Preview “EV Valid Theme” | Activate Activate “EV Valid Theme” | Go to Themes page`
- Re-uploading an existing slug shows the overwrite screen:
  `Destination folder already exists. ... You are updating a plugin/theme. Be sure to back up your database and files first.`
  with buttons/links `Replace current with uploaded` or `Replace installed with uploaded`, and
  `Cancel and go back`.
- Still UNKNOWN: unsafe-file archive checks (for example symlink or path traversal).

## Core update re-install

Observed in `m26/update_core_page.txt` and `m26/core_reinstall.txt`:

- `update-core.php` has a form: action `update-core.php?action=do-core-reinstall`,
  hidden `_wpnonce`, `_wp_http_referer`, `version=7.2`, `locale=en_US`, and submit
  `name=upgrade` with value `Re-install version 7.2`.
- POST returns `200` with progress and result text:
  `Downloading update from https://downloads.wordpress.org/release/wordpress-7.2-no-content.zip … Unpacking the update… Verifying the unpacked files… Preparing to install the latest version… Enabling Maintenance mode… Copying the required files… Disabling Maintenance mode… Upgrading database… WordPress updated successfully. Welcome to WordPress 7.2. You will be redirected to the About WordPress screen. If not, click here . Welcome to WordPress 7.2. Learn more . Thank you for creating with WordPress . Version 7.2`
- WordPress downloads the official remote package. No custom update URL option was observed.
- `wp-content/upgrade/` contained only `index.php` after the run; WordPress cleaned the temporary files.
- Still UNKNOWN: the failure notice text (the re-install did not fail), and whether WordPress
  stores any result option. The earlier guesses `Re-install completed successfully.`,
  `Re-install failed: ...`, `bloodpress_update_url`, and `bloodpress_last_core_reinstall` were
  not observed in WordPress core.

Content files use the same sibling location rule as uploads: `<db-dir>/wp-content/themes` and
`<db-dir>/wp-content/plugins`, so tests and smoke runs stay inside their scratch directories.

Local catalog install: Add Theme and Add Plugin cards install local entries through
`theme-install.php?action=install&theme=<slug>` and
`plugin-install.php?action=install&plugin=<id>` with nonces `install-theme_<slug>` and
`install-plugin_<id>` (UNKNOWN in WordPress). A local catalog folder at
`<db-dir>/wp-content/catalog/themes/<slug>` or `<db-dir>/wp-content/catalog/plugins/<id>` is
copied into the content folder. Built-in data-only entries (`ipsum`, `twentytwentyfive`,
`twentytwentyfour`, `twentytwentythree`, `akismet/akismet`, `hello`) are registered and
activated. Directory-only cards have no install link and show a plain no-local-source
message. Plugin code does not execute in Bloodpress; installed plugins are registered entries
only.

Update re-install: the source may be a local .zip file, a local directory tree, or an archive
uploaded from the Updates screen. Remote HTTP(S) sources are refused because outbound TLS is
not ready, and the screen explains this. When the site is already on the latest version and
no local source is configured, the Updates screen shows a message and source/upload forms
instead of a Re-install button that only fails.
