# Feature inventory

Statuses: implemented = local code exists and named checks exercise portions; partial = incomplete behavior; unverified = external/physical integration not demonstrated; blocked = missing prerequisites; deferred = intentional future scope.

| Capability | State | Evidence / release gap |
|---|---|---|
| Catalog search and families | Implemented | Browser flows; only 16 starter editions, not broad coverage |
| Detail, notes, editions | Partial | Seed metadata; editorial and field-level provenance review M4 |
| Performance | Partial | Personal observations; no verified community dataset |
| Brand profiles/filters | Implemented locally | Curated lineups, not complete brand catalogs |
| Multiple bottles/samples/decants | Implemented | Domain/storage/browser tests; scale testing M5 |
| Size/concentration/packaging | Partial | Recorded fields; normalized variant model M4 |
| Shelves | Implemented locally | Extended lifecycle/usability tests M5 |
| Private custom entries | Implemented | Browser persistence test |
| Wishlist/sampling/decisions | Implemented | Browser sample workflow |
| Diary | Implemented | Browser persistence; date/time edge matrix M5 |
| Comparisons | Implemented locally | Missing-data and accessibility coverage M3/M5 |
| Recommendations/insights | Partial | Rule-based; no validated willingness to pay |
| Historical achievements | Implemented locally | Domain tests; catalog revision integration M4/M5 |
| Local persistence/export/import | Partial | Durable local tests, JSON/CSV and server account export; malformed nested conflict import and local storage eviction remain review items |
| Sync conflict protocol | Partial | Optimistic revisions, idempotent mutations, keyset delta sync, server validation/quota and client fallback covered by PGlite/storage tests; deployed multi-device QA missing |
| Authentication | Partial | Sign-in/sync code and account lifecycle endpoints; live SMTP, recovery and deployed auth QA missing |
| Account deletion/privacy pages | Partial | Server deletion, RevenueCat erasure queue, non-identifying receipt and `/delete-account` web route implemented locally; deployed QA, privacy/support pages and store URL pending |
| Bottle artwork | Implemented | Vector illustration generated in-app from colour and monogram; no third-party photography or packaging image bundled |
| 360/cap/spray | Partial | One model; browser flows; physical realism not established |
| Reduced motion | Implemented locally | Device/screen-reader evidence pending |
| Responsive UI | Partial | Browser screenshots; founder approval/accessibility pending |
| Cloud catalog editor | Partial | Admin RLS, database validation, publish metadata and admin-only revision audit; submission workflow and live admin QA missing |
| Native purchases | Partial | Verifier, authenticated/HMAC webhook, canonical state, transfer/expiry handling, history and reconciliation; real products, sandbox/refund QA and scheduler execution missing |
| Web checkout | Not implemented | M9 |
| PWA offline shell | Partial | Browser flow/cache regression; full upgrade/eviction matrix M7 |
| Signed native builds | Unverified | JavaScript/Hermes export is not IPA/APK or physical QA |
| Support/monitoring/backups | Partial | Health endpoint, CI, backend policy guard and operator runbook; live alerting and restore drill missing |
| License/asset rights clearance | Blocked for public launch | Existing licenses preserved; brand/photography clearance M1/M4 |
| Public feeds/trading/authenticity | Deferred | Not included in launch scope |

Use validation evidence for the current check results; historical README claims do not override current results.
