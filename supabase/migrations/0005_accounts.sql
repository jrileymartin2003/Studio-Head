-- Sign-in support: every new auth user gets a profile row, and studio names are unique within a league.
-- Run after 0001-0004. Safe to run twice.

-- 1. New sign-ups get a profile automatically. The display name comes from the sign-up form, the Google account
--    name, or the part of the email before the "@" (in that order). Leagues and teams point at this row.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    left(coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
      nullif(trim(split_part(coalesce(new.email, ''), '@', 1)), ''),
      'Studio Head'
    ), 40)
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2. Anyone who signed up before this migration gets a profile too.
insert into public.profiles (id, display_name)
select u.id, left(coalesce(nullif(trim(split_part(coalesce(u.email, ''), '@', 1)), ''), 'Studio Head'), 40)
from auth.users u
on conflict (id) do nothing;

-- 3. Two studios in one league cannot share a name, ignoring capitals.
create unique index if not exists league_teams_name_unique on public.league_teams (league_id, lower(name));
