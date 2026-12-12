-- Tawasol closed pilot. Apply only to the dedicated Tawasol Supabase project.
begin;
create table public.chat_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 60),
  contact_code uuid not null default gen_random_uuid() unique
);
create table public.chat_threads (
  id uuid primary key default gen_random_uuid(),
  first_id uuid not null references public.chat_profiles (id) on delete cascade,
  second_id uuid not null references public.chat_profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (first_id,second_id), check (first_id < second_id)
);
create index on public.chat_threads (second_id);
create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.chat_threads (id) on delete cascade,
  sender_id uuid not null default auth.uid() references public.chat_profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000 and body ~ '[^[:space:]]'),
  created_at timestamptz not null default now()
);
create index on public.chat_messages (thread_id, created_at desc, id desc);

alter table public.chat_profiles enable row level security;
alter table public.chat_threads enable row level security;
alter table public.chat_messages enable row level security;
revoke all on public.chat_profiles, public.chat_threads, public.chat_messages from public, anon, authenticated;
grant select on public.chat_profiles, public.chat_threads, public.chat_messages to authenticated;
grant insert (thread_id, body) on public.chat_messages to authenticated;

create policy own_profile on public.chat_profiles for select to authenticated using (id = (select auth.uid()));
create policy member_thread on public.chat_threads for select to authenticated
  using ((select auth.uid()) in (first_id, second_id));
create policy member_messages on public.chat_messages for select to authenticated
  using (exists (select 1 from public.chat_threads t where t.id = thread_id));
create policy member_send on public.chat_messages for insert to authenticated
  with check (sender_id = (select auth.uid()) and exists (select 1 from public.chat_threads t where t.id = thread_id));

-- Each account shares its random contact code directly with the intended peer.
-- No directory, email lookup, registration or account data in this endpoint.
create function public.chat_open(code uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); peer uuid; result uuid;
begin
  if me is null or not exists (select 1 from public.chat_profiles where id = me) then
    raise exception 'No pilot access' using errcode = '42501';
  end if;
  select id into peer from public.chat_profiles where contact_code = code;
  if peer is null or peer = me then raise exception 'Unknown contact' using errcode = '22023'; end if;
  insert into public.chat_threads(first_id, second_id) values (least(me,peer), greatest(me,peer))
  on conflict (first_id,second_id) do update set first_id = excluded.first_id returning id into result;
  return result;
end;
$$;

create function public.chat_inbox() returns table (id uuid, peer_name text, last_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select t.id, p.display_name, coalesce(m.created_at,t.created_at)
  from public.chat_threads t
  join public.chat_profiles p on p.id = case when t.first_id = auth.uid() then t.second_id else t.first_id end
  left join lateral (select created_at from public.chat_messages where thread_id = t.id order by created_at desc, id desc limit 1) m on true
  where auth.uid() in (t.first_id,t.second_id)
  order by coalesce(m.created_at,t.created_at) desc, t.id
  limit 100;
$$;
revoke all on function public.chat_open(uuid), public.chat_inbox() from public, anon, authenticated;
grant execute on function public.chat_open(uuid), public.chat_inbox() to authenticated;
alter publication supabase_realtime add table public.chat_messages;
commit;
