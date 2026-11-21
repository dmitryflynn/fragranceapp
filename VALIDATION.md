# Implementation status

Last full validation November 20, 2026; backend rows re-run November 21, 2026 in the
Linux cloud workspace.

| Check | Result |
|---|---|
| TypeScript strict check | Passed |
| Expo ESLint | Passed |
| Domain, storage, CSV, rotation, entitlement, PostgreSQL and RevenueCat tests | 120 passed across 15 files (November 21) |
| Backend policy guard | Passed: 7 migrations, 13 tables with RLS, 20 security-definer functions, 6 edge functions with JWT policy, no service-role/secret references in the client |
| Chrome phone-sized and desktop user flows | 20 passed (10 flows × 2 viewports) |
| Production web export | Passed; 44-file offline shell, including the `/delete-account` route |
| iOS/Android JavaScript/Hermes export | Not rerun in this pass; the previous revision passed and no native-only module changed |
| Expo Doctor | Not rerun in this pass |
| Deployed Supabase project, SMTP, RevenueCat sandbox, webhook delivery, backup restore | Not performed |

## Backend coverage added

- **Account lifecycle**: RLS-scoped export, confirmed permanent deletion, auth
  cascade, non-identifying receipt, RevenueCat erasure with a retry queue, active
  subscription acknowledgement, and a stable `/delete-account` web resource.
- **Billing**: authenticated/HMAC webhook receiver, idempotent event ledger,
  canonical subscriber reads, stale-event protection, cancellation/refund/
  expiration/billing-issue/transfer behavior, entitlement history, deterministic
  expiry, bounded reconciliation and erasure retries.
- **Sync**: `(updated, id)` keyset pagination, per-account cursor, client
  full-pull fallback for an older schema, per-kind server payload validation,
  id size checks and a 10,000-active-record ceiling.
- **Catalog**: database-side validation of sources/rights/editorial fields,
  publication timestamp/actor, and an immutable admin-only revision audit.
- **Sharing operations**: scheduled pg_cron retention purge with a durable run
  audit, 90-day telemetry pruning, served-redemption volume, stale/failed/spike
  alerts and a service-only operator check.
- **Operations**: public health endpoint, static backend policy guard, CI
  workflow and deployment/rollback/backup/incident runbook.

The browser suite covers multiple bottle formats, reload/offline navigation,
private custom entries, sampling decisions, diary persistence, cap/spray data
isolation, rotation/wishlist behavior, the mock Plus boundary and the deletion
web route. PostgreSQL tests cover per-account reads, optimistic revisions,
idempotent mutations, blocked direct writes, entitlement protection, delta
cursors, export scoping, payload validation/quotas, billing idempotency and
ordering, transfers, expiry, and catalog validation/audit. RevenueCat unit tests
cover the event matrix, subscriber state, HMAC verification and payload
minimization.

## External setup and release work

- Create the Supabase project, apply 001→007, deploy the six functions and
  configure the secrets/webhook/scheduler in `docs/backend/RUNBOOK.md`.
- Supply a reviewed, permissioned fragrance catalog and product imagery. Included
  content is a 16-edition editorial seed, not full market or complete brand
  coverage.
- Only the Tom Ford bottle has an interactive model, and it is geometry-only.
  Every other bottle image is generated vector artwork, so no third-party
  photography or packaging image is shipped. Catalog text and brand-name use
  still need commercial review.
- The included model is an appearance reconstruction; hidden geometry and mist
  have not been physically validated against a measured atomizer.
- Configure email confirmation/delivery, redirect URLs and recovery; run live
  auth, two-device sync, offline-to-online and account-switching QA.
- Configure native store products, RevenueCat keys and the webhook, then test
  sandbox purchase/restore/cancellation/refund/expiration and reconciliation.
  No payment was attempted or collected.
- Build signed binaries with EAS/store credentials and test on physical iPhone
  and Android devices. JavaScript exports and phone-sized browser tests do not
  establish GPU performance, gestures, thermal behavior, OS file sharing or
  native billing behavior.
- Complete privacy/support pages, legal retention review and the Play Console
  deletion URL using the web resource.
- npm reported moderate upstream build-tool advisories involving Expo's
  glob/minimatch chain; no high/critical production advisory was reported. SDK
  compatibility was preserved rather than forcing the audit tool's proposed
  downgrade.

No external backend, website hosting or app-store release was deployed in this
session. See README.md and `docs/backend/` for setup and operations.
