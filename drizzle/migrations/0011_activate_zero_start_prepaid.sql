UPDATE public.tenants SET prepaid_remaining=0 WHERE prepaid_remaining IS NULL;
ALTER TABLE public.tenants ALTER COLUMN prepaid_remaining SET NOT NULL;
COMMENT ON COLUMN public.tenants.device_quota IS 'DEPRECATED: replaced by prepaid_remaining; no longer used to authorize enrollment.';
CREATE OR REPLACE FUNCTION public.consume_phone_slot() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE shop public.tenants;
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
  IF shop.prepaid_remaining <= 0 THEN RAISE EXCEPTION 'Phone allowance exhausted. Contact Super Admin to pay for more phone slots.'; END IF;
  UPDATE public.tenants SET prepaid_remaining=prepaid_remaining-1, prepaid_used=prepaid_used+1 WHERE id=shop.id;
 END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.add_phone_topup(p_id uuid,p_tenant uuid,p_phones integer,p_rate numeric,p_reference text,p_recorded_by uuid,p_carry_forward boolean DEFAULT NULL) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE remaining integer; existing public.phone_topups;
BEGIN
 IF coalesce(auth.role(),'') <> 'service_role' THEN RAISE EXCEPTION 'Only Super Admin can add prepaid slots'; END IF;
 IF p_phones IS NULL OR p_rate IS NULL OR p_phones < 1 OR p_phones > 100000 OR p_rate < 0 OR p_rate > 100000 OR p_recorded_by IS NULL OR NOT public.has_role(p_recorded_by,'super_admin') THEN RAISE EXCEPTION 'Invalid top-up'; END IF;
 SELECT prepaid_remaining INTO remaining FROM public.tenants WHERE id=p_tenant FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Shop not found'; END IF;
 SELECT * INTO existing FROM public.phone_topups WHERE id=p_id;
 IF FOUND THEN
  IF existing.tenant_id <> p_tenant OR existing.phones <> p_phones OR existing.rate <> p_rate THEN RAISE EXCEPTION 'Top-up reference already used'; END IF;
  RETURN remaining;
 END IF;
 INSERT INTO public.phone_topups(id,tenant_id,phones,rate,amount,payment_reference,recorded_by) VALUES(p_id,p_tenant,p_phones,p_rate,p_phones*p_rate,nullif(trim(p_reference),''),p_recorded_by);
 UPDATE public.tenants SET prepaid_remaining=remaining+p_phones WHERE id=p_tenant;
 RETURN remaining+p_phones;
END $$;
COMMENT ON FUNCTION public.add_phone_topup(uuid,uuid,integer,numeric,text,uuid,boolean) IS 'Service-only prepaid top-up; p_carry_forward is a deprecated compatibility parameter and is ignored.';