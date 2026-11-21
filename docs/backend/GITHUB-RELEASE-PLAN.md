# Backend release plan — GitHub issues, project and PRs

This is the reviewable issue/PR plan for the backend increment. The code and
tests are implemented on the task branch, and the live GitHub artifacts — issues,
Project and pull request — are filed and populated.

## Live artifacts (2026-11-21)

- Epic: [#11](https://github.com/dmitryflynn/fragranceapp/issues/11)
- Account export/deletion: [#12](https://github.com/dmitryflynn/fragranceapp/issues/12)
- Billing/reconciliation: [#13](https://github.com/dmitryflynn/fragranceapp/issues/13)
- Incremental sync/validation: [#14](https://github.com/dmitryflynn/fragranceapp/issues/14)
- Catalog governance: [#15](https://github.com/dmitryflynn/fragranceapp/issues/15)
- CI/health/runbook: [#16](https://github.com/dmitryflynn/fragranceapp/issues/16)
- Review PR: [#18](https://github.com/dmitryflynn/fragranceapp/pull/18)
  (PR #17 was closed when the branch was renamed; #18 is the live review).
  Merged 2026-11-21 as `72b4643`.
- Deployed gate runner: [#19](https://github.com/dmitryflynn/fragranceapp/issues/19)
  and PR [#20](https://github.com/dmitryflynn/fragranceapp/pull/20), merged
  2026-11-21 as `fbc957a`.
- Branch: `feat/11-backend-trust-lifecycle` (renamed from the umbrella branch
  after issue numbers existed; PR #18 tracks it)
- Project: [Scent Library — Backend v1.1](https://github.com/users/dmitryflynn/projects/1)
  — fields, views and all seven items attached and populated. Fine-grained
  personal access tokens cannot write user-owned Projects v2 (a documented
  schema limit, not a missing scope), so the Project is managed through the
  authenticated GitHub app integration rather than `GITHUB_KEY`.

## Epic

**Title:** Backend v1.1 — trustworthy account lifecycle, billing and sync

**Labels:** `area:backend`, `type:epic`, `priority:p0`, `release:v1.1`

**Problem:** The local-first app has a credible library, but the server side is
not release-grade: no account export/deletion, a verifier without a webhook or
reconciliation, full-snapshot sync with no server validation, and catalog writes
without an audit trail.

**Outcome:** A Supabase backend that a collector can trust with their archive and
that an operator can run: portable export, permanent deletion, verifiable billing
lifecycle, bounded/incremental sync, validated and auditable catalog publishing,
health/observability and CI.

**Evidence:** `docs/backend/MARKET-RESEARCH.md`, `docs/backend/ARCHITECTURE.md`,
`docs/backend/API.md`, `docs/backend/RUNBOOK.md`, `tests/backend.test.ts`,
`tests/revenuecat.test.ts`, `tests/storage.test.ts`.

**Exclusions:** social feed, marketplace, authenticity verification, AI note
inference, live store products, legal/privacy page text, deployed-environment
QA.

**Dependencies:** Supabase project access; RevenueCat products/webhook; store
sandbox accounts; owner authorization for deployment and merge.

**Cash required:** $0 for this repository work. Production may require Supabase
plan/PITR and RevenueCat Pro (webhooks), which the owner must approve separately.

**Migration/rollback:** Apply 001→002→003. 003 is additive. Roll back code by
redeploying the previous functions/client; do not drop tables or erase records.
Account deletion is irreversible by design.

**Acceptance:** all child issues accepted; `npm run check` and `npm run build`
pass; backend checklist in the runbook passes on a deployed preview; no P0/P1
open.

---

## Issue 1 — Account export and deletion (store compliance)

**Labels:** `area:backend`, `type:feature`, `priority:p0`, `release:v1.1`

**Problem:** Apple 5.1.1(v) and Google Play require in-app deletion plus a web
resource; users repeatedly ask to download their collection. The app currently
has local export but no server account export or deletion.

**Scope:** `export-account`, `delete-account`, `export_library()`,
`account_deletion_receipts`, `billing_erasure_queue`, Profile account controls,
`/delete-account` web route, auth sign-out behavior.

**Exclusions:** email-based deletion without sign-in; soft deletion; legal
retention policy.

**Acceptance criteria:**
- Signed-in export returns only the caller's records, entitlement and own
  account metadata; no `user_id` inside records.
- Deletion requires `confirm: "DELETE"`; active Plus requires explicit billing
  acknowledgement and explains that store billing is separate.
- RevenueCat subscriber erasure is attempted; failure is queued, not used to
  block the user's exit.
- Auth deletion cascades library/entitlement/history; a receipt has no email or
  user id.
- `/delete-account` is a stable web URL that opens the authenticated flow.
- Signed-out calls return 401; wrong confirmation returns 400; active billing
  without acknowledgement returns 409.

**Tests:** `tests/backend.test.ts` export/RLS/rules; manual deployed export and
two-account isolation; deletion of a disposable account; receipt/queue queries.
**Privacy:** no email in receipts/logs; export is the user's own data.
**Rollback:** disable functions, restore previous client; account deletion is
not reversible.

---

## Issue 2 — Billing webhook, canonical state and reconciliation

**Labels:** `area:backend`, `type:feature`, `priority:p0`, `release:v1.1`

**Problem:** The verifier only reads RevenueCat on demand. Refunds, expirations,
transfers and billing issues do not propagate; retries lack an idempotency
ledger; there is no reconciliation.

**Scope:** `revenuecat-webhook`, shared RevenueCat mapping, `billing_events`,
`apply_entitlement_state`, `expire_stale_entitlements`,
`revoke_transferred_entitlement`, `reconcile-entitlements`, verifier cache,
entitlement history.

**Acceptance criteria:**
- Authorization header is checked in constant time; HMAC is verified when
  configured; unsigned/malformed requests are rejected.
- Duplicate event ids are no-ops; out-of-order events cannot revoke newer
  access.
- Canonical subscriber state is preferred; event fallback is recorded.
- Cancellation keeps access until expiry; refund/expiration revoke; billing
  grace; transfer revokes sources.
- Sandbox/test events are recorded but do not change production entitlements.
- Reconciliation expires stale rows, re-reads bounded subscribers and retries
  erasure jobs.
- Entitlements remain client-read-only; history is account-scoped.

**Tests:** `tests/backend.test.ts` billing suite; `tests/revenuecat.test.ts` event
matrix/HMAC; sandbox webhook test in a non-production project.
**Rollback:** disable webhook, redeploy previous function, run reconciliation
from canonical state; no manual premium edits.

---

## Issue 3 — Incremental sync, validation and quotas

**Labels:** `area:backend`, `type:feature`, `priority:p1`, `release:v1.1`

**Problem:** Every sync downloads the whole library; the server accepts any JSON
object under the size cap; a compromised client can use the database as bulk
storage. Existing clients need a safe fallback.

**Scope:** `pull_library_records`, `library_snapshot_at`, `(updated,id)` index,
`validate_record_payload`, write-RPC validation, active-record ceiling, client
cursor and full-pull fallback.

**Acceptance criteria:**
- Keyset pagination returns no duplicates and never crosses accounts; limit is
  clamped to 1..1000.
- Cursor persists per account and is cleared on device reset.
- Client bounds the first pull by the server snapshot, uses the RPC on later
  syncs, and falls back on `PGRST202`.
- Invalid bottle/wear/list/shelf/fragrance/award/preference payloads are
  rejected server-side.
- Active records are capped at 10,000; tombstones still work and deleting frees a
  slot.
- The revision/conflict/idempotency protocol is unchanged.

**Tests:** `tests/backend.test.ts` cursor/validation/quota; `tests/storage.test.ts`
delta/fallback/reset; existing domain/storage tests.
**Rollback:** client full-pull fallback; migration is additive.

---

## Issue 4 — Catalog validation, provenance and revision audit

**Labels:** `area:backend`, `type:feature`, `priority:p1`, `release:v1.1`

**Problem:** Catalog publishing trusts the admin client for shape and rights.
There is no history to investigate a bad or disputed record.

**Scope:** `validate_catalog_entry`, `normalize_catalog_entry`,
`audit_catalog_change`, `catalog_revisions`, publication metadata, catalog
indexes.

**Acceptance criteria:**
- Invalid source (non-HTTPS), missing summary/family/status, invalid arrays/sizes
  and a model URL without `modelRights` are rejected by the database.
- Publish sets `published_at` and `published_by` on transition.
- Insert/update/delete each append an immutable revision with actor and payload.
- Only catalog admins can read revisions; clients still see only published rows.
- Existing admin JSON flow continues to work; server errors are shown.

**Tests:** `tests/backend.test.ts` catalog suite; admin publish in a deployed
preview.
**Rollback:** unpublish and restore the prior payload from `catalog_revisions`;
do not delete the audit table.

---

## Issue 5 — CI, health and operational runbook

**Labels:** `area:backend`, `type:chore`, `priority:p1`, `release:v1.1`

**Problem:** Backend rules are only verified manually; there is no health probe,
CI gate or operator runbook.

**Scope:** `.github/workflows/ci.yml`, `scripts/backend-check.mjs`, `health`
function, `docs/backend/*`, README/VALIDATION/RISK updates.

**Acceptance criteria:**
- CI runs install, typecheck, lint, unit/PostgreSQL tests, backend policy check,
  web build, Playwright install and e2e.
- `backend:check` fails on missing RLS, unsafe `security definer`, missing
  function config/JWT policy, service-role/secret references in the client, and
  secret patterns in server code.
- `GET /health` verifies database reachability without exposing values.
- Runbook covers deploy order, secrets, webhook, cron, verification, monitoring,
  backup/restore, rollback, incidents, retention and known gaps.

**Tests:** CI on the PR; local `npm run check`, `npm run build`, `npm run
test:e2e`; deployed health/401/CORS checks.
**Rollback:** remove the workflow/health route; no data impact.

---

## GitHub Project

Live at [Scent Library — Backend v1.1](https://github.com/users/dmitryflynn/projects/1).

| Field | Type | Values |
|---|---|---|
| Status | single select | Backlog, Ready, In progress, In review, Done |
| Priority | single select | P0 - Critical, P1 - High |
| Area | single select | Backend, CI & Operations |
| Release | single select | v1.1 |
| Evidence | text | PR/CI link, test command and result, deployed check |

Views: **Delivery table** (table) and **Release board** (board by Status).

Attached and populated: epic #11, children #12–#16, PR #18.

- Status: epic **In progress**; #12-#16 and #19 **In review** because their
  acceptance criteria still require a deployed run; PR #18 and PR #20 **Done**
  (merged, CI green).
- Priority: P0 for #12 account lifecycle, #13 billing, #16 CI/ops and the PR;
  P1 for #14 sync, #15 catalog and the epic.
- Area: Backend, except #16 which is CI & Operations.
- Release: `v1.1` on every item.

Rules: child issues move to **Ready** only when dependencies and owner
authorization are present; **Done** requires accepted criteria, test evidence,
deployed verification where applicable, and updated risks/limitations.

## Branches and PRs

Repository policy requires `<type>/<issue-number>-<short-description>`. The live
release branch is `feat/11-backend-trust-lifecycle` (epic #11); PR #18 references
#11–#16. If the review is split, use:

- `feat/12-account-export-deletion`
- `feat/13-billing-webhook-reconciliation`
- `feat/14-incremental-sync-validation`
- `feat/15-catalog-governance`
- `chore/16-backend-ci-runbook`

Each PR body must include: linked issue, outcome, validation commands/results,
privacy/authorization notes, migration/rollback, deployed checks, and remaining
gates. Use `Refs #<n>` unless merging satisfies the entire issue. Do not merge
without owner authorization.

## Current execution note (2026-11-21)

Backend v1.1 is merged. PR #18 landed as `72b4643` (CI 44849820040 green) and
PR #20, the deployed gate runner, landed as `fbc957a` (CI 44851160816 green).
The epic and its children are on `master`; local verification is `npm run check`
with 75 tests in 10 files.

Project creation through `GITHUB_KEY` returns `Resource not accessible by
personal access token (createProjectV2)` because the stored credential is a
fine-grained token, which cannot access user-owned Projects v2 at all; board
work therefore runs through the authenticated GitHub app integration.

What is left is deployed verification, not repository work: deploy migrations
and functions, set the function secrets, register the RevenueCat webhook and
reconciliation schedule, then run `npm run release:gates` per `RUNBOOK.md`
section 6 and attach the JSON report to #19 and #12-#16. No Supabase project,
store sandbox, scheduler, backup or device was available in this workspace, so
none of those gates is evidenced yet and no item is marked Done on their
behalf.
