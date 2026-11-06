# Security and release status

This is a private prototype, not a security-certified production service. Do not deploy with real user data until the M5/M7 account, recovery, deletion and integration gates pass.

Do not put credentials, personal records, signed URLs or permission correspondence in issues. Report suspected exposure privately to the repository owner; a public security contact is pending owner selection. Revoke exposed credentials before sharing sanitized reproduction steps.

Before release: scan source and built artifacts, review authorization changes, run database isolation tests, review dependency advisories, and verify the live service configuration. A clean pattern scan is not proof of absence of secrets or vulnerabilities.

P0: account exposure, data loss, incorrect charging or unusable app. P1: broken core flow. P2: nonblocking defect. P3: polish. P0/P1 block the affected release. Record exploit prerequisites and evidence; do not dismiss authenticated attacks merely because login is required.
