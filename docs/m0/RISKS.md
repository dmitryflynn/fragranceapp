# Risk register and security review

## Fixed in M0
- NULL revision could bypass optimistic version comparison in the library RPC for an authenticated caller's own rows. Migration 002 explicitly rejects NULL revision/deleted inputs. Regression verifies the original record survives. Apply 001 and 002 in order.
- Offline cache identity used filenames only. Content changes now change its identity; deterministic regression added.
- Browser validation could reuse a server from the former workspace. Dedicated 8091 server now refuses reuse.

## Open release gates
| ID | Risk / evidence | Owner / gate |
|---|---|---|
| R01 | 15 moderate npm advisory entries; no high/critical reported. Review upstream compatible fixes; do not force SDK downgrade. | AI / next dependency review, before release |
| R02 | No live backend, SMTP, recovery or deletion QA. | Founder + AI / M5,M7 |
| R03 | Rights text is not permission; supplied/brand photographs and derived model textures uncleared. | Founder / M1,M4 |
| R04 | Import validation does not yet comprehensively validate nested conflict/history payloads. | AI / M5 malformed-import gate |
| R05 | Sync/account switching and reset during in-flight requests require deployed concurrent-device validation. | AI / M5 |
| R06 | Whole-snapshot storage needs scale/eviction testing. | AI / M5 |
| R07 | Billing verifier lacks full webhook/reconciliation and robust external failure handling. | AI / M9 |
| R08 | Physical realism and per-model mechanics unvalidated; one reconstructed model. | Founder + AI / M6 |
| R09 | No Android hardware access. iPhone 14 available but no device runtime evidence yet. | Founder / M8,M11 |
| R10 | Cache activation and pending-edit upgrade behavior need full lifecycle tests. | AI / M7 |
| R11 | Account MFA/recovery, independent encrypted backup destination and contracting eligibility unconfirmed. | Founder / M0 external checklist |
| R12 | Existing root MIT license belongs to Expo template; app/asset ownership and distribution terms require separate decision. Preserve existing attribution. | Founder / M1 |

## Reviewed boundaries
SQL derives ownership from auth.uid, enables RLS and revokes direct library/entitlement writes. Admin publishing uses server-assigned app_metadata. Browser viewer uses script-only sandbox and frame identity check; wildcard target is needed for opaque-origin srcdoc and is not by itself a confirmed vulnerability. No high-confidence cross-account exploit established in this local audit. This does not certify deployed settings or all reachable paths.

P0: exposure, data loss, incorrect charging or unusable app. P1: broken core flow. P2: nonblocking defect. P3: polish. Keep P0/P1 blocking the affected release; do not promote this baseline to production while gates remain.
