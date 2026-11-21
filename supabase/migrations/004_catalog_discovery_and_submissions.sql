-- Catalog 2.0: discovery search and moderated contributions.
--
-- Catalog rows are editorial and trust-sensitive, so readers get a ranked,
-- published-only search RPC and contributors get a moderation queue rather than
-- direct write access. Approval creates a draft catalog row; publication stays
-- with the catalog admin flow in 003.

-- ---------------------------------------------------------------------------
-- Search
-- ---------------------------------------------------------------------------

-- Immutable so it can back a GIN expression index and be reused by the RPC.
create or replace function public.catalog_search_vector(payload jsonb)
returns tsvector
language sql
immutable
parallel safe
set search_path = ''
as $$
  select to_tsvector(
    'simple'::regconfig,
    coalesce(payload->>'brand', '') || ' ' ||
    coalesce(payload->>'name', '') || ' ' ||
    coalesce(payload->>'concentration', '') || ' ' ||
    coalesce(payload->>'family', '') || ' ' ||
    coalesce(payload->>'summary', '') || ' ' ||
    coalesce(payload->>'notes', '')
  );
$$;
revoke all on function public.catalog_search_vector(jsonb) from public, anon;
grant execute on function public.catalog_search_vector(jsonb) to anon, authenticated;

create index if not exists catalog_search_idx
  on public.catalog using gin (public.catalog_search_vector(payload));

-- Public ranked search. Only published rows are visible through both RLS and
-- the explicit predicate, so a policy change cannot leak drafts here.
create or replace function public.search_catalog(
  p_query text default null,
  p_family text default null,
  p_limit integer default 24,
  p_offset integer default 0
)
returns table (id text, payload jsonb, rank real)
language sql
stable
security invoker
set search_path = ''
as $$
  with input as (
    select nullif(btrim(coalesce(p_query, '')), '') as term,
      nullif(btrim(coalesce(p_family, '')), '') as family
  )
  select
    c.id,
    c.payload,
    case
      when i.term is null then 0::real
      else ts_rank(
        public.catalog_search_vector(c.payload),
        websearch_to_tsquery('simple'::regconfig, i.term)
      )
    end as rank
  from public.catalog c
  cross join input i
  where c.published
    and (
      i.term is null
      or public.catalog_search_vector(c.payload) @@ websearch_to_tsquery('simple'::regconfig, i.term)
      or starts_with(lower(coalesce(c.payload->>'brand', '')), lower(i.term))
    )
    and (i.family is null or lower(coalesce(c.payload->>'family', '')) = lower(i.family))
  order by rank desc,
    lower(coalesce(c.payload->>'brand', '')),
    lower(coalesce(c.payload->>'name', '')),
    c.id
  limit least(greatest(coalesce(p_limit, 24), 1), 100)
  offset least(greatest(coalesce(p_offset, 0), 0), 5000);
$$;
revoke all on function public.search_catalog(text, text, integer, integer) from public;
grant execute on function public.search_catalog(text, text, integer, integer) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Contributions
-- ---------------------------------------------------------------------------

create or replace function public.catalog_fingerprint(payload jsonb)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select lower(regexp_replace(btrim(coalesce(payload->>'brand', '')), '\s+', ' ', 'g'))
    || '|' || lower(regexp_replace(btrim(coalesce(payload->>'name', '')), '\s+', ' ', 'g'))
    || '|' || lower(regexp_replace(btrim(coalesce(payload->>'concentration', '')), '\s+', ' ', 'g'));
$$;
revoke all on function public.catalog_fingerprint(jsonb) from public, anon;
grant execute on function public.catalog_fingerprint(jsonb) to authenticated, service_role;

create index if not exists catalog_fingerprint_idx
  on public.catalog (public.catalog_fingerprint(payload))
  where published;

create table public.catalog_submissions (
  id uuid primary key default gen_random_uuid(),
  submitted_by uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'duplicate')),
  payload jsonb not null
    check (jsonb_typeof(payload) = 'object' and octet_length(payload::text) between 2 and 20000),
  fingerprint text not null check (length(fingerprint) between 3 and 400),
  message text check (message is null or length(message) <= 2000),
  review_note text check (review_note is null or length(review_note) <= 2000),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  catalog_id text references public.catalog(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.catalog_submissions enable row level security;
create policy "Read own submissions or all as admin"
  on public.catalog_submissions for select to authenticated
  using (
    submitted_by = (select auth.uid())
    or coalesce((auth.jwt()->'app_metadata'->>'catalog_admin')::boolean, false)
  );
revoke all on public.catalog_submissions from anon, authenticated;
grant select on public.catalog_submissions to authenticated;

create index if not exists catalog_submissions_queue_idx
  on public.catalog_submissions (status, created_at);
create index if not exists catalog_submissions_author_idx
  on public.catalog_submissions (submitted_by, created_at desc);
create unique index if not exists catalog_submissions_pending_fingerprint_idx
  on public.catalog_submissions (submitted_by, fingerprint)
  where status = 'pending';

-- Append-only moderation audit. No client grants; admins read through RLS.
create table public.catalog_submission_events (
  id bigint generated always as identity primary key,
  submission_id uuid not null,
  action text not null
    check (action in ('submitted', 'approved', 'rejected', 'duplicate')),
  actor uuid,
  note text,
  snapshot jsonb,
  created_at timestamptz not null default now()
);
alter table public.catalog_submission_events enable row level security;
create policy "Administrators read submission history"
  on public.catalog_submission_events for select to authenticated
  using (coalesce((auth.jwt()->'app_metadata'->>'catalog_admin')::boolean, false));
revoke all on public.catalog_submission_events from anon, authenticated;
grant select on public.catalog_submission_events to authenticated;
create index if not exists catalog_submission_events_submission_idx
  on public.catalog_submission_events (submission_id, created_at);

create or replace function public.touch_catalog_submission()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists catalog_submission_touch on public.catalog_submissions;
create trigger catalog_submission_touch
  before update on public.catalog_submissions
  for each row execute function public.touch_catalog_submission();

create or replace function public.audit_catalog_submission()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.catalog_submission_events(submission_id, action, actor, note, snapshot)
  values (
    new.id,
    case when tg_op = 'INSERT' then 'submitted' else new.status end,
    auth.uid(),
    coalesce(new.review_note, new.message),
    jsonb_build_object(
      'status', new.status,
      'fingerprint', new.fingerprint,
      'catalogId', new.catalog_id
    )
  );
  return new;
end $$;

drop trigger if exists catalog_submission_audit_insert on public.catalog_submissions;
create trigger catalog_submission_audit_insert
  after insert on public.catalog_submissions
  for each row execute function public.audit_catalog_submission();

drop trigger if exists catalog_submission_audit_status on public.catalog_submissions;
create trigger catalog_submission_audit_status
  after update of status on public.catalog_submissions
  for each row
  when (new.status is distinct from old.status)
  execute function public.audit_catalog_submission();

-- Server-side shape validation: a contributor cannot smuggle arbitrary JSON or
-- a non-HTTPS evidence URL into the moderation queue.
create or replace function public.submit_catalog_entry(
  p_payload jsonb,
  p_message text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  clean jsonb;
  duplicate_catalog text;
  duplicate_submission uuid;
  pending_count integer;
  daily_count integer;
  submission_id uuid;
begin
  if caller is null then
    raise exception 'Sign in to submit a fragrance';
  end if;
  if jsonb_typeof(p_payload) is distinct from 'object' then
    raise exception 'Submission payload must be an object';
  end if;
  if length(btrim(coalesce(p_payload->>'name', ''))) not between 1 and 120 then
    raise exception 'A fragrance name is required';
  end if;
  if length(btrim(coalesce(p_payload->>'brand', ''))) not between 1 and 120 then
    raise exception 'A brand is required';
  end if;
  if length(btrim(coalesce(p_payload->>'concentration', ''))) not between 1 and 60 then
    raise exception 'A concentration is required';
  end if;
  if length(btrim(coalesce(p_payload->>'family', ''))) not between 1 and 60 then
    raise exception 'A fragrance family is required';
  end if;
  if jsonb_typeof(p_payload->'notes') is distinct from 'array' then
    raise exception 'Provide between 1 and 30 notes';
  end if;
  if jsonb_array_length(p_payload->'notes') not between 1 and 30 then
    raise exception 'Provide between 1 and 30 notes';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_payload->'notes') note
    where jsonb_typeof(note) is distinct from 'string'
      or length(btrim(note #>> '{}')) not between 1 and 120
  ) then
    raise exception 'Notes must be short strings';
  end if;
  if p_payload ? 'summary' and length(btrim(coalesce(p_payload->>'summary', ''))) > 600 then
    raise exception 'Summary is too long';
  end if;
  if p_payload ? 'source' and (
    coalesce(p_payload->>'source', '') !~ '^https://'
    or length(p_payload->>'source') > 500
  ) then
    raise exception 'Source must be an HTTPS URL';
  end if;
  if p_payload ? 'year' then
    if jsonb_typeof(p_payload->'year') is distinct from 'number' then
      raise exception 'Release year is invalid';
    end if;
    if (p_payload->>'year')::numeric not between 1900 and 2100 then
      raise exception 'Release year is invalid';
    end if;
  end if;
  if length(btrim(coalesce(p_message, ''))) > 2000 then
    raise exception 'Message is too long';
  end if;

  clean := jsonb_strip_nulls(jsonb_build_object(
    'name', btrim(p_payload->>'name'),
    'brand', btrim(p_payload->>'brand'),
    'concentration', btrim(p_payload->>'concentration'),
    'family', btrim(p_payload->>'family'),
    'notes', p_payload->'notes',
    'summary', nullif(btrim(coalesce(p_payload->>'summary', '')), ''),
    'source', nullif(btrim(coalesce(p_payload->>'source', '')), ''),
    'year', case when p_payload ? 'year' then p_payload->'year' else null end
  ));

  select c.id into duplicate_catalog
  from public.catalog c
  where c.published
    and public.catalog_fingerprint(c.payload) = public.catalog_fingerprint(clean)
  limit 1;
  if duplicate_catalog is not null then
    return jsonb_build_object('status', 'duplicate', 'catalogId', duplicate_catalog);
  end if;

  select s.id into duplicate_submission
  from public.catalog_submissions s
  where s.submitted_by = caller
    and s.status = 'pending'
    and s.fingerprint = public.catalog_fingerprint(clean)
  limit 1;
  if duplicate_submission is not null then
    return jsonb_build_object(
      'status', 'pending',
      'submissionId', duplicate_submission,
      'existing', true
    );
  end if;

  select count(*) into pending_count
  from public.catalog_submissions
  where submitted_by = caller and status = 'pending';
  if pending_count >= 5 then
    raise exception 'You already have 5 submissions awaiting review';
  end if;

  select count(*) into daily_count
  from public.catalog_submissions
  where submitted_by = caller and created_at > now() - interval '24 hours';
  if daily_count >= 20 then
    raise exception 'Daily submission limit reached';
  end if;

  insert into public.catalog_submissions(submitted_by, payload, fingerprint, message)
  values (caller, clean, public.catalog_fingerprint(clean), nullif(btrim(coalesce(p_message, '')), ''))
  returning id into submission_id;

  return jsonb_build_object('status', 'pending', 'submissionId', submission_id);
end $$;
revoke all on function public.submit_catalog_entry(jsonb, text) from public, anon;
grant execute on function public.submit_catalog_entry(jsonb, text) to authenticated;

-- Admin-only review. Approval writes a DRAFT catalog row; publishing remains a
-- separate, audited admin action so one reviewer cannot unilaterally expose an
-- unverified entry.
create or replace function public.review_catalog_submission(
  p_id uuid,
  p_decision text,
  p_note text default null,
  p_catalog_payload jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  is_admin boolean := coalesce((auth.jwt()->'app_metadata'->>'catalog_admin')::boolean, false);
  submission public.catalog_submissions;
  target_id text;
begin
  if auth.uid() is null then
    raise exception 'Sign in to review submissions';
  end if;
  if not is_admin then
    raise exception 'Catalog administrator role required';
  end if;
  if p_decision is null or p_decision not in ('approve', 'reject') then
    raise exception 'Decision must be approve or reject';
  end if;

  select * into submission
  from public.catalog_submissions
  where id = p_id
  for update;
  if not found then
    raise exception 'Submission not found';
  end if;
  if submission.status <> 'pending' then
    return jsonb_build_object('status', 'not_pending', 'current', submission.status);
  end if;

  if p_decision = 'reject' then
    if coalesce(btrim(p_note), '') = '' then
      raise exception 'A rejection note is required';
    end if;
    update public.catalog_submissions
    set status = 'rejected',
      review_note = btrim(p_note),
      reviewed_by = auth.uid(),
      reviewed_at = now()
    where id = p_id;
    return jsonb_build_object('status', 'rejected');
  end if;

  if jsonb_typeof(p_catalog_payload) is distinct from 'object' then
    raise exception 'Approval requires the final catalog payload';
  end if;
  target_id := btrim(coalesce(p_catalog_payload->>'id', ''));
  if length(target_id) not between 1 and 180 then
    raise exception 'Catalog payload requires an id';
  end if;
  if exists (select 1 from public.catalog where id = target_id) then
    raise exception 'Catalog id already exists';
  end if;

  insert into public.catalog(id, payload, published)
  values (target_id, p_catalog_payload, false);

  update public.catalog_submissions
  set status = 'approved',
    catalog_id = target_id,
    review_note = nullif(btrim(coalesce(p_note, '')), ''),
    reviewed_by = auth.uid(),
    reviewed_at = now()
  where id = p_id;

  return jsonb_build_object('status', 'approved', 'catalogId', target_id);
end $$;
revoke all on function public.review_catalog_submission(uuid, text, text, jsonb) from public, anon;
grant execute on function public.review_catalog_submission(uuid, text, text, jsonb) to authenticated;
