# M26 Notes — Theme/Plugin Editors, Install, and Updates

The WordPress 7.2 evidence packet marked save/install/reinstall responses as UNKNOWN
(`R-089`, `R-094`, `R-097`, `R-098`, `R-152`). The following strings and behaviors are
therefore guesses and stay marked UNKNOWN until fresh WordPress lab evidence is captured:

- Editor nonce action names `edit-theme_<stylesheet>_<file>` and `edit-plugin_<plugin>` are UNKNOWN.
- Nonce failure text `The link you followed has expired.` is UNKNOWN.
- Editor success redirect query (`?a=1`) and notice `File edited successfully.` are UNKNOWN.
- Backup file suffix `.bak` next to the edited file is UNKNOWN.
- Upload nonce actions `upload-theme` and `upload-plugin` are UNKNOWN.
- Install success notices `Theme installed successfully.` and `Plugin installed successfully.` are UNKNOWN.
- Archive validation errors (`unsafe files`, `single folder`, invalid folder name, missing `style.css`,
  missing `Theme Name` header, missing main plugin file) are UNKNOWN.
- Update re-install source uses the existing `bloodpress_update_url` option. Local file paths and
  `file://` sources work; remote HTTP(S) update URLs are UNKNOWN and return an error.
- Re-install success notice `Re-install completed successfully.` and failure notices
  `Re-install failed: ...` are UNKNOWN.
- Re-install extraction target `<db-dir>/wp-content/upgrade/` and result record
  `bloodpress_last_core_reinstall` are UNKNOWN.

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
