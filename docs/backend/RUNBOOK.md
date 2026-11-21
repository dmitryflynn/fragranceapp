# Backend runbook

This runbook is for the owner/operator of the Supabase project. Nothing here was
executed against a live project in this workspace. Commands assume the Supabase
CLI is authenticated and the repository is linked to the intended project.

## 1. Deploy order

1. **Database**: apply `supabase/migrations/001_library.sql`,
   `002_reject_null_revision.sql`, `003_backend_hardening.sql`,
   `004_catalog_discovery_and_submissions.sql`, then
   `005_collection_sharing.sql`, then `006_bottle_date_validation.sql`, then
   `007_collection_sharing_operations.sql` in filename order. Never skip 002; it
   closes the NULL-revision bypass. 004, 005 and 007 are additive and safe to
   apply while the current client is live. 007 enables pg_cron when the platform
   exposes it and schedules the share purge.
2. **Functions**: deploy `verify-premium`, `export-account`, `delete-account`,
   `revenuecat-webhook`, `reconcile-entitlements` and `health` with the
   `supabase/config.toml` JWT policy.
3. **Secrets**: set the server secrets below.
4. **Client**: ship the client after or with the migration. The client has a
   full-pull fallback for the missing delta RPC, so it is safe to ship first.
5. **Verification**: run the checklist in section 6 before enabling store
   purchase traffic, call `search_catalog` anonymously to confirm published
   catalog rows are searchable, and create/revoke a share to confirm the public
   token path and owner controls.

```bash
npx supabase link --project-ref <project-ref>
npx supabase db push
npx supabase functions deploy verify-premium export-account delete-account revenuecat-webhook reconcile-entitlements health
```

`supabase db push` applies migrations; review the plan before confirming. Keep a
database backup before the first production migration.

## 2. Secrets

Set these in Supabase Dashboard → Project Settings → Edge Functions → Secrets (or
`supabase secrets set`). Never put them in `.env`, `app.json`, source, logs or a
GitHub issue.

| Name | Required | Purpose |
|---|---|---|
| `REVENUECAT_SECRET_KEY` | For billing | RevenueCat REST API bearer; also used for subscriber erasure. |
| `REVENUECAT_WEBHOOK_AUTH` | For webhook | Exact authorization header configured in the RevenueCat webhook. Use at least 32 random characters. |
| `REVENUECAT_WEBHOOK_SIGNING_SECRET` | Recommended | HMAC secret for `X-RevenueCat-Webhook-Signature`. |
| `ALLOWED_ORIGINS` | Production | Comma-separated web origins, e.g. `https://app.example.com`. Native calls have no Origin. |
| `CRON_SECRET` | For reconciliation | Shared secret for the scheduler; 32+ random characters. |
| `ALLOW_SANDBOX` | Optional | Set `true` only on a non-production testing project to let sandbox events change entitlements. |
| `RELEASE_VERSION` | Optional | Human-readable version shown by `/health`. |

Supabase supplies `SUPABASE_URL`, `SUPABASE_ANON_KEY` and
`SUPABASE_SERVICE_ROLE_KEY` to functions. Do not duplicate them in client env.

Rotate `REVENUECAT_WEBHOOK_AUTH`, the HMAC secret and `CRON_SECRET` on a
schedule and after any suspected exposure. Rotating the webhook secret requires
updating RevenueCat first (or briefly accepting retries), then the function
secret.

## 3. RevenueCat webhook

1. RevenueCat → Integrations → Webhooks → add configuration.
2. URL: `https://<project-ref>.supabase.co/functions/v1/revenuecat-webhook`.
3. Authorization header: the exact `REVENUECAT_WEBHOOK_AUTH` value.
4. Enable HMAC signing and copy the signing secret to
   `REVENUECAT_WEBHOOK_SIGNING_SECRET`.
5. Send production events; send sandbox only if `ALLOW_SANDBOX=true` on a
   non-production project, otherwise they are recorded and ignored.
6. Send a dashboard test event and confirm a `TEST` row in `billing_events`.

The endpoint returns `200` for handled, duplicate and ignored events. `401`
means the authorization/HMAC is wrong; `500` means processing failed and
RevenueCat will retry up to five times. Inspect function logs and
`billing_events` for the event id, type and outcome (no email is logged).

## 4. Reconciliation schedule

Preferred: Supabase Cron (`pg_cron` + `pg_net`) with the secret in Vault.

```sql
-- Run once in the SQL editor after enabling pg_cron and pg_net and storing the
-- secret in Vault as scent_cron_secret. Replace <project-ref>.
select cron.schedule(
  'scent-reconcile-entitlements',
  '15 4 * * *',
  $$
  select net.http_post(
    url := 'https://<project-ref>.supabase.co/functions/v1/reconcile-entitlements',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'scent_cron_secret')
    ),
    body := '{}'::jsonb
  );
  $$
);
```

An external scheduler is equally valid; it must send `x-cron-secret` and treat a
non-200 as an alert. Reconciliation expires stale access first, so a delayed or
missed webhook cannot leave premium active past `expires_at`.

### Collection-share retention

Expired and revoked links stop resolving immediately. Migration 007 installs
the service-only purge job so their snapshots do not remain indefinitely:

- pg_cron job `scent-purge-collection-shares`, `45 4 * * *` UTC, command
  `select public.run_collection_share_purge(30)`.
- The wrapper records every attempt in `collection_share_purge_runs`, catches a
  failure so the row persists, and prunes redemption/purge telemetry after 90
days.

Verify after deployment:

```sql
select jobid, jobname, schedule, active
from cron.job where jobname = 'scent-purge-collection-shares';

select jobid, status, return_message, start_time, end_time
from cron.job_run_details
where jobid = (select jobid from cron.job where jobname = 'scent-purge-collection-shares')
order by start_time desc limit 5;

select public.run_collection_share_purge(30, 'manual');
select public.collection_share_operations(24);
```

If migration 007 reports that pg_cron is unavailable, enable Supabase Cron and
run `select public.schedule_collection_share_purge();` once as the service role.
An external scheduler is an acceptable fallback; call
`select public.run_collection_share_purge(30, 'manual')` daily and alert on a
non-`succeeded` result or a stale `lastSuccessAt`. Do not schedule the raw
`purge_collection_shares` call: it has no audit row.

## 5. Store/account URLs

- Account deletion web resource: `https://<web-host>/delete-account` (redirects
  to the authenticated Profile flow). Enter this in Google Play Console and link
  it from the store listing/privacy policy.
- Export: in-app **Profile → Export account data**; no public URL is needed.
- Support/privacy pages are still an owner/legal deliverable.

## 6. Verification checklist

Run after every backend deployment.

### Automated gate runner

`scripts/release-gates.mjs` executes the remote half of this checklist against
the deployed project and writes a JSON report that can be attached as release
evidence. It never prints or stores tokens, secrets or passwords. Create two
disposable test accounts (A and B) in the project first.

```bash
export GATE_SUPABASE_URL="https://<project-ref>.supabase.co"
export GATE_SUPABASE_ANON_KEY="<publishable/anon key>"   # client-safe key
export GATE_USER_A_EMAIL=... GATE_USER_A_PASSWORD=...
export GATE_USER_B_EMAIL=... GATE_USER_B_PASSWORD=...
export GATE_WEBHOOK_AUTH="<REVENUECAT_WEBHOOK_AUTH>"
export GATE_WEBHOOK_SIGNING_SECRET="<HMAC secret>"        # optional
export GATE_CRON_SECRET="<CRON_SECRET>"
export GATE_ALLOWED_ORIGIN="https://<web-host>"           # optional
npm run release:gates -- --report artifacts/release-gates.json
```

Flags: `--json` also prints the report, `--report <path>` writes it, and
`--delete-account` (with `GATE_DELETE_USER_EMAIL`/`GATE_DELETE_USER_PASSWORD`)
permanently deletes that disposable account and confirms it can no longer sign
in. Never point the deletion gate at a real user.

The runner writes one probe shelf record per run and immediately tombstones it.
A failed run exits non-zero. Attach the report to the release issue and paste
the summary into the project item's Evidence field. A gate that needs optional
configuration reports SKIP with the missing variable; SKIP is not PASS.

### Sharing operations check

`scripts/sharing-ops.mjs` is the operating check for the sharing retention job
and public redemption volume. It calls the service-only
`collection_share_operations` RPC, so the key is read from the environment and
never printed or written to the report.

```bash
export SHARE_OPS_SUPABASE_URL="https://<project-ref>.supabase.co"
export SHARE_OPS_SERVICE_ROLE_KEY="<service role key>"   # server-only; never ship it
export SHARE_OPS_MAX_DAILY_REDEMPTIONS=10000             # optional
npm run sharing:ops -- --report artifacts/sharing-ops.json
```

It exits `2` when configuration is missing, `1` on any alert, and `0` when the
purge and volume are healthy. Alerts are `purge_never_ran`, `purge_stale`,
`purge_failed`, `purge_schedule_missing`, `purge_job_inactive`,
`scheduler_not_installed`, `redemption_spike` and `redemption_volume_high`.
Run it after every deployment and on the same schedule as the monitor.

Manual checks below that the runner cannot cover remain required:

- [ ] `npm run backend:check` is clean locally.
- [ ] `npx supabase db push --dry-run` shows only the intended migrations.
- [ ] `GET /functions/v1/health` returns `200` and `database: "ok"`.
- [ ] Signed-out `POST /verify-premium`, `/export-account`, `/delete-account`
      return `401`.
- [ ] Account A's export contains only A's records; account B cannot read A's
      rows.
- [ ] Export downloads a JSON document with records, entitlement, account
      metadata and no `user_id` inside records.
- [ ] Delete with a wrong confirmation returns `400`; active Plus without
      acknowledgement returns `409`; a confirmed test account is deleted and a
      receipt is returned.
- [ ] Deleted user's `library_records`, `entitlements` and
      `entitlement_history` are gone.
- [ ] RevenueCat test event is recorded and ignored; a sandbox event is ignored
      on production.
- [ ] A duplicate webhook id returns 200 without a second history row.
- [ ] A renewal after a delayed expiration leaves premium active.
- [ ] `expire_stale_entitlements()` is idempotent.
- [ ] Reconciliation returns a summary and leaves no unbounded vendor loop.
- [ ] Foreign `Origin` is rejected; configured origin is accepted.
- [ ] Catalog insert with an HTTP source/model without rights is rejected;
      admin publish writes a revision with actor and timestamp.
- [ ] Ordinary users cannot read drafts or `catalog_revisions`.
- [ ] A share link returns only the minimised snapshot: no price, batch,
      purchase/acquisition data, shelf id, account id or email.
- [ ] Revoked, expired and malformed tokens all return `{available:false}`;
      revocation clears the snapshot and stored token hash.
- [ ] Account B cannot list or revoke A's share, or create a shelf share from
      A's shelf.
- [ ] `cron.job` contains an active `scent-purge-collection-shares` job at
      `45 4 * * *` pointing at `run_collection_share_purge(30)`; re-running
      `schedule_collection_share_purge()` does not create a duplicate.
- [ ] `cron.job_run_details` shows a completed scheduler run, and a manual
      `run_collection_share_purge(30,'manual')` returns `succeeded` with one
      audit row.
- [ ] `collection_share_operations(24)` returns `healthy: true` with no alerts,
      or every alert has an owner/ticket.
- [ ] `npm run sharing:ops` passes against the deployed project and its report
      contains no key or token.
- [ ] A served snapshot adds one redemption row; invalid, expired and revoked
      tokens add none.
- [ ] `purge_collection_shares(30)` and the operations tables are denied to
      ordinary clients; the audited wrapper removes only links past retention.
- [ ] `SELECT count(*) FROM billing_events WHERE processed_at IS NULL` is 0
      after processing settles.
- [ ] `SELECT count(*) FROM billing_erasure_queue WHERE completed_at IS NULL`
      is 0 or has an owner/ticket.

## 7. Monitoring

Alert on:

- Edge function 5xx rate and p95 latency.
- `billing_events` rows with `processed_at IS NULL` older than 15 minutes.
- `billing_erasure_queue` pending older than 24 hours.
- `entitlements` premium rows with `expires_at < now()` (should be closed by
  reconciliation).
- Database size, connection saturation, slow queries, and RLS denial spikes.
- `/health` non-200 for two consecutive probes.
- `collection_share_operations(24)` alerts: no successful purge for 26 hours,
  latest purge failed, missing/inactive job, or a redemption spike.
- `SHARE_OPS_MAX_DAILY_REDEMPTIONS` breach (default 10000 in a 24-hour window).

Useful queries:

```sql
select outcome, count(*) from public.billing_events
where received_at > now() - interval '24 hours' group by outcome;

select count(*) from public.billing_events
where processed_at is null and received_at < now() - interval '15 minutes';

select count(*) from public.billing_erasure_queue where completed_at is null;

select count(*) from public.entitlements
where premium and expires_at is not null and expires_at < now();

select public.collection_share_operations(24);

select status, count(*) from public.collection_share_purge_runs
where started_at > now() - interval '7 days' group by status;

select count(distinct share_id) as links, count(*) as redemptions
from public.collection_share_redemptions
where redeemed_at > now() - interval '24 hours';
```

Never log emails, JWTs, RevenueCat secrets, service keys or full webhook
payloads. The functions log event ids, types, outcomes and counts.

## 8. Backup and restore

- Enable the provider's daily backups and, for production, point-in-time
  recovery if the plan supports it.
- Before a migration, take/confirm a backup and record its timestamp.
- Quarterly: restore the latest backup into a separate staging project, run the
  test suite and the verification checklist, then delete the staging copy.
- Database backups are not a user export. Keep the in-app JSON/CSV export and the
  server export path working.
- Never test a restore over production. Never erase a user's records to roll
  back a UI or code release.

## 9. Rollback

- **Code/function regression**: redeploy the previous function commit. Edge
  functions are stateless; no database rollback is needed.
- **Client regression**: ship the previous client build. The server keeps
  backward-compatible RPCs and the full-pull fallback.
- **Migration defect**: write a new forward migration. Do not drop tables or
  delete records. 003 only adds objects/columns; older clients continue to work.
- **Billing misconfiguration**: disable the webhook in RevenueCat (events are not
  replayed after re-enable), roll back the secret/function, then run
  reconciliation to restore canonical state from RevenueCat.
- **Catalog bad publish**: unpublish the entry immediately (clients refresh the
  published set) and restore the previous payload from `catalog_revisions` with
  an audited admin write.
- **Share link exposed**: revoke the share. The token hash and snapshot are
  cleared immediately; create a new link rather than trying to rotate a token.
- **Share purge failing**: read the latest `collection_share_purge_runs` row and
  its `error_message`, fix the cause, then call
  `run_collection_share_purge(30,'manual')` and confirm a `succeeded` row. Do not
  hand-delete share rows; expired links are already unavailable and the audit
  trail is the incident record.
- **Share redemption spike**: inspect `collection_share_operations`, identify the
  busiest `share_id`, and ask the owner to revoke if it is abusive. Do not add IP
  logging to investigate; the privacy contract intentionally excludes it.

## 10. Incidents

**Suspected cross-account read/write**: disable the affected function or rotate
the anon key, preserve logs, identify the exact RLS/RPC path, add a regression
test, and do not claim resolution until the path is closed. Notify affected users
according to the privacy policy and applicable law.

**Incorrect billing**: do not hand-edit premium to "fix" a charge. Read the
canonical RevenueCat subscriber, apply the correct state through
`apply_entitlement_state`, record the event id, and reconcile. Refunds and store
cancellations remain the store's process.

**Account deletion failure**: if auth deletion failed, the account still exists;
retry after the auth error is resolved. If vendor erasure failed, the queue row
is the record; do not mark it complete manually without verifying RevenueCat.

**Webhook outage**: RevenueCat retries for about 80 minutes. After recovery, run
reconciliation and inspect `billing_events`; do not bulk-insert synthetic premium
states without a vendor read.

## 11. Retention

| Data | Default |
|---|---|
| Library records | Until user deletion; tombstones retained for sync. |
| Entitlement current state | Until account deletion. |
| Entitlement history | 400 days. |
| Sanitized billing events | 400 days. |
| Deletion receipts | 90 days. |
| Billing erasure queue | Until completed, then delete. |
| Catalog revisions | Indefinite for provenance; review before pruning. |
| Collection shares | Metadata until account deletion; revoked/expired payloads purged 30 days after end. |
| Share redemption telemetry | 90 days; cascade-deleted with the share. |
| Share purge-run audit | 90 days. |

These are engineering defaults, not legal advice. Confirm them against the
privacy policy, tax/consumer record obligations and counsel before launch.

## 12. Known operational gaps

- Live database migrations, RPC behavior and the pg_cron job were verified on
  the project; SMTP, store sandbox, two-device and load tests remain external.
- No automated alerting integration is configured; `npm run sharing:ops` and the
  queries above are the contract for whichever monitor is chosen.
- No backup restore has been executed for this project.
- No custom domain, WAF or rate-limit product is assumed; abuse protection
  relies on JWT auth, payload caps, the 10,000-record quota and provider limits.
