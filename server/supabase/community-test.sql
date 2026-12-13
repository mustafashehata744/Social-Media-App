begin;
insert into auth.users(id,email) values
 ('10000000-0000-4000-8000-000000000001','community-a@example.test'),
 ('10000000-0000-4000-8000-000000000002','community-b@example.test'),
 ('10000000-0000-4000-8000-000000000003','community-c@example.test');
insert into public.chat_profiles(id,display_name,contact_code)
select id,'Community fixture',('90000000-0000-4000-8000-'||right(id::text,12))::uuid from auth.users where email in ('community-a@example.test','community-b@example.test','community-c@example.test') on conflict (id) do update set display_name=excluded.display_name, contact_code=excluded.contact_code;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select public.chat_friend_request('90000000-0000-4000-8000-000000000002');
insert into public.chat_listings(title,description,price,currency) values('Fixture listing','Details',25,'EGP');
insert into public.chat_events(title,location,starts_at) values('Fixture event','Cairo',now()+interval '7 days');
select set_config('test.event',(select id::text from public.chat_events where title='Fixture event'),true);
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
do $$ begin
 if exists(select from public.chat_listings) or exists(select from public.chat_events) then raise exception 'Pending request can see items'; end if;
 update public.chat_friendships set state='accepted' where sender_id='10000000-0000-4000-8000-000000000001';
end $$;
do $$ begin
 if (select count(*) from public.chat_listings) <> 1 or (select count(*) from public.chat_events) <> 1 then raise exception 'Friend cannot see community items'; end if;
 update public.chat_listings set sold=true;
 if found then raise exception 'Friend can change someone else’s listing'; end if;
 perform public.chat_rsvp(current_setting('test.event')::uuid,'going');
 perform public.chat_rsvp(current_setting('test.event')::uuid,'interested');
 if not exists(select from public.chat_rsvps where choice='interested') then raise exception 'RSVP change did not persist'; end if;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
do $$ begin
 if exists(select from public.chat_listings) or exists(select from public.chat_events) or exists(select from public.chat_rsvps) then raise exception 'Outsider sees community rows'; end if;
 begin
   perform public.chat_rsvp(current_setting('test.event')::uuid,'going');
   raise exception 'Outsider can RSVP';
 exception when insufficient_privilege then null;
 end;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
do $$ begin
 if exists(select from public.chat_rsvps) then raise exception 'Host can read private RSVP'; end if;
 update public.chat_listings set sold=true where title='Fixture listing';
 if not found then raise exception 'Owner cannot mark listing sold'; end if;
end $$;
rollback;
