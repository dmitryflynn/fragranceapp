-- Operational layer for collection sharing.
--
-- 005 made shares revocable and defined a retention window, but left the purge
-- to an operator and kept only a lifetime view counter. This migration makes the
-- purge a scheduled, auditable job and records served redemptions so operators
-- can see volume and abuse without storing visitor identifiers.

create table public.collection_share_purge_runs (
  id bigint generated always as identity primary key,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running'
    check (status in ('running', 'succeeded', 'failed')),
  retain_days integer not null check (retain_days between 1 and 365),
  deleted_count integer check (deleted_count is null or deleted_count >= 0),
  error_message text check (error_message is null or length(error_message) <= 500),
  triggered_by text not null default 'scheduler'
    check (triggered_by in ('scheduler', 'manual', 'test')),
  check (
    (status = 'running' and finished_at is null)
    or (status in ('succeeded', 'failed') and finished_at is not null)
  )
);
alter table public.collection_share_purge_runs enable row level security;
revoke all on public.collection_share_purge_runs from anon, authenticated;
create index if not exists collection_share_purge_runs_started_idx
  on public.collection_share_purge_runs (started_at desc);

-- One row per served snapshot. The row intentionally holds only the share id
-- and time: no IP address, user agent, account id or token is recorded.
create table public.collection_share_redemptions (
  id bigint generated always as identity primary key,
  share_id uuid not null references public.collection_shares(id) on delete cascade,
  redeemed_at timestamptz not null default now()
);
alter table public.collection_share_redemptions enable row level security;
revoke all on public.collection_share_redemptions from anon, authenticated;
create index if not exists collection_share_redemptions_redeemed_idx
  on public.collection_share_redemptions (redeemed_at desc);
create index if not exists collection_share_redemptions_share_idx
  on public.collection_share_redemptions (share_id, redeemed_at desc);

-- Same public contract as 005, plus one event row when a snapshot is actually
-- served. Invalid, expired and revoked tokens still record nothing and return
-- exactly {available:false}.
create or replace function public.get_collection_share(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  shared jsonb;
  shared_id uuid;
begin
  if p_token is null or p_token !~ '^[0-9a-fA-F]{64}$' then
    return jsonb_build_object('available', false);
  end if;

  update public.collection_shares s
  set view_count = s.view_count + 1,
    last_viewed_at = now()
  where s.token_hash = encode(sha256(convert_to(lower(p_token), 'UTF8')), 'hex')
    and s.revoked_at is null
    and s.expires_at > now()
  returning s.snapshot, s.id into shared, shared_id;

  if shared is null then
    return jsonb_build_object('available', false);
  end if;

  insert into public.collection_share_redemptions(share_id)
  values (shared_id);

  return jsonb_build_object('available', true, 'share', shared);
end $$;
revoke all on function public.get_collection_share(text) from public;
grant execute on function public.get_collection_share(text) to anon, authenticated;

-- Every scheduled or manual attempt gets exactly one audit row. Failures are
-- caught rather than re-raised so the row survives an autocommit scheduler run;
-- the operations snapshot is the alerting contract for a failed run.
create or replace function public.run_collection_share_purge(
  p_retain_days integer default 30,
  p_triggered_by text default 'scheduler'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  run_id bigint;
  removed integer := 0;
  pruned_redemptions integer := 0;
  pruned_runs integer := 0;
  failure text;
begin
  if p_retain_days is null or p_retain_days not between 1 and 365 then
    raise exception 'Retention must be between 1 and 365 days';
  end if;
  if p_triggered_by is null or p_triggered_by not in ('scheduler', 'manual', 'test') then
    raise exception 'Purge trigger must be scheduler, manual or test';
  end if;

  insert into public.collection_share_purge_runs(retain_days, triggered_by)
  values (p_retain_days, p_triggered_by)
  returning id into run_id;

  begin
    removed := public.purge_collection_shares(p_retain_days);

    with deleted as (
      delete from public.collection_share_redemptions
      where redeemed_at < now() - interval '90 days'
      returning 1
    )
    select count(*)::integer into pruned_redemptions from deleted;

    with deleted as (
      delete from public.collection_share_purge_runs
      where id <> run_id
        and started_at < now() - interval '90 days'
      returning 1
    )
    select count(*)::integer into pruned_runs from deleted;

    update public.collection_share_purge_runs
    set status = 'succeeded',
      finished_at = now(),
      deleted_count = removed
    where id = run_id;
  exception when others then
    failure := left(coalesce(sqlerrm, 'unknown purge failure'), 500);
    update public.collection_share_purge_runs
    set status = 'failed',
      finished_at = now(),
      error_message = failure
    where id = run_id;
  end;

  return jsonb_build_object(
    'runId', run_id,
    'status', case when failure is null then 'succeeded' else 'failed' end,
    'retainDays', p_retain_days,
    'deleted', removed,
    'prunedRedemptions', pruned_redemptions,
    'prunedRuns', pruned_runs,
    'error', failure
  );
end $$;
revoke all on function public.run_collection_share_purge(integer, text) from public, anon, authenticated;
grant execute on function public.run_collection_share_purge(integer, text) to service_role;

-- Idempotent: the named job is replaced rather than duplicated, so a re-run of
-- the migration or a manual repair converges on the same schedule.
create or replace function public.schedule_collection_share_purge()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  existing bigint;
  job_id bigint;
begin
  if to_regclass('cron.job') is null then
    raise exception 'pg_cron is not installed; enable it before scheduling the share purge';
  end if;

  select jobid into existing
  from cron.job
  where jobname = 'scent-purge-collection-shares';
  if existing is not null then
    perform cron.unschedule(existing);
  end if;

  perform cron.schedule(
    'scent-purge-collection-shares',
    '45 4 * * *',
    'select public.run_collection_share_purge(30)'
  );

  select jobid into job_id
  from cron.job
  where jobname = 'scent-purge-collection-shares';
  if job_id is null then
    raise exception 'The share purge job was not created';
  end if;
  return job_id;
end $$;
revoke all on function public.schedule_collection_share_purge() from public, anon, authenticated;
grant execute on function public.schedule_collection_share_purge() to service_role;

-- Operators need to distinguish "the extension is missing" from "the job was
-- removed"; the operations snapshot embeds this.
create or replace function public.collection_share_schedule_status()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  job_id bigint;
  job_schedule text;
  job_active boolean;
begin
  if to_regclass('cron.job') is null then
    return jsonb_build_object(
      'installed', false,
      'scheduled', false,
      'jobId', null,
      'schedule', null,
      'active', null
    );
  end if;

  select jobid, schedule, active
  into job_id, job_schedule, job_active
  from cron.job
  where jobname = 'scent-purge-collection-shares';

  return jsonb_build_object(
    'installed', true,
    'scheduled', job_id is not null,
    'jobId', job_id,
    'schedule', job_schedule,
    'active', job_active
  );
end $$;
revoke all on function public.collection_share_schedule_status() from public, anon, authenticated;
grant execute on function public.collection_share_schedule_status() to service_role;

-- Service-only health snapshot. Purge staleness is measured against a 26-hour
-- window: the daily job runs at 04:45 UTC, so two missed hours is already an
-- incident rather than normal jitter.
create or replace function public.collection_share_operations(p_window_hours integer default 24)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  window_start timestamptz;
  previous_start timestamptz;
  baseline_start timestamptz;
  active_count integer;
  expired_pending integer;
  revoked_pending integer;
  oldest_pending_days numeric;
  window_count integer;
  previous_count integer;
  baseline_count integer;
  distinct_count integer;
  failures integer;
  last_run public.collection_share_purge_runs%rowtype;
  last_success timestamptz;
  baseline_daily numeric;
  stale boolean;
  spike boolean;
  scheduler jsonb;
  alerts jsonb := '[]'::jsonb;
begin
  if p_window_hours is null or p_window_hours not between 1 and 168 then
    raise exception 'Window must be between 1 and 168 hours';
  end if;

  window_start := now() - make_interval(hours => p_window_hours);
  previous_start := window_start - make_interval(hours => p_window_hours);
  baseline_start := window_start - interval '7 days';

  select count(*) into active_count
  from public.collection_shares
  where revoked_at is null
    and expires_at > now();

  select
    count(*) filter (where revoked_at is null)::integer,
    count(*) filter (where revoked_at is not null)::integer,
    round(extract(epoch from now() - min(coalesce(revoked_at, expires_at))) / 86400.0, 1)
  into expired_pending, revoked_pending, oldest_pending_days
  from public.collection_shares
  where coalesce(revoked_at, expires_at) <= now() - interval '30 days';

  select count(*)::integer, count(distinct share_id)::integer
  into window_count, distinct_count
  from public.collection_share_redemptions
  where redeemed_at >= window_start;

  select count(*)::integer into previous_count
  from public.collection_share_redemptions
  where redeemed_at >= previous_start
    and redeemed_at < window_start;

  select count(*)::integer into baseline_count
  from public.collection_share_redemptions
  where redeemed_at >= baseline_start
    and redeemed_at < window_start;

  baseline_daily := round(baseline_count::numeric / 7.0, 2);

  select * into last_run
  from public.collection_share_purge_runs
  order by started_at desc, id desc
  limit 1;

  select max(finished_at) into last_success
  from public.collection_share_purge_runs
  where status = 'succeeded';

  select count(*)::integer into failures
  from public.collection_share_purge_runs
  where status = 'failed'
    and started_at >= now() - interval '7 days';

  stale := last_success is null or last_success < now() - interval '26 hours';
  spike := window_count > greatest(50::numeric, baseline_daily * 5);

  if last_success is null then
    alerts := alerts || '["purge_never_ran"]'::jsonb;
  elsif stale then
    alerts := alerts || '["purge_stale"]'::jsonb;
  end if;
  -- Only the latest attempt pages. `failures7d` stays in the payload as trend
  -- data so a transient failure does not keep alerting after a clean retry.
  if last_run.status = 'failed' then
    alerts := alerts || '["purge_failed"]'::jsonb;
  end if;
  if spike then
    alerts := alerts || '["redemption_spike"]'::jsonb;
  end if;

  scheduler := public.collection_share_schedule_status();
  if coalesce((scheduler->>'installed')::boolean, false)
    and not coalesce((scheduler->>'scheduled')::boolean, false) then
    alerts := alerts || '["purge_schedule_missing"]'::jsonb;
  end if;

  return jsonb_build_object(
    'generatedAt', now(),
    'windowHours', p_window_hours,
    'shares', jsonb_build_object(
      'active', active_count,
      'expiredPendingPurge', expired_pending,
      'revokedPendingPurge', revoked_pending,
      'oldestPendingPurgeDays', oldest_pending_days
    ),
    'redemptions', jsonb_build_object(
      'window', window_count,
      'previousWindow', previous_count,
      'dailyBaseline', baseline_daily,
      'distinctShares', distinct_count,
      'spike', spike
    ),
    'purge', jsonb_build_object(
      'lastRunAt', last_run.started_at,
      'lastRunStatus', last_run.status,
      'lastRunDeleted', last_run.deleted_count,
      'lastRunError', last_run.error_message,
      'lastSuccessAt', last_success,
      'failures7d', failures,
      'stale', stale,
      'schedulerInstalled', coalesce((scheduler->>'installed')::boolean, false),
      'schedule', scheduler
    ),
    'alerts', alerts,
    'healthy', jsonb_array_length(alerts) = 0
  );
end $$;
revoke all on function public.collection_share_operations(integer) from public, anon, authenticated;
grant execute on function public.collection_share_operations(integer) to service_role;

-- Enable Supabase Cron when the platform exposes it, then install the job. The
-- guard keeps local PGlite/CI migrations working, where pg_cron is unavailable;
-- in that case an external scheduler must call the wrapper.
do $$
declare
  job_id bigint;
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    execute 'create extension if not exists pg_cron with schema pg_catalog';
    if exists (select 1 from pg_roles where rolname = 'postgres') then
      execute 'grant usage on schema cron to postgres';
      execute 'grant all privileges on all tables in schema cron to postgres';
    end if;
  end if;

  if to_regclass('cron.job') is not null then
    job_id := public.schedule_collection_share_purge();
    raise notice 'Collection-share purge scheduled as job %', job_id;
  else
    raise notice 'pg_cron unavailable; schedule public.run_collection_share_purge(30) externally';
  end if;
end $$;
