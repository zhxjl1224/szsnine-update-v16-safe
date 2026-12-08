-- Szsnine NEW EMPTY database only. Do not run on an existing database.
-- Generated from all 31 journal migrations, in journal order.
BEGIN;
DO $$ BEGIN
 IF to_regclass('public.profiles') IS NOT NULL OR EXISTS (SELECT 1 FROM auth.users) THEN
  RAISE EXCEPTION 'Not an empty project: stop, do not reset existing users';
 END IF;
END $$;

-- 0000_szsnine_core.sql
create type public.app_role as enum ('admin','user');

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role app_role not null,
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role app_role)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.user_roles where user_id=_user_id and role=_role) $$;

create policy "own roles" on public.user_roles for select to authenticated using (user_id = auth.uid() or public.has_role(auth.uid(),'admin'));

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  credits numeric(12,2) not null default 0,
  created_at timestamptz not null default now()
);
grant select on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;
create policy "own profile" on public.profiles for select to authenticated using (id = auth.uid() or public.has_role(auth.uid(),'admin'));

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email);
  if not exists (select 1 from public.user_roles where role='admin') then
    insert into public.user_roles (user_id, role) values (new.id, 'admin');
  end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create table public.settings (
  id int primary key default 1 check (id = 1),
  markup numeric(6,2) not null default 1.0,
  recharge_url text not null default '',
  updated_at timestamptz not null default now()
);
insert into public.settings (id) values (1);
grant select on public.settings to anon, authenticated;
grant all on public.settings to service_role;
alter table public.settings enable row level security;
create policy "read settings" on public.settings for select to anon, authenticated using (true);
create policy "admin update settings" on public.settings for update to authenticated using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));
grant update on public.settings to authenticated;

create table public.redeem_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  credits numeric(12,2) not null,
  used_by uuid,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
grant select on public.redeem_codes to authenticated;
grant all on public.redeem_codes to service_role;
alter table public.redeem_codes enable row level security;
create policy "admin codes" on public.redeem_codes for select to authenticated using (public.has_role(auth.uid(),'admin'));

create or replace function public.redeem_code(_code text)
returns numeric language plpgsql security definer set search_path = public as $$
declare c public.redeem_codes; newbal numeric;
begin
  if auth.uid() is null then raise exception '请先登录'; end if;
  select * into c from public.redeem_codes where code = upper(trim(_code)) for update;
  if not found then raise exception '卡密不存在'; end if;
  if c.used_by is not null then raise exception '卡密已被使用'; end if;
  update public.redeem_codes set used_by = auth.uid(), used_at = now() where id = c.id;
  update public.profiles set credits = credits + c.credits where id = auth.uid() returning credits into newbal;
  return newbal;
end $$;
revoke execute on function public.redeem_code(text) from anon;
grant execute on function public.redeem_code(text) to authenticated;

create table public.generations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  qora_id text,
  route_id text not null,
  model_name text,
  prompt text not null default '',
  duration int,
  resolution text,
  ratio text,
  cost numeric(12,2) not null default 0,
  status text not null default 'submitting',
  progress int,
  error text,
  video_url text,
  refunded boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select on public.generations to authenticated;
grant all on public.generations to service_role;
alter table public.generations enable row level security;
create policy "own gens" on public.generations for select to authenticated using (user_id = auth.uid() or public.has_role(auth.uid(),'admin'));
create index on public.generations (user_id, created_at desc);

create or replace function public.charge_credits(_user uuid, _amount numeric)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set credits = credits - _amount where id = _user and credits >= _amount;
  return found;
end $$;
create or replace function public.add_credits(_user uuid, _amount numeric)
returns void language sql security definer set search_path = public as $$
  update public.profiles set credits = credits + _amount where id = _user;
$$;
revoke execute on function public.charge_credits(uuid, numeric) from public, anon, authenticated;
revoke execute on function public.add_credits(uuid, numeric) from public, anon, authenticated;
grant execute on function public.charge_credits(uuid, numeric) to service_role;
grant execute on function public.add_credits(uuid, numeric) to service_role;

-- 0001_username_registration.sql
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

-- 0002_video_api_sources.sql
ALTER TABLE public.generations ADD COLUMN api_source text NOT NULL DEFAULT 'A' CHECK (api_source IN ('A','B')), ADD COLUMN submission_payload jsonb;
CREATE OR REPLACE FUNCTION public.refund_generation(_id uuid, _error text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$ DECLARE g public.generations; BEGIN SELECT * INTO g FROM public.generations WHERE id = _id FOR UPDATE; IF NOT FOUND THEN RETURN false; END IF; IF NOT g.refunded THEN PERFORM public.add_credits(g.user_id, g.cost); END IF; UPDATE public.generations SET refunded = true, status = 'failed', error = _error, updated_at = now() WHERE id = _id; RETURN true; END $$;
REVOKE ALL ON FUNCTION public.refund_generation(uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refund_generation(uuid,text) TO service_role;

-- 0003_channel_c_source_and_private_references.sql
ALTER TABLE public.generations DROP CONSTRAINT generations_api_source_check;
ALTER TABLE public.generations ADD CONSTRAINT generations_api_source_check CHECK (api_source IN ('A', 'B', 'C'));
ALTER TABLE public.generations DROP CONSTRAINT generations_api_source_check;
ALTER TABLE public.generations ADD CONSTRAINT generations_api_source_check CHECK (api_source IN ('A', 'B', 'C', 'D'));
CREATE POLICY "Channel C owners read references" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'channel-c-references' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);

-- 0004_generation_reuse_snapshot.sql
ALTER TABLE public.generations ADD COLUMN reuse_snapshot jsonb;
CREATE POLICY "task_reference_owner_read" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'task-references' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "task_reference_owner_insert" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'task-references' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "task_reference_owner_delete" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'task-references' AND (storage.foldername(name))[1] = auth.uid()::text);

-- 0005_add_top_announcement.sql
ALTER TABLE public.settings ADD COLUMN announcement_text text NOT NULL DEFAULT '', ADD COLUMN announcement_enabled boolean NOT NULL DEFAULT false;

-- 0006_lock_completed_admin_bootstrap.sql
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

-- 0007_model_reviews.sql
CREATE TABLE public.model_reviews (
  source text NOT NULL,
  model_id text NOT NULL,
  name text NOT NULL DEFAULT '',
  billing text NOT NULL DEFAULT 'generation',
  resolutions jsonb NOT NULL DEFAULT '[]'::jsonb,
  upstream_prices jsonb NOT NULL DEFAULT '{}'::jsonb,
  approved_fingerprint text,
  latest_fingerprint text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'new',
  site_prices jsonb,
  change_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (source, model_id)
);
GRANT SELECT ON public.model_reviews TO authenticated;
GRANT ALL ON public.model_reviews TO service_role;
ALTER TABLE public.model_reviews ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin read model reviews" ON public.model_reviews FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::app_role));

-- 0008_model_reviews_priced_at.sql
ALTER TABLE public.model_reviews ADD COLUMN IF NOT EXISTS priced_at timestamptz;

-- 0009_migration.sql
CREATE TABLE public.image_generations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  model_id text NOT NULL,
  model_name text,
  prompt text NOT NULL DEFAULT '',
  ratio text,
  resolution text,
  n integer NOT NULL DEFAULT 1,
  cost numeric NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'processing',
  error text,
  images jsonb NOT NULL DEFAULT '[]'::jsonb,
  refunded numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.image_generations TO authenticated;
GRANT ALL ON public.image_generations TO service_role;
ALTER TABLE public.image_generations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own image gens" ON public.image_generations FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::app_role));
CREATE INDEX image_generations_user_created ON public.image_generations (user_id, created_at DESC);

-- 0010_admin_model_change_history.sql
CREATE TABLE public.model_change_history (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 source text NOT NULL,
 model_id text NOT NULL,
 name text NOT NULL,
 kind text NOT NULL CHECK (kind IN ('new', 'repriced', 'baseline')),
 occurred_at timestamptz NOT NULL DEFAULT now(),
 old_prices jsonb,
 new_prices jsonb NOT NULL,
 old_billing text,
 new_billing text NOT NULL
);
GRANT SELECT ON public.model_change_history TO authenticated;
GRANT ALL ON public.model_change_history TO service_role;
ALTER TABLE public.model_change_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Only admins read model history" ON public.model_change_history FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE INDEX model_change_history_time ON public.model_change_history (occurred_at DESC, id);
INSERT INTO public.model_change_history (source, model_id, name, kind, occurred_at, old_prices, new_prices, old_billing, new_billing)
SELECT source, model_id, name, CASE WHEN status = 'new' THEN 'new' ELSE 'baseline' END, CASE WHEN status = 'new' THEN created_at ELSE now() END, NULL, upstream_prices, NULL, billing FROM public.model_reviews;
CREATE FUNCTION public.record_model_change_history() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF TG_OP = 'INSERT' THEN
  INSERT INTO public.model_change_history (source, model_id, name, kind, new_prices, new_billing)
  VALUES (NEW.source, NEW.model_id, NEW.name, 'new', NEW.upstream_prices, NEW.billing);
 ELSIF NEW.upstream_prices IS DISTINCT FROM OLD.upstream_prices OR NEW.billing IS DISTINCT FROM OLD.billing THEN
  INSERT INTO public.model_change_history (source, model_id, name, kind, old_prices, new_prices, old_billing, new_billing)
  VALUES (NEW.source, NEW.model_id, NEW.name, 'repriced', OLD.upstream_prices, NEW.upstream_prices, OLD.billing, NEW.billing);
 END IF;
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.record_model_change_history() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER model_review_history AFTER INSERT OR UPDATE ON public.model_reviews FOR EACH ROW EXECUTE FUNCTION public.record_model_change_history();

-- 0011_ai_label_preference.sql
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS ai_label boolean NOT NULL DEFAULT true, ADD COLUMN IF NOT EXISTS ai_label_confirmed_at timestamptz;
CREATE OR REPLACE FUNCTION public.set_ai_label(_enabled boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  UPDATE public.profiles SET ai_label = _enabled, ai_label_confirmed_at = now() WHERE id = auth.uid();
END $$;
REVOKE ALL ON FUNCTION public.set_ai_label(boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_ai_label(boolean) TO authenticated;

-- 0012_expired_media_lookup.sql
create or replace function public.expired_media_objects(_hours int default 48, _limit int default 500)
returns table(bucket_id text, name text)
language sql stable security definer set search_path = public, storage
as $$
  select o.bucket_id, o.name from storage.objects o
  where o.bucket_id in ('task-references','channel-c-references','image-results')
    and o.created_at < now() - make_interval(hours => _hours)
  order by o.created_at limit _limit
$$;
revoke all on function public.expired_media_objects(int,int) from public, anon, authenticated;
grant execute on function public.expired_media_objects(int,int) to service_role;

-- 0013_video_cache_purge.sql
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

-- 0014_api_keys.sql
create table public.api_keys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  name text not null default '',
  prefix text not null,
  key_hash text not null unique,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
grant select, insert, update on public.api_keys to authenticated;
grant all on public.api_keys to service_role;
alter table public.api_keys enable row level security;
create policy "own keys read" on public.api_keys for select to authenticated using (user_id = auth.uid());
create policy "own keys insert" on public.api_keys for insert to authenticated with check (user_id = auth.uid());
create policy "own keys revoke" on public.api_keys for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create index api_keys_user_idx on public.api_keys(user_id);
alter table public.generations add column if not exists via_api boolean not null default false;
alter table public.image_generations add column if not exists via_api boolean not null default false;

-- 0015_api_keys_reveal.sql
ALTER TABLE public.api_keys ADD COLUMN IF NOT EXISTS key_plain text;

-- 0016_announcement_history.sql
CREATE TABLE public.announcement_history (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), content text NOT NULL, action text NOT NULL DEFAULT 'publish', created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT ON public.announcement_history TO authenticated;
GRANT ALL ON public.announcement_history TO service_role;
ALTER TABLE public.announcement_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read announcement history" ON public.announcement_history FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins add announcement history" ON public.announcement_history FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- 0017_user_bans.sql
CREATE TABLE public.user_ips (user_id uuid NOT NULL, ip text NOT NULL, last_seen timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (user_id, ip));
GRANT ALL ON public.user_ips TO service_role;
ALTER TABLE public.user_ips ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.banned_ips (ip text PRIMARY KEY, user_id uuid, username text, created_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.banned_ips TO service_role;
ALTER TABLE public.banned_ips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ADD COLUMN banned_at timestamptz;

-- 0018_admin_alerts_channel_settings.sql
CREATE TABLE public.admin_alerts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), channel text NOT NULL, kind text NOT NULL, message text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), resolved_at timestamptz);
GRANT SELECT ON public.admin_alerts TO authenticated;
GRANT ALL ON public.admin_alerts TO service_role;
ALTER TABLE public.admin_alerts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read alerts" ON public.admin_alerts FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE TABLE public.channel_settings (channel text PRIMARY KEY, url text NOT NULL DEFAULT '', low_balance numeric NOT NULL DEFAULT 100, updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT, UPDATE ON public.channel_settings TO authenticated;
GRANT ALL ON public.channel_settings TO service_role;
ALTER TABLE public.channel_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read channel settings" ON public.channel_settings FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins add channel settings" ON public.channel_settings FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins edit channel settings" ON public.channel_settings FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- 0019_admin_alerts_handled.sql
ALTER TABLE public.admin_alerts ADD COLUMN handled_at timestamptz;

-- 0020_redeem_code_batches.sql
alter table public.redeem_codes add column if not exists batch_id uuid, add column if not exists price_yuan numeric(12,2);
update public.redeem_codes set batch_id = md5(date_trunc('second', created_at)::text || credits::text)::uuid where batch_id is null;
create index if not exists redeem_codes_batch_idx on public.redeem_codes(batch_id);

-- 0021_wait_game_scores.sql
CREATE TABLE public.game_scores (
  user_id uuid PRIMARY KEY,
  best integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.game_scores TO service_role;
ALTER TABLE public.game_scores ENABLE ROW LEVEL SECURITY;
CREATE INDEX game_scores_best_idx ON public.game_scores (best DESC);

CREATE OR REPLACE FUNCTION public.submit_game_score(_score integer)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); b integer;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not signed in'; END IF;
  IF _score < 0 OR _score > 100000 THEN RAISE EXCEPTION 'invalid score'; END IF;
  INSERT INTO game_scores(user_id, best) VALUES (uid, _score)
  ON CONFLICT (user_id) DO UPDATE SET best = GREATEST(game_scores.best, EXCLUDED.best),
    updated_at = CASE WHEN EXCLUDED.best > game_scores.best THEN now() ELSE game_scores.updated_at END
  RETURNING best INTO b;
  RETURN b;
END $$;

CREATE OR REPLACE FUNCTION public.game_leaderboard()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'top', COALESCE((SELECT jsonb_agg(t) FROM (
      SELECT COALESCE(p.username, '玩家') AS name, g.best
      FROM game_scores g LEFT JOIN profiles p ON p.id = g.user_id
      WHERE g.best > 0 ORDER BY g.best DESC, g.updated_at ASC LIMIT 10) t), '[]'::jsonb),
    'mine', (SELECT best FROM game_scores WHERE user_id = auth.uid()),
    'rank', (SELECT 1 + count(*) FROM game_scores o, game_scores m
             WHERE m.user_id = auth.uid() AND (o.best > m.best OR (o.best = m.best AND o.updated_at < m.updated_at))),
    'total', (SELECT count(*) FROM game_scores WHERE best > 0)
  )
$$;
REVOKE ALL ON FUNCTION public.submit_game_score(integer) FROM public, anon;
REVOKE ALL ON FUNCTION public.game_leaderboard() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.submit_game_score(integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.game_leaderboard() TO authenticated;

-- 0022_profile_vip.sql
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS vip boolean NOT NULL DEFAULT false;

-- 0023_game_exclude_admin.sql
CREATE OR REPLACE FUNCTION public.submit_game_score(_score integer)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); b integer;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not signed in'; END IF;
  IF _score < 0 OR _score > 100000 THEN RAISE EXCEPTION 'invalid score'; END IF;
  IF public.has_role(uid, 'admin') THEN RETURN 0; END IF;
  INSERT INTO game_scores(user_id, best) VALUES (uid, _score)
  ON CONFLICT (user_id) DO UPDATE SET best = GREATEST(game_scores.best, EXCLUDED.best),
    updated_at = CASE WHEN EXCLUDED.best > game_scores.best THEN now() ELSE game_scores.updated_at END
  RETURNING best INTO b;
  RETURN b;
END $$;

CREATE OR REPLACE FUNCTION public.game_leaderboard()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH s AS (
    SELECT g.* FROM game_scores g
    WHERE g.best > 0 AND NOT EXISTS (SELECT 1 FROM user_roles r WHERE r.user_id = g.user_id AND r.role = 'admin')
  )
  SELECT jsonb_build_object(
    'top', COALESCE((SELECT jsonb_agg(t) FROM (
      SELECT COALESCE(p.username, '玩家') AS name, s.best
      FROM s LEFT JOIN profiles p ON p.id = s.user_id
      ORDER BY s.best DESC, s.updated_at ASC LIMIT 10) t), '[]'::jsonb),
    'mine', (SELECT best FROM s WHERE user_id = auth.uid()),
    'rank', (SELECT 1 + count(*) FROM s o, s m
             WHERE m.user_id = auth.uid() AND (o.best > m.best OR (o.best = m.best AND o.updated_at < m.updated_at)))
  )
$$;

-- 0024_admin_login_guard.sql
CREATE TABLE public.admin_guard (
  user_id uuid PRIMARY KEY,
  question text NOT NULL,
  answer_hash text NOT NULL,
  trusted_ip text,
  failed_count integer NOT NULL DEFAULT 0,
  locked_until timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.admin_guard TO service_role;
ALTER TABLE public.admin_guard ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.admin_guard_passes (
  session_id text PRIMARY KEY,
  user_id uuid NOT NULL,
  ip text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.admin_guard_passes TO service_role;
ALTER TABLE public.admin_guard_passes ENABLE ROW LEVEL SECURITY;

-- 0025_redeem_code_archive_receipts.sql
ALTER TABLE public.redeem_codes
  ADD COLUMN IF NOT EXISTS archived_at timestamptz,
  ADD COLUMN IF NOT EXISTS credited_at timestamptz,
  ADD COLUMN IF NOT EXISTS balance_before numeric,
  ADD COLUMN IF NOT EXISTS balance_after numeric;

CREATE OR REPLACE FUNCTION public.redeem_code(_code text)
RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $function$
DECLARE
  c public.redeem_codes;
  uid uuid := auth.uid();
  oldbal numeric;
  newbal numeric;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION '请先登录'; END IF;
  SELECT * INTO c FROM public.redeem_codes WHERE code = upper(trim(_code)) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION '卡密不存在'; END IF;
  IF c.used_by IS NOT NULL THEN RAISE EXCEPTION '卡密已被使用'; END IF;
  IF c.credits IS NULL OR c.credits <= 0 THEN RAISE EXCEPTION '卡密积分异常，请联系站长'; END IF;
  SELECT credits INTO oldbal FROM public.profiles WHERE id = uid FOR UPDATE;
  IF NOT FOUND OR oldbal IS NULL THEN RAISE EXCEPTION '账户异常，积分未到账，卡密未使用'; END IF;
  PERFORM public.add_credits(uid, c.credits);
  SELECT credits INTO newbal FROM public.profiles WHERE id = uid;
  IF newbal IS NULL OR newbal <> oldbal + c.credits THEN
    RAISE EXCEPTION '积分到账失败，卡密未使用，请重试';
  END IF;
  UPDATE public.redeem_codes
    SET used_by = uid, used_at = now(), credited_at = now(),
        balance_before = oldbal, balance_after = newbal
    WHERE id = c.id;
  RETURN newbal;
END;
$function$;
REVOKE ALL ON FUNCTION public.redeem_code(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.redeem_code(text) TO authenticated;
CREATE INDEX IF NOT EXISTS redeem_codes_archive_idx ON public.redeem_codes (archived_at, created_at DESC);

-- 0026_atomic_card_batch_edit.sql
CREATE OR REPLACE FUNCTION public.admin_edit_code_batch(
  _batch uuid, _count integer, _price numeric, _credits numeric, _delete_ids uuid[] DEFAULT '{}'
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $function$
DECLARE
  total integer; used integer; remove_count integer; removed uuid[];
  generated text[] := '{}'; newcode text; i integer; batch_time timestamptz;
BEGIN
  IF _count IS NULL OR _count < 1 OR _count > 500 OR _price IS NULL OR _price <= 0
    OR _price > 100000 OR _price <> round(_price, 2) OR _credits IS NULL OR _credits <= 0 OR _credits > 100000
    THEN RAISE EXCEPTION '数量、售价或积分不正确'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(_batch::text, 0));
  PERFORM id FROM public.redeem_codes WHERE batch_id = _batch ORDER BY id FOR UPDATE;
  SELECT count(*), count(*) FILTER (WHERE used_by IS NOT NULL), min(created_at)
    INTO total, used, batch_time FROM public.redeem_codes WHERE batch_id = _batch;
  IF total = 0 THEN RAISE EXCEPTION '该批次不存在，请刷新'; END IF;
  IF _count < used THEN RAISE EXCEPTION '数量不能少于已兑换张数'; END IF;
  remove_count := greatest(total - _count, 0);
  SELECT coalesce(array_agg(id ORDER BY id), '{}'::uuid[]) INTO removed FROM (
    SELECT id FROM public.redeem_codes WHERE batch_id = _batch AND used_by IS NULL
      ORDER BY created_at DESC, id DESC LIMIT remove_count
  ) candidates;
  IF removed IS DISTINCT FROM (
    SELECT coalesce(array_agg(x ORDER BY x), '{}'::uuid[]) FROM unnest(_delete_ids) x
  ) THEN RAISE EXCEPTION '本批卡密状态已变化，请重新打开修改并确认待删除卡密'; END IF;
  DELETE FROM public.redeem_codes WHERE batch_id = _batch AND id = ANY(removed) AND used_by IS NULL;
  UPDATE public.redeem_codes SET price_yuan = _price,
    credits = CASE WHEN used_by IS NULL THEN _credits ELSE credits END WHERE batch_id = _batch;
  IF _count > total THEN
    FOR i IN 1..(_count - total) LOOP
      newcode := 'SZ-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 20));
      INSERT INTO public.redeem_codes(code, credits, price_yuan, batch_id, created_at)
        VALUES (newcode, _credits, _price, _batch, batch_time);
      generated := array_append(generated, newcode);
    END LOOP;
  END IF;
  RETURN jsonb_build_object('count', _count, 'removed', remove_count, 'added', cardinality(generated), 'codes', generated);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_edit_code_batch(uuid,integer,numeric,numeric,uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_edit_code_batch(uuid,integer,numeric,numeric,uuid[]) TO service_role;

-- 0027_redeem_code_returns_receipt.sql
DROP FUNCTION IF EXISTS public.redeem_code(text);
CREATE OR REPLACE FUNCTION public.redeem_code(_code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $function$
DECLARE
  c public.redeem_codes;
  uid uuid := auth.uid();
  oldbal numeric;
  newbal numeric;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION '请先登录'; END IF;
  SELECT * INTO c FROM public.redeem_codes WHERE code = upper(trim(_code)) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION '卡密不存在'; END IF;
  IF c.used_by IS NOT NULL THEN RAISE EXCEPTION '卡密已被使用'; END IF;
  IF c.credits IS NULL OR c.credits <= 0 THEN RAISE EXCEPTION '卡密积分异常，请联系站长'; END IF;
  SELECT credits INTO oldbal FROM public.profiles WHERE id = uid FOR UPDATE;
  IF NOT FOUND OR oldbal IS NULL THEN RAISE EXCEPTION '账户异常，积分未到账，卡密未使用'; END IF;
  PERFORM public.add_credits(uid, c.credits);
  SELECT credits INTO newbal FROM public.profiles WHERE id = uid;
  IF newbal IS NULL OR newbal <> oldbal + c.credits THEN
    RAISE EXCEPTION '积分到账失败，卡密未使用，请重试';
  END IF;
  UPDATE public.redeem_codes
    SET used_by = uid, used_at = now(), credited_at = now(),
        balance_before = oldbal, balance_after = newbal
    WHERE id = c.id;
  RETURN jsonb_build_object(
    'credits', c.credits,
    'balance_before', oldbal,
    'balance_after', newbal
  );
END;
$function$;
REVOKE ALL ON FUNCTION public.redeem_code(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.redeem_code(text) TO authenticated;

-- 0028_redeem_codes_user_receipts_read.sql
CREATE POLICY "users read own redeemed codes"
ON public.redeem_codes FOR SELECT TO authenticated
USING (used_by = auth.uid());

-- 0029_video_cache_full_task_retention.sql
create or replace function public.expired_media_objects(_hours int default 48, _limit int default 500)
returns table(bucket_id text, name text)
language sql stable security definer set search_path = public, storage
as $$
  select o.bucket_id, o.name from storage.objects o
  where o.bucket_id in ('task-references','channel-c-references','image-results','video-cache')
    and o.created_at < now() - make_interval(hours => _hours)
  order by o.created_at limit _limit
$$;
revoke all on function public.expired_media_objects(int,int) from public, anon, authenticated;
grant execute on function public.expired_media_objects(int,int) to service_role;

-- 0030_settings_read_single_row.sql
DROP POLICY IF EXISTS "read settings" ON public.settings;
CREATE POLICY "read site settings row" ON public.settings FOR SELECT TO anon, authenticated USING (id = 1);

COMMIT;
