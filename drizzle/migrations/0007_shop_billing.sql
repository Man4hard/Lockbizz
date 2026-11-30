ALTER TABLE public.platform_settings ADD COLUMN IF NOT EXISTS billing_rate numeric NOT NULL DEFAULT 300;
ALTER TABLE public.platform_settings ADD COLUMN IF NOT EXISTS billing_payment_info text;

CREATE TABLE public.shop_bills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  month date NOT NULL,
  phones integer NOT NULL DEFAULT 0,
  rate numeric NOT NULL DEFAULT 0,
  amount numeric NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'pending',
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, month)
);
GRANT ALL ON public.shop_bills TO service_role;
ALTER TABLE public.shop_bills ENABLE ROW LEVEL SECURITY;