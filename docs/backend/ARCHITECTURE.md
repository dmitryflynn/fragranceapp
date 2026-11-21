# Backend architecture

## Scope

The backend is Supabase Postgres plus Edge Functions. The mobile/web client uses
the public URL and anon/publishable key; authorization is enforced by row-level
security (RLS) and narrowly granted RPCs. The service-role key exists only in
server functions.

```
Expo client ── anon key + user JWT ──> PostgREST (RLS, RPCs)
      │                                      │
      └── user JWT ──> Edge Functions ───────┘
                         │  service role (server only)
                         ├── RevenueCat REST API
                         └── Supabase Auth admin API
```

## Trust boundaries

| Boundary | Rule |
|---|---|
| `library_records` | Clients may only `select` their own rows. All writes go through `write_library_record`, which derives the owner from `auth.uid()` and checks the expected revision plus mutation id. |
| `entitlements` | Clients may only read their own row. Writes come from `apply_entitlement_state` (service-role only) or trusted manual tooling. |
| `billing_events`, `billing_erasure_queue`, `account_deletion_receipts` | No client grants. Service role only. |
| `entitlement_history` | Client may read its own history; inserts are service-role only. |
| `catalog` | Anyone may read published rows; catalog admins (server-assigned `app_metadata.catalog_admin`) may write. Admin writes are validated and audited. |
| `catalog_revisions` | Catalog admins may read; inserts come from the audit trigger. |
| `collection_shares` | No client table grants. Owner-only security-definer RPCs create/list/revoke; public redemption goes through `get_collection_share` using a hashed bearer token. |
| Edge functions | User functions verify the JWT; machine functions verify a shared secret/HMAC. CORS is an allowlist, never authentication. |

## Data model

| Table | Purpose | Retention |
|---|---|---|
| `library_records` | One row per synced object: bottle, wear, list entry, shelf, private fragrance, award, preference. `data` is a validated JSON object, `version` implements optimistic concurrency, `mutation` makes retries idempotent, `deleted` is a tombstone. | Until the user deletes the record/account. |
| `entitlements` | Current server-verified Plus state: premium, expiry, source, environment, product, renewal, revocation, last event/order. | Until account deletion. |
| `entitlement_history` | Append-only state transitions for support and audit. | 400 days, then prune (documented operation). |
| `billing_events` | Sanitized RevenueCat event ledger keyed by provider event id; processing outcome/error. | 400 days. |
| `billing_erasure_queue` | Vendor erasure retries when RevenueCat is unavailable during account deletion. | Until completed, then delete. |
| `account_deletion_receipts` | Non-identifying proof that a deletion ran: timestamp, record count, billing erasure flag, source. | 90 days. |
| `catalog` | Published/editorial metadata plus publication timestamp and actor. | Until retired. |
| `catalog_revisions` | Immutable before/after snapshots of catalog writes. | Indefinite for rights/provenance review. |
| `catalog_submissions` | Contributor proposals with status, normalised fingerprint, reviewer, note and resulting draft catalog id. | Until reviewed; then retained for audit. |
| `catalog_submission_events` | Append-only submission audit (submitted/approved/rejected/duplicate). | Indefinite. |
| `collection_shares` | Owner-scoped share metadata, SHA-256 token hash and a minimised bottle snapshot. The plaintext token exists only in the create response. | Metadata until account deletion; revoked/expired payloads purged 30 days after end. |

## Sync protocol

1. Client hydrates its local snapshot and refuses to mix owners.
2. On first sync it asks for `library_snapshot_at()` and pages
   `pull_library_records(null, null, 500, snapshot)`, so an edit committed
   between pages is excluded from the first pass and picked up by the next
   delta. If migration 003 is not deployed, it falls back to the older
   `id`-ordered full pull. Later syncs call
   `pull_library_records(p_after_updated, p_after_id, 500)`.
3. The cursor starts at the server snapshot for a first pull, then becomes the
   maximum `(updated, id)` received. The keyset comparison is stable when
   several rows share a transaction timestamp.
4. Remote rows merge into local state. A local pending record with a different
   version becomes an explicit conflict; both versions are retained. A remote
   row with the same mutation acknowledges the local write.
5. Pending records are pushed one at a time through `write_library_record`.
   `version = 0` creates; `version > 0` updates; `mutation` makes an interrupted
   retry idempotent. A version mismatch returns a conflict instead of
   overwriting.
6. Only after a complete pull does the client persist the cursor. A failed pull
   is retried from the previous cursor; a failed push leaves `pending` set.

Server guarantees:

- `write_library_record` validates the record shape by kind, enforces an id and
  payload size, and counts only active records against the 10,000-record
  ceiling.
- A tombstone is accepted at the ceiling so deletion is never blocked.
- `pull_library_records` is `security invoker`; RLS prevents cross-account pages.
- The client falls back to the full pull on `PGRST202`/schema-cache errors, so a
  client release is safe before the migration lands.

## Billing state machine

```
RevenueCat ──webhook──> verify auth/HMAC ──> canonical GET /subscribers
                                   │                    │
                                   └── fallback event ──┤
                                                        v
                                   apply_entitlement_state (service role)
                                     ├── billing_events idempotency
                                     ├── stale-order guard (last_event_at)
                                     ├── entitlements upsert
                                     └── entitlement_history append
```

- Duplicate event ids are no-ops; RevenueCat retries reuse the id.
- Canonical subscriber state is preferred because RevenueCat recommends it for
  consistent shape. If the API fails, the event mapping is used and the outcome
  is recorded as `event_fallback`.
- An older event cannot overwrite a newer applied state. Canonical reads use
  processing time as the ordering value because they describe current state.
- `EXPIRATION` revokes; an ordinary `CANCELLATION` keeps access until expiry but
  stops renewal; a `REFUND` cancellation revokes immediately; `BILLING_ISSUE`
  honors the grace period; `TRANSFER` grants the destination and revokes each
  transferred-from account.
- `expire_stale_entitlements` is deterministic and runs at the start of every
  reconciliation, even if no webhook or vendor call succeeds.
- Sandbox events are recorded but ignored unless `ALLOW_SANDBOX=true`.
- Reconciliation is bounded (100 candidates, 50 vendor reads per run) and
  processes up to 10 queued billing erasures.

## Account lifecycle

**Export**: `POST /functions/v1/export-account` authenticates the user, calls
`export_library()` through the user's JWT (RLS applies), adds account id/email/
created-at, and returns a JSON document. The client saves it locally. No account
password, token, entitlement secret or other user's data is included.

**Deletion**: `POST /functions/v1/delete-account` requires `confirm: "DELETE"`.
If Plus is active, `acknowledgeActiveBilling: true` is required because deleting
the account does not cancel an App Store/Play Store subscription. The function:

1. counts the user's records;
2. asks RevenueCat to delete the subscriber profile when the secret is set;
3. queues a retry instead of blocking deletion if the vendor call fails;
4. deletes the Supabase auth user (cascading library/entitlement/history);
5. writes a receipt with no user id or email;
6. returns `{deleted, receiptId, recordCount, billingErased, retained}`.

The client signs out locally and keeps device data, explaining that resetting the
device library is a separate action. The stable web resource is `/delete-account`
(redirects to the authenticated Profile flow), suitable for the Google Play
console URL and store listings.

## Catalog governance

- `validate_catalog_entry` runs before every insert/update and requires identity,
  summary, family, presentation, HTTPS source, note structure/status, arrays,
  positive sizes, a pyramid when declared, and HTTPS model URL plus a rights
  record when a remote model is attached.
- `normalize_catalog_entry` sets `updated`, and on a false→true publication
  transition sets `published_at` and `published_by` from the JWT.
- `audit_catalog_change` appends an immutable revision for insert/update/delete.
  The trigger is `security definer` with an empty `search_path`, so an admin
  cannot bypass the audit by writing directly through PostgREST.
- The client continues to read only published payloads; unpublished drafts and
  revision history remain admin-only.
- `search_catalog` is a `security invoker` RPC over an immutable
  `catalog_search_vector(payload)` with a GIN expression index. It filters on
  `published` and clamps limit/offset; RLS remains the second line of defence.
- Contributions do not write catalog rows. `submit_catalog_entry` derives the
  author from `auth.uid()`, validates and normalises the payload, detects
  duplicates against published entries and pending submissions by fingerprint,
  and enforces 5-pending/20-per-day limits. `review_catalog_submission` checks
  the admin claim, runs under `security definer`, and inserts an approved entry
  as a draft so the 003 validation and audit triggers still apply.
- Every submission insert and status transition appends to
  `catalog_submission_events`; clients have no direct table writes.

## Collection sharing

- A share is a **snapshot**, not a live view. `create_collection_share` reads the
  caller's own bottles and joins the matching private fragrance or published
  catalog entry. It copies a fixed projection into `collection_shares`; later
  edits to the source records do not change what visitors see.
- The projection deliberately excludes price, batch, purchase/acquisition
  details, opened date, shelf membership, account id and email. Wishlist, wear
  log, awards and preferences are never included.
- The token is 64 hex characters from two UUIDs (244 bits). Only
  `sha256(token)` is stored. The plaintext token is returned exactly once and
  cannot be recovered from `list_collection_shares`.
- `get_collection_share` is `security definer` because the table has no public
  grants. It validates the token shape, updates only the view counter and
  timestamp, and returns `{available:false}` uniformly for invalid, expired and
  revoked tokens. No library row is touched on the public path.
- Revocation nulls the token hash and replaces the snapshot with `{}` before the
  row is retained for owner history. Expiry stops redemption without mutating
  the row; `purge_collection_shares` is the service-only retention job.
- Limits: 25 active links, 50 creations per rolling 24 hours, 1-365 day expiry,
  500 bottles and a 1 MB snapshot ceiling.
- A served snapshot appends a `collection_share_redemptions` row with only the
  share id and timestamp. There is no visitor identifier, so volume can be
  measured without turning the public endpoint into a tracking surface.
- Migration 007 owns the operational layer. pg_cron runs
  `run_collection_share_purge(30)` at 04:45 UTC daily; the wrapper records one
  `collection_share_purge_runs` row per attempt, catches failures so the audit
  row persists, and prunes redemption/purge telemetry after 90 days. The named
  job is replaced rather than duplicated on re-run.
- `collection_share_operations(window_hours)` is the service-only health
  contract: active and purge-eligible links, window/previous volume, trailing
  daily baseline, distinct links, last purge status and alerts. It is read-only
  and cannot change shares.

## Failure handling

| Failure | Behavior |
|---|---|
| Client crashes after local write, before push | Record stays `pending`; next sync retries with the same mutation id. |
| Push interrupted after server commit | Retry returns the stored row as `ok` via mutation id; no duplicate version. |
| Two devices edit the same version | Second push gets a conflict; both versions remain for explicit review. |
| Pull fails mid-page | Cursor is not advanced; next sync repeats from the last durable cursor. |
| Migration 003 missing | Client catches the missing RPC and performs a full pull. |
| Webhook duplicated | `billing_events` primary key returns `{applied:false, reason:"duplicate"}`. |
| Webhook out of order | Stale-order guard ignores the event and records `stale_ignored`. |
| RevenueCat outage during webhook | 5xx tells RevenueCat to retry; event-processing failures are visible in logs. |
| RevenueCat outage during account deletion | Auth deletion proceeds; erasure is queued and retried by reconciliation. |
| Catalog admin writes an invalid source/rights record | Database trigger rejects the write; the admin UI shows the error. |
| Share token leaks | Owner revokes; the token hash and snapshot are cleared immediately and the link stops resolving. |
| Share link expires | Public redemption returns `{available:false}` with no condition detail; retention job removes the payload later. |
| Share purge fails | The wrapper records a `failed` run with a bounded error and returns `status:"failed"`; the next day's run retries. Expired/revoked links already stop resolving, so failure affects storage retention, not access. |
| Purge job is missing or stale | `collection_share_operations` alerts with `purge_schedule_missing`, `purge_never_ran` or `purge_stale`; `npm run sharing:ops` exits non-zero. |
| Redemption volume spikes | The operations snapshot flags `redemption_spike` above 50 redemptions and five times the trailing daily baseline; the owner can revoke the link immediately. |

## Known limits

- No live Supabase project was used in this workspace. RLS/RPC behavior is
  exercised in PGlite with simulated `auth.uid()`/`auth.jwt()`; deployed JWT,
  SMTP and two-device QA remain external gates.
- No load test at 10,000 records/account or 100k accounts.
- No RevenueCat sandbox account, store product, or live webhook delivery was
  available.
- Local storage still serializes a whole snapshot; the server delta reduces
  network transfer but not local rewrite cost. Scale/eviction testing remains a
  release gate.
- Legal retention periods and the privacy policy need owner/counsel review.
