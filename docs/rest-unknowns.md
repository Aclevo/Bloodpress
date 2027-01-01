# REST unknowns — resolved with WordPress 7.2 evidence

Lab: WordPress 7.2 at `http://127.0.0.1:8088`. Raw captures are in `evidence/w-evidence/rest/`.
Observed results replace earlier guesses. Remaining gaps stay UNKNOWN.

## Summary

| Item | What is now known | What is still UNKNOWN | Raw evidence |
| --- | --- | --- | --- |
| oEmbed `/providers` | `/oembed/1.0/providers` is 404 `rest_no_route`; `/oembed/1.0` is a namespace index | Whether any core route lists providers | `rest/oembed_and_directories.txt` |
| oEmbed proxy | Auth required; YouTube/Vimeo live data captured; unknown URL 404; local post 200 | Full trusted provider set; cache expiry | `rest/oembed_proxy_auth.txt` |
| Batch | 207 Multi-Status; decoded JSON bodies; item headers only; schema and validation shape | Abort behaviour for true validation error under `require-all-validate` | `rest/batch_and_cors.txt`, `batch_authenticated.txt` |
| CORS | Any `Origin` is reflected with credentials true and `Vary: Origin`; no Origin gives no ACAO on GET | OPTIONS without Origin header set | `rest/batch_and_cors.txt` |
| OPTIONS/directories | Export args empty; directory args and schemas; pattern directory needs auth; live WP.org data captured | Other sub-resource args not in route probes | `rest/options_and_directories.txt` |
| Global styles | Single style object, revisions, variations, malformed write 400 body | Indexed meta guards and other validation branches | `rest/global_styles_abilities_entity.txt`, `entity_and_gating.txt` |
| Abilities | List/categories shape, 7 abilities, missing ability 404 | Exact output for each ability; permission error body | `rest/global_styles_abilities_entity.txt` |
| Export/navigation/entity | Export gate/headers/zip entries; navigation fallback; entity actions/fields shapes | Full field list beyond first items | `rest/global_styles_abilities_entity.txt`, `entity_and_gating.txt` |

## oEmbed `/providers`

Observed in `rest/oembed_and_directories.txt` on the captured WordPress lab:

- `GET /oembed/1.0/providers` returns `404` with `rest_no_route`.
- `/oembed/1.0` is a namespace index route. It lists `/oembed/1.0` and `/oembed/1.0/embed`
  in its route document; it is not a provider list.
- Still UNKNOWN: no core route that lists oEmbed providers was found.

Bloodpress now registers and serves `/oembed/1.0/providers` as a JSON array of provider objects with `name`, `slug`, `type`, and `endpoints` (`schemes`, `url`, `discovery`). The entries are the providers the app actually supports for external embedding: YouTube and Vimeo. Local posts and pages are handled by `/oembed/1.0/embed` and `/oembed/1.0/proxy`, not listed as external providers. UNKNOWN: the exact provider set and endpoint schemes of a fully configured WordPress 7.2 site when external provider discovery is available.

## oEmbed proxy for external providers

Observed in `rest/oembed_proxy_auth.txt` and `oembed_and_directories.txt`:

- Unauthenticated `/oembed/1.0/proxy` returns `401` with `rest_forbidden` and
  `Sorry, you are not allowed to make proxied oEmbed requests.`
- Authenticated YouTube URL returns `200` with live data keys: `title`, `author_name`,
  `author_url`, `type`, `height`, `width`, `version`, `provider_name`, `provider_url`,
  `thumbnail_height`, `thumbnail_width`, `thumbnail_url`, `html` (iframe).
- Authenticated Vimeo URL returns `200` with live data including `title`, `author_name`,
  `author_url`, `html`, `duration`, `description`, `thumbnail_url`.
- Unknown external URL returns `404` with `oembed_invalid_url` and `Not Found`.
- Local post returns `200` rich embed with `provider_name`, `provider_url`, `author_name`,
  `author_url`, `title`, `type`, `width`, `height`, and `html` with blockquote, iframe and
  `data-secret`.
- Still UNKNOWN: the full trusted provider list (only YouTube and Vimeo were tested) and cache expiry.

In Bloodpress, `/oembed/1.0/proxy` returns real data for local posts and pages. For YouTube and Vimeo URLs it returns the provider's data shape built from the URL. For unknown external URLs it returns `{"version":"1.0"}`. Local posts, YouTube, and Vimeo are the only supported providers because outbound provider discovery and live metadata fetch are not possible here. UNKNOWN: live provider metadata (titles, thumbnails, authors), because REST dispatch makes no outbound network requests, and the exact set of trusted providers WordPress discovers.

## Batch request and response shape

Observed in `rest/batch_and_cors.txt` and `batch_authenticated.txt`:

- `POST /batch/v1` returns `207 Multi-Status` for mixed results.
- Item bodies are decoded JSON objects, not strings, for success and error.
- Item `headers` holds only item headers, for example `{"Allow":"GET"}`, or `[]` when the
  route did not match.
- Item validation error shape:
  `{"body":{"code":"rest_invalid_param","message":"Invalid parameter(s): status","data":{"status":400,"params":{"status":"status is not one of publish, future, draft, pending, and private."},"details":{...}}},"status":400,"headers":{"Allow":"GET"}}`.
- `GET` as a batch method is rejected with `400 rest_invalid_param`:
  `requests[0][method] is not one of POST, PUT, PATCH, and DELETE.`
- OPTIONS schema: `requests` array maxItems 25, items have `method` enum `POST,PUT,PATCH,DELETE`
  default `POST`, required `path`, `body` object, `headers` object. `validation` enum
  `require-all-validate,normal`, default `normal`.
- Authenticated create item returns the full post JSON object.
- Still UNKNOWN: whether `require-all-validate` aborts the whole batch with 400 on a validation
  error. The permission-error test returned 207.

## CORS policy

Observed in `rest/batch_and_cors.txt`:

- With `Origin: http://127.0.0.1:8088`, `Origin: http://example.test` or
  `Origin: https://evil.example`, the response reflects that exact origin:
  `Access-Control-Allow-Origin: <origin>`, `Access-Control-Allow-Credentials: true`,
  `Access-Control-Allow-Methods: OPTIONS, GET, POST, PUT, PATCH, DELETE`, `Vary: Origin`.
- Without an `Origin` header, GET has no `Access-Control-Allow-Origin` header.
- OPTIONS preflight with `Origin: http://example.test` also reflects the origin with
  credentials true and `Allow: GET`.
- Headers also include `Access-Control-Expose-Headers: X-WP-Total, X-WP-TotalPages, Link` and
  `Access-Control-Allow-Headers: Authorization, X-WP-Nonce, Content-Disposition, Content-MD5, Content-Type`.
- Still UNKNOWN: exact OPTIONS response without `Origin`.

## OPTIONS argument schemas

Observed in `rest/options_and_directories.txt`:

- `/wp-block-editor/v1/export` OPTIONS has `endpoints[0].args = []` (empty array).
- `/wp/v2/block-directory/search` args: `context` enum `view` default `view`; `page` default 1
  min 1; `per_page` default 10 min 1 max 100; `term` string minLength 1 required.
- `/wp/v2/pattern-directory/patterns` args: `context` enum `view,embed,edit`; `page` default 1;
  `per_page` default 100 max 100; `search`; `category`; `keyword`; `slug` array; `offset`;
  `order` enum `asc,desc` default `desc`; `orderby` enum includes `author,date,id,include,modified,parent,relevance,slug,include_slugs`.
- `/wp/v2/entity-actions` and `/wp/v2/entity-fields` OPTIONS require `kind` and `name`, both
  strings minLength 1, with full response schemas.
- Still UNKNOWN: accepted args for sub-resource routes not probed here.

## External directories

Observed in `rest/options_and_directories.txt` and `rest/entity_and_gating.txt`:

- `/wp/v2/block-directory/search&term=paragraph` with auth returns `200` with live WP.org
  items: `name`, `title`, `description`, `id`, `rating`, `rating_count`, `active_installs`,
  `author_block_rating`, `author_block_count`, `author`, `icon`, `last_updated`,
  `humanized_updated`, `_links.wp:install-plugin`, `curies`.
- `/wp/v2/pattern-directory/patterns&search=hero` without auth returns `401`
  `rest_pattern_directory_cannot_view` and
  `Sorry, you are not allowed to browse the local block pattern directory.`
  With auth it returns live patterns with `id`, `title`, `content`, `categories`, `keywords`,
  `description`, `viewport_width`, `block_types`.
- Still UNKNOWN: paging/filter behaviour beyond the tested queries.

## Global styles write guards

Observed in `rest/global_styles_abilities_entity.txt` and `rest/entity_and_gating.txt`:

- `GET /wp/v2/global-styles/6` returns `id`, `title`, `settings`, `styles`, `_links` with
  `self` (allow GET,POST,PUT,PATCH), `about`, `version-history` count 1,
  `wp:action-publish`, `wp:action-edit-css`, `curies`.
- `/wp/v2/global-styles/6/revisions` returns count 1 with revision keys `settings`, `styles`,
  `author`, `date`, `date_gmt`, `id`, `modified`, `modified_gmt`, `parent`.
- Theme variations return 12 items with keys `version`, `title`, `settings`, `styles`.
- Malformed write `{"settings":"not-an-object","styles":[]}` returns `400 rest_invalid_param`,
  message `Invalid parameter(s): settings`, `settings is not of type object.`, details code
  `rest_invalid_type`.
- A previous malformed-shape write with an accepted object shape returned `200` and left
  `settings`/`styles` empty.
- Still UNKNOWN: indexed meta guards and other validation branches.

## Abilities run

Observed in `rest/global_styles_abilities_entity.txt`:

- `/wp-abilities/v1/abilities` returns `count: 7`. Keys of the first ability:
  `name`, `label`, `description`, `category`, `required_capabilities`, `input_schema`,
  `output_schema`, `meta`, `_links`. First is `core/get-site-info`, category `site`,
  required capability `manage_options`.
- `/wp-abilities/v1/categories` returns `count: 3`; category keys are `slug`, `label`,
  `description`, `meta`, `_links`.
- Running a missing ability returns `404 rest_ability_not_found` and `Ability not found.`
- Still UNKNOWN: exact output for each core ability and permission error body when the caller
  lacks a required capability.

## Export, navigation fallback and entity routes

Observed in `rest/global_styles_abilities_entity.txt` and `rest/entity_and_gating.txt`:

- Unauthenticated export returns `401 rest_cannot_export_templates` and
  `Sorry, you are not allowed to export templates and template parts.`
- Authenticated export returns `200` with headers `Content-Disposition: attachment; filename=ipsum.zip`
  and `Content-Type: application/zip`. The ZIP starts with `templates/`, `parts/`, then theme
  files including `.nvmrc`, `AGENTS.md`, `DESIGN.md`, `accessibility.txt`, CSS and fonts.
- Unauthenticated navigation fallback returns `401 rest_cannot_create` and
  `Sorry, you are not allowed to create Navigation Menus as this user.`
  Authenticated returns `{"id":5,"_links":{...}}`.
- Entity routes without params return `400 rest_missing_callback_param`:
  `Missing parameter(s): kind, name`, `params:["kind","name"]`.
- With auth, `entity-actions&kind=postType&name=post` returns `200` with keys `kind`, `name`,
  `actions`, `script_modules`; 8 actions; first action keys `id`, `label`, `isPrimary`,
  `origin`, label `View`, id `view-post`.
- `entity-fields&kind=postType&name=post` returns `200` with keys `kind`, `name`, `fields`,
  `script_modules`; 18 fields; first field keys `id`, `type`, `label`, `placeholder`,
  `filterBy`, `origin`, id `author`, label `Author`.
- Still UNKNOWN: full action and field lists (only first entries captured).
