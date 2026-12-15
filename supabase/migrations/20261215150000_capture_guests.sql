-- Who photos are read for. It was the app's setting CAPTURE_ALLOWED_EMAILS: as a table, inviting
-- someone takes effect at once, without restarting the app.

create table public.capture_guests (
  -- One address (lou@example.com), a whole domain (@example.com), or * for anyone. Lower case.
  who text primary key
    check (who = lower(who) and (who = '*' or who ~ '^[^\s,@]*@[^\s,@]+\.[^\s,@]+$')),
  added_at timestamptz not null default now()
);

-- No policies: people learn whether they are invited (below), never who else is.
alter table public.capture_guests enable row level security;
revoke all on public.capture_guests from anon, authenticated;

-- Whether the signed-in person is invited. The address is their account's, which signing in proves.
create function public.capture_invited()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users u
    join public.capture_guests g
      on g.who in ('*', lower(u.email), '@' || substring(lower(u.email) from '[^@]+$'))
    where u.id = (select auth.uid())
  );
$$;

revoke execute on function public.capture_invited from public, anon;
grant execute on function public.capture_invited to authenticated;
