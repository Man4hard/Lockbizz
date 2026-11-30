ALTER TABLE public.tenants
  ADD COLUMN slug text UNIQUE,
  ADD COLUMN logo_url text,
  ADD COLUMN brand_color text,
  ADD COLUMN easypaisa_title text,
  ADD COLUMN easypaisa_number text,
  ADD COLUMN jazzcash_title text,
  ADD COLUMN jazzcash_number text,
  ADD COLUMN raast_title text,
  ADD COLUMN raast_number text;

ALTER TABLE public.profiles ADD COLUMN must_change_password boolean NOT NULL DEFAULT false;

CREATE TABLE public.platform_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  apk_url text,
  apk_checksum text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.platform_settings TO authenticated;
GRANT ALL ON public.platform_settings TO service_role;
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "signed-in read" ON public.platform_settings FOR SELECT TO authenticated USING (true);
INSERT INTO public.platform_settings (id) VALUES (true);

CREATE OR REPLACE FUNCTION public.tenant_brand(p_slug text)
RETURNS TABLE (name text, logo_url text, brand_color text, slug text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  select name, logo_url, brand_color, slug from public.tenants where slug = lower(p_slug) and status = 'active'
$$;
GRANT EXECUTE ON FUNCTION public.tenant_brand(text) TO anon, authenticated;