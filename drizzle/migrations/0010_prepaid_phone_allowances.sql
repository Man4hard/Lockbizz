ALTER TABLE public.tenants ADD COLUMN prepaid_remaining integer CHECK (prepaid_remaining >= 0), ADD COLUMN prepaid_used integer NOT NULL DEFAULT 0 CHECK (prepaid_used >= 0);
ALTER TABLE public.tenants ALTER COLUMN prepaid_remaining SET DEFAULT 0;
COMMENT ON COLUMN public.tenants.device_quota IS 'DEPRECATED for prepaid shops: retained only during explicit legacy allowance conversion; replaced by prepaid_remaining.';
COMMENT ON TABLE public.shop_bills IS 'DEPRECATED: historical monthly bills; new payments recorded in phone_topups.';
ALTER TABLE public.devices ADD COLUMN is_test boolean NOT NULL DEFAULT false;
UPDATE public.devices d SET is_test=true FROM public.tenants t WHERE t.test_device_id=d.id;
CREATE TABLE public.phone_topups (
 id uuid PRIMARY KEY,
 tenant_id uuid NOT NULL DEFAULT public.current_tenant_id() REFERENCES public.tenants(id),
 phones integer NOT NULL CHECK (phones > 0 AND phones <= 100000),
 rate numeric NOT NULL CHECK (rate >= 0),
 amount numeric NOT NULL CHECK (amount >= 0),
 payment_reference text,
 recorded_by uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.phone_topups TO service_role;
ALTER TABLE public.phone_topups ENABLE ROW LEVEL SECURITY;
CREATE INDEX phone_topups_tenant_created_idx ON public.phone_topups(tenant_id, created_at DESC);
CREATE OR REPLACE FUNCTION public.guard_prepaid_shop_fields() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF (NEW.prepaid_remaining IS DISTINCT FROM OLD.prepaid_remaining OR NEW.prepaid_used IS DISTINCT FROM OLD.prepaid_used OR NEW.device_quota IS DISTINCT FROM OLD.device_quota OR NEW.status IS DISTINCT FROM OLD.status OR NEW.license_expiry IS DISTINCT FROM OLD.license_expiry) AND coalesce(auth.role(),'') <> 'service_role' AND current_user NOT IN ('postgres','service_role','supabase_admin') THEN
 RAISE EXCEPTION 'Only Super Admin can change phone allowance or license';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER tenants_guard_prepaid BEFORE UPDATE ON public.tenants FOR EACH ROW EXECUTE FUNCTION public.guard_prepaid_shop_fields();
CREATE OR REPLACE FUNCTION public.consume_phone_slot() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE shop public.tenants; used_count integer;
BEGIN
 IF TG_OP='UPDATE' THEN
  IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id OR NEW.is_test IS DISTINCT FROM OLD.is_test THEN RAISE EXCEPTION 'Phone shop and test classification cannot change'; END IF;
  IF OLD.is_test AND NEW.customer_id IS NOT NULL THEN RAISE EXCEPTION 'The test phone cannot be linked to a customer'; END IF;
  RETURN NEW;
 END IF;
 SELECT * INTO shop FROM public.tenants WHERE id=NEW.tenant_id FOR UPDATE;
 IF NOT FOUND OR shop.status <> 'active' THEN RAISE EXCEPTION 'Shop account is not active'; END IF;
 IF NEW.is_test THEN
  IF coalesce(auth.role(),'') <> 'service_role' THEN RAISE EXCEPTION 'Test phones must be created through the test software action'; END IF;
  IF shop.test_device_id IS NOT NULL OR NEW.customer_id IS NOT NULL THEN RAISE EXCEPTION 'Your shop has already used its free test phone'; END IF;
 ELSE
  IF shop.license_expiry < (now() AT TIME ZONE 'Asia/Karachi')::date THEN RAISE EXCEPTION 'License expired. Renew to enroll more devices.'; END IF;
  IF shop.prepaid_remaining IS NULL THEN
   SELECT count(*) INTO used_count FROM public.devices WHERE tenant_id=NEW.tenant_id AND deleted_at IS NULL;
   IF used_count >= shop.device_quota THEN RAISE EXCEPTION 'Phone allowance exhausted. Contact Super Admin to pay for more phone slots.'; END IF;
  ELSE
   IF shop.prepaid_remaining <= 0 THEN RAISE EXCEPTION 'Phone allowance exhausted. Contact Super Admin to pay for more phone slots.'; END IF;
   UPDATE public.tenants SET prepaid_remaining=prepaid_remaining-1, prepaid_used=prepaid_used+1 WHERE id=shop.id;
  END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.consume_phone_slot() FROM public,anon,authenticated;
CREATE TRIGGER devices_consume_prepaid BEFORE INSERT OR UPDATE OF tenant_id,is_test,customer_id ON public.devices FOR EACH ROW EXECUTE FUNCTION public.consume_phone_slot();
CREATE OR REPLACE FUNCTION public.register_test_phone() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NEW.is_test THEN UPDATE public.tenants SET test_device_id=NEW.id WHERE id=NEW.tenant_id; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.register_test_phone() FROM public,anon,authenticated;
CREATE TRIGGER devices_register_test AFTER INSERT ON public.devices FOR EACH ROW EXECUTE FUNCTION public.register_test_phone();
CREATE OR REPLACE FUNCTION public.add_phone_topup(p_id uuid,p_tenant uuid,p_phones integer,p_rate numeric,p_reference text,p_recorded_by uuid,p_carry_forward boolean DEFAULT NULL) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE remaining integer; old_limit integer; existing public.phone_topups; active_count integer;
BEGIN
 IF coalesce(auth.role(),'') <> 'service_role' THEN RAISE EXCEPTION 'Only Super Admin can add prepaid slots'; END IF;
 IF p_phones < 1 OR p_phones > 100000 OR p_rate < 0 OR p_rate > 100000 OR p_recorded_by IS NULL OR NOT public.has_role(p_recorded_by,'super_admin') THEN RAISE EXCEPTION 'Invalid top-up'; END IF;
 SELECT prepaid_remaining,device_quota INTO remaining,old_limit FROM public.tenants WHERE id=p_tenant FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Shop not found'; END IF;
 SELECT * INTO existing FROM public.phone_topups WHERE id=p_id;
 IF FOUND THEN
  IF existing.tenant_id <> p_tenant OR existing.phones <> p_phones OR existing.rate <> p_rate THEN RAISE EXCEPTION 'Top-up reference already used'; END IF;
  RETURN remaining;
 END IF;
 IF remaining IS NULL THEN
  IF p_carry_forward IS NULL THEN RAISE EXCEPTION 'Choose whether to keep the existing unused allowance'; END IF;
  SELECT count(*) INTO active_count FROM public.devices WHERE tenant_id=p_tenant AND deleted_at IS NULL;
  remaining := CASE WHEN p_carry_forward THEN greatest(0,old_limit-active_count) ELSE 0 END;
 END IF;
 INSERT INTO public.phone_topups(id,tenant_id,phones,rate,amount,payment_reference,recorded_by) VALUES(p_id,p_tenant,p_phones,p_rate,p_phones*p_rate,nullif(trim(p_reference),''),p_recorded_by);
 UPDATE public.tenants SET prepaid_remaining=remaining+p_phones WHERE id=p_tenant;
 RETURN remaining+p_phones;
END $$;
REVOKE ALL ON FUNCTION public.add_phone_topup(uuid,uuid,integer,numeric,text,uuid,boolean) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.add_phone_topup(uuid,uuid,integer,numeric,text,uuid,boolean) TO service_role;