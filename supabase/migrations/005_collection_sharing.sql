-- Private, revocable collection sharing.
--
-- Collectors want to show a shelf without publishing a profile. The server
-- stores only a hash of the link token, copies a minimised snapshot at create
-- time, and exposes that snapshot through one public redemption RPC. Revocation
-- clears the snapshot and the token hash immediately. No library row is ever
-- readable by the public path.

create table public.collection_shares (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  token_hash text unique check (token_hash is null or token_hash ~ '^[0-9a-f]{64}$'),
  scope text not null check (scope in ('collection', 'shelf')),
  shelf_id text,
  title text not null check (length(title) between 1 and 80),
  snapshot jsonb not null
    check (jsonb_typeof(snapshot) = 'object' and octet_length(snapshot::text) <= 1000000),
  item_count integer not null check (item_count between 0 and 500),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  view_count integer not null default 0 check (view_count >= 0),
  last_viewed_at timestamptz,
  check (expires_at > created_at),
  check (
    (scope = 'shelf' and shelf_id is not null)
    or (scope = 'collection' and shelf_id is null)
  )
);
alter table public.collection_shares enable row level security;
revoke all on public.collection_shares from anon, authenticated;
create index if not exists collection_shares_owner_idx
  on public.collection_shares (owner_id, created_at desc);
create index if not exists collection_shares_token_idx
  on public.collection_shares (token_hash)
  where token_hash is not null;

-- Create a share from the caller's own records. The token is generated and
-- returned exactly once; only its SHA-256 hash is stored. The snapshot is a
-- deliberate projection: price, batch, purchase/acquisition data, opened date,
-- shelf membership, account identity and all non-bottle record kinds stay out.
create or replace function public.create_collection_share(
  p_scope text default 'collection',
  p_shelf_id text default null,
  p_title text default null,
  p_expires_in_days integer default 30
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  clean_scope text := coalesce(p_scope, 'collection');
  shelf_name text;
  items jsonb;
  item_total integer;
  token text;
  share_id uuid;
  created timestamptz := now();
  expires timestamptz;
  share_title text;
  active_count integer;
  daily_count integer;
begin
  if caller is null then
    raise exception 'Sign in to create a share';
  end if;
  if clean_scope not in ('collection', 'shelf') then
    raise exception 'Share scope must be collection or shelf';
  end if;
  if p_expires_in_days is null or p_expires_in_days not between 1 and 365 then
    raise exception 'Share expiry must be between 1 and 365 days';
  end if;
  if p_title is not null and (
    length(btrim(p_title)) > 80
    or p_title ~ '[[:cntrl:]]'
  ) then
    raise exception 'Share title is invalid';
  end if;

  select count(*) into active_count
  from public.collection_shares
  where owner_id = caller
    and revoked_at is null
    and expires_at > now();
  if active_count >= 25 then
    raise exception 'Active share limit reached. Revoke a link before creating another.';
  end if;

  select count(*) into daily_count
  from public.collection_shares
  where owner_id = caller
    and created_at > now() - interval '24 hours';
  if daily_count >= 50 then
    raise exception 'Daily share limit reached';
  end if;

  if clean_scope = 'shelf' then
    if p_shelf_id is null or length(btrim(p_shelf_id)) not between 1 and 180 then
      raise exception 'A shelf id is required';
    end if;
    select nullif(btrim(data->>'name'), '') into shelf_name
    from public.library_records
    where user_id = caller
      and id = p_shelf_id
      and kind = 'shelf'
      and not deleted;
    if shelf_name is null then
      raise exception 'Shelf not found';
    end if;
  end if;

  with bottles as (
    select b.id, b.data
    from public.library_records b
    where b.user_id = caller
      and b.kind = 'bottle'
      and not b.deleted
      and (
        clean_scope = 'collection'
        or b.data->>'shelfId' = p_shelf_id
      )
    order by
      lower(coalesce(b.data->>'fragranceId', '')),
      b.id
    limit 501
  ), enriched as (
    select
      b.id,
      b.data,
      coalesce(f.data, c.payload) as meta
    from bottles b
    left join public.library_records f
      on f.user_id = caller
      and f.kind = 'fragrance'
      and f.id = b.data->>'fragranceId'
      and not f.deleted
    left join public.catalog c
      on c.id = b.data->>'fragranceId'
      and c.published
  )
  select coalesce(
    jsonb_agg(
      jsonb_strip_nulls(jsonb_build_object(
        'fragranceId', e.data->>'fragranceId',
        'name', coalesce(e.meta->>'name', e.data->>'fragranceId'),
        'brand', e.meta->>'brand',
        'concentration', e.meta->>'concentration',
        'family', e.meta->>'family',
        'notes', case
          when jsonb_typeof(e.meta->'notes') = 'array' then e.meta->'notes'
          else '[]'::jsonb
        end,
        'color', e.meta->>'color',
        'packaging', e.meta->>'packaging',
        'format', e.data->>'format',
        'size', case
          when jsonb_typeof(e.data->'size') = 'number' then e.data->'size'
          else null
        end,
        'remaining', case
          when jsonb_typeof(e.data->'remaining') = 'number' then e.data->'remaining'
          else null
        end,
        'finished', case
          when jsonb_typeof(e.data->'finished') = 'boolean' then e.data->'finished'
          else null
        end
      ))
      order by
        lower(coalesce(e.meta->>'brand', '')),
        lower(coalesce(e.meta->>'name', e.data->>'fragranceId')),
        e.id
    ),
    '[]'::jsonb
  )
  into items
  from enriched e;

  item_total := jsonb_array_length(items);
  if item_total = 0 then
    raise exception 'There are no bottles to share';
  end if;
  if item_total > 500 then
    raise exception 'A share is limited to 500 bottles';
  end if;

  share_title := coalesce(
    nullif(btrim(p_title), ''),
    case when clean_scope = 'shelf' then shelf_name else 'My collection' end
  );
  expires := created + make_interval(days => p_expires_in_days);
  token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');

  insert into public.collection_shares(
    owner_id, token_hash, scope, shelf_id, title, snapshot, item_count, created_at, expires_at
  )
  values (
    caller,
    encode(sha256(convert_to(token, 'UTF8')), 'hex'),
    clean_scope,
    case when clean_scope = 'shelf' then p_shelf_id else null end,
    share_title,
    jsonb_build_object(
      'schema', 1,
      'title', share_title,
      'scope', clean_scope,
      'createdAt', created,
      'expiresAt', expires,
      'itemCount', item_total,
      'items', items
    ),
    item_total,
    created,
    expires
  )
  returning id into share_id;

  return jsonb_build_object(
    'id', share_id,
    'token', token,
    'scope', clean_scope,
    'title', share_title,
    'expiresAt', expires,
    'itemCount', item_total
  );
end $$;
revoke all on function public.create_collection_share(text, text, text, integer) from public, anon;
grant execute on function public.create_collection_share(text, text, text, integer) to authenticated;

-- Owner-only metadata listing. The token and its hash are never returned.
create or replace function public.list_collection_shares()
returns table (
  id uuid,
  scope text,
  title text,
  item_count integer,
  created_at timestamptz,
  expires_at timestamptz,
  revoked_at timestamptz,
  view_count integer,
  last_viewed_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
begin
  if caller is null then
    raise exception 'Sign in to list shares';
  end if;
  return query
  select s.id, s.scope, s.title, s.item_count, s.created_at, s.expires_at,
    s.revoked_at, s.view_count, s.last_viewed_at
  from public.collection_shares s
  where s.owner_id = caller
  order by s.created_at desc
  limit 100;
end $$;
revoke all on function public.list_collection_shares() from public, anon;
grant execute on function public.list_collection_shares() to authenticated;

-- Revocation is immediate and destructive to the public copy: the token hash is
-- nulled so the link cannot resolve even if a check were later bypassed, and the
-- snapshot is cleared. Metadata remains for the owner's audit/history view.
create or replace function public.revoke_collection_share(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  changed integer;
begin
  if caller is null then
    raise exception 'Sign in to revoke a share';
  end if;
  update public.collection_shares
  set revoked_at = now(),
    token_hash = null,
    snapshot = '{}'::jsonb
  where id = p_id
    and owner_id = caller
    and revoked_at is null;
  get diagnostics changed = row_count;
  return changed > 0;
end $$;
revoke all on function public.revoke_collection_share(uuid) from public, anon;
grant execute on function public.revoke_collection_share(uuid) to authenticated;

-- Public redemption. Invalid, expired and revoked tokens all produce the same
-- response so the endpoint is not an oracle. Only a served snapshot increments
-- the owner-visible view counter; no library row is consulted at redemption.
create or replace function public.get_collection_share(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  shared jsonb;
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
  returning s.snapshot into shared;

  if shared is null then
    return jsonb_build_object('available', false);
  end if;
  return jsonb_build_object('available', true, 'share', shared);
end $$;
revoke all on function public.get_collection_share(text) from public;
grant execute on function public.get_collection_share(text) to anon, authenticated;

-- Retention: expired and revoked links stop resolving immediately, but their
-- snapshot is only removed by this service-only job after the retention window.
-- Run daily from the scheduler (see the runbook).
create or replace function public.purge_collection_shares(p_retain_days integer default 30)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  removed integer;
begin
  if p_retain_days is null or p_retain_days not between 1 and 365 then
    raise exception 'Retention must be between 1 and 365 days';
  end if;
  with deleted as (
    delete from public.collection_shares
    where coalesce(revoked_at, expires_at) < now() - make_interval(days => p_retain_days)
    returning 1
  )
  select count(*)::integer into removed from deleted;
  return removed;
end $$;
revoke all on function public.purge_collection_shares(integer) from public, anon, authenticated;
grant execute on function public.purge_collection_shares(integer) to service_role;
