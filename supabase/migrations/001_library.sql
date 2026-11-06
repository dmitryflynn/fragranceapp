-- Run in a new Supabase project. Never put a service-role key in the mobile app.
create table public.library_records (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null check (length(id) between 1 and 180),
  kind text not null check (kind in ('bottle','wear','list','shelf','fragrance','award','preference')),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) < 100000),
  version bigint not null default 1 check (version > 0),
  mutation text not null,
  deleted boolean not null default false,
  updated timestamptz not null default now(),
  primary key (user_id,id)
);
alter table public.library_records enable row level security;
create policy "Read own library" on public.library_records for select to authenticated using (user_id=(select auth.uid()));
revoke all on public.library_records from anon,authenticated;
grant select on public.library_records to authenticated;

create or replace function public.write_library_record(p_id text,p_kind text,p_data jsonb,p_expected_version bigint,p_mutation text,p_deleted boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare current_row public.library_records; caller uuid := auth.uid();
begin
  if caller is null then raise exception 'Sign in to sync'; end if;
  if p_expected_version < 0 or p_mutation is null or length(p_mutation) not between 1 and 180 then raise exception 'Invalid revision'; end if;
  if p_expected_version=0 then
    insert into public.library_records(user_id,id,kind,data,mutation,deleted)
    values(caller,p_id,p_kind,p_data,p_mutation,p_deleted) on conflict do nothing;
  end if;
  select * into current_row from public.library_records where user_id=caller and id=p_id for update;
  if not found then return jsonb_build_object('status','conflict','record',null); end if;
  if current_row.mutation=p_mutation then return jsonb_build_object('status','ok','record',to_jsonb(current_row)-'user_id'); end if;
  if current_row.version<>p_expected_version then return jsonb_build_object('status','conflict','record',to_jsonb(current_row)-'user_id'); end if;
  if current_row.kind<>p_kind then raise exception 'Record kind cannot change'; end if;
  update public.library_records set data=p_data,version=version+1,mutation=p_mutation,deleted=p_deleted,updated=now()
  where user_id=caller and id=p_id returning * into current_row;
  return jsonb_build_object('status','ok','record',to_jsonb(current_row)-'user_id');
end $$;
revoke all on function public.write_library_record(text,text,jsonb,bigint,text,boolean) from public,anon;
grant execute on function public.write_library_record(text,text,jsonb,bigint,text,boolean) to authenticated;

create table public.catalog (
 id text primary key,
 payload jsonb not null check (jsonb_typeof(payload)='object' and payload->>'id'=id and payload ?& array['name','brand','concentration','source']),
 published boolean not null default false,
 updated timestamptz not null default now()
);
alter table public.catalog enable row level security;
create policy "Read published catalog" on public.catalog for select to anon,authenticated using (published or coalesce((auth.jwt()->'app_metadata'->>'catalog_admin')::boolean,false));
create policy "Administrator catalog writes" on public.catalog for all to authenticated
 using (coalesce((auth.jwt()->'app_metadata'->>'catalog_admin')::boolean,false))
 with check (coalesce((auth.jwt()->'app_metadata'->>'catalog_admin')::boolean,false));
grant select on public.catalog to anon,authenticated;
grant insert,update,delete on public.catalog to authenticated;

create table public.entitlements (
 user_id uuid primary key references auth.users(id) on delete cascade,
 premium boolean not null default false,
 expires_at timestamptz
);
alter table public.entitlements enable row level security;
create policy "Read own entitlement" on public.entitlements for select to authenticated using (user_id=(select auth.uid()));
revoke all on public.entitlements from anon,authenticated;
grant select on public.entitlements to authenticated;
-- Entitlements are written only by a trusted billing backend/service-role webhook.
-- Catalog admin: set app_metadata.catalog_admin=true with trusted server tooling,
-- then refresh the editor's session. Users cannot grant themselves this role.
