-- Deleting a person or offboarding a client must not be blocked by rows that point at them.
-- Who-did-what columns become empty instead; the rows themselves stay (or are removed by offboarding).

alter table public.clients add column if not exists archived_at timestamptz;

alter table public.messages       alter column author_id drop not null;
alter table public.questionnaires alter column author_id drop not null;
alter table public.idea_requests  alter column author_id drop not null;

do $$
declare r record;
begin
  for r in select * from (values
    ('invites','created_by'), ('invites','used_by'), ('posts','created_by'), ('messages','author_id'),
    ('activity_log','actor_id'), ('questionnaires','author_id'), ('questionnaires','answered_by'),
    ('idea_requests','author_id'), ('social_accounts','connected_by'), ('crawler_alerts','handled_by'),
    ('assets','uploaded_by')) as t(tbl, col)
  loop
    execute format('alter table public.%I drop constraint if exists %I', r.tbl, r.tbl || '_' || r.col || '_fkey');
    execute format('alter table public.%I add constraint %I foreign key (%I) references public.profiles(id) on delete set null',
                   r.tbl, r.tbl || '_' || r.col || '_fkey', r.col);
  end loop;
end $$;
