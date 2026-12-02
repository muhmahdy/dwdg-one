-- Patch 2026-12-02 for the hub: notifications (public.updates) older than 7 days are deleted for good, daily at 02:00 WIB
-- (19:00 UTC). Read and unread alike. The Activity log (public.changes) is not touched. Safe to run more than once:
-- scheduling under the same job name replaces the job.
-- Stop it with: select cron.unschedule('hapus-notifikasi-lama');
create extension if not exists pg_cron;

select cron.schedule(
  'hapus-notifikasi-lama',
  '0 19 * * *',
  $$
    delete from public.updates
    where doc->>'at' < to_char((now() at time zone 'Asia/Jakarta') - interval '7 days', 'YYYY-MM-DD"T"HH24:MI');
  $$
);
