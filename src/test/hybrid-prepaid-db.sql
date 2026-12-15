-- Run through Lovable Cloud's data tool. Every fixture rolls back.
DO $$
DECLARE tid uuid := gen_random_uuid(); model_ref text := gen_random_uuid()::text; admin_id uuid; request_id uuid := gen_random_uuid(); blocked boolean; remaining integer;
BEGIN
 BEGIN
  PERFORM set_config('request.jwt.claims','{"role":"service_role"}',true);
  SELECT user_id INTO admin_id FROM public.user_roles WHERE role='super_admin' LIMIT 1;
  IF admin_id IS NULL THEN RAISE EXCEPTION 'Super Admin required for this test'; END IF;
  INSERT INTO public.tenants(id,name,shop_type,prepaid_remaining,tv_prepaid_remaining,license_expiry) VALUES(tid,'Hybrid rollback fixture','hybrid',1,1,'2030-01-01');
  INSERT INTO public.devices(tenant_id,device_type,model) VALUES(tid,'phone','Hybrid phone');
  IF (SELECT prepaid_remaining FROM public.tenants WHERE id=tid)<>0 OR (SELECT tv_prepaid_remaining FROM public.tenants WHERE id=tid)<>1 THEN RAISE EXCEPTION 'Phone consumed the wrong balance'; END IF;
  blocked:=false;
  BEGIN INSERT INTO public.devices(tenant_id,device_type,model) VALUES(tid,'phone','No phone slots'); EXCEPTION WHEN raise_exception THEN blocked:=SQLERRM LIKE '%Phone allowance exhausted%'; END;
  IF NOT blocked THEN RAISE EXCEPTION 'TV balance authorized a phone'; END IF;
  blocked:=false;
  BEGIN INSERT INTO public.devices(tenant_id,device_type,brand,model,tv_category,serial_number) VALUES(tid,'tv','Hybrid fixture',model_ref,'google_tv','QA'); EXCEPTION WHEN raise_exception THEN blocked:=SQLERRM LIKE '%not passed%'; END;
  IF NOT blocked OR (SELECT tv_prepaid_remaining FROM public.tenants WHERE id=tid)<>1 THEN RAISE EXCEPTION 'Unverified hybrid TV consumed a slot'; END IF;
  INSERT INTO public.tv_compatible_models(brand,model,tv_category,verified_at) VALUES('Hybrid fixture',model_ref,'google_tv',now());
  INSERT INTO public.devices(tenant_id,device_type,brand,model,tv_category,serial_number) VALUES(tid,'tv','Hybrid fixture',model_ref,'google_tv','QA');
  IF (SELECT tv_prepaid_remaining FROM public.tenants WHERE id=tid)<>0 OR (SELECT prepaid_used FROM public.tenants WHERE id=tid)<>1 OR (SELECT tv_prepaid_used FROM public.tenants WHERE id=tid)<>1 THEN RAISE EXCEPTION 'Hybrid counters are not separate'; END IF;
  remaining:=public.add_phone_topup(request_id,tid,2,0,'Hybrid QA',admin_id);
  IF remaining<>2 OR (SELECT tv_prepaid_remaining FROM public.tenants WHERE id=tid)<>0 THEN RAISE EXCEPTION 'Hybrid phone top-up changed TV balance'; END IF;
  blocked:=false;
  BEGIN INSERT INTO public.devices(tenant_id,device_type,brand,model,tv_category,serial_number) VALUES(tid,'tv','Hybrid fixture',model_ref,'google_tv','QA2'); EXCEPTION WHEN raise_exception THEN blocked:=SQLERRM LIKE '%TV allowance exhausted%'; END;
  IF NOT blocked THEN RAISE EXCEPTION 'Phone balance authorized a TV'; END IF;
  remaining:=public.add_tv_topup(request_id,tid,3,0,'Hybrid QA',admin_id,true);
  IF remaining<>3 OR (SELECT prepaid_remaining FROM public.tenants WHERE id=tid)<>2 THEN RAISE EXCEPTION 'Hybrid TV top-up changed phone balance'; END IF;
  remaining:=public.add_tv_topup(request_id,tid,3,0,'Hybrid QA',admin_id,true);
  IF remaining<>3 THEN RAISE EXCEPTION 'Hybrid retry duplicated TV slots'; END IF;
  blocked:=false;
  BEGIN UPDATE public.tenants SET shop_type='mobile' WHERE id=tid; EXCEPTION WHEN raise_exception THEN blocked:=SQLERRM LIKE '%cannot change type%'; END;
  IF NOT blocked THEN RAISE EXCEPTION 'Used Hybrid shop changed type'; END IF;
  RAISE EXCEPTION USING ERRCODE='Z0001',MESSAGE='rollback successful hybrid fixtures';
 EXCEPTION WHEN SQLSTATE 'Z0001' THEN NULL;
 END;
END $$;