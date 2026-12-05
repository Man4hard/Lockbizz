REVOKE ALL ON TABLE public.phone_topups FROM anon, authenticated;
GRANT ALL ON TABLE public.phone_topups TO service_role;