-- Friends for real Vynk accounts.
-- Apply after vynk-server.sql. Additive only: the pilot tables and the browser
-- demo are untouched. Friendships live in public.chat_friendships, which already
-- backs the "friends only" audience on posts; this file adds the app's lookups:
-- a people search, requests by person, accept/decline, remove, and the lists.
begin;

-- ------------------------------------------------------------- people search
-- A signed-in account can find another account by display name or @username.
-- Only the public face of a profile is returned, never email or settings.
create or replace function public.vynk_people_search(p_query text default '')
returns table (id uuid, display_name text, username text, avatar_url text, relation text)
language sql stable security definer set search_path = '' as $$
  select p.id,
         p.display_name,
         p.username,
         p.avatar_url,
         case
           when exists (
             select 1 from public.chat_friendships f
             where f.state = 'accepted' and (
               (f.sender_id = auth.uid() and f.recipient_id = p.id) or
               (f.recipient_id = auth.uid() and f.sender_id = p.id)))
             then 'friends'
           when exists (
             select 1 from public.chat_friendships f
             where f.state = 'pending' and f.sender_id = auth.uid() and f.recipient_id = p.id)
             then 'outgoing'
           when exists (
             select 1 from public.chat_friendships f
             where f.state = 'pending' and f.recipient_id = auth.uid() and f.sender_id = p.id)
             then 'incoming'
           else 'none'
         end
  from public.chat_profiles p
  where auth.uid() is not null
    and p.id <> auth.uid()
    and (
      coalesce(btrim(p_query), '') = ''
      or p.display_name ilike '%' || btrim(p_query) || '%'
      or coalesce(p.username, '') ilike '%' || btrim(p_query) || '%'
    )
  order by p.created_at desc, p.id
  limit 30;
$$;
revoke all on function public.vynk_people_search(text) from public, anon, authenticated;
grant execute on function public.vynk_people_search(text) to authenticated;

-- ------------------------------------------------------------- friend actions
-- Send a request to a person found in the search.
create or replace function public.vynk_friend_request_to(p_person uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); result uuid;
begin
  if me is null or not exists (select 1 from public.chat_profiles where id = me) then
    raise exception 'No account access' using errcode = '42501';
  end if;
  if p_person is null or p_person = me then
    raise exception 'You cannot befriend yourself' using errcode = '22023';
  end if;
  if not exists (select 1 from public.chat_profiles where id = p_person) then
    raise exception 'Unknown person' using errcode = '22023';
  end if;
  insert into public.chat_friendships (sender_id, recipient_id)
  values (me, p_person)
  on conflict do nothing
  returning id into result;
  if result is null then
    raise exception 'Request or friendship already exists' using errcode = '23505';
  end if;
  return result;
end;
$$;
revoke all on function public.vynk_friend_request_to(uuid) from public, anon, authenticated;
grant execute on function public.vynk_friend_request_to(uuid) to authenticated;

-- The recipient answers a pending request. Declining removes the row so the two
-- accounts can be friends later without a stale pair blocking them.
create or replace function public.vynk_friend_answer(p_id uuid, p_state text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); changed int;
begin
  if me is null then raise exception 'No account access' using errcode = '42501'; end if;
  if p_state not in ('accepted', 'declined') then
    raise exception 'Unknown answer' using errcode = '22023';
  end if;
  if p_state = 'accepted' then
    update public.chat_friendships
       set state = 'accepted'
     where id = p_id and recipient_id = me and state = 'pending';
    get diagnostics changed = row_count;
  else
    delete from public.chat_friendships
     where id = p_id and recipient_id = me and state = 'pending';
    get diagnostics changed = row_count;
  end if;
  if changed = 0 then
    raise exception 'Request not found' using errcode = '22023';
  end if;
  return true;
end;
$$;
revoke all on function public.vynk_friend_answer(uuid, text) from public, anon, authenticated;
grant execute on function public.vynk_friend_answer(uuid, text) to authenticated;

-- Either side can end an accepted friendship, which also ends what each may see:
-- a "friends only" post is hidden again by row-level security.
create or replace function public.vynk_friend_remove(p_person uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); changed int;
begin
  if me is null then raise exception 'No account access' using errcode = '42501'; end if;
  delete from public.chat_friendships
   where state in ('accepted', 'pending')
     and ((sender_id = me and recipient_id = p_person) or (sender_id = p_person and recipient_id = me));
  get diagnostics changed = row_count;
  return changed > 0;
end;
$$;
revoke all on function public.vynk_friend_remove(uuid) from public, anon, authenticated;
grant execute on function public.vynk_friend_remove(uuid) to authenticated;

-- ------------------------------------------------------------------- reads
create or replace function public.vynk_friends()
returns table (id uuid, peer_id uuid, peer_name text, peer_username text, peer_avatar text, since timestamptz)
language sql stable security definer set search_path = '' as $$
  select f.id,
         p.id,
         p.display_name,
         p.username,
         p.avatar_url,
         f.created_at
  from public.chat_friendships f
  join public.chat_profiles p
    on p.id = case when f.sender_id = auth.uid() then f.recipient_id else f.sender_id end
  where f.state = 'accepted' and auth.uid() in (f.sender_id, f.recipient_id)
  order by p.display_name, p.id;
$$;
revoke all on function public.vynk_friends() from public, anon, authenticated;
grant execute on function public.vynk_friends() to authenticated;

create or replace function public.vynk_friend_requests()
returns table (id uuid, peer_id uuid, peer_name text, peer_avatar text, incoming boolean, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select f.id,
         p.id,
         p.display_name,
         p.avatar_url,
         f.recipient_id = auth.uid(),
         f.created_at
  from public.chat_friendships f
  join public.chat_profiles p
    on p.id = case when f.sender_id = auth.uid() then f.recipient_id else f.sender_id end
  where f.state = 'pending' and auth.uid() in (f.sender_id, f.recipient_id)
  order by f.created_at desc, f.id;
$$;
revoke all on function public.vynk_friend_requests() from public, anon, authenticated;
grant execute on function public.vynk_friend_requests() to authenticated;

-- The friend ids alone, for the feed's "friends" filter.
create or replace function public.vynk_friend_ids()
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(case when f.sender_id = auth.uid() then f.recipient_id else f.sender_id end), '{}'::uuid[])
  from public.chat_friendships f
  where f.state = 'accepted' and auth.uid() in (f.sender_id, f.recipient_id);
$$;
revoke all on function public.vynk_friend_ids() from public, anon, authenticated;
grant execute on function public.vynk_friend_ids() to authenticated;

-- A request the other side answers reaches this account while the page is open.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_friendships'
  ) then
    alter publication supabase_realtime add table public.chat_friendships;
  end if;
end $$;

commit;
