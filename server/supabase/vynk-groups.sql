-- Groups for real Vynk accounts: groups, membership and group posts.
-- Apply after vynk-notifications.sql. Additive only: no row is dropped or
-- rewritten. Group posts reuse the post tables (`chat_posts.group_id`), so
-- comments and reactions work on them exactly as they do in the main feed.
begin;

-- ------------------------------------------------------------------ tables
create table if not exists public.chat_groups (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.chat_profiles(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 3 and 80),
  description text not null default '' check (char_length(description) <= 500),
  created_at timestamptz not null default now()
);
create index if not exists chat_groups_created on public.chat_groups (created_at desc, id desc);

create table if not exists public.chat_group_members (
  group_id uuid not null references public.chat_groups(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.chat_profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index if not exists chat_group_members_user on public.chat_group_members (user_id);

alter table public.chat_groups enable row level security;
alter table public.chat_group_members enable row level security;
revoke all on public.chat_groups, public.chat_group_members from public, anon, authenticated;
grant select on public.chat_groups, public.chat_group_members to authenticated;
grant insert (name, description) on public.chat_groups to authenticated;
grant update (name, description) on public.chat_groups to authenticated;
grant delete on public.chat_groups to authenticated;
grant insert (group_id) on public.chat_group_members to authenticated;
grant delete on public.chat_group_members to authenticated;

-- Groups are public to signed-in people (like Facebook's public groups); only
-- members can read or write what is posted inside one.
drop policy if exists read_groups on public.chat_groups;
create policy read_groups on public.chat_groups for select to authenticated using (true);
drop policy if exists create_group on public.chat_groups;
create policy create_group on public.chat_groups for insert to authenticated with check (owner_id = (select auth.uid()));
drop policy if exists edit_own_group on public.chat_groups;
create policy edit_own_group on public.chat_groups for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
drop policy if exists delete_own_group on public.chat_groups;
create policy delete_own_group on public.chat_groups for delete to authenticated using (owner_id = (select auth.uid()));

drop policy if exists read_group_members on public.chat_group_members;
create policy read_group_members on public.chat_group_members for select to authenticated using (true);
drop policy if exists join_group on public.chat_group_members;
create policy join_group on public.chat_group_members for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists leave_group on public.chat_group_members;
create policy leave_group on public.chat_group_members for delete to authenticated
  using (user_id = (select auth.uid()) or exists (
    select 1 from public.chat_groups g where g.id = group_id and g.owner_id = (select auth.uid())));

-- ------------------------------------------------------------- group posts
alter table public.chat_posts
  add column if not exists group_id uuid references public.chat_groups(id) on delete cascade;
create index if not exists chat_posts_group on public.chat_posts (group_id, created_at desc, id desc);
grant insert (group_id) on public.chat_posts to authenticated;

create or replace function public.vynk_is_group_member(p_group uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.chat_group_members m
    where m.group_id = p_group and m.user_id = auth.uid()
  );
$$;
revoke all on function public.vynk_is_group_member(uuid) from public, anon, authenticated;
grant execute on function public.vynk_is_group_member(uuid) to authenticated;

-- One definition of "this account may see this post": a group post belongs to
-- the group's members, everything else keeps the audience rules from before.
create or replace function public.vynk_visible_post(p_post uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.chat_posts p where p.id = p_post and (
      case when p.group_id is not null then
        exists (select 1 from public.chat_group_members m
                where m.group_id = p.group_id and m.user_id = auth.uid())
      else
        p.author_id = auth.uid()
        or p.audience = 'public'
        or (p.audience = 'friends' and exists (
          select 1 from public.chat_friendships f where f.state = 'accepted' and (
            (f.sender_id = p.author_id and f.recipient_id = auth.uid())
            or (f.recipient_id = p.author_id and f.sender_id = auth.uid()))))
      end
    )
  );
$$;

drop policy if exists allowed_posts on public.chat_posts;
create policy allowed_posts on public.chat_posts for select to authenticated using (
  case when group_id is not null then public.vynk_is_group_member(group_id)
  else (
    author_id = (select auth.uid())
    or audience = 'public'
    or (audience = 'friends' and exists (
      select 1 from public.chat_friendships f where f.state = 'accepted' and (
        (f.sender_id = chat_posts.author_id and f.recipient_id = (select auth.uid()))
        or (f.recipient_id = chat_posts.author_id and f.sender_id = (select auth.uid())))))
  ) end
);

drop policy if exists write_own_post on public.chat_posts;
create policy write_own_post on public.chat_posts for insert to authenticated
  with check (author_id = (select auth.uid()) and (group_id is null or public.vynk_is_group_member(group_id)));

-- The main feed and a profile's posts never include group posts.
create or replace function public.vynk_feed(p_limit int default 20, p_before timestamptz default null)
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
    and p.group_id is null
    and (p.audience = 'public' or p.author_id = auth.uid() or public.vynk_visible_post(p.id))
    and (p_before is null or p.created_at < p_before)
  order by p.created_at desc, p.id desc
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;
revoke all on function public.vynk_feed(int, timestamptz) from public, anon, authenticated;
grant execute on function public.vynk_feed(int, timestamptz) to authenticated;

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
  where p.author_id = p_author and auth.uid() is not null
    and p.group_id is null
    and public.vynk_visible_post(p.id)
  order by p.created_at desc, p.id desc
  limit least(greatest(coalesce(p_limit, 30), 1), 50);
$$;
revoke all on function public.vynk_by_author(uuid, int) from public, anon, authenticated;
grant execute on function public.vynk_by_author(uuid, int) to authenticated;

-- ------------------------------------------------------------------- reads
create or replace function public.vynk_groups()
returns table (
  id uuid, name text, description text, owner_id uuid, owner_name text,
  member_count int, joined boolean, created_at timestamptz
) language sql stable security definer set search_path = '' as $$
  select g.id, g.name, g.description, g.owner_id, pr.display_name,
         (select count(*)::int from public.chat_group_members m where m.group_id = g.id),
         exists (select 1 from public.chat_group_members m where m.group_id = g.id and m.user_id = auth.uid()),
         g.created_at
  from public.chat_groups g
  join public.chat_profiles pr on pr.id = g.owner_id
  where auth.uid() is not null
  order by g.created_at desc, g.id desc
  limit 100;
$$;
revoke all on function public.vynk_groups() from public, anon, authenticated;
grant execute on function public.vynk_groups() to authenticated;

create or replace function public.vynk_group(p_id uuid)
returns table (
  id uuid, name text, description text, owner_id uuid, owner_name text,
  member_count int, joined boolean, created_at timestamptz
) language sql stable security definer set search_path = '' as $$
  select g.id, g.name, g.description, g.owner_id, pr.display_name,
         (select count(*)::int from public.chat_group_members m where m.group_id = g.id),
         exists (select 1 from public.chat_group_members m where m.group_id = g.id and m.user_id = auth.uid()),
         g.created_at
  from public.chat_groups g
  join public.chat_profiles pr on pr.id = g.owner_id
  where g.id = p_id and auth.uid() is not null;
$$;
revoke all on function public.vynk_group(uuid) from public, anon, authenticated;
grant execute on function public.vynk_group(uuid) to authenticated;

create or replace function public.vynk_group_members(p_group uuid)
returns table (user_id uuid, display_name text, username text, avatar_url text, role text, joined_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select m.user_id, p.display_name, p.username, p.avatar_url, m.role, m.joined_at
  from public.chat_group_members m
  join public.chat_profiles p on p.id = m.user_id
  where m.group_id = p_group and auth.uid() is not null
  order by (m.role = 'owner') desc, m.joined_at, m.user_id
  limit 200;
$$;
revoke all on function public.vynk_group_members(uuid) from public, anon, authenticated;
grant execute on function public.vynk_group_members(uuid) to authenticated;

-- The group's posts, newest first, for members only.
create or replace function public.vynk_group_posts(p_group uuid, p_limit int default 20, p_before timestamptz default null)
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
  where p.group_id = p_group
    and auth.uid() is not null
    and public.vynk_is_group_member(p_group)
    and (p_before is null or p.created_at < p_before)
  order by p.created_at desc, p.id desc
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;
revoke all on function public.vynk_group_posts(uuid, int, timestamptz) from public, anon, authenticated;
grant execute on function public.vynk_group_posts(uuid, int, timestamptz) to authenticated;

-- ---------------------------------------------------------------- actions
create or replace function public.vynk_group_create(p_name text, p_description text default '')
returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); new_id uuid; clean text := btrim(coalesce(p_name, ''));
begin
  if me is null or not exists (select 1 from public.chat_profiles where id = me) then
    raise exception 'No account access' using errcode = '42501';
  end if;
  if char_length(clean) < 3 then
    raise exception 'That group name is too short' using errcode = '22023';
  end if;
  insert into public.chat_groups (owner_id, name, description)
  values (me, left(clean, 80), left(btrim(coalesce(p_description, '')), 500))
  returning id into new_id;
  insert into public.chat_group_members (group_id, user_id, role)
  values (new_id, me, 'owner')
  on conflict do nothing;
  return new_id;
end;
$$;
revoke all on function public.vynk_group_create(text, text) from public, anon, authenticated;
grant execute on function public.vynk_group_create(text, text) to authenticated;

create or replace function public.vynk_group_join(p_group uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'No account access' using errcode = '42501'; end if;
  if not exists (select 1 from public.chat_groups where id = p_group) then
    raise exception 'Group not found' using errcode = '22023';
  end if;
  insert into public.chat_group_members (group_id, user_id, role)
  values (p_group, me, 'member')
  on conflict (group_id, user_id) do nothing;
  return true;
end;
$$;
revoke all on function public.vynk_group_join(uuid) from public, anon, authenticated;
grant execute on function public.vynk_group_join(uuid) to authenticated;

create or replace function public.vynk_group_leave(p_group uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); changed int;
begin
  if me is null then raise exception 'No account access' using errcode = '42501'; end if;
  delete from public.chat_group_members where group_id = p_group and user_id = me;
  get diagnostics changed = row_count;
  return changed > 0;
end;
$$;
revoke all on function public.vynk_group_leave(uuid) from public, anon, authenticated;
grant execute on function public.vynk_group_leave(uuid) to authenticated;

commit;
