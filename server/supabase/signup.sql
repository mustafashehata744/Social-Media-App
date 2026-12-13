-- Open signup for the Tawasol demo accounts.
-- Apply after community.sql. Every auth user gets exactly one chat profile, named
-- from the sign-up metadata (display_name) or the email local part. No email is
-- sent: the project runs with "Confirm email" off, so a new account is usable at
-- once. This does not touch any browser-demo data.
begin;
create function public.chat_profile_for_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare chosen text;
begin
  chosen := btrim(coalesce(new.raw_user_meta_data ->> 'display_name', ''));
  if chosen = '' then chosen := btrim(split_part(coalesce(new.email, ''), '@', 1)); end if;
  if chosen = '' then chosen := 'Tawasol member'; end if;
  insert into public.chat_profiles (id, display_name)
  values (new.id, left(chosen, 60))
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke all on function public.chat_profile_for_new_user() from public, anon, authenticated;
create trigger chat_new_user_profile
  after insert on auth.users
  for each row execute function public.chat_profile_for_new_user();

-- Backfill: any account created before this trigger gets a profile too.
insert into public.chat_profiles (id, display_name)
select u.id, left(coalesce(
    nullif(btrim(u.raw_user_meta_data ->> 'display_name'), ''),
    nullif(btrim(split_part(coalesce(u.email, ''), '@', 1)), ''),
    'Tawasol member'), 60)
from auth.users u
where not exists (select 1 from public.chat_profiles p where p.id = u.id);
commit;
