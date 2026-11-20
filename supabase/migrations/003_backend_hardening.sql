-- Backend hardening: sync scale, payload integrity, account lifecycle,
-- billing lifecycle and catalog provenance.
--
-- Apply after 001 and 002, in filename order. This migration is forward-only:
-- it adds columns/tables/functions and does not delete library records.

-- ---------------------------------------------------------------------------
-- Library sync scale
-- ---------------------------------------------------------------------------

-- Incremental pulls use (updated, id) keyset pagination. The primary key
-- (user_id, id) is optimal for point writes but not for ordered change feeds.
create index if not exists library_records_user_updated_idx
  on public.library_records (user_id, updated, id);

-- A server timestamp for the start of a full pull. Filtering a first pull to
-- `updated <= snapshot` and starting the delta cursor at the snapshot prevents a
-- concurrent edit from slipping between pages. This is a database clock, never
-- a client clock.
create or replace function public.library_snapshot_at()
returns timestamptz
language sql
stable
security invoker
set search_path = ''
as $$ select now() $$;
revoke all on function public.library_snapshot_at() from public, anon;
grant execute on function public.library_snapshot_at() to authenticated;

-- Return the caller's records after a stable cursor. RLS remains the boundary:
-- the function is security invoker, so a caller can never page another account.
-- The three-argument form is dropped so there is exactly one implementation.
drop function if exists public.pull_library_records(timestamptz, text, integer);
create or replace function public.pull_library_records(
  p_after_updated timestamptz default null,
  p_after_id text default null,
  p_limit integer default 500,
  p_as_of timestamptz default null
)
returns table (
  id text,
  kind text,
  data jsonb,
  version bigint,
  mutation text,
  deleted boolean,
  updated timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select r.id, r.kind, r.data, r.version, r.mutation, r.deleted, r.updated
  from public.library_records r
  where r.user_id = (select auth.uid())
    and (p_as_of is null or r.updated <= p_as_of)
    and (
      p_after_updated is null
      or (r.updated, r.id) > (p_after_updated, coalesce(p_after_id, ''))
    )
  order by r.updated, r.id
  limit least(greatest(coalesce(p_limit, 500), 1), 1000);
$$;
revoke all on function public.pull_library_records(timestamptz, text, integer, timestamptz) from public, anon;
grant execute on function public.pull_library_records(timestamptz, text, integer, timestamptz) to authenticated;

-- Per-kind payload validation keeps malformed records out of the cloud even
-- when a compromised or buggy client calls the RPC directly. Extra fields stay
-- allowed so the client can evolve without a server migration.
create or replace function public.validate_record_payload(p_kind text, p_data jsonb)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_data is null or jsonb_typeof(p_data) <> 'object' then
    raise exception 'Record data must be a JSON object';
  end if;

  if p_kind = 'bottle' then
    if jsonb_typeof(p_data->'fragranceId') is distinct from 'string'
      or length(p_data->>'fragranceId') not between 1 and 180 then
      raise exception 'Bottle fragrance reference is invalid';
    end if;
    if coalesce(p_data->>'format', '') not in ('bottle', 'sample', 'decant') then
      raise exception 'Bottle format is invalid';
    end if;
    if jsonb_typeof(p_data->'size') is distinct from 'number'
      or (p_data->>'size')::numeric <= 0 then
      raise exception 'Bottle size is invalid';
    end if;
    if jsonb_typeof(p_data->'remaining') is distinct from 'number'
      or (p_data->>'remaining')::numeric < 0
      or (p_data->>'remaining')::numeric > 100 then
      raise exception 'Bottle remaining amount is invalid';
    end if;
    if jsonb_typeof(p_data->'finished') is distinct from 'boolean'
      or jsonb_typeof(p_data->'currency') is distinct from 'string'
      or length(p_data->>'currency') not between 1 and 8 then
      raise exception 'Bottle completion or currency is invalid';
    end if;
    if p_data ? 'price' and (
      jsonb_typeof(p_data->'price') is distinct from 'number'
      or (p_data->>'price')::numeric < 0
    ) then
      raise exception 'Bottle price is invalid';
    end if;
    if p_data ? 'opened' and (
      jsonb_typeof(p_data->'opened') is distinct from 'string'
      or (p_data->>'opened') !~ '^\d{4}-\d{2}-\d{2}$'
    ) then
      raise exception 'Bottle opening date is invalid';
    end if;
    if p_data ? 'batch' and (
      jsonb_typeof(p_data->'batch') is distinct from 'string'
      or length(p_data->>'batch') > 60
    ) then
      raise exception 'Bottle batch is invalid';
    end if;
    if p_data ? 'acquiredFrom' and (
      jsonb_typeof(p_data->'acquiredFrom') is distinct from 'string'
      or length(p_data->>'acquiredFrom') > 60
    ) then
      raise exception 'Bottle acquisition source is invalid';
    end if;
    if p_data ? 'purchased' and (
      jsonb_typeof(p_data->'purchased') is distinct from 'string'
      or (p_data->>'purchased') !~ '^\d{4}-\d{2}-\d{2}$'
    ) then
      raise exception 'Bottle purchase date is invalid';
    end if;
    if p_data ? 'shelfId' and jsonb_typeof(p_data->'shelfId') is distinct from 'string' then
      raise exception 'Bottle shelf is invalid';
    end if;
    if p_data ? 'packaging' and jsonb_typeof(p_data->'packaging') is distinct from 'string' then
      raise exception 'Bottle packaging is invalid';
    end if;
    return;
  end if;

  if p_kind = 'wear' then
    if jsonb_typeof(p_data->'fragranceId') is distinct from 'string'
      or jsonb_typeof(p_data->'date') is distinct from 'string'
      or (p_data->>'date') !~ '^\d{4}-\d{2}-\d{2}' then
      raise exception 'Wear identity or date is invalid';
    end if;
    if jsonb_typeof(p_data->'rating') is distinct from 'number'
      or (p_data->>'rating')::numeric < 1
      or (p_data->>'rating')::numeric > 5 then
      raise exception 'Wear rating is invalid';
    end if;
    if jsonb_typeof(p_data->'occasion') is distinct from 'string'
      or jsonb_typeof(p_data->'notes') is distinct from 'string' then
      raise exception 'Wear details are invalid';
    end if;
    if p_data ? 'longevity' and (
      jsonb_typeof(p_data->'longevity') is distinct from 'number'
      or (p_data->>'longevity')::numeric < 0
      or (p_data->>'longevity')::numeric > 24
    ) then
      raise exception 'Wear longevity is invalid';
    end if;
    if p_data ? 'projection' and jsonb_typeof(p_data->'projection') is distinct from 'string' then
      raise exception 'Wear projection is invalid';
    end if;
    if p_data ? 'trail' and jsonb_typeof(p_data->'trail') is distinct from 'string' then
      raise exception 'Wear trail is invalid';
    end if;
    return;
  end if;

  if p_kind = 'list' then
    if jsonb_typeof(p_data->'fragranceId') is distinct from 'string'
      or coalesce(p_data->>'status', '') not in ('wishlist', 'sampling', 'tested') then
      raise exception 'List entry is invalid';
    end if;
    if p_data ? 'decision' and coalesce(p_data->>'decision', '') not in ('undecided', 'buy', 'pass') then
      raise exception 'List decision is invalid';
    end if;
    if p_data ? 'rating' and (
      jsonb_typeof(p_data->'rating') is distinct from 'number'
      or (p_data->>'rating')::numeric < 1
      or (p_data->>'rating')::numeric > 5
    ) then
      raise exception 'List rating is invalid';
    end if;
    return;
  end if;

  if p_kind = 'shelf' then
    if jsonb_typeof(p_data->'name') is distinct from 'string'
      or length(p_data->>'name') not between 1 and 80 then
      raise exception 'Shelf name is invalid';
    end if;
    return;
  end if;

  if p_kind = 'fragrance' then
    if jsonb_typeof(p_data->'id') is distinct from 'string'
      or jsonb_typeof(p_data->'name') is distinct from 'string'
      or jsonb_typeof(p_data->'brand') is distinct from 'string'
      or jsonb_typeof(p_data->'concentration') is distinct from 'string'
      or jsonb_typeof(p_data->'summary') is distinct from 'string'
      or jsonb_typeof(p_data->'family') is distinct from 'string'
      or jsonb_typeof(p_data->'color') is distinct from 'string'
      or jsonb_typeof(p_data->'source') is distinct from 'string'
      or jsonb_typeof(p_data->'packaging') is distinct from 'string' then
      raise exception 'Private fragrance identity is incomplete';
    end if;
    if jsonb_typeof(p_data->'notes') is distinct from 'array'
      or jsonb_typeof(p_data->'sizes') is distinct from 'array'
      or jsonb_typeof(p_data->'seasons') is distinct from 'array'
      or jsonb_typeof(p_data->'occasions') is distinct from 'array' then
      raise exception 'Private fragrance lists are invalid';
    end if;
    if coalesce(p_data->>'noteStructure', '') not in ('key', 'pyramid')
      or coalesce(p_data->>'sourceStatus', '') not in ('brand', 'editorial', 'private') then
      raise exception 'Private fragrance structure or source status is invalid';
    end if;
    if exists (
      select 1 from jsonb_array_elements(p_data->'sizes') s
      where jsonb_typeof(s) <> 'number' or (s #>> '{}')::numeric <= 0
    ) then
      raise exception 'Private fragrance sizes are invalid';
    end if;
    if p_data->>'noteStructure' = 'pyramid' and (
      jsonb_typeof(p_data->'pyramid') is distinct from 'object'
      or jsonb_typeof(p_data->'pyramid'->'top') is distinct from 'array'
      or jsonb_typeof(p_data->'pyramid'->'heart') is distinct from 'array'
      or jsonb_typeof(p_data->'pyramid'->'base') is distinct from 'array'
    ) then
      raise exception 'Private fragrance pyramid is invalid';
    end if;
    return;
  end if;

  if p_kind = 'award' then
    if jsonb_typeof(p_data->'title') is distinct from 'string'
      or coalesce(p_data->>'path', '') not in ('collector', 'explorer')
      or jsonb_typeof(p_data->'earned') is distinct from 'string'
      or jsonb_typeof(p_data->'qualifyingIds') is distinct from 'array' then
      raise exception 'Achievement is invalid';
    end if;
    return;
  end if;

  if p_kind = 'preference' then
    if jsonb_typeof(p_data->'theme') is distinct from 'string'
      or jsonb_typeof(p_data->'dislikedNotes') is distinct from 'array'
      or jsonb_typeof(p_data->'reducedMotion') is distinct from 'boolean' then
      raise exception 'Preferences are invalid';
    end if;
    return;
  end if;

  raise exception 'Unknown record kind';
end $$;
revoke all on function public.validate_record_payload(text, jsonb) from public, anon, authenticated;

-- Replace the write RPC with validation and a per-account ceiling. 10,000
-- records is far above a personal collection (including every wear and award)
-- and prevents an authenticated client from using the database as free bulk
-- storage. Only active records count, so deleting always frees a slot and a
-- tombstone is accepted even at the ceiling.
create or replace function public.write_library_record(
  p_id text,
  p_kind text,
  p_data jsonb,
  p_expected_version bigint,
  p_mutation text,
  p_deleted boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_row public.library_records;
  caller uuid := auth.uid();
begin
  if caller is null then raise exception 'Sign in to sync'; end if;
  if p_expected_version is null or p_expected_version < 0
    or p_deleted is null
    or p_mutation is null or length(p_mutation) not between 1 and 180 then
    raise exception 'Invalid revision';
  end if;
  if p_id is null or length(p_id) not between 1 and 180 then
    raise exception 'Invalid record id';
  end if;
  if p_kind is null or p_kind not in ('bottle', 'wear', 'list', 'shelf', 'fragrance', 'award', 'preference') then
    raise exception 'Invalid record kind';
  end if;
  if p_data is null or octet_length(p_data::text) >= 100000 then
    raise exception 'Record payload is too large';
  end if;
  perform public.validate_record_payload(p_kind, p_data);

  if p_expected_version = 0 and not p_deleted and (
    select count(*) from public.library_records
    where user_id = caller and not deleted
  ) >= 10000 then
    raise exception 'Library record limit reached. Export or remove records before adding more.';
  end if;

  if p_expected_version = 0 then
    insert into public.library_records(user_id, id, kind, data, mutation, deleted)
    values (caller, p_id, p_kind, p_data, p_mutation, p_deleted)
    on conflict do nothing;
  end if;

  select * into current_row
  from public.library_records
  where user_id = caller and id = p_id
  for update;

  if not found then
    return jsonb_build_object('status', 'conflict', 'record', null);
  end if;
  if current_row.mutation = p_mutation then
    return jsonb_build_object('status', 'ok', 'record', to_jsonb(current_row) - 'user_id');
  end if;
  if current_row.version <> p_expected_version then
    return jsonb_build_object('status', 'conflict', 'record', to_jsonb(current_row) - 'user_id');
  end if;
  if current_row.kind <> p_kind then
    raise exception 'Record kind cannot change';
  end if;

  update public.library_records
  set data = p_data,
      version = version + 1,
      mutation = p_mutation,
      deleted = p_deleted,
      updated = now()
  where user_id = caller and id = p_id
  returning * into current_row;

  return jsonb_build_object('status', 'ok', 'record', to_jsonb(current_row) - 'user_id');
end $$;
revoke all on function public.write_library_record(text, text, jsonb, bigint, text, boolean) from public, anon;
grant execute on function public.write_library_record(text, text, jsonb, bigint, text, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Account lifecycle
-- ---------------------------------------------------------------------------

-- No user identifier or email is retained here. The receipt is an operational
-- record that the deletion ran; the client receives its UUID.
create table public.account_deletion_receipts (
  id uuid primary key default gen_random_uuid(),
  requested_at timestamptz not null default now(),
  record_count integer not null default 0 check (record_count >= 0),
  billing_erased boolean not null default false,
  source text not null default 'app' check (source in ('app', 'web', 'support'))
);
alter table public.account_deletion_receipts enable row level security;
revoke all on public.account_deletion_receipts from anon, authenticated;

-- If RevenueCat erasure fails during account deletion, the account is still
-- deleted (the user's right to leave is not blocked by a vendor outage) and a
-- server-only job retries the vendor erasure later.
create table public.billing_erasure_queue (
  user_id uuid primary key,
  requested_at timestamptz not null default now(),
  attempts integer not null default 0 check (attempts >= 0),
  last_attempt_at timestamptz,
  last_error text,
  completed_at timestamptz
);
alter table public.billing_erasure_queue enable row level security;
revoke all on public.billing_erasure_queue from anon, authenticated;
create index if not exists billing_erasure_queue_pending_idx
  on public.billing_erasure_queue (completed_at, requested_at);

-- ---------------------------------------------------------------------------
-- Billing lifecycle
-- ---------------------------------------------------------------------------

alter table public.entitlements
  add column if not exists source text not null default 'unknown',
  add column if not exists environment text,
  add column if not exists product_id text,
  add column if not exists will_renew boolean,
  add column if not exists revoked_at timestamptz,
  add column if not exists last_event_id text,
  add column if not exists last_event_at bigint,
  add column if not exists checked_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();
alter table public.entitlements
  drop constraint if exists entitlements_source_check;
alter table public.entitlements
  add constraint entitlements_source_check
  check (source in ('revenuecat', 'manual', 'unknown'));
create index if not exists entitlements_source_checked_idx
  on public.entitlements (source, checked_at);

-- A complete, portable export generated from the caller's own rows. The edge
-- function adds account metadata and the client saves the returned document.
-- Defined after the entitlement columns it reads.
create or replace function public.export_library()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'schema', 1,
    'exportedAt', now(),
    'records', coalesce(
      (
        select jsonb_agg(to_jsonb(r) - 'user_id' order by r.id)
        from public.library_records r
        where r.user_id = (select auth.uid())
      ),
      '[]'::jsonb
    ),
    'entitlement', (
      select jsonb_build_object(
        'premium', e.premium,
        'expiresAt', e.expires_at,
        'source', e.source,
        'willRenew', e.will_renew,
        'environment', e.environment,
        'revokedAt', e.revoked_at,
        'updatedAt', e.updated_at
      )
      from public.entitlements e
      where e.user_id = (select auth.uid())
    )
  );
$$;
revoke all on function public.export_library() from public, anon;
grant execute on function public.export_library() to authenticated;

create table public.entitlement_history (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  premium boolean not null,
  expires_at timestamptz,
  source text not null,
  environment text,
  product_id text,
  event_id text,
  recorded_at timestamptz not null default now()
);
alter table public.entitlement_history enable row level security;
create policy "Read own entitlement history"
  on public.entitlement_history for select to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.entitlement_history from anon, authenticated;
grant select on public.entitlement_history to authenticated;
create index if not exists entitlement_history_user_idx
  on public.entitlement_history (user_id, recorded_at desc);

-- Server-only ledger. RevenueCat retries reuse the event id, so the primary
-- key makes delivery idempotent. Payloads are sanitized by the function before
-- they reach this table.
create table public.billing_events (
  id text primary key check (length(id) between 1 and 200),
  type text not null check (length(type) between 1 and 80),
  app_user_id text,
  event_timestamp_ms bigint,
  environment text,
  product_id text,
  payload jsonb not null check (jsonb_typeof(payload) = 'object' and octet_length(payload::text) < 100000),
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  outcome text,
  error text
);
alter table public.billing_events enable row level security;
revoke all on public.billing_events from anon, authenticated;
create index if not exists billing_events_user_idx
  on public.billing_events (app_user_id, received_at desc);

-- Apply a canonical entitlement state (from a RevenueCat webhook, the
-- subscriber API or reconciliation). Only the service role may call it.
-- Older events do not overwrite newer state; duplicate event ids are no-ops.
create or replace function public.apply_entitlement_state(
  p_event_id text,
  p_event_type text,
  p_user_id uuid,
  p_premium boolean,
  p_expires_at timestamptz,
  p_will_renew boolean,
  p_source text,
  p_environment text,
  p_product_id text,
  p_event_timestamp_ms bigint,
  p_payload jsonb,
  p_outcome text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_row public.entitlements;
  known_user boolean;
begin
  if p_event_id is null or length(p_event_id) not between 1 and 200 then
    raise exception 'Invalid billing event id';
  end if;
  if p_event_type is null or length(p_event_type) not between 1 and 80 then
    raise exception 'Invalid billing event type';
  end if;
  if p_payload is null or octet_length(p_payload::text) >= 100000 then
    raise exception 'Billing payload is too large';
  end if;

  insert into public.billing_events(id, type, app_user_id, event_timestamp_ms, environment, product_id, payload)
  values (p_event_id, p_event_type, p_user_id::text, p_event_timestamp_ms, p_environment, p_product_id, p_payload)
  on conflict (id) do nothing;

  if not found then
    return jsonb_build_object('applied', false, 'reason', 'duplicate');
  end if;

  select exists(select 1 from auth.users where id = p_user_id) into known_user;
  if p_user_id is null or not known_user then
    update public.billing_events
    set processed_at = now(), outcome = coalesce(p_outcome, 'unknown_user')
    where id = p_event_id;
    return jsonb_build_object('applied', true, 'userKnown', false);
  end if;

  select * into current_row
  from public.entitlements
  where user_id = p_user_id
  for update;

  if found
    and current_row.last_event_at is not null
    and p_event_timestamp_ms is not null
    and current_row.last_event_at > p_event_timestamp_ms then
    update public.billing_events
    set processed_at = now(), outcome = 'stale_ignored'
    where id = p_event_id;
    return jsonb_build_object('applied', true, 'stale', true);
  end if;

  insert into public.entitlements(
    user_id, premium, expires_at, source, environment, product_id,
    will_renew, revoked_at, last_event_id, last_event_at, checked_at, updated_at
  )
  values (
    p_user_id, p_premium, p_expires_at, p_source, p_environment, p_product_id,
    p_will_renew,
    case when p_premium then null else now() end,
    p_event_id, coalesce(p_event_timestamp_ms, 0), now(), now()
  )
  on conflict (user_id) do update set
    premium = excluded.premium,
    expires_at = excluded.expires_at,
    source = excluded.source,
    environment = excluded.environment,
    product_id = excluded.product_id,
    will_renew = excluded.will_renew,
    revoked_at = excluded.revoked_at,
    last_event_id = excluded.last_event_id,
    last_event_at = greatest(public.entitlements.last_event_at, excluded.last_event_at),
    checked_at = excluded.checked_at,
    updated_at = now();

  insert into public.entitlement_history(
    user_id, premium, expires_at, source, environment, product_id, event_id
  )
  values (
    p_user_id, p_premium, p_expires_at, p_source, p_environment, p_product_id, p_event_id
  );

  update public.billing_events
  set processed_at = now(), outcome = coalesce(p_outcome, 'applied')
  where id = p_event_id;

  return jsonb_build_object('applied', true, 'userKnown', true);
end $$;
revoke all on function public.apply_entitlement_state(text, text, uuid, boolean, timestamptz, boolean, text, text, text, bigint, jsonb, text) from public, anon, authenticated;
grant execute on function public.apply_entitlement_state(text, text, uuid, boolean, timestamptz, boolean, text, text, text, bigint, jsonb, text) to service_role;

-- A TRANSFER webhook is delivered to the destination subscriber. Revoke the
-- source subscribers' local entitlement so two accounts cannot both stay Plus.
create or replace function public.revoke_transferred_entitlement(
  p_user_id uuid,
  p_event_id text,
  p_reason text default 'transfer'
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  changed public.entitlements;
begin
  update public.entitlements
  set premium = false,
      will_renew = false,
      revoked_at = now(),
      last_event_id = p_event_id || ':transfer',
      last_event_at = (extract(epoch from now()) * 1000)::bigint,
      updated_at = now()
  where user_id = p_user_id and premium
  returning * into changed;

  if not found then return false; end if;

  insert into public.entitlement_history(
    user_id, premium, expires_at, source, environment, product_id, event_id
  )
  values (
    changed.user_id, false, changed.expires_at, changed.source, changed.environment,
    changed.product_id, p_event_id || ':transfer'
  );
  return true;
end $$;
revoke all on function public.revoke_transferred_entitlement(uuid, text, text) from public, anon, authenticated;
grant execute on function public.revoke_transferred_entitlement(uuid, text, text) to service_role;

-- Deterministic expiry runs even if a webhook is delayed or RevenueCat is
-- unreachable. History keeps the transition auditable.
create or replace function public.expire_stale_entitlements()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  expired_count integer;
begin
  with expired as (
    update public.entitlements
    set premium = false,
        will_renew = false,
        revoked_at = now(),
        updated_at = now()
    where premium
      and expires_at is not null
      and expires_at <= now()
    returning user_id, expires_at, source, environment, product_id
  )
  insert into public.entitlement_history(
    user_id, premium, expires_at, source, environment, product_id, event_id
  )
  select user_id, false, expires_at, source, environment, product_id,
    'expire:' || user_id::text
  from expired;

  get diagnostics expired_count = row_count;
  return expired_count;
end $$;
revoke all on function public.expire_stale_entitlements() from public, anon, authenticated;
grant execute on function public.expire_stale_entitlements() to service_role;

-- ---------------------------------------------------------------------------
-- Catalog governance
-- ---------------------------------------------------------------------------

alter table public.catalog
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists published_at timestamptz,
  add column if not exists published_by uuid references auth.users(id) on delete set null;
create index if not exists catalog_published_idx on public.catalog (published, id);

create table public.catalog_revisions (
  id bigint generated always as identity primary key,
  catalog_id text not null,
  action text not null check (action in ('insert', 'update', 'delete')),
  payload jsonb,
  published boolean not null,
  actor uuid,
  created_at timestamptz not null default now()
);
alter table public.catalog_revisions enable row level security;
create policy "Administrators read catalog history"
  on public.catalog_revisions for select to authenticated
  using (coalesce((auth.jwt()->'app_metadata'->>'catalog_admin')::boolean, false));
revoke all on public.catalog_revisions from anon, authenticated;
grant select on public.catalog_revisions to authenticated;
create index if not exists catalog_revisions_entry_idx
  on public.catalog_revisions (catalog_id, created_at desc);

-- Server-side catalog validation. The admin UI validates too, but the database
-- must not rely on a client for rights/provenance or shape guarantees.
create or replace function public.validate_catalog_entry()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  p jsonb := new.payload;
begin
  if jsonb_typeof(p) <> 'object' then
    raise exception 'Catalog payload must be an object';
  end if;
  if p->>'id' is distinct from new.id then
    raise exception 'Catalog payload id must match the row id';
  end if;
  if octet_length(p::text) >= 100000 then
    raise exception 'Catalog payload is too large';
  end if;
  if coalesce(p->>'name', '') = '' or coalesce(p->>'brand', '') = ''
    or coalesce(p->>'concentration', '') = '' or coalesce(p->>'summary', '') = ''
    or coalesce(p->>'family', '') = '' or coalesce(p->>'color', '') = ''
    or coalesce(p->>'packaging', '') = '' then
    raise exception 'Catalog identity, summary and presentation fields are required';
  end if;
  if coalesce(p->>'source', '') !~ '^https://' then
    raise exception 'Catalog source must be an HTTPS URL';
  end if;
  if coalesce(p->>'noteStructure', '') not in ('key', 'pyramid') then
    raise exception 'Catalog note structure must be key or pyramid';
  end if;
  if coalesce(p->>'sourceStatus', '') not in ('brand', 'editorial', 'private') then
    raise exception 'Catalog source status is invalid';
  end if;
  if jsonb_typeof(p->'notes') is distinct from 'array'
    or jsonb_typeof(p->'sizes') is distinct from 'array'
    or jsonb_typeof(p->'seasons') is distinct from 'array'
    or jsonb_typeof(p->'occasions') is distinct from 'array' then
    raise exception 'Catalog notes, sizes, seasons and occasions must be arrays';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p->'notes') n
    where jsonb_typeof(n) <> 'string' or length(n #>> '{}') > 120
  ) then
    raise exception 'Catalog notes must be short strings';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p->'sizes') s
    where jsonb_typeof(s) <> 'number' or (s #>> '{}')::numeric <= 0
  ) then
    raise exception 'Catalog sizes must be positive numbers';
  end if;
  if p->>'noteStructure' = 'pyramid' and (
    jsonb_typeof(p->'pyramid') is distinct from 'object'
    or jsonb_typeof(p->'pyramid'->'top') is distinct from 'array'
    or jsonb_typeof(p->'pyramid'->'heart') is distinct from 'array'
    or jsonb_typeof(p->'pyramid'->'base') is distinct from 'array'
  ) then
    raise exception 'Catalog pyramid requires top, heart and base arrays';
  end if;
  if p ? 'modelUrl' then
    if jsonb_typeof(p->'modelUrl') is distinct from 'string' or p->>'modelUrl' !~ '^https://' then
      raise exception 'Catalog model URL must be HTTPS';
    end if;
    if coalesce(p->>'modelRights', '') = '' then
      raise exception 'A remote catalog model requires an asset rights record';
    end if;
  end if;
  return new;
end $$;

-- Normalization must run before the row is written; an AFTER trigger cannot
-- change NEW. Publication metadata is therefore separate from revision logging.
create or replace function public.normalize_catalog_entry()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated = now();
  if new.published and (tg_op = 'INSERT' or old.published is distinct from true) then
    new.published_at = now();
    new.published_by = auth.uid();
  end if;
  return new;
end $$;

create or replace function public.audit_catalog_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.catalog_revisions(catalog_id, action, payload, published, actor)
  values (
    case when tg_op = 'DELETE' then old.id else new.id end,
    lower(tg_op),
    case when tg_op = 'DELETE' then old.payload else new.payload end,
    case when tg_op = 'DELETE' then old.published else new.published end,
    auth.uid()
  );

  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

drop trigger if exists catalog_validate on public.catalog;
create trigger catalog_validate
  before insert or update on public.catalog
  for each row execute function public.validate_catalog_entry();

drop trigger if exists catalog_normalize on public.catalog;
create trigger catalog_normalize
  before insert or update on public.catalog
  for each row execute function public.normalize_catalog_entry();

drop trigger if exists catalog_audit on public.catalog;
create trigger catalog_audit
  after insert or update or delete on public.catalog
  for each row execute function public.audit_catalog_change();
