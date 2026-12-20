-- Vynk server schema v2 (applied to the Vynk Supabase project on 2026-12-20).
-- Adds public posts, comments, reactions, profiles and the photo bucket on top of
the pilot chat tables; nothing existing is dropped.
-- Vynk server v2: real accounts, public feed, comments, reactions, photos.
-- Additive only: nothing that exists in the pilot tables is dropped or rewritten.
begin;

-- ---------------------------------------------------------------- profiles
alter table public.chat_profiles
  add column if not exists username text,
  add column if not exists avatar_url text,
  add column if not exists location text not null default '',
  add column if not exists work text not null default '',
  add column if not exists created_at timestamptz not null default now();

create unique index if not exists chat_profiles_username_key on public.chat_profiles (lower(username));

-- New accounts get their username from the sign-up metadata.
create or replace function public.chat_profile_for_new_user()
returns trigger language plpgsql security definer set search_path to '' as $function$
declare chosen text; handle text;
begin
  chosen := btrim(coalesce(new.raw_user_meta_data ->> 'display_name', ''));
  if chosen = '' then chosen := btrim(split_part(coalesce(new.email, ''), '@', 1)); end if;
  if chosen = '' then chosen := 'Vynk member'; end if;
  handle := lower(btrim(coalesce(new.raw_user_meta_data ->> 'username', '')));
  if handle !~ '^[a-z0-9_]{3,30}$' then handle := null; end if;
  insert into public.chat_profiles (id, display_name, username)
  values (new.id, left(chosen, 60), handle)
  on conflict (id) do nothing;
  return new;
end;
$function$;

grant update (display_name, bio, username, avatar_url, location, work) on public.chat_profiles to authenticated;

-- ------------------------------------------------------------------- posts
alter table public.chat_posts add column if not exists image_url text;
alter table public.chat_posts add column if not exists updated_at timestamptz;
alter table public.chat_posts drop constraint if exists chat_posts_audience_check;
alter table public.chat_posts add constraint chat_posts_audience_check check (audience in ('self', 'friends', 'public'));
alter table public.chat_posts alter column audience set default 'public';

drop policy if exists allowed_posts on public.chat_posts;
create policy allowed_posts on public.chat_posts for select to authenticated using (
  author_id = (select auth.uid())
  or audience = 'public'
  or (audience = 'friends' and exists (
    select 1 from public.chat_friendships f where f.state = 'accepted' and (
      (f.sender_id = chat_posts.author_id and f.recipient_id = (select auth.uid()))
      or (f.recipient_id = chat_posts.author_id and f.sender_id = (select auth.uid())))))
);

grant update (body, image_url, audience, updated_at) on public.chat_posts to authenticated;
create policy edit_own_post on public.chat_posts for update to authenticated
  using (author_id = (select auth.uid())) with check (author_id = (select auth.uid()));
grant delete on public.chat_posts to authenticated;
create policy delete_own_post on public.chat_posts for delete to authenticated
  using (author_id = (select auth.uid()));

-- One definition of "this account may see this post", reused by policies.
create or replace function public.vynk_visible_post(p_post uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.chat_posts p where p.id = p_post and (
      p.author_id = auth.uid()
      or p.audience = 'public'
      or (p.audience = 'friends' and exists (
        select 1 from public.chat_friendships f where f.state = 'accepted' and (
          (f.sender_id = p.author_id and f.recipient_id = auth.uid())
          or (f.recipient_id = p.author_id and f.sender_id = auth.uid()))))
    )
  );
$$;
revoke all on function public.vynk_visible_post(uuid) from public, anon, authenticated;
grant execute on function public.vynk_visible_post(uuid) to authenticated;

-- ---------------------------------------------------------------- comments
create table if not exists public.chat_post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.chat_posts(id) on delete cascade,
  author_id uuid not null default auth.uid() references public.chat_profiles(id) on delete cascade,
  parent_id uuid references public.chat_post_comments(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000 and body ~ '[^[:space:]]'),
  created_at timestamptz not null default now()
);
create index if not exists chat_post_comments_post on public.chat_post_comments (post_id, created_at, id);
alter table public.chat_post_comments enable row level security;
revoke all on public.chat_post_comments from public, anon, authenticated;
grant select on public.chat_post_comments to authenticated;
grant insert (post_id, parent_id, body) on public.chat_post_comments to authenticated;
grant delete on public.chat_post_comments to authenticated;
create policy read_comments on public.chat_post_comments for select to authenticated
  using (public.vynk_visible_post(post_id));
create policy write_comment on public.chat_post_comments for insert to authenticated
  with check (author_id = (select auth.uid()) and public.vynk_visible_post(post_id));
create policy delete_own_comment on public.chat_post_comments for delete to authenticated
  using (author_id = (select auth.uid()));

-- --------------------------------------------------------------- reactions
create table if not exists public.chat_post_reactions (
  post_id uuid not null references public.chat_posts(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.chat_profiles(id) on delete cascade,
  kind text not null check (kind in ('like', 'love', 'care', 'haha', 'wow', 'sad', 'angry')),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.chat_post_reactions enable row level security;
revoke all on public.chat_post_reactions from public, anon, authenticated;
grant select on public.chat_post_reactions to authenticated;
grant insert (post_id, kind) on public.chat_post_reactions to authenticated;
grant update (kind) on public.chat_post_reactions to authenticated;
grant delete on public.chat_post_reactions to authenticated;
create policy read_reactions on public.chat_post_reactions for select to authenticated
  using (public.vynk_visible_post(post_id));
create policy write_reaction on public.chat_post_reactions for insert to authenticated
  with check (user_id = (select auth.uid()) and public.vynk_visible_post(post_id));
create policy edit_reaction on public.chat_post_reactions for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy drop_reaction on public.chat_post_reactions for delete to authenticated
  using (user_id = (select auth.uid()));

-- ------------------------------------------------------------------- reads
create or replace function public.vynk_feed(p_limit int default 20, p_before timestamptz default null)
returns table (
  id uuid, author_id uuid, author_name text, author_username text, author_avatar text,
  body text, image_url text, audience text, created_at timestamptz, updated_at timestamptz,
  reaction_count int, comment_count int, my_reaction text
) language sql stable security definer set search_path = '' as $$
  select p.id, p.author_id, pr.display_name, pr.username, pr.avatar_url,
         p.body, p.image_url, p.audience, p.created_at, p.updated_at,
         (select count(*)::int from public.chat_post_reactions r where r.post_id = p.id),
         (select count(*)::int from public.chat_post_comments c where c.post_id = p.id),
         (select r.kind from public.chat_post_reactions r where r.post_id = p.id and r.user_id = auth.uid())
  from public.chat_posts p
  join public.chat_profiles pr on pr.id = p.author_id
  where auth.uid() is not null
    and (p.audience = 'public' or p.author_id = auth.uid() or public.vynk_visible_post(p.id))
    and (p_before is null or p.created_at < p_before)
  order by p.created_at desc, p.id desc
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;
revoke all on function public.vynk_feed(int, timestamptz) from public, anon, authenticated;
grant execute on function public.vynk_feed(int, timestamptz) to authenticated;

create or replace function public.vynk_post(p_id uuid)
returns table (
  id uuid, author_id uuid, author_name text, author_username text, author_avatar text,
  body text, image_url text, audience text, created_at timestamptz, updated_at timestamptz,
  reaction_count int, comment_count int, my_reaction text
) language sql stable security definer set search_path = '' as $$
  select p.id, p.author_id, pr.display_name, pr.username, pr.avatar_url,
         p.body, p.image_url, p.audience, p.created_at, p.updated_at,
         (select count(*)::int from public.chat_post_reactions r where r.post_id = p.id),
         (select count(*)::int from public.chat_post_comments c where c.post_id = p.id),
         (select r.kind from public.chat_post_reactions r where r.post_id = p.id and r.user_id = auth.uid())
  from public.chat_posts p
  join public.chat_profiles pr on pr.id = p.author_id
  where p.id = p_id and auth.uid() is not null and public.vynk_visible_post(p.id);
$$;
revoke all on function public.vynk_post(uuid) from public, anon, authenticated;
grant execute on function public.vynk_post(uuid) to authenticated;

create or replace function public.vynk_comments(p_post uuid)
returns table (
  id uuid, post_id uuid, author_id uuid, author_name text, author_username text, author_avatar text,
  body text, parent_id uuid, created_at timestamptz
) language sql stable security definer set search_path = '' as $$
  select c.id, c.post_id, c.author_id, pr.display_name, pr.username, pr.avatar_url,
         c.body, c.parent_id, c.created_at
  from public.chat_post_comments c
  join public.chat_profiles pr on pr.id = c.author_id
  where c.post_id = p_post and auth.uid() is not null and public.vynk_visible_post(c.post_id)
  order by c.created_at asc, c.id asc
  limit 200;
$$;
revoke all on function public.vynk_comments(uuid) from public, anon, authenticated;
grant execute on function public.vynk_comments(uuid) to authenticated;

create or replace function public.vynk_people(p_ids uuid[] default null)
returns table (
  id uuid, display_name text, username text, bio text, avatar_url text,
  location text, work text, created_at timestamptz
) language sql stable security definer set search_path = '' as $$
  select p.id, p.display_name, p.username, p.bio, p.avatar_url, p.location, p.work, p.created_at
  from public.chat_profiles p
  where auth.uid() is not null and (p_ids is null or p.id = any(p_ids))
  order by p.created_at desc
  limit 100;
$$;
revoke all on function public.vynk_people(uuid[]) from public, anon, authenticated;
grant execute on function public.vynk_people(uuid[]) to authenticated;

-- ------------------------------------------------------- photo storage
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('vynk', 'vynk', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do update set public = true, file_size_limit = 5242880;

drop policy if exists vynk_photos_read on storage.objects;
create policy vynk_photos_read on storage.objects for select using (bucket_id = 'vynk');
drop policy if exists vynk_photos_write on storage.objects;
create policy vynk_photos_write on storage.objects for insert to authenticated
  with check (bucket_id = 'vynk' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists vynk_photos_delete on storage.objects;
create policy vynk_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'vynk' and owner = (select auth.uid()));

commit;
begin;

alter table public.chat_posts add column if not exists image_urls text[];

drop function if exists public.vynk_feed(int, timestamptz);
drop function if exists public.vynk_post(uuid);

create function public.vynk_feed(p_limit int default 20, p_before timestamptz default null)
returns table (
  id uuid, author_id uuid, author_name text, author_username text, author_avatar text,
  body text, image_urls text[], audience text, created_at timestamptz, updated_at timestamptz,
  reaction_count int, reaction_counts jsonb, comment_count int, my_reaction text
) language sql stable security definer set search_path = '' as $$
  select p.id, p.author_id, pr.display_name, pr.username, pr.avatar_url,
         p.body, p.image_urls, p.audience, p.created_at, p.updated_at,
         (select count(*)::int from public.chat_post_reactions r where r.post_id = p.id),
         coalesce((select jsonb_object_agg(s.kind, s.n) from (
            select r.kind, count(*)::int as n from public.chat_post_reactions r
            where r.post_id = p.id group by r.kind) s), '{}'::jsonb),
         (select count(*)::int from public.chat_post_comments c where c.post_id = p.id),
         (select r.kind from public.chat_post_reactions r where r.post_id = p.id and r.user_id = auth.uid())
  from public.chat_posts p
  join public.chat_profiles pr on pr.id = p.author_id
  where auth.uid() is not null
    and (p.audience = 'public' or p.author_id = auth.uid() or public.vynk_visible_post(p.id))
    and (p_before is null or p.created_at < p_before)
  order by p.created_at desc, p.id desc
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;
revoke all on function public.vynk_feed(int, timestamptz) from public, anon, authenticated;
grant execute on function public.vynk_feed(int, timestamptz) to authenticated;

create function public.vynk_post(p_id uuid)
returns table (
  id uuid, author_id uuid, author_name text, author_username text, author_avatar text,
  body text, image_urls text[], audience text, created_at timestamptz, updated_at timestamptz,
  reaction_count int, reaction_counts jsonb, comment_count int, my_reaction text
) language sql stable security definer set search_path = '' as $$
  select p.id, p.author_id, pr.display_name, pr.username, pr.avatar_url,
         p.body, p.image_urls, p.audience, p.created_at, p.updated_at,
         (select count(*)::int from public.chat_post_reactions r where r.post_id = p.id),
         coalesce((select jsonb_object_agg(s.kind, s.n) from (
            select r.kind, count(*)::int as n from public.chat_post_reactions r
            where r.post_id = p.id group by r.kind) s), '{}'::jsonb),
         (select count(*)::int from public.chat_post_comments c where c.post_id = p.id),
         (select r.kind from public.chat_post_reactions r where r.post_id = p.id and r.user_id = auth.uid())
  from public.chat_posts p
  join public.chat_profiles pr on pr.id = p.author_id
  where p.id = p_id and auth.uid() is not null and public.vynk_visible_post(p.id);
$$;
revoke all on function public.vynk_post(uuid) from public, anon, authenticated;
grant execute on function public.vynk_post(uuid) to authenticated;

create or replace function public.vynk_by_author(p_author uuid, p_limit int default 30)
returns table (
  id uuid, author_id uuid, author_name text, author_username text, author_avatar text,
  body text, image_urls text[], audience text, created_at timestamptz, updated_at timestamptz,
  reaction_count int, reaction_counts jsonb, comment_count int, my_reaction text
) language sql stable security definer set search_path = '' as $$
  select p.id, p.author_id, pr.display_name, pr.username, pr.avatar_url,
         p.body, p.image_urls, p.audience, p.created_at, p.updated_at,
         (select count(*)::int from public.chat_post_reactions r where r.post_id = p.id),
         coalesce((select jsonb_object_agg(s.kind, s.n) from (
            select r.kind, count(*)::int as n from public.chat_post_reactions r
            where r.post_id = p.id group by r.kind) s), '{}'::jsonb),
         (select count(*)::int from public.chat_post_comments c where c.post_id = p.id),
         (select r.kind from public.chat_post_reactions r where r.post_id = p.id and r.user_id = auth.uid())
  from public.chat_posts p
  join public.chat_profiles pr on pr.id = p.author_id
  where p.author_id = p_author and auth.uid() is not null and public.vynk_visible_post(p.id)
  order by p.created_at desc, p.id desc
  limit least(greatest(coalesce(p_limit, 30), 1), 50);
$$;
revoke all on function public.vynk_by_author(uuid, int) from public, anon, authenticated;
grant execute on function public.vynk_by_author(uuid, int) to authenticated;

commit;

-- Photo columns need their own column-level grants (the first pass granted only body/audience).
begin;
grant insert (body, audience, image_urls) on public.chat_posts to authenticated;
grant update (body, image_url, image_urls, audience, updated_at) on public.chat_posts to authenticated;
commit;
