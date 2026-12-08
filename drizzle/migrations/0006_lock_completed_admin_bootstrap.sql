CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  handle text;
  normalized text;
  encoded text := '';
  expected_email text;
  i integer;
begin
  handle := nullif(btrim(new.raw_user_meta_data ->> 'username'), '');
  if handle is not null then
    if char_length(handle) < 2 or char_length(handle) > 32 or handle !~ '^[A-Za-z0-9_㐀-鿿]+$' then
      raise exception '用户名仅支持 2 至 32 位中文、字母、数字和下划线';
    end if;
    normalized := translate(handle, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz');
    for i in 1..char_length(normalized) loop
      encoded := encoded || lpad(to_hex(ascii(substr(normalized, i, 1))), 4, '0');
    end loop;
    expected_email := 'user@u' || substr(encoded, 1, 60)
      || case when length(encoded) > 60 then '.' || substr(encoded, 61, 60) else '' end
      || case when length(encoded) > 120 then '.' || substr(encoded, 121) else '' end
      || '.accounts.szsnine.invalid';
    if new.email is distinct from expected_email then
      raise exception '用户名与账号不匹配';
    end if;
  elsif new.email like '%.accounts.szsnine.invalid' then
    raise exception '请填写用户名';
  end if;
  insert into public.profiles (id, email, username) values (new.id, new.email, handle);
  return new;
end $function$;
COMMENT ON FUNCTION public.handle_new_user() IS 'Completed owner bootstrap: future registrations create profiles only and never grant administrator roles.';
REVOKE INSERT, UPDATE, DELETE ON public.user_roles FROM anon, authenticated;
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
REVOKE EXECUTE ON FUNCTION public.add_credits(uuid,numeric), public.charge_credits(uuid,numeric), public.refund_generation(uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.add_credits(uuid,numeric), public.charge_credits(uuid,numeric), public.refund_generation(uuid,text) TO service_role;