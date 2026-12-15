ALTER TABLE public.tenants ADD COLUMN shop_type text NOT NULL DEFAULT 'mobile', ADD COLUMN tv_prepaid_remaining integer NOT NULL DEFAULT 0, ADD COLUMN tv_prepaid_used integer NOT NULL DEFAULT 0, ADD COLUMN tv_billing_rate numeric, ADD COLUMN tv_test_shop boolean NOT NULL DEFAULT false;
ALTER TABLE public.devices ADD COLUMN device_type text NOT NULL DEFAULT 'phone', ADD COLUMN tv_category text, ADD COLUMN serial_number text;
ALTER TABLE public.platform_settings ADD COLUMN tv_billing_rate numeric, ADD COLUMN tv_apk_url text, ADD COLUMN tv_apk_checksum text;
CREATE INDEX devices_tenant_type_created_idx ON public.devices(tenant_id,device_type,created_at DESC);
CREATE TABLE public.tv_topups(id uuid PRIMARY KEY, tenant_id uuid NOT NULL DEFAULT public.current_tenant_id() REFERENCES public.tenants(id), slots integer NOT NULL, rate numeric NOT NULL, amount numeric NOT NULL, payment_reference text, recorded_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
REVOKE ALL ON public.tv_topups FROM anon,authenticated;
GRANT ALL ON public.tv_topups TO service_role;
ALTER TABLE public.tv_topups ENABLE ROW LEVEL SECURITY;
CREATE INDEX tv_topups_tenant_created_idx ON public.tv_topups(tenant_id,created_at DESC);
CREATE INDEX tv_topups_recorded_by_idx ON public.tv_topups(recorded_by);
CREATE TABLE public.tv_compatible_models(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), brand text NOT NULL, model text NOT NULL, tv_category text NOT NULL, verified_at timestamptz, notes text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.tv_compatible_models TO authenticated;
GRANT ALL ON public.tv_compatible_models TO service_role;
ALTER TABLE public.tv_compatible_models ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Verified TV model information" ON public.tv_compatible_models FOR SELECT TO authenticated USING(true);
CREATE UNIQUE INDEX tv_models_identity_idx ON public.tv_compatible_models(lower(trim(brand)),lower(trim(model)),tv_category);
CREATE OR REPLACE FUNCTION public.guard_tv_shop_fields() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NEW.shop_type NOT IN ('mobile','tv') OR NEW.tv_prepaid_remaining<0 OR NEW.tv_prepaid_used<0 OR (NEW.tv_billing_rate IS NOT NULL AND (NEW.tv_billing_rate<0 OR NEW.tv_billing_rate>100000)) THEN RAISE EXCEPTION 'Invalid TV shop values'; END IF;
 IF TG_OP='INSERT' THEN
  IF (NEW.shop_type<>'mobile' OR NEW.tv_prepaid_remaining<>0 OR NEW.tv_prepaid_used<>0 OR NEW.tv_billing_rate IS NOT NULL OR NEW.tv_test_shop) AND coalesce(auth.role(),'')<>'service_role' AND current_user NOT IN ('postgres','service_role','supabase_admin') THEN RAISE EXCEPTION 'Only Super Admin can configure TV shops'; END IF;
 ELSE
  IF (NEW.shop_type IS DISTINCT FROM OLD.shop_type OR NEW.tv_prepaid_remaining IS DISTINCT FROM OLD.tv_prepaid_remaining OR NEW.tv_prepaid_used IS DISTINCT FROM OLD.tv_prepaid_used OR NEW.tv_billing_rate IS DISTINCT FROM OLD.tv_billing_rate OR NEW.tv_test_shop IS DISTINCT FROM OLD.tv_test_shop) AND coalesce(auth.role(),'')<>'service_role' AND current_user NOT IN ('postgres','service_role','supabase_admin') THEN RAISE EXCEPTION 'Only Super Admin can configure TV shops'; END IF;
  IF NEW.shop_type IS DISTINCT FROM OLD.shop_type AND (OLD.prepaid_remaining<>0 OR OLD.prepaid_used<>0 OR OLD.tv_prepaid_remaining<>0 OR OLD.tv_prepaid_used<>0 OR EXISTS(SELECT 1 FROM public.devices WHERE tenant_id=OLD.id) OR EXISTS(SELECT 1 FROM public.phone_topups WHERE tenant_id=OLD.id) OR EXISTS(SELECT 1 FROM public.tv_topups WHERE tenant_id=OLD.id)) THEN RAISE EXCEPTION 'An existing shop cannot change type'; END IF;
 END IF;
 IF NEW.tv_test_shop AND NEW.shop_type<>'tv' THEN RAISE EXCEPTION 'TV test shop must be a TV shop'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER tenants_guard_tv BEFORE INSERT OR UPDATE ON public.tenants FOR EACH ROW EXECUTE FUNCTION public.guard_tv_shop_fields();
CREATE OR REPLACE FUNCTION public.consume_phone_slot() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE shop public.tenants;
BEGIN
 IF TG_OP='UPDATE' THEN
  IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id OR NEW.is_test IS DISTINCT FROM OLD.is_test OR NEW.device_type IS DISTINCT FROM OLD.device_type THEN RAISE EXCEPTION 'Device shop, type and test classification cannot change'; END IF;
  IF OLD.is_test AND NEW.customer_id IS NOT NULL THEN RAISE EXCEPTION 'A test device cannot be linked to a customer'; END IF;
  RETURN NEW;
 END IF;
 SELECT * INTO shop FROM public.tenants WHERE id=NEW.tenant_id FOR UPDATE;
 IF NOT FOUND OR shop.status<>'active' THEN RAISE EXCEPTION 'Shop account is not active'; END IF;
 IF (shop.shop_type='mobile' AND NEW.device_type<>'phone') OR (shop.shop_type='tv' AND NEW.device_type<>'tv') THEN RAISE EXCEPTION 'Device type does not match this shop'; END IF;
 IF NEW.device_type NOT IN ('phone','tv') THEN RAISE EXCEPTION 'Invalid device type'; END IF;
 IF NEW.device_type='tv' AND (NEW.tv_category IS NULL OR NEW.tv_category NOT IN ('android_tv','google_tv','tv_box') OR coalesce(trim(NEW.model),'')='' OR (NOT NEW.is_test AND coalesce(trim(NEW.serial_number),'')='')) THEN RAISE EXCEPTION 'TV category, model and serial or asset reference are required'; END IF;
 IF NEW.is_test THEN
  IF coalesce(auth.role(),'')<>'service_role' THEN RAISE EXCEPTION 'Test devices must be created through the test action'; END IF;
  IF NEW.customer_id IS NOT NULL THEN RAISE EXCEPTION 'A test device cannot be linked to a customer'; END IF;
  IF NEW.device_type='tv' THEN
   IF NOT shop.tv_test_shop THEN RAISE EXCEPTION 'TV tests are restricted to the designated Super Admin TV test shop'; END IF;
  ELSIF shop.test_device_id IS NOT NULL AND NOT public.is_admin_shop(shop.id) THEN RAISE EXCEPTION 'Your shop has already used its free test phone'; END IF;
 ELSE
  IF shop.license_expiry < (now() AT TIME ZONE 'Asia/Karachi')::date THEN RAISE EXCEPTION 'License expired. Renew to enroll more devices.'; END IF;
  IF NEW.device_type='tv' THEN
   IF NOT EXISTS(SELECT 1 FROM public.tv_compatible_models m WHERE lower(trim(m.brand))=lower(trim(NEW.brand)) AND lower(trim(m.model))=lower(trim(NEW.model)) AND m.tv_category=NEW.tv_category AND m.verified_at IS NOT NULL) THEN RAISE EXCEPTION 'This TV model has not passed real-device protection testing'; END IF;
   IF shop.tv_prepaid_remaining<=0 THEN RAISE EXCEPTION 'TV allowance exhausted. Contact Super Admin for TV slots.'; END IF;
   UPDATE public.tenants SET tv_prepaid_remaining=tv_prepaid_remaining-1,tv_prepaid_used=tv_prepaid_used+1 WHERE id=shop.id;
  ELSE
   IF shop.prepaid_remaining<=0 THEN RAISE EXCEPTION 'Phone allowance exhausted. Contact Super Admin to pay for more phone slots.'; END IF;
   UPDATE public.tenants SET prepaid_remaining=prepaid_remaining-1,prepaid_used=prepaid_used+1 WHERE id=shop.id;
  END IF;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER devices_consume_prepaid ON public.devices;
CREATE TRIGGER devices_consume_prepaid BEFORE INSERT OR UPDATE OF tenant_id,is_test,customer_id,device_type ON public.devices FOR EACH ROW EXECUTE FUNCTION public.consume_phone_slot();
CREATE OR REPLACE FUNCTION public.register_test_phone() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN IF NEW.is_test AND NEW.device_type='phone' THEN UPDATE public.tenants SET test_device_id=NEW.id WHERE id=NEW.tenant_id AND test_device_id IS NULL; END IF; RETURN NEW; END $$;
CREATE OR REPLACE FUNCTION public.add_tv_topup(p_id uuid,p_tenant uuid,p_slots integer,p_rate numeric,p_reference text,p_recorded_by uuid,p_override boolean DEFAULT false) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE shop public.tenants; prior public.tv_topups;
BEGIN
 IF coalesce(auth.role(),'')<>'service_role' OR p_recorded_by IS NULL OR NOT public.has_role(p_recorded_by,'super_admin') THEN RAISE EXCEPTION 'Only Super Admin can add TV slots'; END IF;
 IF p_slots IS NULL OR p_rate IS NULL OR p_slots<1 OR p_slots>100000 OR p_rate<0 OR p_rate>100000 THEN RAISE EXCEPTION 'Invalid TV top-up'; END IF;
 SELECT * INTO shop FROM public.tenants WHERE id=p_tenant FOR UPDATE;
 IF NOT FOUND OR shop.shop_type<>'tv' THEN RAISE EXCEPTION 'TV shop required'; END IF;
 SELECT * INTO prior FROM public.tv_topups WHERE id=p_id;
 IF FOUND THEN
  IF prior.tenant_id<>p_tenant OR prior.slots<>p_slots OR prior.rate<>p_rate THEN RAISE EXCEPTION 'Top-up reference already used'; END IF;
  RETURN shop.tv_prepaid_remaining;
 END IF;
 INSERT INTO public.tv_topups(id,tenant_id,slots,rate,amount,payment_reference,recorded_by) VALUES(p_id,p_tenant,p_slots,p_rate,p_slots*p_rate,nullif(trim(p_reference),''),p_recorded_by);
 UPDATE public.tenants SET tv_prepaid_remaining=tv_prepaid_remaining+p_slots,tv_billing_rate=CASE WHEN p_override THEN p_rate ELSE tv_billing_rate END WHERE id=p_tenant;
 RETURN shop.tv_prepaid_remaining+p_slots;
END $$;
REVOKE ALL ON FUNCTION public.add_tv_topup(uuid,uuid,integer,numeric,text,uuid,boolean) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.add_tv_topup(uuid,uuid,integer,numeric,text,uuid,boolean) TO service_role;
CREATE OR REPLACE FUNCTION public.guard_phone_topup_type() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN IF NOT EXISTS(SELECT 1 FROM public.tenants WHERE id=NEW.tenant_id AND shop_type='mobile') THEN RAISE EXCEPTION 'Phone slots are only for Mobile shops'; END IF; RETURN NEW; END $$;
CREATE TRIGGER phone_topup_shop_type BEFORE INSERT ON public.phone_topups FOR EACH ROW EXECUTE FUNCTION public.guard_phone_topup_type();
CREATE OR REPLACE FUNCTION public.create_tv_sale(p_id uuid,p_customer jsonb,p_device jsonb,p_plan jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE tid uuid; did uuid; cid uuid; customer public.customers;
BEGIN
 tid:=public.current_tenant_id();
 IF auth.uid() IS NULL OR tid IS NULL OR NOT EXISTS(SELECT 1 FROM public.tenants WHERE id=tid AND shop_type='tv') THEN RAISE EXCEPTION 'Signed-in TV shop required'; END IF;
 SELECT * INTO customer FROM public.customers WHERE id=p_id;
 IF FOUND THEN
  IF customer.tenant_id<>tid THEN RAISE EXCEPTION 'Sale reference already used'; END IF;
  SELECT id INTO did FROM public.devices WHERE customer_id=p_id AND tenant_id=tid AND device_type='tv';
  IF did IS NULL OR NOT EXISTS(SELECT 1 FROM public.contracts WHERE device_id=did) THEN RAISE EXCEPTION 'Incomplete sale reference'; END IF;
  RETURN jsonb_build_object('customer_id',p_id,'device_id',did);
 END IF;
 IF coalesce(p_customer->>'name','')='' OR coalesce(p_customer->>'phone','')='' OR coalesce(p_customer->>'cnic','')='' OR coalesce(p_customer->>'agreement_url','') NOT LIKE tid::text||'/%' OR coalesce((p_customer->>'consent')::boolean,false) IS NOT TRUE THEN RAISE EXCEPTION 'Signed agreement and customer details required'; END IF;
 INSERT INTO public.customers(id,tenant_id,name,cnic,phone,whatsapp,address,guarantor_name,guarantor_phone,agreement_url,consent_at) VALUES(p_id,tid,p_customer->>'name',p_customer->>'cnic',p_customer->>'phone',nullif(p_customer->>'whatsapp',''),nullif(p_customer->>'address',''),nullif(p_customer->>'guarantor_name',''),nullif(p_customer->>'guarantor_phone',''),p_customer->>'agreement_url',now());
 INSERT INTO public.devices(tenant_id,customer_id,device_type,tv_category,brand,model,serial_number) VALUES(tid,p_id,'tv',p_device->>'tv_category',p_device->>'brand',p_device->>'model',p_device->>'serial_number') RETURNING id INTO did;
 INSERT INTO public.device_secrets(device_id,secret_hex,enroll_token) VALUES(did,encode(extensions.gen_random_bytes(32),'hex'),encode(extensions.gen_random_bytes(24),'hex'));
 cid:=public.create_contract(p_id,did,(p_plan->>'total')::numeric,(p_plan->>'down')::numeric,(p_plan->>'markup')::numeric,(p_plan->>'count')::integer,p_plan->>'frequency',(p_plan->>'start')::date,0);
 RETURN jsonb_build_object('customer_id',p_id,'device_id',did);
END $$;
REVOKE ALL ON FUNCTION public.create_tv_sale(uuid,jsonb,jsonb,jsonb) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.create_tv_sale(uuid,jsonb,jsonb,jsonb) TO authenticated;
REVOKE ALL ON FUNCTION public.guard_tv_shop_fields(),public.guard_phone_topup_type() FROM public,anon,authenticated;