-- Forward repair for the deployed over-escaped ISO-date checks in 003.
-- The deployed function stored two backslashes before "d", so PostgreSQL
-- matched a literal backslash and rejected every valid bottle date. Explicit
-- digit classes make the pattern independent of string-escaping behavior.
-- This recreates the function unchanged except for those checks.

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
      or (p_data->>'opened') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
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
      or (p_data->>'purchased') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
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
      or (p_data->>'date') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}' then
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
