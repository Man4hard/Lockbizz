DROP POLICY IF EXISTS "signed-in read" ON public.platform_settings;
REVOKE SELECT ON public.platform_settings FROM authenticated, anon;