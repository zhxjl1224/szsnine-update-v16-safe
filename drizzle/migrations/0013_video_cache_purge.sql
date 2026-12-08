create or replace function public.expired_media_objects(_hours int default 48, _limit int default 500)
returns table(bucket_id text, name text)
language sql stable security definer set search_path = public, storage
as $$
  select o.bucket_id, o.name from storage.objects o
  where (o.bucket_id in ('task-references','channel-c-references','image-results') and o.created_at < now() - make_interval(hours => _hours))
     or (o.bucket_id = 'video-cache' and o.created_at < now() - interval '12 hours')
  order by o.created_at limit _limit
$$;
revoke all on function public.expired_media_objects(int,int) from public, anon, authenticated;
grant execute on function public.expired_media_objects(int,int) to service_role;