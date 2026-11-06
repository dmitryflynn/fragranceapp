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
| Local persistence/export/import | Partial | Durability tests; malformed conflict import and storage limits remain review items |
| Sync conflict protocol | Partial | PostgreSQL simulation and storage tests; deployed multi-device QA missing |
| Authentication | Unverified | Requires backend/email; recovery/deletion incomplete |
| Account deletion/privacy pages | Blocked for public release | M7 |
| Bottle photograph | Partial | Source rights unresolved |
| 360/cap/spray | Partial | One model; browser flows; physical realism not established |
| Reduced motion | Implemented locally | Device/screen-reader evidence pending |
| Responsive UI | Partial | Browser screenshots; founder approval/accessibility pending |
| Cloud catalog editor | Partial | Admin RLS tested; rights enforcement/workflow M4 |
| Native purchases | Unverified | Adapters exist; products, webhooks and sandbox QA M9/M11 |
| Web checkout | Not implemented | M9 |
| PWA offline shell | Partial | Browser flow/cache regression; full upgrade/eviction matrix M7 |
| Signed native builds | Unverified | JavaScript/Hermes export is not IPA/APK or physical QA |
| Support/monitoring/backups | Partial | M0 documentation; real operations M7 |
| License/asset rights clearance | Blocked for public launch | Existing licenses preserved; brand/photography clearance M1/M4 |
| Public feeds/trading/authenticity | Deferred | Not included in launch scope |

Use validation evidence for the current check results; historical README claims do not override current results.
