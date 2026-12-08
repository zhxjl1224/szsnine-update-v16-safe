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