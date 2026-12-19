-- Crawler flags hold comments and usernames of members of the public. Keep them 30 days, then delete.
create extension if not exists pg_cron;
select cron.schedule('fbn-purge-crawler-flags', '15 9 * * *', $$
  delete from public.crawler_alerts where created_at < now() - interval '30 days';
$$);
