ALTER TABLE public.platform_settings ALTER COLUMN billing_rate SET DEFAULT 200;
UPDATE public.platform_settings SET billing_rate = 200 WHERE id = true;