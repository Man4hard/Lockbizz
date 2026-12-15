-- Execute this file through Lovable Cloud's data tool. Fixtures roll back inside the subtransaction.
DO $$
DECLARE mobile_id uuid := gen_random_uuid(); tv_id uuid := gen_random_uuid(); dev_id uuid; rid uuid := gen_random_uuid(); admin_id uuid; blocked boolean; remaining integer;
BEGIN
 BEGIN
  PERFORM set_config('request.jwt.claims','{"role":"service_role"}',true);
  SELECT user_id INTO admin_id FROM public.user_roles WHERE role='super_admin' LIMIT 1;
  IF admin_id IS NULL THEN RAISE EXCEPTION 'Super Admin required for this test'; END IF;
  INSERT INTO public.tenants(id,name,shop_type,prepaid_remaining,license_expiry) VALUES(mobile_id,'TV test mobile fixture','mobile',1,'2030-01-01');
  INSERT INTO public.tenants(id,name,shop_type,tv_prepaid_remaining,license_expiry) VALUES(tv_id,'TV test fixture','tv',1,'2030-01-01');
  blocked:=false;
  BEGIN INSERT INTO public.devices(tenant_id,device_type,model) VALUES(tv_id,'phone','Wrong type'); EXCEPTION WHEN raise_exception THEN blocked:=SQLERRM LIKE '%does not match%'; END;
  IF NOT blocked THEN RAISE EXCEPTION 'TV shop accepted a phone'; END IF;
  blocked:=false;
  BEGIN INSERT INTO public.devices(tenant_id,device_type,model,tv_category,serial_number) VALUES(mobile_id,'tv','Wrong type','android_tv','QA'); EXCEPTION WHEN raise_exception THEN blocked:=SQLERRM LIKE '%does not match%'; END;
  IF NOT blocked THEN RAISE EXCEPTION 'Mobile shop accepted a TV'; END IF;
  blocked:=false;
  BEGIN INSERT INTO public.devices(tenant_id,device_type,brand,model,tv_category,serial_number) VALUES(tv_id,'tv','QA fixture',rid::text,'android_tv','QA'); EXCEPTION WHEN raise_exception THEN blocked:=SQLERRM LIKE '%not passed%'; END;
  IF NOT blocked OR (SELECT tv_prepaid_remaining FROM public.tenants WHERE id=tv_id)<>1 THEN RAISE EXCEPTION 'Unverified model used a slot'; END IF;
  INSERT INTO public.tv_compatible_models(brand,model,tv_category,verified_at) VALUES('QA fixture',rid::text,'android_tv',now());
  INSERT INTO public.devices(tenant_id,device_type,brand,model,tv_category,serial_number) VALUES(tv_id,'tv','QA fixture',rid::text,'android_tv','QA') RETURNING id INTO dev_id;
  IF (SELECT tv_prepaid_remaining FROM public.tenants WHERE id=tv_id)<>0 OR (SELECT tv_prepaid_used FROM public.tenants WHERE id=tv_id)<>1 OR (SELECT prepaid_remaining FROM public.tenants WHERE id=mobile_id)<>1 THEN RAISE EXCEPTION 'TV consumption changed the wrong balance'; END IF;
  blocked:=false;
  BEGIN INSERT INTO public.devices(tenant_id,device_type,brand,model,tv_category,serial_number) VALUES(tv_id,'tv','QA fixture',rid::text,'android_tv','QA2'); EXCEPTION WHEN raise_exception THEN blocked:=SQLERRM LIKE '%allowance exhausted%'; END;
  IF NOT blocked THEN RAISE EXCEPTION 'TV balance overdrew'; END IF;
  UPDATE public.devices SET deleted_at=now() WHERE id=dev_id;
  IF (SELECT tv_prepaid_remaining FROM public.tenants WHERE id=tv_id)<>0 THEN RAISE EXCEPTION 'Deletion refunded a slot'; END IF;
  blocked:=false;
  BEGIN UPDATE public.devices SET device_type='phone' WHERE id=dev_id; EXCEPTION WHEN raise_exception THEN blocked:=SQLERRM LIKE '%cannot change%'; END;
  IF NOT blocked THEN RAISE EXCEPTION 'Device billing type changed'; END IF;
  remaining:=public.add_tv_topup(rid,tv_id,2,0,'QA zero price',admin_id,true);
  IF remaining<>2 OR (SELECT tv_billing_rate FROM public.tenants WHERE id=tv_id)<>0 THEN RAISE EXCEPTION 'Explicit zero top-up failed'; END IF;
  remaining:=public.add_tv_topup(rid,tv_id,2,0,'QA zero price',admin_id,true);
  IF remaining<>2 OR (SELECT count(*) FROM public.tv_topups WHERE id=rid)<>1 THEN RAISE EXCEPTION 'Retry duplicated credits'; END IF;
  blocked:=false;
  BEGIN PERFORM public.add_tv_topup(gen_random_uuid(),tv_id,0,500,'QA failed',admin_id,true); EXCEPTION WHEN raise_exception THEN blocked:=true; END;
  IF NOT blocked OR (SELECT tv_billing_rate FROM public.tenants WHERE id=tv_id)<>0 OR (SELECT tv_prepaid_remaining FROM public.tenants WHERE id=tv_id)<>2 THEN RAISE EXCEPTION 'Failed top-up changed price or balance'; END IF;
  blocked:=false;
  BEGIN PERFORM public.add_phone_topup(gen_random_uuid(),tv_id,1,100,'Wrong type',admin_id); EXCEPTION WHEN raise_exception THEN blocked:=SQLERRM LIKE '%only for Mobile%'; END;
  IF NOT blocked THEN RAISE EXCEPTION 'Phone top-up credited TV shop'; END IF;
  RAISE EXCEPTION USING ERRCODE='Z0001',MESSAGE='rollback successful test fixtures';
 EXCEPTION WHEN SQLSTATE 'Z0001' THEN NULL;
 END;
END $$;
