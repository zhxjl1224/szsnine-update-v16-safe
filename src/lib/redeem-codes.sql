ALTER TABLE public.redeem_codes
  ADD COLUMN IF NOT EXISTS archived_at timestamptz,
  ADD COLUMN IF NOT EXISTS credited_at timestamptz,
  ADD COLUMN IF NOT EXISTS balance_before numeric,
  ADD COLUMN IF NOT EXISTS balance_after numeric;

DROP FUNCTION IF EXISTS public.redeem_code(text);
CREATE OR REPLACE FUNCTION public.redeem_code(_code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $function$
DECLARE
  c public.redeem_codes;
  uid uuid := auth.uid();
  oldbal numeric;
  newbal numeric;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION '请先登录'; END IF;
  SELECT * INTO c FROM public.redeem_codes WHERE code = upper(trim(_code)) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION '卡密不存在'; END IF;
  IF c.used_by IS NOT NULL THEN RAISE EXCEPTION '卡密已被使用'; END IF;
  IF c.credits IS NULL OR c.credits <= 0 THEN RAISE EXCEPTION '卡密积分异常，请联系站长'; END IF;
  SELECT credits INTO oldbal FROM public.profiles WHERE id = uid FOR UPDATE;
  IF NOT FOUND OR oldbal IS NULL THEN RAISE EXCEPTION '账户异常，积分未到账，卡密未使用'; END IF;
  PERFORM public.add_credits(uid, c.credits);
  SELECT credits INTO newbal FROM public.profiles WHERE id = uid;
  IF newbal IS NULL OR newbal <> oldbal + c.credits THEN
    RAISE EXCEPTION '积分到账失败，卡密未使用，请重试';
  END IF;
  UPDATE public.redeem_codes
    SET used_by = uid, used_at = now(), credited_at = now(),
        balance_before = oldbal, balance_after = newbal
    WHERE id = c.id;
  RETURN jsonb_build_object(
    'credits', c.credits,
    'balance_before', oldbal,
    'balance_after', newbal
  );
END;
$function$;
REVOKE ALL ON FUNCTION public.redeem_code(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.redeem_code(text) TO authenticated;
CREATE INDEX IF NOT EXISTS redeem_codes_archive_idx ON public.redeem_codes (archived_at, created_at DESC);