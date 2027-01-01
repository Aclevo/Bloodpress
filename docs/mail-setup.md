# Mail setup and limits

Bloodpress sends password resets, registration mail, admin e-mail change
confirmations, privacy confirmations and comment notices through one mail
transport. Mail is off by default.

## Turn mail on

Use the installer (Email section) or **Settings > General, Mail section**:

1. Tick **Enable mail**.
2. Set the SMTP host and port. Leave the port blank to use the default:
   25 for none, 587 for STARTTLS, 465 for TLS.
3. Choose encryption: **None**, **STARTTLS** or **TLS / SMTPS**.
4. Set the SMTP username and password when the server needs login.
   AUTH PLAIN and AUTH LOGIN are supported.
5. Set the From address, or leave it blank to use `wordpress@<site host>`.
6. Save, then use **Send test mail**. The result shows the real SMTP or TLS
   error message.

When mail is off, password reset, admin e-mail change and privacy screens show
a link to this section instead of a dead end.

## Password storage

The SMTP password is stored in the site database option `mail_smtp_password`.
The settings form and the installer never print it back. The form shows only
whether a password is saved, and a blank field keeps the saved password.
Environment variable `BLOODPRESS_SMTP_PASSWORD` overrides the option.

## TLS checking and where to harden it

TLS uses the repository TLS package with the `tls.Unaudited` layer and the
system trust roots from `std.sys.TlsRoots` (`tls.TrustStore.system`). The
certificate chain is checked against the system roots and the server host name,
but the TLS 1.3 stack itself is pure Blood and marked unaudited. Do not treat it
as production-grade.

To harden TLS later, replace `provide { tls.Unaudited }` in
`smtp_send_message` in `mail.blood` with the audited `tls.awslc` layer
(`provide { tls.awslc.Sys, tls.awslc.Live }`, with `allow_ffi: true` and the
AWS-LC library available on the host). No SMTP code needs to change. The
`tls.io` calls take the `tls.Tls` service from the surrounding `provide`.

## Tests

`mail_tests.blood` runs a local fake SMTP listener (`scripts/fake_smtp.py`)
and checks plain SMTP, AUTH PLAIN, AUTH LOGIN, STARTTLS, implicit TLS, failure
messages and the lost-password reset path over SMTP. The TLS tests generate a
local test certificate with `openssl` and trust it through
`std.sys.TlsRoots.Test`.
