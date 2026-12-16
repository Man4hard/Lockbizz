CREATE OR REPLACE FUNCTION public.consume_phone_slot()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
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
   IF shop.tv_prepaid_remaining<=0 THEN RAISE EXCEPTION 'TV allowance exhausted. Contact Super Admin for TV slots.'; END IF;
   UPDATE public.tenants SET tv_prepaid_remaining=tv_prepaid_remaining-1,tv_prepaid_used=tv_prepaid_used+1 WHERE id=shop.id;
  ELSE
   IF shop.prepaid_remaining<=0 THEN RAISE EXCEPTION 'Phone allowance exhausted. Contact Super Admin to pay for more phone slots.'; END IF;
   UPDATE public.tenants SET prepaid_remaining=prepaid_remaining-1,prepaid_used=prepaid_used+1 WHERE id=shop.id;
  END IF;
 END IF;
 RETURN NEW;
END $function$;

DO $$
DECLARE tid uuid; kind text; category text; ref text := gen_random_uuid()::text; blocked boolean;
BEGIN
 BEGIN
  PERFORM set_config('request.jwt.claims','{"role":"service_role"}',true);
  FOREACH kind IN ARRAY ARRAY['tv','hybrid'] LOOP
   tid:=gen_random_uuid();
   INSERT INTO public.tenants(id,name,shop_type,prepaid_remaining,tv_prepaid_remaining,license_expiry)
    VALUES(tid,'Open model rollback fixture',kind,2,3,'2030-01-01');
   FOREACH category IN ARRAY ARRAY['android_tv','google_tv','tv_box'] LOOP
    INSERT INTO public.devices(tenant_id,device_type,brand,model,tv_category,serial_number)
     VALUES(tid,'tv','Uncatalogued fixture',ref,category,category);
   END LOOP;
   IF (SELECT tv_prepaid_remaining FROM public.tenants WHERE id=tid)<>0
    OR (SELECT tv_prepaid_used FROM public.tenants WHERE id=tid)<>3
    OR (SELECT prepaid_remaining FROM public.tenants WHERE id=tid)<>2 THEN
    RAISE EXCEPTION 'Unapproved TV categories did not consume only TV slots';
   END IF;
   blocked:=false;
   BEGIN
    INSERT INTO public.devices(tenant_id,device_type,brand,model,tv_category,serial_number)
     VALUES(tid,'tv','Uncatalogued fixture',ref,'android_tv','extra');
   EXCEPTION WHEN raise_exception THEN blocked:=SQLERRM LIKE '%TV allowance exhausted%'; END;
   IF NOT blocked THEN RAISE EXCEPTION 'Removing approval allowed TV slot overdraft or phone slot borrowing'; END IF;
  END LOOP;
  RAISE EXCEPTION USING ERRCODE='Z0001',MESSAGE='rollback successful open-model fixtures';
 EXCEPTION WHEN SQLSTATE 'Z0001' THEN NULL;
 END;
END $$;