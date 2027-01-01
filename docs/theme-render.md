# Theme rendering on the front end

When a theme is active, Bloodpress renders the front pages like this:

- It reads `wp-content/themes/<active>/style.css` from the site content folder.
  If the file is valid text and not empty, the front page links it with
  `<link rel="stylesheet" id="theme-style-css" href="/wp-content/themes/<active>/style.css">`
  and Bloodpress serves that file at the same URL.
- It reads `header.php` and `footer.php` from the active theme folder, if they
  exist. Only their static markup is used: PHP blocks (`<?php ... ?>` and
  `<? ... ?>`) are removed and never run. If a file has no static markup, the
  built-in header or footer is used.
- The built-in Ipsum design stays as the fallback. It is used when the active
  theme has no files, when a theme file is missing, or when a theme file cannot
  be read or is not valid UTF-8. A broken theme file never causes an error for
  visitors.
- The Theme File Editor saves to the same files, so a saved `style.css` or
  `header.php`/`footer.php` changes the next front request. The editor still keeps
  the old content in a `.bak` file.

## Limits

Blood cannot run PHP or reproduce the full WordPress PHP template hierarchy.
`index.php`, `front-page.php`, `single.php`, `page.php`, `archive.php`,
`functions.php` hooks, template parts and block templates from a theme are not
executed. `theme.json` is not applied to the front. Only the theme stylesheet
and static markup from `header.php` and `footer.php` change the front page.
