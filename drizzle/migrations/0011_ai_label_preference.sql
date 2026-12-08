ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS ai_label boolean NOT NULL DEFAULT true, ADD COLUMN IF NOT EXISTS ai_label_confirmed_at timestamptz;
CREATE OR REPLACE FUNCTION public.set_ai_label(_enabled boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  UPDATE public.profiles SET ai_label = _enabled, ai_label_confirmed_at = now() WHERE id = auth.uid();
END $$;
REVOKE ALL ON FUNCTION public.set_ai_label(boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_ai_label(boolean) TO authenticated;