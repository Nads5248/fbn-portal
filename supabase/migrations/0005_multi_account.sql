-- 0005: several accounts per client, per-post account picking, client roles.
--   * A client can connect any number of Facebook Pages and Instagram accounts.
--   * Each post goes to the accounts picked for it (post_targets), each with its own result.
--   * Client people are a "super admin" (owner) or a team member. A post can name the person filmed.
--   * Accounts can be picked by the studio, the client's super admin, or the person filmed.
--     The super admin or the person filmed approves.

-- ---------- client roles ----------
alter table public.profiles add column client_role text not null default 'member'
  check (client_role in ('owner', 'member'));
-- Everyone who joined before this change keeps full rights.
update public.profiles set client_role = 'owner' where role = 'client' and client_id is not null;

alter table public.invites add column client_role text not null default 'member'
  check (client_role in ('owner', 'member'));
alter table public.invites add column invitee text;   -- who the code is for, e.g. "Dr. Tremblay"

create or replace function public.attach_user_to_client(p_user uuid, p_client uuid, p_code text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update profiles set client_id = p_client, role = 'client',
    client_role = coalesce((select client_role from invites where code = upper(trim(p_code))), 'member')
   where id = p_user;
  update invites set used_by = p_user where code = upper(trim(p_code));
  insert into activity_log (client_id, actor_id, body) values (p_client, p_user, 'Joined the portal');
  insert into notifications (recipient_id, client_id, body, link)
    select a.id, p_client, (select name from profiles where id = p_user) || ' joined the portal for ' || (select name from clients where id = p_client) || '.', '/clients'
    from profiles a where a.role = 'admin';
end $$;
revoke execute on function public.attach_user_to_client(uuid, uuid, text) from public, anon, authenticated;

create or replace function public.is_owner_of(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'client' and client_id = cid and client_role = 'owner');
$$;

-- ---------- several accounts per client ----------
alter table public.social_accounts drop constraint if exists social_accounts_client_id_platform_key;
alter table public.social_accounts add constraint social_accounts_client_platform_external_key unique (client_id, platform, external_id);

-- Stats per account instead of per platform
alter table public.account_stats add column account_id uuid references public.social_accounts(id) on delete cascade;
update public.account_stats s set account_id = a.id
  from public.social_accounts a where a.client_id = s.client_id and a.platform = s.platform and s.account_id is null;
delete from public.account_stats where account_id is null;
alter table public.account_stats drop constraint if exists account_stats_client_id_platform_captured_on_key;
alter table public.account_stats add constraint account_stats_account_day_key unique (account_id, captured_on);

-- ---------- person filmed, and where each post goes ----------
alter table public.posts add column featured_user uuid references public.profiles(id) on delete set null;

create table public.post_targets (
  post_id      uuid not null references public.posts(id) on delete cascade,
  account_id   uuid not null references public.social_accounts(id) on delete cascade,
  client_id    uuid not null references public.clients(id) on delete cascade,
  status       text not null default 'pending' check (status in ('pending', 'processing', 'live', 'failed')),
  external_id  text,          -- Meta's id once live, or 'container:<id>' while an Instagram video processes
  error        text,
  published_at timestamptz,
  primary key (post_id, account_id)
);
create index on public.post_targets (client_id);
create index on public.post_targets (account_id, status);
alter table public.post_targets enable row level security;
create policy "read post targets" on public.post_targets for select using (public.can_see(client_id));
-- Writes go through set_post_targets (below) or the server.

-- Existing posts: send each to the matching connected account, as before.
insert into public.post_targets (post_id, account_id, client_id, status, external_id, published_at)
select p.id, a.id, p.client_id,
       case when p.stage = 'live' then 'live' when p.stage = 'failed' then 'failed' else 'pending' end,
       p.external_id, case when p.stage = 'live' then p.updated_at end
  from public.posts p
  join lateral (select id from public.social_accounts a
                 where a.client_id = p.client_id and a.platform = lower(p.platform)
                 order by connected_at limit 1) a on true
on conflict do nothing;

create or replace function public.can_pick(p_post uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (
    select 1 from posts p where p.id = p_post and p.client_id = public.my_client_id()
       and (public.is_owner_of(p.client_id) or p.featured_user = auth.uid()));
$$;

-- Replace the accounts a post goes to. Accounts already posted to stay as they are.
create or replace function public.set_post_targets(p_post uuid, p_accounts uuid[]) returns void
language plpgsql security definer set search_path = public as $$
declare p posts;
begin
  select * into p from posts where id = p_post for update;
  if p.id is null or not public.can_see(p.client_id) then raise exception 'Post not found'; end if;
  if not public.can_pick(p_post) then raise exception 'Only the studio, the super admin or the person filmed can pick accounts'; end if;
  if p.stage in ('live', 'publishing') then raise exception 'This post already went out'; end if;
  if exists (select 1 from unnest(coalesce(p_accounts, '{}')) x
              where not exists (select 1 from social_accounts a where a.id = x and a.client_id = p.client_id)) then
    raise exception 'Pick accounts that belong to this business';
  end if;
  delete from post_targets where post_id = p_post and status <> 'live' and not (account_id = any(coalesce(p_accounts, '{}')));
  insert into post_targets (post_id, account_id, client_id)
    select p_post, x, p.client_id from unnest(coalesce(p_accounts, '{}')) x
  on conflict (post_id, account_id) do nothing;
  update posts set platform = coalesce((
      select string_agg(distinct initcap(a.platform), ' + ' order by initcap(a.platform))
        from post_targets t join social_accounts a on a.id = t.account_id where t.post_id = p_post), 'By hand')
   where id = p_post;
  perform public.log_activity(p.client_id, 'Changed which accounts a post goes to');
end $$;

-- ---------- who approves ----------
-- The super admin or the person filmed. If the business has no super admin yet, any of its people can.
create or replace function public.can_approve(p_post uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from posts p where p.id = p_post and p.client_id = public.my_client_id()
       and (public.is_owner_of(p.client_id) or p.featured_user = auth.uid()
            or not exists (select 1 from profiles o where o.client_id = p.client_id and o.role = 'client' and o.client_role = 'owner')));
$$;

create or replace function public.approve_post(p_post uuid) returns void
language plpgsql security definer set search_path = public as $$
declare p posts;
begin
  select * into p from posts where id = p_post for update;
  if p.id is null or not public.can_see(p.client_id) then raise exception 'Post not found'; end if;
  if not public.can_approve(p_post) then raise exception 'Only the super admin or the person filmed can approve this post'; end if;
  if p.stage <> 'awaiting_approval' then raise exception 'This post is no longer waiting for approval'; end if;
  update posts set stage = 'scheduled', change_note = null where id = p_post;
  perform public.log_activity(p.client_id, 'Approved a post');
  perform public.notify_admins(p.client_id, (select name from profiles where id = auth.uid()) || ' approved a post.', '/content?stage=scheduled');
end $$;

create or replace function public.request_changes(p_post uuid, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare p posts;
begin
  if coalesce(trim(p_note), '') = '' then raise exception 'Say what should change'; end if;
  select * into p from posts where id = p_post for update;
  if p.id is null or not public.can_see(p.client_id) then raise exception 'Post not found'; end if;
  if not public.can_approve(p_post) then raise exception 'Only the super admin or the person filmed can ask for changes on this post'; end if;
  if p.stage <> 'awaiting_approval' then raise exception 'This post is no longer waiting for approval'; end if;
  update posts set stage = 'changes_requested', change_note = trim(p_note) where id = p_post;
  perform public.log_activity(p.client_id, 'Asked for changes on a post');
  perform public.notify_admins(p.client_id, (select name from profiles where id = auth.uid()) || ' asked for changes: ' || left(trim(p_note), 140), '/content?stage=changes_requested');
end $$;

-- Disconnecting: the super admin or the studio (team members can't).
drop policy if exists "disconnect accounts" on public.social_accounts;
create policy "disconnect accounts" on public.social_accounts for delete using (public.is_admin() or public.is_owner_of(client_id));

-- People can edit their own name, but not their role, business or client role.
drop policy if exists "edit own name" on public.profiles;
create policy "edit own name" on public.profiles for update using (id = auth.uid())
  with check (id = auth.uid() and role = (select role from public.profiles where id = auth.uid())
              and client_id is not distinct from (select client_id from public.profiles where id = auth.uid())
              and client_role = (select client_role from public.profiles where id = auth.uid()));

create policy "admins manage post targets" on public.post_targets for all using (public.is_admin()) with check (public.is_admin());
