-- Apply after friends.sql on the Tawasol pilot project.
begin;
create table public.chat_notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.chat_profiles(id) on delete cascade,
  kind text not null check (kind in ('message','friend_request','friend_accepted')),
  actor_name text not null,
  thread_id uuid references public.chat_threads(id) on delete cascade,
  created_at timestamptz not null default now(),
  seen boolean not null default false
);
create index on public.chat_notifications(recipient_id,created_at desc,id desc);
alter table public.chat_notifications enable row level security;
revoke all on public.chat_notifications from public, anon, authenticated;
grant select on public.chat_notifications to authenticated;
create policy own_alerts on public.chat_notifications for select to authenticated using (recipient_id=(select auth.uid()));

create function public.chat_notice_for_message() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  insert into public.chat_notifications (recipient_id,kind,actor_name,thread_id)
  select case when t.first_id=new.sender_id then t.second_id else t.first_id end,'message',p.display_name,t.id
  from public.chat_threads t join public.chat_profiles p on p.id=new.sender_id where t.id=new.thread_id;
  return new;
end $$;
create function public.chat_notice_for_friend() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op='INSERT' then
    insert into public.chat_notifications(recipient_id,kind,actor_name)
    select new.recipient_id,'friend_request',display_name from public.chat_profiles where id=new.sender_id;
  elsif new.state='accepted' and old.state='pending' then
    insert into public.chat_notifications(recipient_id,kind,actor_name)
    select new.sender_id,'friend_accepted',display_name from public.chat_profiles where id=new.recipient_id;
  end if;
  return new;
end $$;
create function public.chat_mark_notice(notice uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  update public.chat_notifications set seen=true where id=notice and recipient_id=auth.uid();
  return found;
end $$;
revoke all on function public.chat_notice_for_message(),public.chat_notice_for_friend(),public.chat_mark_notice(uuid) from public,anon,authenticated;
grant execute on function public.chat_mark_notice(uuid) to authenticated;
create trigger chat_notice_message after insert on public.chat_messages for each row execute function public.chat_notice_for_message();
create trigger chat_notice_friend after insert or update of state on public.chat_friendships for each row execute function public.chat_notice_for_friend();
alter publication supabase_realtime add table public.chat_notifications;
commit;
