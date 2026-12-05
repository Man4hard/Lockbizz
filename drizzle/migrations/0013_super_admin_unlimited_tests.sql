CREATE OR REPLACE FUNCTION public.is_admin_shop(p_tenant uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  select exists (select 1 from public.profiles p join public.user_roles r on r.user_id=p.id where p.tenant_id=p_tenant and r.role='super_admin')
$$;
REVOKE ALL ON FUNCTION public.is_admin_shop(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin_shop(uuid) TO service_role;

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
  IF NEW.customer_id IS NOT NULL THEN RAISE EXCEPTION 'The test phone cannot be linked to a customer'; END IF;
  IF shop.test_device_id IS NOT NULL AND NOT public.is_admin_shop(shop.id) THEN RAISE EXCEPTION 'Your shop has already used its free test phone'; END IF;
 ELSE
  IF shop.license_expiry < (now() AT TIME ZONE 'Asia/Karachi')::date THEN RAISE EXCEPTION 'License expired. Renew to enroll more devices.'; END IF;
  IF shop.prepaid_remaining <= 0 THEN RAISE EXCEPTION 'Phone allowance exhausted. Contact Super Admin to pay for more phone slots.'; END IF;
  UPDATE public.tenants SET prepaid_remaining=prepaid_remaining-1, prepaid_used=prepaid_used+1 WHERE id=shop.id;
 END IF;
 RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.register_test_phone() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NEW.is_test THEN UPDATE public.tenants SET test_device_id=NEW.id WHERE id=NEW.tenant_id AND test_device_id IS NULL; END IF;
 RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.guard_test_device_link() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
begin
  if tg_table_name = 'devices' then
    if new.customer_id is not null and (new.is_test or exists (select 1 from public.tenants where test_device_id = new.id)) then
      raise exception 'the test phone cannot be linked to a customer';
    end if;
  elsif new.device_id is not null and (exists (select 1 from public.devices where id = new.device_id and is_test) or exists (select 1 from public.tenants where test_device_id = new.device_id)) then
    raise exception 'the test phone cannot be linked to a sale';
  end if;
  return new;
end $$;