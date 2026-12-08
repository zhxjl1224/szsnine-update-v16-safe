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