-- Apply after feed.sql. Listings, events and RSVPs are separate from the browser demo.
begin;
create function public.chat_is_friend(person uuid) returns boolean
language sql stable security invoker set search_path='' as $$
 select exists(select from public.chat_friendships f where f.state='accepted' and (
 (f.sender_id=auth.uid() and f.recipient_id=person) or (f.recipient_id=auth.uid() and f.sender_id=person)));
$$;
revoke all on function public.chat_is_friend(uuid) from public,anon,authenticated;
grant execute on function public.chat_is_friend(uuid) to authenticated;
create table public.chat_listings (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null default auth.uid() references public.chat_profiles(id),
 title text not null check (char_length(btrim(title)) between 1 and 80),
 description text not null check (char_length(btrim(description)) between 1 and 500),
 price integer not null check (price between 0 and 10000000),
 currency text not null check (currency in ('EGP','USD','EUR')),
 sold boolean not null default false, created_at timestamptz not null default now()
);
create table public.chat_events (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null default auth.uid() references public.chat_profiles(id),
 title text not null check (char_length(btrim(title)) between 1 and 80),
 location text not null check (char_length(btrim(location)) between 1 and 120),
 starts_at timestamptz not null, created_at timestamptz not null default now()
);
create table public.chat_rsvps (
 event_id uuid not null references public.chat_events(id), user_id uuid not null default auth.uid() references public.chat_profiles(id),
 choice text not null check (choice in ('going','interested','not_going')), primary key(event_id,user_id)
);
create index on public.chat_listings(created_at desc,id);
create index on public.chat_events(starts_at,id);
alter table public.chat_listings enable row level security;
alter table public.chat_events enable row level security;
alter table public.chat_rsvps enable row level security;
revoke all on public.chat_listings,public.chat_events,public.chat_rsvps from public,anon,authenticated;
grant select on public.chat_listings,public.chat_events,public.chat_rsvps to authenticated;
grant insert(title,description,price,currency), update(sold) on public.chat_listings to authenticated;
grant insert(title,location,starts_at) on public.chat_events to authenticated;
grant insert(event_id,choice), update(choice) on public.chat_rsvps to authenticated;
create policy visible_listings on public.chat_listings for select to authenticated using (owner_id=(select auth.uid()) or public.chat_is_friend(owner_id));
create policy own_listing on public.chat_listings for insert to authenticated with check (owner_id=(select auth.uid()));
create policy sell_own_listing on public.chat_listings for update to authenticated using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()));
create policy visible_events on public.chat_events for select to authenticated using (owner_id=(select auth.uid()) or public.chat_is_friend(owner_id));
create policy own_event on public.chat_events for insert to authenticated with check (owner_id=(select auth.uid()) and starts_at > now());
create policy own_rsvp_read on public.chat_rsvps for select to authenticated using (user_id=(select auth.uid()) and exists(select from public.chat_events e where e.id=event_id));
create policy own_rsvp_insert on public.chat_rsvps for insert to authenticated with check (user_id=(select auth.uid()) and exists(select from public.chat_events e where e.id=event_id and e.starts_at>now()));
create policy own_rsvp_update on public.chat_rsvps for update to authenticated using (user_id=(select auth.uid()) and exists(select from public.chat_events e where e.id=event_id and e.starts_at>now())) with check (user_id=(select auth.uid()));
create function public.chat_rsvp(event uuid, response text) returns void
language plpgsql security invoker set search_path='' as $$ begin
  if not exists(select from public.chat_rsvps where event_id=event and user_id=auth.uid()) then
    insert into public.chat_rsvps(event_id,choice) values(event,response);
  else
    update public.chat_rsvps set choice=response where event_id=event and user_id=auth.uid();
    if not found then raise exception 'Event is closed' using errcode='42501'; end if;
  end if;
end $$;
revoke all on function public.chat_rsvp(uuid,text) from public,anon,authenticated;
grant execute on function public.chat_rsvp(uuid,text) to authenticated;
alter publication supabase_realtime add table public.chat_listings,public.chat_events;
commit;
