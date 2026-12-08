ALTER TABLE public.generations DROP CONSTRAINT generations_api_source_check;
ALTER TABLE public.generations ADD CONSTRAINT generations_api_source_check CHECK (api_source IN ('A', 'B', 'C'));
CREATE POLICY "Channel C owners read references" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'channel-c-references' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);