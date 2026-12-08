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