-- Real-account chat for accepted friends, applied after signup.sql.
begin;
create function public.chat_open_friend(person uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); result uuid;
begin
  if me is null or not exists (select 1 from public.chat_profiles where id = me) then
    raise exception 'No account access' using errcode = '42501';
  end if;
  if person = me or not exists (
    select 1 from public.chat_friendships f
    where f.state = 'accepted'
      and ((f.sender_id = me and f.recipient_id = person) or (f.recipient_id = me and f.sender_id = person))
  ) then
    raise exception 'Not an accepted friend' using errcode = '22023';
  end if;
  insert into public.chat_threads (first_id, second_id)
  values (least(me, person), greatest(me, person))
  on conflict (first_id, second_id) do update set first_id = excluded.first_id
  returning id into result;
  return result;
end;
$$;
revoke all on function public.chat_open_friend(uuid) from public, anon, authenticated;
grant execute on function public.chat_open_friend(uuid) to authenticated;

-- The friend list now names the other account so the app can open a chat.
drop function public.chat_friends_list();
create function public.chat_friends_list() returns table (id uuid, peer_id uuid, peer_name text, state text, incoming boolean)
language sql stable security definer set search_path = '' as $$
  select f.id,
         case when f.sender_id = auth.uid() then f.recipient_id else f.sender_id end,
         p.display_name,
         f.state,
         f.recipient_id = auth.uid()
  from public.chat_friendships f
  join public.chat_profiles p on p.id = case when f.sender_id = auth.uid() then f.recipient_id else f.sender_id end
  where auth.uid() in (f.sender_id, f.recipient_id)
  order by f.created_at desc, f.id limit 100;
$$;
revoke all on function public.chat_friends_list() from public, anon, authenticated;
grant execute on function public.chat_friends_list() to authenticated;
commit;
