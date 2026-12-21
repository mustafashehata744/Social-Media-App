-- Real notifications for real Vynk accounts.
-- Apply after vynk-friends.sql. Additive only: the pilot notification rows stay
-- as they are, and the browser demo keeps its own store.
--
-- Before this file the server only told an account about messages and friend
-- requests. Now a reaction or a comment on your post reaches you too, and the
-- app reads them through one function instead of the pilot table.
begin;

-- ------------------------------------------------------------- extra columns
alter table public.chat_notifications
  add column if not exists actor_id uuid references public.chat_profiles(id) on delete cascade,
  add column if not exists post_id uuid references public.chat_posts(id) on delete cascade,
  add column if not exists comment_id uuid references public.chat_post_comments(id) on delete cascade;

alter table public.chat_notifications drop constraint if exists chat_notifications_kind_check;
alter table public.chat_notifications add constraint chat_notifications_kind_check
  check (kind in ('message', 'friend_request', 'friend_accepted', 'reaction', 'comment'));

create index if not exists chat_notifications_recipient on public.chat_notifications (recipient_id, created_at desc, id desc);

-- ------------------------------------------------------------ old triggers
-- The message and friend triggers now also record who did it, so the app can
-- show a face and open the right page.
create or replace function public.chat_notice_for_message() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.chat_notifications (recipient_id, kind, actor_id, actor_name, thread_id)
  select case when t.first_id = new.sender_id then t.second_id else t.first_id end,
         'message',
         new.sender_id,
         p.display_name,
         t.id
  from public.chat_threads t
  join public.chat_profiles p on p.id = new.sender_id
  where t.id = new.thread_id;
  return new;
end $$;

create or replace function public.chat_notice_for_friend() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.chat_notifications (recipient_id, kind, actor_id, actor_name)
    select new.recipient_id, 'friend_request', new.sender_id, display_name
    from public.chat_profiles where id = new.sender_id;
  elsif new.state = 'accepted' and old.state = 'pending' then
    insert into public.chat_notifications (recipient_id, kind, actor_id, actor_name)
    select new.sender_id, 'friend_accepted', new.recipient_id, display_name
    from public.chat_profiles where id = new.recipient_id;
  end if;
  return new;
end $$;

-- ---------------------------------------------------- reaction and comment
-- Nobody is told about their own reaction or their own comment.
create or replace function public.vynk_notice_for_reaction() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.chat_notifications (recipient_id, kind, actor_id, actor_name, post_id)
  select p.author_id, 'reaction', new.user_id, pr.display_name, p.id
  from public.chat_posts p
  join public.chat_profiles pr on pr.id = new.user_id
  where p.id = new.post_id and p.author_id <> new.user_id;
  return new;
end $$;

create or replace function public.vynk_notice_for_comment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.chat_notifications (recipient_id, kind, actor_id, actor_name, post_id, comment_id)
  select p.author_id, 'comment', new.author_id, pr.display_name, p.id, new.id
  from public.chat_posts p
  join public.chat_profiles pr on pr.id = new.author_id
  where p.id = new.post_id and p.author_id <> new.author_id;
  return new;
end $$;

revoke all on function public.vynk_notice_for_reaction() from public, anon, authenticated;
revoke all on function public.vynk_notice_for_comment() from public, anon, authenticated;

drop trigger if exists vynk_notice_for_reaction on public.chat_post_reactions;
create trigger vynk_notice_for_reaction after insert on public.chat_post_reactions
  for each row execute function public.vynk_notice_for_reaction();

drop trigger if exists vynk_notice_for_comment on public.chat_post_comments;
create trigger vynk_notice_for_comment after insert on public.chat_post_comments
  for each row execute function public.vynk_notice_for_comment();

-- ------------------------------------------------------------------- reads
create or replace function public.vynk_notifications(p_limit int default 50)
returns table (
  id uuid, kind text, actor_id uuid, actor_name text, actor_avatar text,
  post_id uuid, thread_id uuid, created_at timestamptz, seen boolean
) language sql stable security definer set search_path = '' as $$
  select n.id,
         n.kind,
         n.actor_id,
         coalesce(p.display_name, n.actor_name),
         p.avatar_url,
         n.post_id,
         n.thread_id,
         n.created_at,
         n.seen
  from public.chat_notifications n
  left join public.chat_profiles p on p.id = n.actor_id
  where n.recipient_id = auth.uid()
  order by n.created_at desc, n.id desc
  limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;
revoke all on function public.vynk_notifications(int) from public, anon, authenticated;
grant execute on function public.vynk_notifications(int) to authenticated;

create or replace function public.vynk_unread_notifications() returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.chat_notifications
  where recipient_id = auth.uid() and seen = false;
$$;
revoke all on function public.vynk_unread_notifications() from public, anon, authenticated;
grant execute on function public.vynk_unread_notifications() to authenticated;

create or replace function public.vynk_notification_read(p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); changed int;
begin
  if me is null then raise exception 'No account access' using errcode = '42501'; end if;
  update public.chat_notifications set seen = true
   where id = p_id and recipient_id = me;
  get diagnostics changed = row_count;
  return changed > 0;
end;
$$;
revoke all on function public.vynk_notification_read(uuid) from public, anon, authenticated;
grant execute on function public.vynk_notification_read(uuid) to authenticated;

create or replace function public.vynk_notifications_read_all() returns int
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); changed int;
begin
  if me is null then raise exception 'No account access' using errcode = '42501'; end if;
  update public.chat_notifications set seen = true
   where recipient_id = me and seen = false;
  get diagnostics changed = row_count;
  return changed;
end;
$$;
revoke all on function public.vynk_notifications_read_all() from public, anon, authenticated;
grant execute on function public.vynk_notifications_read_all() to authenticated;

create or replace function public.vynk_notifications_clear() returns int
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); changed int;
begin
  if me is null then raise exception 'No account access' using errcode = '42501'; end if;
  delete from public.chat_notifications where recipient_id = me;
  get diagnostics changed = row_count;
  return changed;
end;
$$;
revoke all on function public.vynk_notifications_clear() from public, anon, authenticated;
grant execute on function public.vynk_notifications_clear() to authenticated;

-- A new notice reaches an open tab, so the badge and the list move on their own.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_notifications'
  ) then
    alter publication supabase_realtime add table public.chat_notifications;
  end if;
end $$;

commit;
