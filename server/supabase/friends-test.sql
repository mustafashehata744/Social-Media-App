-- PostgreSQL authorization checks with rollback-only fixtures.
begin;
insert into auth.users(id,email) values
 ('10000000-0000-4000-8000-000000000001','friends-policy-a@example.test'),
 ('10000000-0000-4000-8000-000000000002','friends-policy-b@example.test'),
 ('10000000-0000-4000-8000-000000000003','friends-policy-c@example.test');
insert into public.chat_profiles(id,display_name,contact_code)
select id,'Friends fixture',('90000000-0000-4000-8000-' || right(id::text,12))::uuid from auth.users where email in ('friends-policy-a@example.test','friends-policy-b@example.test','friends-policy-c@example.test') on conflict (id) do update set display_name=excluded.display_name, contact_code=excluded.contact_code;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select set_config('test.request',public.chat_friend_request('90000000-0000-4000-8000-000000000002')::text,true);
do $$ begin
  update public.chat_friendships set state='accepted' where id=current_setting('test.request')::uuid;
  if found then raise exception 'Sender can accept own request'; end if;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
do $$ begin
  if exists(select 1 from public.chat_friendships) or exists(select 1 from public.chat_friends_list()) then raise exception 'Unrelated profile sees friend requests'; end if;
  update public.chat_friendships set state='accepted' where id=current_setting('test.request')::uuid;
  if found then raise exception 'Nonparticipant can accept request'; end if;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
do $$ begin
  if not exists(select from public.chat_friends_list() where incoming and state='pending') then raise exception 'Recipient cannot see request'; end if;
  update public.chat_friendships set state='accepted' where id=current_setting('test.request')::uuid;
  if not found then raise exception 'Recipient cannot accept request'; end if;
  update public.chat_friendships set state='declined' where id=current_setting('test.request')::uuid;
  if found then raise exception 'Final state can be overwritten'; end if;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
do $$ begin
  if not exists(select from public.chat_friends_list() where not incoming and state='accepted') then raise exception 'Sender cannot see accepted relationship'; end if;
end $$;
rollback;
