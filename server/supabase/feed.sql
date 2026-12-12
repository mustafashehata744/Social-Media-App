-- Apply after notifications.sql. This does not use or import any demo records.
begin;
alter table public.chat_profiles add column bio text not null default '' check (char_length(bio) <= 240);
grant update (display_name,bio) on public.chat_profiles to authenticated;
create policy edit_own_profile on public.chat_profiles for update to authenticated
  using (id=(select auth.uid())) with check (id=(select auth.uid()));
create table public.chat_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null default auth.uid() references public.chat_profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000 and body ~ '[^[:space:]]'),
  audience text not null check (audience in ('self','friends')),
  created_at timestamptz not null default now()
);
create index on public.chat_posts(created_at desc,id desc);
create index on public.chat_posts(author_id,created_at desc);
alter table public.chat_posts enable row level security;
revoke all on public.chat_posts from public,anon,authenticated;
grant select on public.chat_posts to authenticated;
grant insert (body,audience) on public.chat_posts to authenticated;
create policy allowed_posts on public.chat_posts for select to authenticated using (
  author_id=(select auth.uid()) or (audience='friends' and exists (
    select 1 from public.chat_friendships f where f.state='accepted' and (
      (f.sender_id=chat_posts.author_id and f.recipient_id=(select auth.uid())) or
      (f.recipient_id=chat_posts.author_id and f.sender_id=(select auth.uid()))
    )
  ))
);
create policy write_own_post on public.chat_posts for insert to authenticated with check (author_id=(select auth.uid()));
-- RLS applies before the lookup of names. The definer function below instead
-- reproduces a narrower single lookup: only your own or an accepted friend's bio.
create function public.chat_peer_profile(person uuid) returns table (display_name text,bio text)
language sql stable security definer set search_path='' as $$
  select p.display_name,p.bio from public.chat_profiles p where p.id=person and (
    p.id=auth.uid() or exists(select 1 from public.chat_friendships f where f.state='accepted' and (
      (f.sender_id=p.id and f.recipient_id=auth.uid()) or (f.recipient_id=p.id and f.sender_id=auth.uid())
    ))
  );
$$;
revoke all on function public.chat_peer_profile(uuid) from public,anon,authenticated;
grant execute on function public.chat_peer_profile(uuid) to authenticated;
create function public.chat_feed() returns table (id uuid,author_id uuid,author_name text,body text,audience text,created_at timestamptz)
language sql stable security invoker set search_path='' as $$
  select m.id,m.author_id,p.display_name,m.body,m.audience,m.created_at
  from public.chat_posts m cross join lateral public.chat_peer_profile(m.author_id) p
  order by m.created_at desc,m.id desc limit 50;
$$;
revoke all on function public.chat_feed() from public,anon,authenticated;
grant execute on function public.chat_feed() to authenticated;
alter publication supabase_realtime add table public.chat_posts;
commit;
