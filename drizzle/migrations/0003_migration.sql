DROP POLICY IF EXISTS "Anyone can read platform domains" ON public.platform_domains;
REVOKE SELECT ON public.platform_domains FROM anon;
CREATE POLICY "Signed-in users read active platform domain" ON public.platform_domains
  FOR SELECT TO authenticated USING (is_active = true);
CREATE POLICY "Admins read all platform domains" ON public.platform_domains
  FOR SELECT TO authenticated USING (EXISTS (
    SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role = 'admin'));