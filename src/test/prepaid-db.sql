-- Run with: psql "$SUPABASE_DB_URL" -X -v ON_ERROR_STOP=1 -f src/test/prepaid-db.sql
-- Uses insert-only fixtures supported by the managed test connection; rolls everything back.
BEGIN;
SET LOCAL request.jwt.claims = '{"role":"service_role"}';
DO $$
DECLARE
 unpaid_shop uuid := gen_random_uuid();
 paid_shop uuid := gen_random_uuid();
 test_id uuid := gen_random_uuid();
 customer uuid := gen_random_uuid();
 blocked boolean;
BEGIN
 INSERT INTO public.tenants(id,name,license_expiry) VALUES(unpaid_shop,'Prepaid zero test','2030-01-01');
 IF (SELECT prepaid_remaining FROM public.tenants WHERE id=unpaid_shop) <> 0 THEN RAISE EXCEPTION 'New shops must start at zero'; END IF;
 blocked := false;
 BEGIN
  INSERT INTO public.devices(tenant_id,model) VALUES(unpaid_shop,'Unpaid phone');
 EXCEPTION WHEN raise_exception THEN blocked := SQLERRM LIKE '%allowance exhausted%'; END;
 IF NOT blocked THEN RAISE EXCEPTION 'Unpaid enrollment was not blocked'; END IF;
 -- Seed a separate paid fixture; actual payment RPC is verified through the signed-in UI.
 INSERT INTO public.tenants(id,name,license_expiry,prepaid_remaining) VALUES(paid_shop,'Prepaid three-slot test','2030-01-01',3);
 INSERT INTO public.devices(tenant_id,model) VALUES(paid_shop,'Paid phone 1');
 IF (SELECT prepaid_remaining FROM public.tenants WHERE id=paid_shop) <> 2 THEN RAISE EXCEPTION 'One enrollment must consume exactly one slot'; END IF;
 INSERT INTO public.devices(tenant_id,model) VALUES(paid_shop,'Paid phone 2'),(paid_shop,'Paid phone 3');
 IF (SELECT prepaid_used FROM public.tenants WHERE id=paid_shop) <> 3 THEN RAISE EXCEPTION 'Used counter must count three paid enrollments'; END IF;
 blocked := false;
 BEGIN
  INSERT INTO public.devices(tenant_id,model) VALUES(paid_shop,'Fourth phone');
 EXCEPTION WHEN raise_exception THEN blocked := SQLERRM LIKE '%allowance exhausted%'; END;
 IF NOT blocked THEN RAISE EXCEPTION 'Three paid slots must not allow four phones'; END IF;
 INSERT INTO public.devices(id,tenant_id,model,is_test) VALUES(test_id,paid_shop,'Free test',true);
 IF (SELECT prepaid_remaining FROM public.tenants WHERE id=paid_shop) <> 0 THEN RAISE EXCEPTION 'Free test must not consume paid slots'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.tenants WHERE id=paid_shop AND test_device_id=test_id) THEN RAISE EXCEPTION 'Test phone must be reserved atomically'; END IF;
 blocked := false;
 BEGIN
  INSERT INTO public.devices(tenant_id,model,is_test) VALUES(paid_shop,'Second test',true);
 EXCEPTION WHEN raise_exception THEN blocked := true; END;
 IF NOT blocked THEN RAISE EXCEPTION 'Only one free test phone is allowed'; END IF;
 INSERT INTO public.customers(id,tenant_id,name,cnic,phone) VALUES(customer,paid_shop,'Test customer','1234512345671','03000000000');
 blocked := false;
 BEGIN
  INSERT INTO public.contracts(customer_id,tenant_id,device_id,total_price,down_payment,financed_amount,markup,installments_count,frequency,start_date)
  VALUES(customer,paid_shop,test_id,10000,0,10000,0,6,'monthly','2026-12-02');
 EXCEPTION WHEN raise_exception THEN blocked := true; END;
 IF NOT blocked THEN RAISE EXCEPTION 'Free test must not be linked to a sale'; END IF;
 IF has_table_privilege('authenticated','public.phone_topups','SELECT') THEN RAISE EXCEPTION 'Owner has private ledger access'; END IF;
 IF has_function_privilege('authenticated','public.add_phone_topup(uuid,uuid,integer,numeric,text,uuid,boolean)','EXECUTE') THEN RAISE EXCEPTION 'Owner can add unpaid top-ups'; END IF;
 IF NOT has_function_privilege('service_role','public.add_phone_topup(uuid,uuid,integer,numeric,text,uuid,boolean)','EXECUTE') THEN RAISE EXCEPTION 'Server cannot add prepaid top-ups'; END IF;
 RAISE NOTICE 'Prepaid zero balance, consumption, exhaustion, free test and payment access passed';
END $$;
ROLLBACK;
