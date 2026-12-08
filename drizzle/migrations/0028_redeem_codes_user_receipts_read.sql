CREATE POLICY "users read own redeemed codes"
ON public.redeem_codes FOR SELECT TO authenticated
USING (used_by = auth.uid());