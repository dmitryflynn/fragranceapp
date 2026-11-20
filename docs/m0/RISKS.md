# Risk register and security review

## Fixed in M0
- NULL revision could bypass optimistic version comparison in the library RPC for an authenticated caller's own rows. Migration 002 explicitly rejects NULL revision/deleted inputs. Regression verifies the original record survives. Apply 001 and 002 in order.
- Offline cache identity used filenames only. Content changes now change its identity; deterministic regression added.
- Browser validation could reuse a server from the former workspace. Dedicated 8091 server now refuses reuse.

## Open release gates
| ID | Risk / evidence | Owner / gate |
|---|---|---|
| R01 | 15 moderate npm advisory entries; no high/critical reported. Review upstream compatible fixes; do not force SDK downgrade. | AI / next dependency review, before release |
| R02 | Account export/deletion, record validation and billing lifecycle are implemented and covered by isolated PostgreSQL/unit tests, but no live backend, SMTP, deployed RLS, two-device or deletion QA exists. | Founder + AI / M5,M7 |
| R03 | Rights text is not permission. Product photography is no longer bundled: bottle artwork is generated in-app and the 3D model is geometry-only with no textures. Brand-name use and catalog text still need launch review. | Founder / M1,M4 |
| R04 | Client import validation still does not comprehensively validate nested conflict/history payloads. Server-side record validation now rejects malformed library kinds before sync, but imported local conflicts remain a separate gate. | AI / M5 malformed-import gate |
| R05 | Incremental keyset sync and server-side validation are covered in PGlite, but sync/account switching/reset during in-flight requests still needs deployed concurrent-device validation. | AI / M5 |
| R06 | Delta sync reduces transfer, but local whole-snapshot storage still needs scale/eviction testing; the server cap is 10,000 active records/account. | AI / M5 |
| R07 | Webhook authentication/HMAC, idempotency, canonical subscriber reads, transfers, deterministic expiry and scheduled reconciliation now exist, but no live RevenueCat sandbox, refund/revocation, webhook delivery or scheduler run has been executed. | AI / M9 |
| R08 | Physical realism and per-model mechanics unvalidated; one reconstructed model. | Founder + AI / M6 |
| R09 | No Android hardware access. iPhone 14 available but no device runtime evidence yet. | Founder / M8,M11 |
| R10 | Cache activation and pending-edit upgrade behavior need full lifecycle tests. | AI / M7 |
| R11 | Account MFA/recovery, independent encrypted backup destination and contracting eligibility unconfirmed. The backend runbook defines backup/restore but no restore has been executed. | Founder / M0 external checklist |
| R12 | Existing root MIT license belongs to Expo template; app/asset ownership and distribution terms require separate decision. Preserve existing attribution. | Founder / M1 |
| R13 | Catalog revisions preserve provenance, but legal retention periods, privacy-policy text and the store deletion URL configuration are owner/counsel deliverables. | Founder / M1,M7 |

## Reviewed boundaries
SQL derives ownership from auth.uid, enables RLS and revokes direct library/entitlement writes. Admin publishing uses server-assigned app_metadata. Browser viewer uses script-only sandbox and frame identity check; wildcard target is needed for opaque-origin srcdoc and is not by itself a confirmed vulnerability. No high-confidence cross-account exploit established in this local audit. This does not certify deployed settings or all reachable paths.

P0: exposure, data loss, incorrect charging or unusable app. P1: broken core flow. P2: nonblocking defect. P3: polish. Keep P0/P1 blocking the affected release; do not promote this baseline to production while gates remain.
