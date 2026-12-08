CREATE TABLE public.user_ips (user_id uuid NOT NULL, ip text NOT NULL, last_seen timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (user_id, ip));
GRANT ALL ON public.user_ips TO service_role;
ALTER TABLE public.user_ips ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.banned_ips (ip text PRIMARY KEY, user_id uuid, username text, created_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.banned_ips TO service_role;
ALTER TABLE public.banned_ips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ADD COLUMN banned_at timestamptz;