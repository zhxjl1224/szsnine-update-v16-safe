-- NEW database only, with pg_cron enabled. SQL-only job; no API keys.
select cron.schedule('szsnine-task-retention', '0 * * * *', $job$
  delete from public.generations
    where status in ('completed','failed','expired') and created_at < now() - interval '48 hours';
  delete from public.image_generations
    where status in ('completed','failed','expired') and created_at < now() - interval '48 hours';
$job$);