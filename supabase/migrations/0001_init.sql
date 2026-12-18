-- FBN Portal — initial schema
-- Clients only ever see rows for their own business. Admins (Nadeem, Andrew) see everything.
-- Every table has row-level security on; anything without a policy is closed by default.

create extension if not exists pgcrypto;

-- ---------- types ----------
create type public.user_role  as enum ('admin', 'client');
create type public.post_stage as enum ('requested', 'in_production', 'awaiting_approval', 'scheduled', 'live', 'changes_requested', 'failed');
create type public.party      as enum ('admin', 'client');

-- ---------- core tables ----------
create table public.clients (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  handle      text,
  plan        text,
  voice       text,
  created_at  timestamptz not null default now()
);

create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  role        public.user_role not null default 'client',
  name        text not null,
  email       text not null,
  client_id   uuid references public.clients(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index on public.profiles (client_id);

create table public.invites (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null references public.clients(id) on delete cascade,
  code        text not null unique,
  created_by  uuid references public.profiles(id),
  created_at  timestamptz not null default now(),
  used_at     timestamptz,
  used_by     uuid references public.profiles(id),
  revoked_at  timestamptz
);
create index on public.invites (client_id);

create table public.posts (
  id             uuid primary key default gen_random_uuid(),
  client_id      uuid not null references public.clients(id) on delete cascade,
  scheduled_for  timestamptz,
  platform       text not null default 'Instagram',
  format         text not null default 'Post',
  caption        text not null default '',
  stage          public.post_stage not null default 'requested',
  change_note    text,
  external_id    text,             -- id returned by Meta once published
  created_by     uuid references public.profiles(id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index on public.posts (client_id, scheduled_for);

create table public.messages (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null references public.clients(id) on delete cascade,
  author_id   uuid not null references public.profiles(id),
  body        text not null check (length(body) between 1 and 5000),
  created_at  timestamptz not null default now()
);
create index on public.messages (client_id, created_at);

create table public.notifications (
  id            uuid primary key default gen_random_uuid(),
  recipient_id  uuid not null references public.profiles(id) on delete cascade,
  client_id     uuid references public.clients(id) on delete cascade,
  body          text not null,
  link          text,
  read_at       timestamptz,
  created_at    timestamptz not null default now()
);
create index on public.notifications (recipient_id, created_at desc);

create table public.activity_log (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid references public.clients(id) on delete cascade,
  actor_id    uuid references public.profiles(id),
  body        text not null,
  created_at  timestamptz not null default now()
);
create index on public.activity_log (created_at desc);

-- ---------- tables used in later phases (schema fixed now so it doesn't churn) ----------
create table public.questionnaires (
  id           uuid primary key default gen_random_uuid(),
  client_id    uuid not null references public.clients(id) on delete cascade,
  from_party   public.party not null,
  author_id    uuid not null references public.profiles(id),
  title        text not null,
  questions    jsonb not null,
  answers      jsonb,
  answered_by  uuid references public.profiles(id),
  answered_at  timestamptz,
  created_at   timestamptz not null default now()
);

create table public.ideas (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null references public.clients(id) on delete cascade,
  title       text not null,
  body        text,
  source      text not null,                 -- 'crawler' | 'studio'
  status      text not null default 'new',   -- 'new' | 'planned' | 'passed'
  created_at  timestamptz not null default now()
);

create table public.idea_requests (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null references public.clients(id) on delete cascade,
  author_id   uuid not null references public.profiles(id),
  body        text not null,
  answered_at timestamptz,
  created_at  timestamptz not null default now()
);

create table public.invoices (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null references public.clients(id) on delete cascade,
  number      text not null unique,
  period      text not null,
  amount_cents integer not null,
  due_on      date not null,
  status      text not null default 'due',    -- 'due' | 'paid' | 'overdue'
  stripe_invoice_id text,
  created_at  timestamptz not null default now()
);

create table public.social_accounts (
  id           uuid primary key default gen_random_uuid(),
  client_id    uuid not null references public.clients(id) on delete cascade,
  platform     text not null,                 -- 'instagram' | 'facebook' | 'tiktok'
  external_id  text not null,
  handle       text,
  connected_by uuid references public.profiles(id),
  connected_at timestamptz not null default now(),
  unique (client_id, platform)
);

-- Access tokens live apart from social_accounts and have no policies at all:
-- only the server (service role) can read them, never a browser session.
create table public.social_tokens (
  account_id   uuid primary key references public.social_accounts(id) on delete cascade,
  access_token text not null,
  expires_at   timestamptz
);

create table public.account_stats (
  id              uuid primary key default gen_random_uuid(),
  client_id       uuid not null references public.clients(id) on delete cascade,
  platform        text not null,
  captured_on     date not null,
  followers       integer,
  reach           integer,
  engagement_rate numeric(5,2),
  unique (client_id, platform, captured_on)
);

create table public.crawler_alerts (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null references public.clients(id) on delete cascade,
  kind        text not null,                  -- 'comment' | 'dm' | 'post_check' | 'account' | 'trend'
  body        text not null,
  handled_at  timestamptz,
  handled_by  uuid references public.profiles(id),
  created_at  timestamptz not null default now()
);

create table public.assets (
  id           uuid primary key default gen_random_uuid(),
  client_id    uuid not null references public.clients(id) on delete cascade,
  storage_path text not null,
  name         text not null,
  uploaded_by  uuid references public.profiles(id),
  created_at   timestamptz not null default now()
);

-- ---------- helpers ----------
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function public.my_client_id() returns uuid
language sql stable security definer set search_path = public as $$
  select client_id from profiles where id = auth.uid() and role = 'client';
$$;

create or replace function public.can_see(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or (cid is not null and cid = public.my_client_id());
$$;

-- New auth user -> profile. Everyone starts as a client with no business attached;
-- redeem_invite attaches the business, make_admin promotes the two studio accounts.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, name, email, role)
  values (new.id, coalesce(nullif(new.raw_user_meta_data->>'name', ''), split_part(new.email, '@', 1)), lower(new.email), 'client');
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
create trigger posts_touch before update on public.posts for each row execute function public.touch_updated_at();

-- Notifications fan out from the server side so recipients' rows never need to be writable by others.
create or replace function public.notify_admins(p_client uuid, p_body text, p_link text default null) returns void
language sql security definer set search_path = public as $$
  insert into notifications (recipient_id, client_id, body, link)
  select id, p_client, p_body, p_link from profiles where role = 'admin' and id <> coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000');
$$;

create or replace function public.notify_client(p_client uuid, p_body text, p_link text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.can_see(p_client) then raise exception 'not allowed'; end if;
  insert into notifications (recipient_id, client_id, body, link)
  select id, p_client, p_body, p_link from profiles where client_id = p_client and role = 'client';
end $$;

create or replace function public.log_activity(p_client uuid, p_body text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.can_see(p_client) then raise exception 'not allowed'; end if;
  insert into activity_log (client_id, actor_id, body) values (p_client, auth.uid(), p_body);
end $$;

-- ---------- client actions on posts (clients can't update posts directly) ----------
create or replace function public.approve_post(p_post uuid) returns void
language plpgsql security definer set search_path = public as $$
declare p posts;
begin
  select * into p from posts where id = p_post for update;
  if p.id is null or not public.can_see(p.client_id) then raise exception 'Post not found'; end if;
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
  if p.stage <> 'awaiting_approval' then raise exception 'This post is no longer waiting for approval'; end if;
  update posts set stage = 'changes_requested', change_note = trim(p_note) where id = p_post;
  perform public.log_activity(p.client_id, 'Asked for changes on a post');
  perform public.notify_admins(p.client_id, (select name from profiles where id = auth.uid()) || ' asked for changes: ' || left(trim(p_note), 140), '/content?stage=changes_requested');
end $$;

-- ---------- invites ----------
-- Called by the server with the service role during sign-up. Claims the code atomically
-- so two people can't redeem the same one.
create or replace function public.claim_invite(p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare cid uuid;
begin
  update invites set used_at = now()
   where code = upper(trim(p_code)) and used_at is null and revoked_at is null
   returning client_id into cid;
  return cid;
end $$;

create or replace function public.release_invite(p_code text) returns void
language sql security definer set search_path = public as $$
  update invites set used_at = null, used_by = null where code = upper(trim(p_code)) and used_by is null;
$$;

create or replace function public.attach_user_to_client(p_user uuid, p_client uuid, p_code text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update profiles set client_id = p_client, role = 'client' where id = p_user;
  update invites set used_by = p_user where code = upper(trim(p_code));
  insert into activity_log (client_id, actor_id, body) values (p_client, p_user, 'Joined the portal');
  insert into notifications (recipient_id, client_id, body, link)
    select a.id, p_client, (select name from profiles where id = p_user) || ' joined the portal for ' || (select name from clients where id = p_client) || '.', '/clients'
    from profiles a where a.role = 'admin';
end $$;

-- Run once per studio account from the Supabase SQL editor: select make_admin('nadeem@framebynadeem.ca');
create or replace function public.make_admin(p_email text) returns void
language sql security definer set search_path = public as $$
  update profiles set role = 'admin', client_id = null where email = lower(trim(p_email));
$$;

revoke execute on function public.claim_invite(text), public.release_invite(text),
  public.attach_user_to_client(uuid, uuid, text), public.make_admin(text) from public, anon, authenticated;

-- ---------- row-level security ----------
alter table public.clients         enable row level security;
alter table public.profiles        enable row level security;
alter table public.invites         enable row level security;
alter table public.posts           enable row level security;
alter table public.messages        enable row level security;
alter table public.notifications   enable row level security;
alter table public.activity_log    enable row level security;
alter table public.questionnaires  enable row level security;
alter table public.ideas           enable row level security;
alter table public.idea_requests   enable row level security;
alter table public.invoices        enable row level security;
alter table public.social_accounts enable row level security;
alter table public.social_tokens   enable row level security;
alter table public.account_stats   enable row level security;
alter table public.crawler_alerts  enable row level security;
alter table public.assets          enable row level security;

-- clients
create policy "see own business" on public.clients for select using (public.can_see(id));
create policy "admins manage businesses" on public.clients for all using (public.is_admin()) with check (public.is_admin());

-- profiles: you, the studio, and people on your own business
create policy "see related profiles" on public.profiles for select
  using (id = auth.uid() or public.is_admin() or role = 'admin' or (client_id is not null and client_id = public.my_client_id()));
create policy "edit own name" on public.profiles for update using (id = auth.uid())
  with check (id = auth.uid() and role = (select role from public.profiles where id = auth.uid())
              and client_id is not distinct from (select client_id from public.profiles where id = auth.uid()));
create policy "admins manage profiles" on public.profiles for update using (public.is_admin()) with check (public.is_admin());

-- invites: studio only
create policy "admins manage invites" on public.invites for all using (public.is_admin()) with check (public.is_admin());

-- posts: clients read; changes go through approve_post / request_changes
create policy "read posts" on public.posts for select using (public.can_see(client_id));
create policy "admins manage posts" on public.posts for all using (public.is_admin()) with check (public.is_admin());

-- messages
create policy "read thread" on public.messages for select using (public.can_see(client_id));
create policy "write to own thread" on public.messages for insert
  with check (author_id = auth.uid() and public.can_see(client_id));

-- notifications: only your own
create policy "read own notifications" on public.notifications for select using (recipient_id = auth.uid());
create policy "mark own read" on public.notifications for update using (recipient_id = auth.uid()) with check (recipient_id = auth.uid());

-- activity log: studio reads all, clients read their business
create policy "read activity" on public.activity_log for select using (public.can_see(client_id));

-- questionnaires: either side writes to a business it can see; answering is an update
create policy "read questionnaires" on public.questionnaires for select using (public.can_see(client_id));
create policy "send questionnaire" on public.questionnaires for insert
  with check (author_id = auth.uid() and public.can_see(client_id)
              and from_party = (case when public.is_admin() then 'admin' else 'client' end)::public.party);
create policy "answer questionnaire" on public.questionnaires for update
  using (public.can_see(client_id) and answers is null
         and from_party <> (case when public.is_admin() then 'admin' else 'client' end)::public.party)
  with check (public.can_see(client_id) and answered_by = auth.uid());

-- ideas
create policy "read ideas" on public.ideas for select using (public.can_see(client_id));
create policy "admins manage ideas" on public.ideas for all using (public.is_admin()) with check (public.is_admin());
create policy "client picks or passes" on public.ideas for update using (public.can_see(client_id)) with check (public.can_see(client_id) and status in ('planned', 'passed'));

create policy "read idea requests" on public.idea_requests for select using (public.can_see(client_id));
create policy "ask for ideas" on public.idea_requests for insert with check (author_id = auth.uid() and public.can_see(client_id));
create policy "admins answer requests" on public.idea_requests for update using (public.is_admin()) with check (public.is_admin());

-- billing
create policy "read invoices" on public.invoices for select using (public.can_see(client_id));
create policy "admins manage invoices" on public.invoices for all using (public.is_admin()) with check (public.is_admin());

-- social accounts (tokens table intentionally has no policies)
create policy "read connected accounts" on public.social_accounts for select using (public.can_see(client_id));

-- stats, crawler, assets
create policy "read stats" on public.account_stats for select using (public.can_see(client_id));
create policy "admins read alerts" on public.crawler_alerts for select using (public.is_admin());
create policy "admins handle alerts" on public.crawler_alerts for update using (public.is_admin()) with check (public.is_admin());
create policy "read assets" on public.assets for select using (public.can_see(client_id));
create policy "add assets" on public.assets for insert with check (uploaded_by = auth.uid() and public.can_see(client_id));
create policy "admins remove assets" on public.assets for delete using (public.is_admin());

-- ---------- storage: one private bucket, files under <client_id>/... ----------
insert into storage.buckets (id, name, public) values ('assets', 'assets', false) on conflict do nothing;
create policy "read own business files" on storage.objects for select
  using (bucket_id = 'assets' and public.can_see(((storage.foldername(name))[1])::uuid));
create policy "upload to own business" on storage.objects for insert
  with check (bucket_id = 'assets' and public.can_see(((storage.foldername(name))[1])::uuid));
