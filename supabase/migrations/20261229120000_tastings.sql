-- A coffee's page becomes its journal: my stars for it, and each cup I noted, from which the app
-- works out what to change next (src/lib/advice.ts; nothing of the advice is stored). Recipes no
-- longer belong to a coffee.

-- ── My stars, and when the bag was roasted ───────────────────────────────────
alter table public.user_coffees
  add column stars smallint check (stars between 1 and 5),
  add column roasted_on date;

comment on column public.user_coffees.stars is 'What I think of the coffee, 1 to 5; null: not rated.';

-- ── Tastings (private): one row per cup noted ────────────────────────────────
create table public.tastings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  coffee_id uuid not null,
  brewed_on date not null default current_date, -- the day where I am, sent by the app
  created_at timestamptz not null default now(),
  verdict text not null check (verdict in ('bad', 'fair', 'good')),
  grind numeric(5, 1) check (grind >= 0 and grind <= 200), -- null: pre-ground
  dose_g numeric(5, 1) not null check (dose_g > 0),
  yield_g numeric(6, 1) not null check (yield_g > 0),
  time_s int not null check (time_s > 0),
  taste text check (taste in ('sour', 'balanced', 'bitter')),
  flow text check (flow in ('even', 'one_side', 'spurts')),
  puck text check (puck in ('flat', 'tilted', 'holed')),
  moisture text check (moisture in ('soaked', 'wet', 'dryish', 'dry')),
  note text check (char_length(note) between 1 and 400),
  -- The coffee is on my dial; taken off it, its journal goes too.
  constraint tastings_user_coffee_fkey foreign key (user_id, coffee_id)
    references public.user_coffees (user_id, coffee_id) on delete cascade
);

create index tastings_recent_idx on public.tastings (user_id, created_at desc);
create index tastings_coffee_idx on public.tastings (user_id, coffee_id, created_at desc);

-- ── Small tools and basket (private): one row per person ─────────────────────
-- Null: never answered, so the app may ask. False is an answer: it does not ask again.
create table public.kits (
  user_id uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
  wdt boolean,
  leveler boolean, -- self-levelling tamper
  puck_screen boolean,
  basket_mm smallint check (basket_mm between 40 and 70), -- null: from the machine's model
  basket_size text check (basket_size in ('single', 'double')),
  basket_g numeric(4, 1) check (basket_g between 5 and 30), -- the dose it is made for
  basket_wall text check (basket_wall in ('single', 'dual'))
);

alter table public.tastings enable row level security;
alter table public.kits enable row level security;
revoke all on public.tastings, public.kits from anon;

create policy "own tastings" on public.tastings
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "own kit" on public.kits
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ── Recipes on their own ─────────────────────────────────────────────────────
-- coffee_id stays where it was set, unused by the app from here on: null on new recipes, and a
-- coffee that goes no longer takes recipes with it.
alter table public.recipes
  drop constraint recipes_coffee_id_num_key,
  drop constraint recipes_coffee_id_fkey,
  alter column coffee_id drop not null,
  add constraint recipes_coffee_id_fkey
    foreign key (coffee_id) references public.coffees (id) on delete set null;

comment on column public.recipes.coffee_id is
  'The coffee it was written for, before 2026-12-29. Recipes no longer belong to a coffee.';

-- Neither do they give a grind any more: it depends on the coffee and the grinder, so it is each
-- person's own (user_coffees.grind). What older recipes say stays until they are next changed, for the
-- app from before.
comment on column public.recipes.grind is 'Before 2026-12-29. Recipes no longer give a grind.';
comment on column public.recipes.grinder is 'Before 2026-12-29, like grind.';
comment on column public.recipes.grinder_scale is 'Before 2026-12-29, like grind.';

-- An untitled recipe went by its coffee's name: it keeps it, as its title.
update public.recipes r set title = c.name
from public.coffees c
where c.id = r.coffee_id and r.title is null;

-- One numbering for all of them, in the order they were written (the trigger freezes numbers).
alter table public.recipes disable trigger recipes_freeze;
update public.recipes r set num = o.n
from (
  select id, row_number() over (order by created_at, num, id) as n from public.recipes
) o
where o.id = r.id;
alter table public.recipes enable trigger recipes_freeze;
alter table public.recipes add constraint recipes_num_key unique (num);

create or replace function public.prepare_recipe()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- One at a time, so two recipes cannot take the same number.
  perform pg_advisory_xact_lock(hashtext('recipes'));
  select coalesce(max(r.num), 0) + 1 into new.num from public.recipes r;

  select p.first_name into new.author_name from public.profiles p where p.id = new.author_id;
  if new.author_name is null then
    raise exception 'set a first name before signing a recipe';
  end if;
  return new;
end;
$$;

create or replace function public.freeze_recipe_identity()
returns trigger
language plpgsql
as $$
begin
  new.num := old.num;
  new.author_name := old.author_name;
  new.author_id := old.author_id;
  -- Only a deleted coffee changes it (on delete set null).
  if new.coffee_id is not null then
    new.coffee_id := old.coffee_id;
  end if;
  return new;
end;
$$;

-- Same as before without a coffee nor a grind. The last four parameters are only for the app from
-- before, which still sends them while the new one rolls out (hence last, with defaults).
drop function public.publish_recipe(
  uuid, text, text, text, jsonb, numeric, numeric, numeric, int, int, jsonb, boolean, uuid
);

create function public.publish_recipe(
  p_title text,
  p_machine text,
  p_dose_g numeric,
  p_yield_g numeric,
  p_time_s int,
  p_preinfusion_s int,
  p_steps jsonb, -- [{ kind, meta, label, note, is_extra, extra_object, at_s }]
  p_publish boolean default true,
  p_recipe_id uuid default null,
  p_coffee_id uuid default null,
  p_grinder text default null,
  p_grinder_scale jsonb default null,
  p_grind numeric default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  rid uuid;
begin
  if jsonb_typeof(p_steps) <> 'array' or jsonb_array_length(p_steps) = 0 then
    raise exception 'a recipe needs at least one step';
  end if;

  if p_recipe_id is null then
    insert into public.recipes (
      coffee_id, title, machine, grinder, grinder_scale,
      grind, dose_g, yield_g, time_s, preinfusion_s, published_at
    ) values (
      p_coffee_id, nullif(trim(p_title), ''), coalesce(p_machine, ''), coalesce(p_grinder, ''),
      p_grinder_scale, p_grind, p_dose_g, p_yield_g, p_time_s, coalesce(p_preinfusion_s, 0),
      case when p_publish then now() end
    )
    returning id into rid;
  else
    -- RLS: only my own recipe changes (and the trigger keeps its author and signature).
    update public.recipes set
      title = nullif(trim(p_title), ''),
      machine = coalesce(p_machine, ''),
      grinder = coalesce(p_grinder, ''),
      grinder_scale = p_grinder_scale,
      grind = p_grind,
      dose_g = p_dose_g,
      yield_g = p_yield_g,
      time_s = p_time_s,
      preinfusion_s = coalesce(p_preinfusion_s, 0),
      published_at = case when p_publish then coalesce(published_at, now()) else published_at end
    where id = p_recipe_id and author_id = (select auth.uid())
    returning id into rid;
    if rid is null then
      raise exception 'no such recipe of mine' using errcode = 'P0002';
    end if;
    delete from public.recipe_steps where recipe_id = rid;
  end if;

  insert into public.recipe_steps (recipe_id, position, kind, meta, label, note, is_extra, extra_object, at_s)
  select
    rid,
    (s.ord - 1)::int,
    coalesce(s.step ->> 'kind', 'step'),
    coalesce(s.step ->> 'meta', ''),
    nullif(trim(s.step ->> 'label'), ''),
    nullif(trim(s.step ->> 'note'), ''),
    coalesce((s.step ->> 'is_extra')::boolean, false),
    s.step ->> 'extra_object',
    (s.step ->> 'at_s')::int
  from jsonb_array_elements(p_steps) with ordinality as s(step, ord);

  return rid;
end;
$$;

revoke execute on function public.publish_recipe from public, anon;
grant execute on function public.publish_recipe to authenticated;

-- Taking a coffee off my dial: its number, my grind, my stars and its journal go (tastings follow
-- user_coffees). The coffee stays for others, and my recipes, kept for me or not, stay mine.
create or replace function public.remove_coffee(p_coffee_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  delete from public.user_coffees
  where user_id = (select auth.uid()) and coffee_id = p_coffee_id;
  if not found then
    raise exception 'not on my dial' using errcode = 'P0002';
  end if;
end;
$$;
