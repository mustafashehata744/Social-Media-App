-- Rollback-only fixtures: pending friendship, accepted friendship, and outsider.
begin;
insert into auth.users(id,email) values
 ('10000000-0000-4000-8000-000000000001','feed-a@example.test'),
 ('10000000-0000-4000-8000-000000000002','feed-b@example.test'),
 ('10000000-0000-4000-8000-000000000003','feed-c@example.test');
insert into public.chat_profiles(id,display_name,contact_code)
select id,'Feed fixture',('90000000-0000-4000-8000-'||right(id::text,12))::uuid from auth.users where email in ('feed-a@example.test','feed-b@example.test','feed-c@example.test') on conflict (id) do update set display_name=excluded.display_name, contact_code=excluded.contact_code;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
update public.chat_profiles set bio='Fixture bio';
insert into public.chat_posts (body,audience) values ('Fixture private','self'),('Fixture friends','friends');
select public.chat_friend_request('90000000-0000-4000-8000-000000000002');
do $$ begin
 if (select count(*) from public.chat_feed()) <> 2 then raise exception 'Author cannot see own posts'; end if;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
do $$ begin
 if exists(select from public.chat_posts) or exists(select from public.chat_peer_profile('10000000-0000-4000-8000-000000000001')) then raise exception 'Pending request grants access'; end if;
 update public.chat_friendships set state='accepted' where sender_id='10000000-0000-4000-8000-000000000001';
end $$;
do $$ begin
 if (select array_agg(body) from public.chat_feed()) is distinct from array['Fixture friends'] then raise exception 'Friends-only feed failed'; end if;
 if (select bio from public.chat_peer_profile('10000000-0000-4000-8000-000000000001')) is distinct from 'Fixture bio' then raise exception 'Friend bio not visible'; end if;
 if exists(select from public.chat_profiles where id <> auth.uid()) then raise exception 'Direct read exposed another profile'; end if;
 update public.chat_profiles set bio='Changed by B' where id='10000000-0000-4000-8000-000000000001';
 if found then raise exception 'Friend can change another profile'; end if;
 if has_column_privilege('authenticated','public.chat_posts','author_id','INSERT') or has_column_privilege('authenticated','public.chat_profiles','contact_code','UPDATE') then raise exception 'Identity columns writable'; end if;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
do $$ begin
 if exists(select from public.chat_feed()) or exists(select from public.chat_posts) or exists(select from public.chat_peer_profile('10000000-0000-4000-8000-000000000001')) then raise exception 'Outsider can see others posts or bio'; end if;
end $$;
rollback;
