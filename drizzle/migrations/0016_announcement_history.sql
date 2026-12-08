CREATE TABLE public.announcement_history (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), content text NOT NULL, action text NOT NULL DEFAULT 'publish', created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT ON public.announcement_history TO authenticated;
GRANT ALL ON public.announcement_history TO service_role;
ALTER TABLE public.announcement_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read announcement history" ON public.announcement_history FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins add announcement history" ON public.announcement_history FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));