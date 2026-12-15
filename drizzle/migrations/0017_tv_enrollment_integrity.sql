CREATE OR REPLACE FUNCTION public.validate_tv_sale(p_plan jsonb) RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $$ BEGIN IF (p_plan->>'total') IS NULL OR (p_plan->>'down') IS NULL OR (p_plan->>'markup') IS NULL OR (p_plan->>'count') IS NULL OR (p_plan->>'start') IS NULL OR (p_plan->>'frequency') IS NULL OR (p_plan->>'total')::numeric<=0 OR (p_plan->>'down')::numeric<0 OR (p_plan->>'down')::numeric>(p_plan->>'total')::numeric OR (p_plan->>'markup')::numeric<0 OR (p_plan->>'count')::integer NOT BETWEEN 1 AND 36 OR (p_plan->>'frequency') NOT IN ('monthly','weekly') THEN RAISE EXCEPTION 'Invalid TV installment plan'; END IF; PERFORM (p_plan->>'start')::date; RETURN true; END $$;
REVOKE ALL ON FUNCTION public.validate_tv_sale(jsonb) FROM public,anon,authenticated;
CREATE OR REPLACE FUNCTION public.create_tv_sale(p_id uuid,p_customer jsonb,p_device jsonb,p_plan jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE tid uuid; did uuid; cid uuid; customer public.customers;
BEGIN
 tid:=public.current_tenant_id();
 IF auth.uid() IS NULL OR tid IS NULL OR NOT EXISTS(SELECT 1 FROM public.tenants WHERE id=tid AND shop_type='tv') THEN RAISE EXCEPTION 'Signed-in TV shop required'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_id::text,0));
 SELECT * INTO customer FROM public.customers WHERE id=p_id;
 IF FOUND THEN
  IF customer.tenant_id<>tid THEN RAISE EXCEPTION 'Sale reference already used'; END IF;
  SELECT id INTO did FROM public.devices WHERE customer_id=p_id AND tenant_id=tid AND device_type='tv';
  IF did IS NULL OR NOT EXISTS(SELECT 1 FROM public.contracts WHERE device_id=did) THEN RAISE EXCEPTION 'Incomplete sale reference'; END IF;
  RETURN jsonb_build_object('customer_id',p_id,'device_id',did);
 END IF;
 PERFORM public.validate_tv_sale(p_plan);
 IF coalesce(trim(p_customer->>'name'),'')='' OR coalesce(trim(p_customer->>'phone'),'')='' OR coalesce(p_customer->>'cnic','') !~ '^\d{5}-?\d{7}-?\d$' OR coalesce(p_customer->>'agreement_url','') NOT LIKE tid::text||'/%' OR coalesce((p_customer->>'consent')::boolean,false) IS NOT TRUE THEN RAISE EXCEPTION 'Signed agreement and customer details required'; END IF;
 INSERT INTO public.customers(id,tenant_id,name,cnic,phone,whatsapp,address,guarantor_name,guarantor_phone,agreement_url,consent_at) VALUES(p_id,tid,p_customer->>'name',p_customer->>'cnic',p_customer->>'phone',nullif(p_customer->>'whatsapp',''),nullif(p_customer->>'address',''),nullif(p_customer->>'guarantor_name',''),nullif(p_customer->>'guarantor_phone',''),p_customer->>'agreement_url',now());
 INSERT INTO public.devices(tenant_id,customer_id,device_type,tv_category,brand,model,serial_number) VALUES(tid,p_id,'tv',p_device->>'tv_category',p_device->>'brand',p_device->>'model',p_device->>'serial_number') RETURNING id INTO did;
 INSERT INTO public.device_secrets(device_id,secret_hex,enroll_token) VALUES(did,encode(extensions.gen_random_bytes(32),'hex'),encode(extensions.gen_random_bytes(24),'hex'));
 cid:=public.create_contract(p_id,did,(p_plan->>'total')::numeric,(p_plan->>'down')::numeric,(p_plan->>'markup')::numeric,(p_plan->>'count')::integer,p_plan->>'frequency',(p_plan->>'start')::date,0);
 RETURN jsonb_build_object('customer_id',p_id,'device_id',did);
END $$;
CREATE OR REPLACE FUNCTION public.guard_tv_device_identity() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN IF OLD.device_type='tv' AND (NEW.tv_category IS DISTINCT FROM OLD.tv_category OR NEW.brand IS DISTINCT FROM OLD.brand OR NEW.model IS DISTINCT FROM OLD.model OR NEW.serial_number IS DISTINCT FROM OLD.serial_number) THEN RAISE EXCEPTION 'TV identity cannot change after enrollment'; END IF; RETURN NEW; END $$;
CREATE TRIGGER devices_guard_tv_identity BEFORE UPDATE ON public.devices FOR EACH ROW EXECUTE FUNCTION public.guard_tv_device_identity();
REVOKE ALL ON FUNCTION public.guard_tv_device_identity() FROM public,anon,authenticated;