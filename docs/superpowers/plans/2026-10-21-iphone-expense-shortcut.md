# iPhone expense shortcut

Goal: install a ready-to-use signed Apple Shortcut from authenticated Life OS settings. User enters an RSD amount and chooses an existing expense category. Default account is the active production account “Raffeisen RSD - tekući”. Date is assigned by the server; note is omitted.

Architecture: retain the existing bearer-authenticated transaction API and permanent idempotency records. Allow only its exact POST path through the browser-session proxy. Serve a provisioned, signed shortcut file from the persistent volume through a session-protected download route. No new dependencies, database migrations, commits, hosting changes, or real production test transactions.

- [x] Add regression tests proving POST reaches bearer authentication, other routes remain protected, and the download returns private binary content or a controlled unavailable response. Observe failures, implement, rerun.
- [x] Build a reusable Python plist generator using private JSON configuration (origin, token, account, categories). Validate native action parameters against Apple-derived metadata; sign the generated file with Apple Shortcuts. Keep generated credentials and files in ignored backups only.
- [x] Add download and phone setup instructions to finance settings. Run full unit suite, typecheck and relevant integration tests. Review diff.
- [x] Prepare a deployment snapshot from HEAD plus only this task's changes, retaining unrelated user changes locally. Back up production, provision the shortcut/token without changing machine size, deploy, and verify auth, download, health and validation without financial writes.

Acceptance: user only needs to download/import the shortcut on iPhone, grant its first network permission and optionally add it to the Home Screen. Successful saves alone produce a success message. Native network errors stop the workflow. Each run generates an idempotency key before POST. The shortcut contains private write credentials and is never public or committed.

Verification so far: 574 unit tests, 13 shortcut integration tests on disposable PostgreSQL, 2 generator dataflow/config tests, typecheck, targeted ESLint, native Apple signing. Review found no significant code issues. An external validator found only its own mandatory branding/comment conventions, with no remaining action/serialization errors. Actual iPhone import/runtime remains the phone-only acceptance step.

Deployment completed on the existing 512 MB machine d894d01a9043d8, image deployment-01M5EPA0EC1HWGZM2KKCP0RMS1. Private backup validated with pg_restore --list. Production checks: signed download requires browser session, downloaded bytes match SHA-256 of local signed file (25,859 bytes), settings show correct account/install link, health 200, bad/missing bearer rejected, real bearer reaches schema validation, missing idempotency key rejected. Production journal count stayed 23. No production test expense, no commits, no unrelated user edits deployed.
