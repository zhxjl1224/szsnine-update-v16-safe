-- Run ONLY in your own database SQL editor after registering YOUR account.
-- Replace the UUID with your chosen profile id, never select "first user".
begin;
do $$
declare target uuid := '00000000-0000-0000-0000-000000000000';
begin
  if target = '00000000-0000-0000-0000-000000000000' then
    raise exception '请先填写你指定站长账号的UUID';
  end if;
  if not exists (select 1 from public.profiles where id=target) then
    raise exception '指定账号不存在，请先注册并核对账号ID';
  end if;
  if exists (select 1 from public.user_roles where role='admin' and user_id<>target) then
    raise exception '已有其他站长，停止操作，请核对数据库和账号';
  end if;
  insert into public.user_roles(user_id,role) values(target,'admin')
  on conflict(user_id,role) do nothing;
end $$;
commit;