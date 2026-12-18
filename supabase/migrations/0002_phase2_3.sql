-- FBN Portal — phase 2 (questionnaires, ideas, stats, library, billing) and phase 3 (Meta publishing + crawler)

-- A post being sent to Meta right now. Claiming posts into this stage stops two publish runs from double-posting.
alter type public.post_stage add value if not exists 'publishing';

alter table public.posts           add column if not exists asset_id uuid references public.assets(id) on delete set null;
alter table public.invoices        add column if not exists payment_url text;   -- e.g. a Stripe payment link
alter table public.crawler_alerts  add column if not exists external_ref text unique;  -- stops the same comment being flagged twice
alter table public.ideas           add column if not exists external_ref text unique;
alter table public.social_accounts add column if not exists page_id text;       -- Facebook Page that owns the token (Instagram is reached through it)

create sequence if not exists public.invoice_seq start 1;

-- Files: images and videos only, up to 500 MB each.
update storage.buckets set file_size_limit = 524288000, allowed_mime_types = array['image/*', 'video/*'] where id = 'assets';

-- Client picks an idea → it becomes a requested post. Clients can't insert posts directly.
create or replace function public.plan_idea(p_idea uuid) returns void
language plpgsql security definer set search_path = public as $$
declare i ideas;
begin
  select * into i from ideas where id = p_idea for update;
  if i.id is null or not public.can_see(i.client_id) then raise exception 'Idea not found'; end if;
  if i.status <> 'new' then raise exception 'This idea was already handled'; end if;
  update ideas set status = 'planned' where id = p_idea;
  insert into posts (client_id, caption, stage, format, created_by) values (i.client_id, i.title, 'requested', 'Reel', auth.uid());
  perform public.log_activity(i.client_id, 'Picked an idea: ' || i.title);
  perform public.notify_admins(i.client_id, (select name from profiles where id = auth.uid()) || ' picked an idea: ' || i.title, '/content?stage=requested');
end $$;

create or replace function public.next_invoice_number() returns text
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return 'FBN-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('invoice_seq')::text, 4, '0');
end $$;

-- Either side can disconnect a business's social account; the token row goes with it.
create policy "disconnect accounts" on public.social_accounts for delete using (public.can_see(client_id));

-- Activity is readable by admins in full; nothing else changes.
