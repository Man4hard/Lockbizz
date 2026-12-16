-- Rollback-only regression: run as the privileged migration session after applying the TV enrollment rule.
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
    -- No catalog row is created; all three categories must enroll without approval.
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
