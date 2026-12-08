DROP POLICY IF EXISTS "read settings" ON public.settings;
CREATE POLICY "read site settings row" ON public.settings FOR SELECT TO anon, authenticated USING (id = 1);