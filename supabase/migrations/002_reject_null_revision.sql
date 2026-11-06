create or replace function public.write_library_record(p_id text,p_kind text,p_data jsonb,p_expected_version bigint,p_mutation text,p_deleted boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare current_row public.library_records; caller uuid := auth.uid();
begin
  if caller is null then raise exception 'Sign in to sync'; end if;
  if p_expected_version is null or p_expected_version < 0 or p_deleted is null or p_mutation is null or length(p_mutation) not between 1 and 180 then raise exception 'Invalid revision'; end if;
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


