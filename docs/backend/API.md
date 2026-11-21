# Backend API contract

Base URL: `https://<project-ref>.supabase.co`. All user functions require
`Authorization: Bearer <user access token>` and an `apikey` header as required
by the Supabase client. Responses are `application/json` and `no-store`.
CORS allows the configured web origins; native callers have no Origin header.

## Edge functions

### `POST /functions/v1/verify-premium`

Re-reads the signed-in user's RevenueCat subscriber and writes the canonical
entitlement. JWT required.

Request:

```json
{ "force": true }
```

`force` bypasses the 30-second coalescing cache. Native purchase/restore calls
send it; ordinary refresh can omit it.

Response `200`:

```json
{
  "premium": true,
  "expiresAt": "2026-12-20T00:00:00.000Z",
  "source": "revenuecat",
  "checkedAt": "2026-11-20T07:00:00.000Z",
  "cached": false,
  "entitlement": "collector_plus"
}
```

Errors: `401` missing/invalid JWT, `503` verifier not configured, `502`
RevenueCat unavailable. The client reads the same state from `entitlements`, so
this endpoint is a freshness/repair path, not the only entitlement source.

### `POST /functions/v1/export-account`

Returns the caller's portable account document. JWT required. No body fields are
required. The SQL export is RLS-scoped; the function adds account metadata.

Response `200`:

```json
{
  "schema": 1,
  "exportedAt": "2026-11-20T07:00:00.000Z",
  "account": { "id": "uuid", "email": "user@example.com", "createdAt": "..." },
  "records": [ { "id": "...", "kind": "bottle", "data": {}, "version": 1, "mutation": "...", "deleted": false, "updated": "..." } ],
  "entitlement": { "premium": true, "expiresAt": "...", "source": "revenuecat", "willRenew": true, "environment": "PRODUCTION", "revokedAt": null, "updatedAt": "..." },
  "format": "scent-library-account"
}
```

`account.email` is the authenticated user's own email. No password, token,
service key, RevenueCat secret or other account data is returned.

### `POST /functions/v1/delete-account`

Permanently deletes the caller's cloud account. JWT required.

Request:

```json
{ "confirm": "DELETE", "source": "app", "acknowledgeActiveBilling": false }
```

- `confirm` must be exactly `DELETE`.
- `source` is `app`, `web` or `support`; unknown values become `app`.
- If the account has active Plus, the request returns `409` with
  `code: "ACTIVE_BILLING"` until `acknowledgeActiveBilling` is `true`. Deleting
  the account does not cancel an App Store/Play Store subscription.

Response `200`:

```json
{
  "deleted": true,
  "receiptId": "uuid-or-null",
  "recordCount": 142,
  "billingErased": true,
  "retained": []
}
```

`retained` names any vendor erasure still queued; the account itself is gone
either way. The receipt contains no user id or email. Errors: `400` missing
confirmation, `401` unauthenticated, `409` billing acknowledgement required,
`500` auth deletion failed (nothing local changed; retry).

### `POST /functions/v1/revenuecat-webhook`

Server-to-server only. Not a user endpoint.

Headers:

- `Authorization`: exactly the value configured in the RevenueCat dashboard, or
  `Bearer <value>`.
- `X-RevenueCat-Webhook-Signature`: required when HMAC signing is configured;
  `t=<unix>,v1=<hex hmac-sha256 of "<t>.<raw body>">`.

The function verifies the shared authorization header in constant time, verifies
the HMAC when its secret is set, rejects bodies over 256 KiB, records the event
idempotently, prefers canonical subscriber state, handles transfers, and returns
`200` for handled/ignored events so RevenueCat does not retry. `401`/`500` ask
the provider to retry or alert.

Configured event behavior:

| Event | State |
|---|---|
| `INITIAL_PURCHASE`, `RENEWAL`, `UNCANCELLATION`, `PRODUCT_CHANGE`, `SUBSCRIPTION_EXTENDED`, `REFUND_REVERSED`, `NON_RENEWING_PURCHASE` | Premium until expiry (lifetime when no expiry). |
| `CANCELLATION` | Access until expiry, `will_renew = false`; a refund revokes immediately. |
| `EXPIRATION` | Revoked. |
| `BILLING_ISSUE` | Premium through the grace period, `will_renew = true`. |
| `SUBSCRIPTION_PAUSED` | Access until expiry, no renewal. |
| `TRANSFER` | Destination granted; each transferred-from account revoked. |
| `TEST` | Recorded, no state change. |
| Any event without `collector_plus` | Recorded, no state change. |
| `environment = SANDBOX` | Recorded and ignored unless `ALLOW_SANDBOX=true`. |

### `POST /functions/v1/reconcile-entitlements`

Scheduler-only. Header `x-cron-secret: <CRON_SECRET>` (or Bearer form).
`verify_jwt = false`; the function performs its own constant-time check.

Response `200`:

```json
{ "ok": true, "expired": 0, "considered": 4, "updated": 4, "failures": 0, "erasures": 0 }
```

It first runs `expire_stale_entitlements()`, then re-reads up to 50 due
subscribers, then retries up to 10 queued billing erasures. `ok` is false when
any vendor check failed; the HTTP status remains `200` so a scheduler can record
partial success.

### `GET /functions/v1/health`

Public, no secrets. Returns `200` when the database read succeeds, otherwise
`503`.

```json
{
  "ok": true,
  "service": "scent-library-backend",
  "version": "development",
  "checks": { "database": "ok", "billing": "configured", "webhook": "configured", "reconciliation": "configured" }
}
```

Only configuration presence is reported, never values.

## SQL RPCs

| Function | Caller | Purpose |
|---|---|---|
| `write_library_record(p_id, p_kind, p_data, p_expected_version, p_mutation, p_deleted)` | `authenticated` | Validated create/update/tombstone with optimistic concurrency and idempotent mutation ids. Returns `{status:"ok"\|"conflict", record}`. |
| `library_snapshot_at()` | `authenticated` | Server transaction timestamp used to bound a first pull. |
| `pull_library_records(p_after_updated, p_after_id, p_limit, p_as_of)` | `authenticated` | RLS-scoped keyset page ordered by `(updated, id)`, max 1000 rows; `p_as_of` bounds the first pull and the client starts its delta cursor there. |
| `export_library()` | `authenticated` | RLS-scoped JSON document of records and entitlement, no `user_id`. |
| `apply_entitlement_state(...)` | `service_role` | Idempotent event ledger insert, stale-order guard, entitlement upsert, history append. |
| `revoke_transferred_entitlement(p_user_id, p_event_id, p_reason)` | `service_role` | Revokes a source account on a RevenueCat transfer and records history. |
| `expire_stale_entitlements()` | `service_role` | Deterministically expires past-due premium rows and records history. |
| `search_catalog(p_query, p_family, p_limit, p_offset)` | `anon`, `authenticated` | Published-only ranked full-text search over brand, name, concentration, family, summary and notes. |
| `submit_catalog_entry(p_payload, p_message)` | `authenticated` | Validated contribution to the catalog moderation queue with duplicate and rate-limit checks. |
| `review_catalog_submission(p_id, p_decision, p_note, p_catalog_payload)` | `authenticated` (catalog admin) | Approves into a draft catalog row or rejects with a required note. |

`validate_record_payload` is internal to the write RPC and is not executable by
clients. `validate_catalog_entry`, `normalize_catalog_entry` and
`audit_catalog_change` are trigger functions on `catalog`.

## Catalog discovery

`POST /rest/v1/rpc/search_catalog`

```json
{ "p_query": "amber woody", "p_family": "Amber", "p_limit": 24, "p_offset": 0 }
```

All fields are optional. `p_limit` is clamped to 1-100 (default 24) and
`p_offset` to 0-5000. Only published entries are returned. Ranking uses
`ts_rank` over the brand, name, concentration, family, summary and notes
document with an exact brand-prefix fallback; ties break on brand, name and id
so pagination is stable. The response is an array of
`{ id, payload, rank }`; an empty query returns the catalog in brand/name order
with `rank: 0`. Anonymous callers may search.

## Catalog contributions

`POST /rest/v1/rpc/submit_catalog_entry` (signed in)

```json
{
  "p_payload": {
    "name": "Le Chat Noir", "brand": "Alkemia",
    "concentration": "Eau de parfum", "family": "Amber",
    "notes": ["fur", "musk", "spices"],
    "summary": "Optional context for the reviewer.",
    "source": "https://alkemiaperfumes.com/products/le-chat-noir",
    "year": 2025
  },
  "p_message": "Not in the catalog; official product page attached."
}
```

Server checks: name/brand 1-120 characters, concentration 1-60, family 1-60,
1-30 notes of 1-120 characters, summary at most 600, source HTTPS and at most
500 characters, year 1900-2100, message at most 2000. At most 5 pending
submissions and 20 submissions per rolling 24 hours per account.

Response `200`:

```json
{ "status": "pending", "submissionId": "uuid" }
```

An identical pending submission returns `{status:"pending", existing:true}`.
A match against a published entry returns
`{status:"duplicate", catalogId:"..."}` and writes no row.

The submitter reads only their own rows from `catalog_submissions`. A catalog
admin (`app_metadata.catalog_admin`) reads all rows and the append-only
`catalog_submission_events` trail. Clients have no insert/update grants; the
RPCs are the only write path.

`POST /rest/v1/rpc/review_catalog_submission` (catalog admin)

```json
{
  "p_id": "submission-uuid",
  "p_decision": "approve",
  "p_note": "Verified against the brand page",
  "p_catalog_payload": { "id": "le-chat-noir", "name": "...", "brand": "...", "concentration": "...", "summary": "...", "family": "...", "color": "#...", "packaging": "...", "source": "https://...", "sourceStatus": "brand", "noteStructure": "key", "notes": [], "sizes": [], "seasons": [], "occasions": [] }
}
```

`approve` requires the complete catalog payload and inserts it with
`published = false`, so the existing catalog validation, normalisation and
revision audit run before a separate publish action. `reject` requires a note.
Reviewing a non-pending submission returns
`{status:"not_pending", current:"..."}`.

## Error shape

Edge functions return `{ "error": "human-readable message", "code": "OPTIONAL_CODE" }`.
Clients should show the message, never parse vendor details, and must treat
`409 ACTIVE_BILLING` as a warning that requires explicit acknowledgement.
Postgres RPC errors surface through the Supabase client's `error` object; the
write RPC returns conflicts as data, not as an exception.

## Compatibility

The client falls back to a full `library_records` pull when
`pull_library_records` is missing (`PGRST202`/schema cache), so a client release
can ship before migration 003. `readAccountEntitlement` treats an unreadable
entitlement as free and never unlocks Plus from a failed read.
