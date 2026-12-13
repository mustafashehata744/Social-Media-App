-- Fixtures roll back. Verify the recipient and sender views on the same database.
begin;
insert into auth.users(id,email) values
 ('10000000-0000-4000-8000-000000000001','notice-policy-a@example.test'),
 ('10000000-0000-4000-8000-000000000002','notice-policy-b@example.test');
insert into public.chat_profiles(id,display_name,contact_code)
select id,'Notice fixture',('90000000-0000-4000-8000-'||right(id::text,12))::uuid from auth.users where email in ('notice-policy-a@example.test','notice-policy-b@example.test') on conflict (id) do update set display_name=excluded.display_name, contact_code=excluded.contact_code;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select public.chat_friend_request('90000000-0000-4000-8000-000000000002');
select public.chat_open('90000000-0000-4000-8000-000000000002');
insert into public.chat_messages(thread_id,body) select id,'Fixture message' from public.chat_threads;
do $$ begin
 if exists(select from public.chat_notifications) then raise exception 'Sender sees recipient notices'; end if;
 if has_table_privilege('authenticated','public.chat_notifications','INSERT') or has_table_privilege('authenticated','public.chat_notifications','UPDATE') then raise exception 'Direct notice writes allowed'; end if;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
select set_config('test.notice',(select id::text from public.chat_notifications where kind='message'),true);
do $$ begin
 if (select count(*) from public.chat_notifications where not seen) <> 2 then raise exception 'Recipient did not receive request and message notices'; end if;
 update public.chat_friendships set state='accepted';
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
do $$ begin
 if (select count(*) from public.chat_notifications where kind='friend_accepted' and not seen) <> 1 then raise exception 'Sender did not get acceptance notice'; end if;
 if public.chat_mark_notice(current_setting('test.notice')::uuid) then raise exception 'Sender can mark recipient notice'; end if;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
do $$ begin
 if not exists(select from public.chat_notifications where kind='message' and not seen) then raise exception 'Unread notice changed'; end if;
 if not public.chat_mark_notice(current_setting('test.notice')::uuid) then raise exception 'Recipient cannot mark own notice'; end if;
 if not exists(select from public.chat_notifications where kind='message' and seen) then raise exception 'Read state not persisted'; end if;
end $$;
rollback;
