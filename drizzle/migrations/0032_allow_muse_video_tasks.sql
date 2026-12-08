ALTER TABLE public.generations DROP CONSTRAINT generations_api_source_check;
ALTER TABLE public.generations ADD CONSTRAINT generations_api_source_check CHECK (api_source IN ('A', 'B', 'C', 'D'));