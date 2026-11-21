# Backend documentation

The backend is Supabase Postgres plus Edge Functions. Read in this order:

1. [MARKET-RESEARCH.md](MARKET-RESEARCH.md) — why these backend capabilities,
   with forum/review/policy sources and limitations.
2. [ARCHITECTURE.md](ARCHITECTURE.md) — trust boundaries, data model, sync
   protocol, billing state machine, account lifecycle, catalog governance and
   failure handling.
3. [API.md](API.md) — edge-function and RPC contracts, auth, errors, examples.
4. [RUNBOOK.md](RUNBOOK.md) — deploy order, secrets, webhook, scheduler,
   verification checklist, monitoring, backup/restore, rollback and incidents.
5. [GITHUB-RELEASE-PLAN.md](GITHUB-RELEASE-PLAN.md) — epic/child issues, live
   project fields and views, branches, issue/PR links and current run state.

Implementation lives in:

- `supabase/migrations/001_library.sql`, `002_reject_null_revision.sql`,
  `003_backend_hardening.sql`
- `supabase/functions/{verify-premium,export-account,delete-account,revenuecat-webhook,reconcile-entitlements,health}`
- `supabase/functions/_shared/{http,revenuecat}.ts`
- `supabase/config.toml`

Automated evidence:

- `tests/backend.test.ts` (PGlite/PostgreSQL RLS, sync, export, validation,
  quota, billing, catalog)
- `tests/revenuecat.test.ts` (event matrix, subscriber state, HMAC, sanitization)
- `tests/storage.test.ts` (delta cursor, snapshot, fallback, reset)
- `scripts/backend-check.mjs` (static RLS/search-path/JWT/secret boundary guard)
- `scripts/release-gates.mjs` (deployed health, 401, CORS, sync RPC, export,
  two-account isolation, webhook, reconciliation and deletion gates)
- `.github/workflows/ci.yml`

No live Supabase project, RevenueCat sandbox, scheduler run, backup restore or
two-device deployment was available in this workspace. Treat deployed
verification as an explicit release gate, not as implied by the local tests.
