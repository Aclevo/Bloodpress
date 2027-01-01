# REST unknowns (M27)

These are the REST details the captured WordPress evidence in this repo does not settle. Each item says what Bloodpress does now and what is still UNKNOWN.

## oEmbed `/providers`

The captured WordPress lab returned 404 `rest_no_route` for `/oembed/1.0/providers`, so no provider list was captured. Bloodpress now registers and serves `/oembed/1.0/providers` as a JSON array of provider objects with `name`, `slug`, `type`, and `endpoints` (`schemes`, `url`, `discovery`). The entries are the providers the app actually supports for external embedding: YouTube and Vimeo. Local posts and pages are handled by `/oembed/1.0/embed` and `/oembed/1.0/proxy`, not listed as external providers. UNKNOWN: the exact provider set and endpoint schemes of a fully configured WordPress 7.2 site when external provider discovery is available.

## oEmbed proxy for external providers

`/oembed/1.0/proxy` returns real data for local posts and pages. For YouTube and Vimeo URLs it returns the provider's data shape built from the URL. For unknown external URLs it returns `{"version":"1.0"}`. Local posts, YouTube, and Vimeo are the only supported providers because outbound provider discovery and live metadata fetch are not possible here. UNKNOWN: live provider metadata (titles, thumbnails, authors), because REST dispatch makes no outbound network requests, and the exact set of trusted providers WordPress discovers.

## Batch request and response shape

`/batch/v1` runs each request in order through the normal REST dispatcher and returns `{"responses":[{"body":...,"status":...,"headers":{...}}]}`. The repo has no captured batch payload. UNKNOWN: whether WordPress returns decoded JSON or strings for every subrequest body, how validation errors are shaped per item, and whether non-core headers are included in each item.

## CORS policy

Requests with an `Origin` header get that origin echoed back, with credentials allowed and `Vary: Origin`. OPTIONS requests without `Origin` keep `Access-Control-Allow-Origin: *` for existing clients. UNKNOWN: the exact allowed-origin and credentials policy for other origins on a real WordPress install (for example whether arbitrary origins are reflected or only same-site origins).

## OPTIONS argument schemas

Captured OPTIONS documents are served unchanged for the routes the lab recorded. Other routes get methods from the route index plus argument schemas derived from repo evidence. UNKNOWN: accepted arguments for routes with an empty `args` object (for example `/wp-block-editor/v1/export`, directory search filters, and several sub-resource routes). These documents are marked by empty args rather than invented schemas.

## External directories

`/wp/v2/block-directory/search` and `/wp/v2/pattern-directory/patterns` read local block/pattern data. UNKNOWN: the live WordPress.org directory responses, ratings, install counts and remote pattern payloads.

## Global styles write guards

`/wp/v2/global-styles` saves the full captured `settings`/`styles` payload and keeps the legacy accent/background/text/font_size keys working. UNKNOWN: revision creation, indexed meta guards, validation errors for malformed style trees, and per-theme variation saving.

## Abilities run

Abilities run executes the abilities registered in this app and returns structured results for them. UNKNOWN: the exact output schemas WordPress returns for each core ability and permission errors for abilities that are not registered here.

## Export, navigation fallback and entity routes

`/wp-block-editor/v1/export`, `/wp-block-editor/v1/navigation-fallback`, `/wp/v2/entity-actions` and `/wp/v2/entity-fields` return app data in a WordPress-style shape. UNKNOWN: the exact field order and extra metadata WordPress includes, and whether any of these routes are gated by additional capabilities beyond admin/editor checks.
