CREATE OR REPLACE FUNCTION public.admin_edit_code_batch(
  _batch uuid, _count integer, _price numeric, _credits numeric, _delete_ids uuid[] DEFAULT '{}'
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $function$
DECLARE
  total integer; used integer; remove_count integer; removed uuid[];
  generated text[] := '{}'; newcode text; i integer; batch_time timestamptz;
BEGIN
  IF _count IS NULL OR _count < 1 OR _count > 500 OR _price IS NULL OR _price <= 0
    OR _price > 100000 OR _price <> round(_price, 2) OR _credits IS NULL OR _credits <= 0 OR _credits > 100000
    THEN RAISE EXCEPTION '数量、售价或积分不正确'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(_batch::text, 0));
  PERFORM id FROM public.redeem_codes WHERE batch_id = _batch ORDER BY id FOR UPDATE;
  SELECT count(*), count(*) FILTER (WHERE used_by IS NOT NULL), min(created_at)
    INTO total, used, batch_time FROM public.redeem_codes WHERE batch_id = _batch;
  IF total = 0 THEN RAISE EXCEPTION '该批次不存在，请刷新'; END IF;
  IF _count < used THEN RAISE EXCEPTION '数量不能少于已兑换张数'; END IF;
  remove_count := greatest(total - _count, 0);
  SELECT coalesce(array_agg(id ORDER BY id), '{}'::uuid[]) INTO removed FROM (
    SELECT id FROM public.redeem_codes WHERE batch_id = _batch AND used_by IS NULL
      ORDER BY created_at DESC, id DESC LIMIT remove_count
  ) candidates;
  IF removed IS DISTINCT FROM (
    SELECT coalesce(array_agg(x ORDER BY x), '{}'::uuid[]) FROM unnest(_delete_ids) x
  ) THEN RAISE EXCEPTION '本批卡密状态已变化，请重新打开修改并确认待删除卡密'; END IF;
  DELETE FROM public.redeem_codes WHERE batch_id = _batch AND id = ANY(removed) AND used_by IS NULL;
  UPDATE public.redeem_codes SET price_yuan = _price,
    credits = CASE WHEN used_by IS NULL THEN _credits ELSE credits END WHERE batch_id = _batch;
  IF _count > total THEN
    FOR i IN 1..(_count - total) LOOP
      newcode := 'SZ-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 20));
      INSERT INTO public.redeem_codes(code, credits, price_yuan, batch_id, created_at)
        VALUES (newcode, _credits, _price, _batch, batch_time);
      generated := array_append(generated, newcode);
    END LOOP;
  END IF;
  RETURN jsonb_build_object('count', _count, 'removed', remove_count, 'added', cardinality(generated), 'codes', generated);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_edit_code_batch(uuid,integer,numeric,numeric,uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_edit_code_batch(uuid,integer,numeric,numeric,uuid[]) TO service_role;