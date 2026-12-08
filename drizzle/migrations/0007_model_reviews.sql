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