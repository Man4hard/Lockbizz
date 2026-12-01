ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS test_device_id uuid;

CREATE OR REPLACE FUNCTION public.guard_test_device_id()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
begin
  if new.test_device_id is distinct from old.test_device_id then
    if coalesce(auth.role(), '') <> 'service_role' and current_user not in ('postgres', 'service_role', 'supabase_admin') then
      raise exception 'test phone cannot be changed';
    end if;
    if old.test_device_id is not null then
      raise exception 'this shop already used its free test phone';
    end if;
  end if;
  return new;
end $$;

CREATE TRIGGER tenants_guard_test_device BEFORE UPDATE ON public.tenants
FOR EACH ROW EXECUTE FUNCTION public.guard_test_device_id();

CREATE OR REPLACE FUNCTION public.guard_test_device_link()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
begin
  if tg_table_name = 'devices' then
    if new.customer_id is not null and exists (select 1 from public.tenants where test_device_id = new.id) then
      raise exception 'the test phone cannot be linked to a customer';
    end if;
  elsif new.device_id is not null and exists (select 1 from public.tenants where test_device_id = new.device_id) then
    raise exception 'the test phone cannot be linked to a sale';
  end if;
  return new;
end $$;
REVOKE EXECUTE ON FUNCTION public.guard_test_device_link() FROM public, anon;

CREATE TRIGGER devices_guard_test_link BEFORE UPDATE OF customer_id ON public.devices
FOR EACH ROW EXECUTE FUNCTION public.guard_test_device_link();
CREATE TRIGGER contracts_guard_test_link BEFORE INSERT OR UPDATE OF device_id ON public.contracts
FOR EACH ROW EXECUTE FUNCTION public.guard_test_device_link();