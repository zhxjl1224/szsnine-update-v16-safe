alter table public.redeem_codes add column if not exists batch_id uuid, add column if not exists price_yuan numeric(12,2);
update public.redeem_codes set batch_id = md5(date_trunc('second', created_at)::text || credits::text)::uuid where batch_id is null;
create index if not exists redeem_codes_batch_idx on public.redeem_codes(batch_id);