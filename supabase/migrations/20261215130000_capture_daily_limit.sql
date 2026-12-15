-- 20 Gemini calls per person over any 24 hours (it was 30 an hour): what one account can cost.
-- Who may call at all is the app's setting (CAPTURE_ALLOWED_EMAILS, src/lib/capture/limit.ts).
create or replace function public.take_capture_call(p_kind text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  used int;
begin
  if uid is null then
    return false;
  end if;
  -- One caller at a time per user, so parallel requests cannot all slip under the limit.
  perform pg_advisory_xact_lock(hashtext('capture:' || uid::text));
  delete from public.capture_calls c where c.user_id = uid and c.at <= now() - interval '1 day';
  select count(*) into used from public.capture_calls c where c.user_id = uid;
  if used >= 20 then
    return false;
  end if;
  insert into public.capture_calls (user_id, kind) values (uid, p_kind);
  return true;
end;
$$;
