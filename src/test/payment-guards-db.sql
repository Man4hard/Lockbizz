-- Run through Lovable Cloud's data tool; all fixtures roll back.
DO $$
DECLARE owner_id uuid; tid uuid; other_customer uuid; cust uuid := gen_random_uuid(); cid uuid; n integer; failed boolean;
BEGIN
 BEGIN
  SELECT p.id, p.tenant_id INTO owner_id, tid FROM public.profiles p JOIN public.user_roles r ON r.user_id=p.id AND r.role='shop_owner'
   JOIN public.tenants t ON t.id=p.tenant_id AND t.status='active' LIMIT 1;
  IF owner_id IS NULL THEN RAISE EXCEPTION 'Active shop owner required for payment test'; END IF;
  SELECT id INTO other_customer FROM public.customers WHERE tenant_id<>tid LIMIT 1;
  PERFORM set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',owner_id)::text,true);
  EXECUTE 'SET LOCAL ROLE authenticated';

  -- consent needs a real agreement file
  failed:=false;
  BEGIN INSERT INTO public.customers(id,name,cnic,phone,agreement_url,consent_at) VALUES(gen_random_uuid(),'Guard test','12345-1234567-1','0300',tid::text||'/missing/agreement.jpg',now());
  EXCEPTION WHEN OTHERS THEN failed:=true; END;
  IF NOT failed THEN RAISE EXCEPTION 'Consent was recorded without an agreement file'; END IF;
  INSERT INTO public.customers(id,name,cnic,phone) VALUES(cust,'Guard test','12345-1234567-1','0300');

  -- sale plan only for the caller's own shop
  IF other_customer IS NOT NULL THEN
   failed:=false;
   BEGIN PERFORM public.create_contract(other_customer,NULL,1000,0,0,2,'monthly',current_date,0); EXCEPTION WHEN OTHERS THEN failed:=true; END;
   IF NOT failed THEN RAISE EXCEPTION 'Contract created for another shop''s customer'; END IF;
  END IF;
  cid:=public.create_contract(cust,NULL,1000,0,0,2,'monthly',current_date,0);

  -- money records cannot be edited directly
  failed:=false;
  BEGIN UPDATE public.installments SET status='paid', paid_amount=amount WHERE contract_id=cid; GET DIAGNOSTICS n=ROW_COUNT; failed:=(n=0);
  EXCEPTION WHEN insufficient_privilege THEN failed:=true; END;
  IF NOT failed THEN RAISE EXCEPTION 'Installments were marked paid directly'; END IF;
  failed:=false;
  BEGIN INSERT INTO public.payments(contract_id,amount) VALUES(cid,1000); EXCEPTION WHEN insufficient_privilege THEN failed:=true; END;
  IF NOT failed THEN RAISE EXCEPTION 'Payment was inserted directly'; END IF;
  failed:=false;
  BEGIN UPDATE public.contracts SET status='completed' WHERE id=cid; GET DIAGNOSTICS n=ROW_COUNT; failed:=(n=0);
  EXCEPTION WHEN insufficient_privilege THEN failed:=true; END;
  IF NOT failed THEN RAISE EXCEPTION 'Contract was completed directly'; END IF;

  -- the owner records a payment through the app action
  PERFORM public.record_payment(cid,500,'cash','',gen_random_uuid()::text);
  SELECT count(*) INTO n FROM public.installments WHERE contract_id=cid AND status='paid';
  IF n<>1 THEN RAISE EXCEPTION 'Owner payment was not applied (% paid)',n; END IF;

  -- a member without the owner role cannot record payments
  EXECUTE 'RESET ROLE';
  DELETE FROM public.user_roles WHERE user_id=owner_id;
  EXECUTE 'SET LOCAL ROLE authenticated';
  failed:=false;
  BEGIN PERFORM public.record_payment(cid,500,'cash','',gen_random_uuid()::text); EXCEPTION WHEN OTHERS THEN failed:=true; END;
  IF NOT failed THEN RAISE EXCEPTION 'Member without owner role recorded a payment'; END IF;
  EXECUTE 'RESET ROLE';
  INSERT INTO public.user_roles(user_id,role) VALUES(owner_id,'shop_owner');

  -- a suspended shop sees nothing and cannot take payments
  UPDATE public.tenants SET status='suspended' WHERE id=tid;
  EXECUTE 'SET LOCAL ROLE authenticated';
  SELECT (SELECT count(*) FROM public.customers)+(SELECT count(*) FROM public.devices)+(SELECT count(*) FROM public.installments)+(SELECT count(*) FROM public.payments) INTO n;
  IF n<>0 THEN RAISE EXCEPTION 'Suspended shop can still read % records',n; END IF;
  failed:=false;
  BEGIN PERFORM public.record_payment(cid,500,'cash','',gen_random_uuid()::text); EXCEPTION WHEN OTHERS THEN failed:=true; END;
  IF NOT failed THEN RAISE EXCEPTION 'Suspended shop recorded a payment'; END IF;
  EXECUTE 'RESET ROLE';
  RAISE EXCEPTION USING ERRCODE='Z0001',MESSAGE='rollback successful payment fixtures';
 EXCEPTION WHEN SQLSTATE 'Z0001' THEN EXECUTE 'RESET ROLE';
 END;
END $$;
