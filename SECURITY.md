# Security policy

Bloodpress is a clean-room blog engine written in Blood. It is pre-alpha and is
not ready for production use.

Blood is also pre-alpha. Blood's own security policy says its cryptography and
TLS packages have not been audited. Bloodpress uses those packages for password
hashing (Argon2id and a legacy BLAKE2b hash), password comparison, cookie
sessions, nonces, preview tokens and mail over TLS. Do not use Bloodpress to
protect real data until those packages have been audited.

## Report a vulnerability

Report security problems through GitHub private vulnerability reporting:

https://github.com/Aclevo/Bloodpress/security/advisories/new

Please do not open a public issue for a vulnerability.

## In scope

- Bloodpress application code in this repository: the HTTP server, admin
  screens, installer, accounts and roles, REST API, XML-RPC, media uploads,
  themes and plugins, privacy tools and mail transport.
- Authentication, session and permission checks in Bloodpress.
- The embedded assets and the release build produced from this repository.

## Out of scope

- The Blood compiler, standard library, `std.crypto`, TLS packages and other
  packages from the upstream Blood project. Report those to
  https://github.com/anomalyco/blood.
- WordPress itself and its code. Bloodpress is not WordPress and is not
  affiliated with WordPress.
- The seeded test login (`admin` / `admin123`) and other demo values. Change
  them after the first login.
- Problems that need a modified browser, a compromised local machine or
  unsupported deployment setups.
