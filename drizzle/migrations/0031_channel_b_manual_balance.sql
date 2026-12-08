-- Channel B only. Available upstream credits, not site selling credits.
CREATE TABLE public.channel_b_balances (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  balance numeric,
  revision bigint NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.channel_b_balances TO authenticated;
GRANT ALL ON public.channel_b_balances TO service_role;
ALTER TABLE public.channel_b_balances ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read B manual balance" ON public.channel_b_balances
FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));
INSERT INTO public.channel_b_balances(id) VALUES (1);

CREATE TABLE public.channel_b_balance_entries (
  generation_id uuid PRIMARY KEY,
  amount numeric NOT NULL CHECK (amount >= 0 AND amount <> 'NaN'::numeric),
  counted boolean NOT NULL,
  restored boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.channel_b_balance_entries TO authenticated;
GRANT ALL ON public.channel_b_balance_entries TO service_role;
ALTER TABLE public.channel_b_balance_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read B balance entries" ON public.channel_b_balance_entries
FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));
-- Deliberately no generation FK: task cleanup must not erase settlement receipts.
ALTER TABLE public.generations ADD COLUMN channel_b_upstream_cost numeric;

CREATE FUNCTION public.set_channel_b_balance(_balance numeric, _revision bigint)
RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF _balance IS NULL OR _balance < 0 OR _balance = 'NaN'::numeric OR _balance = 'Infinity'::numeric
    OR _balance <> round(_balance, 6) THEN RAISE EXCEPTION '请输入非负上游积分，最多6位小数'; END IF;
  UPDATE public.channel_b_balances SET balance = _balance, revision = revision + 1, updated_at = now()
    WHERE id = 1 AND revision = _revision;
  IF NOT FOUND THEN RAISE EXCEPTION '余额已变化，请刷新后重新核对上游可用余额'; END IF;
  RETURN _balance;
END;
$$;
REVOKE ALL ON FUNCTION public.set_channel_b_balance(numeric, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_channel_b_balance(numeric, bigint) TO service_role;

CREATE FUNCTION public.track_channel_b_balance() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE available numeric; entry public.channel_b_balance_entries;
BEGIN
  IF NEW.api_source <> 'B' THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.channel_b_upstream_cost IS NULL THEN RETURN NEW; END IF;
    IF NEW.channel_b_upstream_cost < 0 OR NEW.channel_b_upstream_cost IN ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric)
      THEN RAISE EXCEPTION '渠道B上游报价无效'; END IF;
    SELECT balance INTO available FROM public.channel_b_balances WHERE id = 1 FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION '渠道B余额记录缺失'; END IF;
    INSERT INTO public.channel_b_balance_entries(generation_id, amount, counted)
      VALUES (NEW.id, NEW.channel_b_upstream_cost, available IS NOT NULL);
    IF available IS NOT NULL THEN
      UPDATE public.channel_b_balances SET balance = balance - NEW.channel_b_upstream_cost,
        revision = revision + 1, updated_at = now() WHERE id = 1;
    END IF;
  ELSIF NEW.refunded AND NOT OLD.refunded THEN
    SELECT * INTO entry FROM public.channel_b_balance_entries WHERE generation_id = NEW.id FOR UPDATE;
    IF FOUND AND entry.counted AND NOT entry.restored THEN
      UPDATE public.channel_b_balances SET balance = balance + entry.amount,
        revision = revision + 1, updated_at = now() WHERE id = 1;
      UPDATE public.channel_b_balance_entries SET restored = true WHERE generation_id = NEW.id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.track_channel_b_balance() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.track_channel_b_balance() TO service_role;
CREATE TRIGGER channel_b_balance_insert AFTER INSERT ON public.generations
FOR EACH ROW EXECUTE FUNCTION public.track_channel_b_balance();
CREATE TRIGGER channel_b_balance_refund AFTER UPDATE OF refunded ON public.generations
FOR EACH ROW EXECUTE FUNCTION public.track_channel_b_balance();