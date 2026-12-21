-- Chats for real accounts, on the pilot chat tables that already exist.
-- Additive only: no row is dropped or rewritten, and the browser demo is untouched.
begin;

-- ---------------------------------------------------------------- messages
alter table public.chat_messages
  add column if not exists reply_to_id uuid references public.chat_messages (id) on delete set null,
  add column if not exists attachment_url text,
  add column if not exists attachment_name text,
  add column if not exists attachment_type text,
  add column if not exists attachment_size int,
  add column if not exists read_at timestamptz;

create index if not exists chat_messages_thread_created on public.chat_messages (thread_id, created_at, id);

-- A message may only answer another message in the same thread.
create or replace function public.chat_message_reply_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.reply_to_id is not null and not exists (
    select 1 from public.chat_messages m where m.id = new.reply_to_id and m.thread_id = new.thread_id
  ) then
    raise exception 'Reply target is not in this conversation' using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke all on function public.chat_message_reply_guard() from public, anon, authenticated;
drop trigger if exists chat_message_reply_guard on public.chat_messages;
create trigger chat_message_reply_guard before insert on public.chat_messages
  for each row execute function public.chat_message_reply_guard();

grant insert (thread_id, body, reply_to_id, attachment_url, attachment_name, attachment_type, attachment_size)
  on public.chat_messages to authenticated;

-- ---------------------------------------------------------------- reads
-- The conversation list: who the other account is, the newest line, unread count.
create or replace function public.vynk_threads()
returns table (
  id uuid, peer_id uuid, peer_name text, peer_avatar text,
  last_body text, last_at timestamptz, unread_count int
) language sql stable security definer set search_path = '' as $$
  select t.id,
         p.id,
         p.display_name,
         p.avatar_url,
         m.body,
         coalesce(m.created_at, t.created_at),
         (select count(*)::int from public.chat_messages u
           where u.thread_id = t.id and u.sender_id <> auth.uid() and u.read_at is null)
  from public.chat_threads t
  join public.chat_profiles p
    on p.id = case when t.first_id = auth.uid() then t.second_id else t.first_id end
  left join lateral (
    select body, created_at from public.chat_messages
    where thread_id = t.id order by created_at desc, id desc limit 1
  ) m on true
  where auth.uid() in (t.first_id, t.second_id)
  order by coalesce(m.created_at, t.created_at) desc, t.id
  limit 100;
$$;
revoke all on function public.vynk_threads() from public, anon, authenticated;
grant execute on function public.vynk_threads() to authenticated;

-- One conversation's messages, oldest first, capped at the last 200.
create or replace function public.vynk_thread_messages(p_thread uuid)
returns table (
  id uuid, thread_id uuid, sender_id uuid, body text, created_at timestamptz,
  reply_to_id uuid, attachment_url text, attachment_name text, attachment_type text,
  attachment_size int, read_at timestamptz
) language sql stable security definer set search_path = '' as $$
  select m.id, m.thread_id, m.sender_id, m.body, m.created_at, m.reply_to_id,
         m.attachment_url, m.attachment_name, m.attachment_type, m.attachment_size, m.read_at
  from public.chat_messages m
  where m.thread_id = p_thread
    and exists (select 1 from public.chat_threads t
                where t.id = m.thread_id and auth.uid() in (t.first_id, t.second_id))
  order by m.created_at desc, m.id desc
  limit 200;
$$;
revoke all on function public.vynk_thread_messages(uuid) from public, anon, authenticated;
grant execute on function public.vynk_thread_messages(uuid) to authenticated;

-- Opening a conversation marks the other person's messages read.
create or replace function public.vynk_thread_read(p_thread uuid)
returns int language plpgsql security definer set search_path = '' as $$
declare changed int;
begin
  if auth.uid() is null or not exists (
    select 1 from public.chat_threads t where t.id = p_thread and auth.uid() in (t.first_id, t.second_id)
  ) then
    raise exception 'Not your conversation' using errcode = '42501';
  end if;
  update public.chat_messages m
     set read_at = now()
   where m.thread_id = p_thread and m.sender_id <> auth.uid() and m.read_at is null;
  get diagnostics changed = row_count;
  return changed;
end;
$$;
revoke all on function public.vynk_thread_read(uuid) from public, anon, authenticated;
grant execute on function public.vynk_thread_read(uuid) to authenticated;

-- ------------------------------------------------------------- attachments
-- Chat files (pdf, doc, zip, text) alongside the photos bucket.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('vynk-files', 'vynk-files', true, 5242880, array[
  'image/jpeg', 'image/png', 'image/webp', 'image/gif',
  'application/pdf', 'text/plain', 'application/zip',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
])
on conflict (id) do update set public = true, file_size_limit = 5242880;

drop policy if exists vynk_files_read on storage.objects;
create policy vynk_files_read on storage.objects for select using (bucket_id = 'vynk-files');
drop policy if exists vynk_files_write on storage.objects;
create policy vynk_files_write on storage.objects for insert to authenticated
  with check (bucket_id = 'vynk-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists vynk_files_delete on storage.objects;
create policy vynk_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'vynk-files' and owner = (select auth.uid()));

-- New messages reach the other person's open tab. Added only once.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_messages'
  ) then
    alter publication supabase_realtime add table public.chat_messages;
  end if;
end $$;

commit;
