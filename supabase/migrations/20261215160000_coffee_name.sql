-- A coffee has a name of its own ("Yuppie"), apart from where it comes from (Tolima, Colombia). The
-- region stood for it until now. Blends often do not print an origin: region and country may be
-- empty, as the roaster already could.
alter table public.coffees add column name text;
update public.coffees set name = region;
alter table public.coffees
  alter column name set not null,
  add constraint coffees_name_check check (char_length(name) between 1 and 60),
  alter column region set default '',
  alter column country set default '',
  drop constraint coffees_region_check,
  drop constraint coffees_country_check,
  add constraint coffees_region_check check (char_length(region) <= 60),
  add constraint coffees_country_check check (char_length(country) <= 60);

-- Same as before, with the name.
drop function public.registry_coffee(text, text, text, text, public.roast, text, int);

create function public.registry_coffee(
  p_barcode text,
  p_region text,
  p_country text,
  p_roaster text,
  p_roast public.roast,
  p_process text,
  p_weight_g int,
  p_name text default null -- as the bag calls it; null (an app from before): the region
)
returns uuid
language plpgsql
security invoker -- row level security applies as for direct writes
set search_path = ''
as $$
declare
  cid uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'sign in first';
  end if;
  insert into public.coffees (name, region, country, roaster, roast, process, weight_g, barcode, source)
  values (
    coalesce(nullif(trim(p_name), ''), trim(p_region)),
    coalesce(trim(p_region), ''), coalesce(trim(p_country), ''), coalesce(trim(p_roaster), ''), p_roast,
    nullif(trim(p_process), ''), p_weight_g, trim(p_barcode), 'registry'
  )
  on conflict (barcode) do nothing
  returning id into cid;
  if cid is null then
    select c.id into cid from public.coffees c where c.barcode = trim(p_barcode);
  end if;
  return cid;
end;
$$;

revoke execute on function public.registry_coffee from public, anon;
grant execute on function public.registry_coffee to authenticated;

drop function public.add_coffee(
  uuid, text, text, text, public.roast, text, int, public.capture_source, text, numeric
);

create function public.add_coffee(
  p_coffee_id uuid, -- a registry coffee, or null to make one of my own
  p_region text,
  p_country text,
  p_roaster text,
  p_roast public.roast,
  p_process text,
  p_weight_g int,
  p_source public.capture_source,
  p_short_code text,
  p_grind numeric, -- where the user's grinder starts for it; null: pre-ground
  p_name text default null -- as the bag calls it; null (an app from before): the region
)
returns uuid -- the coffee id
language plpgsql
security invoker -- row level security applies as for direct writes
set search_path = ''
as $$
declare
  cid uuid := p_coffee_id;
  next_num int;
begin
  if (select auth.uid()) is null then
    raise exception 'sign in first';
  end if;

  if cid is not null then
    if not exists (select 1 from public.coffees c where c.id = cid and c.barcode is not null) then
      raise exception 'not a registry coffee';
    end if;
  else
    insert into public.coffees (name, region, country, roaster, roast, process, weight_g, source)
    values (
      coalesce(nullif(trim(p_name), ''), trim(p_region)),
      coalesce(trim(p_region), ''), coalesce(trim(p_country), ''), coalesce(trim(p_roaster), ''), p_roast,
      nullif(trim(p_process), ''), p_weight_g,
      case when p_source = 'registry' then 'manual' else coalesce(p_source, 'manual') end
    )
    returning id into cid;
  end if;

  -- Already in my collection: its number stays, and so does my setting while it is in beans.
  if exists (
    select 1 from public.user_coffees uc where uc.user_id = (select auth.uid()) and uc.coffee_id = cid
  ) then
    update public.user_coffees uc set grind = p_grind
    where uc.user_id = (select auth.uid()) and uc.coffee_id = cid
      and (uc.grind is null) <> (p_grind is null);
    return cid;
  end if;

  -- One number per coffee in my collection, in the order they came.
  perform pg_advisory_xact_lock(hashtext((select auth.uid())::text));
  select coalesce(max(uc.num), 0) + 1 into next_num
  from public.user_coffees uc where uc.user_id = (select auth.uid());

  insert into public.user_coffees (coffee_id, num, short_code, grind)
  values (cid, next_num, upper(left(p_short_code, 2)), p_grind);

  return cid;
end;
$$;

revoke execute on function public.add_coffee from public, anon;
grant execute on function public.add_coffee to authenticated;
