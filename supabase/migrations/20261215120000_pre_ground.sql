-- Pre-ground coffees: bought ground, there is no setting to choose. They sit on the dial with the
-- others; a null grind says so, for a coffee of mine and for a recipe written for one.
alter table public.user_coffees alter column grind drop not null;
alter table public.recipes alter column grind drop not null;

comment on column public.user_coffees.grind is 'My grinder setting for it; null: bought pre-ground.';
comment on column public.recipes.grind is 'The author''s grinder setting; null: written for pre-ground coffee.';

-- Same as before, except that a null p_grind is kept (it used to become 14), and that adding again
-- a coffee already in my collection says how I have it now: in beans or pre-ground.
create or replace function public.add_coffee(
  p_coffee_id uuid, -- a registry coffee, or null to make one of my own
  p_region text,
  p_country text,
  p_roaster text,
  p_roast public.roast,
  p_process text,
  p_weight_g int,
  p_source public.capture_source,
  p_short_code text,
  p_grind numeric -- where the user's grinder starts for it; null: pre-ground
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
    insert into public.coffees (region, country, roaster, roast, process, weight_g, source)
    values (
      trim(p_region), trim(p_country), coalesce(trim(p_roaster), ''), p_roast,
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
