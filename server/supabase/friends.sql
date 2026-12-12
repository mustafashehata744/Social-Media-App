-- Apply after schema.sql on the Tawasol pilot project.
begin;
create table public.chat_friendships (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.chat_profiles(id) on delete cascade,
  recipient_id uuid not null references public.chat_profiles(id) on delete cascade,
  state text not null default 'pending' check (state in ('pending','accepted','declined')),
  created_at timestamptz not null default now(),
  check (sender_id <> recipient_id)
);
create unique index chat_friendships_pair on public.chat_friendships (least(sender_id,recipient_id),greatest(sender_id,recipient_id));
create index on public.chat_friendships (sender_id);
create index on public.chat_friendships (recipient_id);
alter table public.chat_friendships enable row level security;
revoke all on public.chat_friendships from public, anon, authenticated;
grant select on public.chat_friendships to authenticated;
grant update (state) on public.chat_friendships to authenticated;
create policy own_friendships on public.chat_friendships for select to authenticated
  using ((select auth.uid()) in (sender_id,recipient_id));
create policy answer_friend_request on public.chat_friendships for update to authenticated
  using (recipient_id = (select auth.uid()) and state = 'pending')
  with check (recipient_id = (select auth.uid()) and state in ('accepted','declined'));

create function public.chat_friend_request(code uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); peer uuid; result uuid;
begin
  if me is null or not exists (select 1 from public.chat_profiles where id = me) then
    raise exception 'No pilot access' using errcode = '42501';
  end if;
  select id into peer from public.chat_profiles where contact_code = code;
  if peer is null or peer = me then raise exception 'Unknown contact' using errcode = '22023'; end if;
  insert into public.chat_friendships(sender_id,recipient_id) values (me,peer)
  on conflict do nothing returning id into result;
  if result is null then raise exception 'Request or friendship already exists' using errcode = '23505'; end if;
  return result;
end;
$$;

create function public.chat_friends_list() returns table (id uuid, peer_name text, state text, incoming boolean)
language sql stable security definer set search_path = '' as $$
  select f.id,p.display_name,f.state,f.recipient_id = auth.uid()
  from public.chat_friendships f
  join public.chat_profiles p on p.id = case when f.sender_id = auth.uid() then f.recipient_id else f.sender_id end
  where auth.uid() in (f.sender_id,f.recipient_id)
  order by f.created_at desc,f.id limit 100;
$$;
revoke all on function public.chat_friend_request(uuid), public.chat_friends_list() from public, anon, authenticated;
grant execute on function public.chat_friend_request(uuid), public.chat_friends_list() to authenticated;
alter publication supabase_realtime add table public.chat_friendships;
commit;
