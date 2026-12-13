-- Run as the project database owner. Fixtures exist only within this transaction.
begin;
insert into auth.users(id,email) values
 ('10000000-0000-4000-8000-000000000001','policy-a@example.test'),
 ('10000000-0000-4000-8000-000000000002','policy-b@example.test'),
 ('10000000-0000-4000-8000-000000000003','policy-c@example.test');
insert into public.chat_profiles(id,display_name,contact_code)
select id,'Fixture',('90000000-0000-4000-8000-' || right(id::text,12))::uuid from auth.users where email in ('policy-a@example.test','policy-b@example.test','policy-c@example.test') on conflict (id) do update set display_name=excluded.display_name, contact_code=excluded.contact_code;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select public.chat_open('90000000-0000-4000-8000-000000000002');
select public.chat_open('90000000-0000-4000-8000-000000000003');
insert into public.chat_messages(thread_id,body)
select id,case right(second_id::text,1) when '2' then 'Fixture shared' else 'Fixture separate' end from public.chat_threads;
reset role;
select set_config('test.other_thread',(select id::text from public.chat_threads where second_id = '10000000-0000-4000-8000-000000000003'),true);
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
do $$ begin
 if (select count(*) from public.chat_profiles) <> 1 or not exists(select 1 from public.chat_profiles where id = auth.uid()) then raise exception 'Own profile visibility failed'; end if;
 if (select count(*) from public.chat_threads) <> 1 or (select count(*) from public.chat_inbox()) <> 1 then raise exception 'Thread isolation failed'; end if;
 if (select array_agg(body) from public.chat_messages) is distinct from array['Fixture shared'] then raise exception 'Message read isolation failed'; end if;
 begin
   insert into public.chat_messages(thread_id,body) values (current_setting('test.other_thread')::uuid,'Fixture should be denied');
   raise exception 'Nonmember insert was incorrectly allowed';
 exception when insufficient_privilege then null;
 end;
 if has_column_privilege('authenticated', 'public.chat_messages', 'sender_id', 'INSERT') then raise exception 'Client may set sender'; end if;
 if has_table_privilege('anon', 'public.chat_messages', 'SELECT') then raise exception 'Anonymous role may read chat'; end if;
 insert into public.chat_messages(thread_id,body) select id,'Fixture reply' from public.chat_threads;
 if not exists (select 1 from public.chat_messages where body='Fixture reply' and sender_id=auth.uid()) then raise exception 'Member could not reply'; end if;
end $$;
rollback;
