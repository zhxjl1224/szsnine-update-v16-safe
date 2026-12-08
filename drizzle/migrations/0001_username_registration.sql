ALTER TABLE public.profiles ADD COLUMN username text;
CREATE UNIQUE INDEX profiles_username_normalized_unique ON public.profiles (lower(username)) WHERE username IS NOT NULL;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_username_valid CHECK (username IS NULL OR (char_length(username) BETWEEN 2 AND 32 AND username ~ '^[A-Za-z0-9_㐀-鿿]+$'));
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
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
  if not exists (select 1 from public.user_roles where role='admin') then
    insert into public.user_roles (user_id, role) values (new.id, 'admin');
  end if;
  return new;
end $function$;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;