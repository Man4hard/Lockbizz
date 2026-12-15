-- Tenant id only while the caller's shop is active
CREATE OR REPLACE FUNCTION public.active_tenant_id()
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  select t.id from public.profiles p join public.tenants t on t.id = p.tenant_id
  where p.id = auth.uid() and t.status = 'active'
$$;
REVOKE ALL ON FUNCTION public.active_tenant_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.active_tenant_id() TO authenticated, service_role;

-- Caller may receive money for their active shop
CREATE OR REPLACE FUNCTION public.can_manage_payments()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  select auth.uid() is not null and public.active_tenant_id() is not null
    and (public.has_role(auth.uid(), 'shop_owner') or public.has_role(auth.uid(), 'super_admin'))
$$;
REVOKE ALL ON FUNCTION public.can_manage_payments() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_manage_payments() TO authenticated, service_role;

-- Suspended shops lose access; money tables become read-only for the browser
DROP POLICY "tenant all" ON public.devices;
CREATE POLICY "active tenant all" ON public.devices FOR ALL TO authenticated
  USING (tenant_id = (select public.active_tenant_id())) WITH CHECK (tenant_id = (select public.active_tenant_id()));
DROP POLICY "tenant all" ON public.customers;
CREATE POLICY "active tenant all" ON public.customers FOR ALL TO authenticated
  USING (tenant_id = (select public.active_tenant_id())) WITH CHECK (tenant_id = (select public.active_tenant_id()));
DROP POLICY "tenant all" ON public.device_commands;
CREATE POLICY "active tenant all" ON public.device_commands FOR ALL TO authenticated
  USING (tenant_id = (select public.active_tenant_id())) WITH CHECK (tenant_id = (select public.active_tenant_id()));
DROP POLICY "tenant all" ON public.unlock_codes;
CREATE POLICY "active tenant all" ON public.unlock_codes FOR ALL TO authenticated
  USING (tenant_id = (select public.active_tenant_id())) WITH CHECK (tenant_id = (select public.active_tenant_id()));

DROP POLICY "tenant all" ON public.contracts;
CREATE POLICY "active tenant read" ON public.contracts FOR SELECT TO authenticated
  USING (tenant_id = (select public.active_tenant_id()));
DROP POLICY "tenant all" ON public.installments;
CREATE POLICY "active tenant read" ON public.installments FOR SELECT TO authenticated
  USING (tenant_id = (select public.active_tenant_id()));
DROP POLICY "tenant all" ON public.payments;
CREATE POLICY "active tenant read" ON public.payments FOR SELECT TO authenticated
  USING (tenant_id = (select public.active_tenant_id()));
REVOKE INSERT, UPDATE, DELETE ON public.contracts, public.installments, public.payments FROM authenticated, anon;

-- Sale plan: written by the function only, for the caller's own shop
CREATE OR REPLACE FUNCTION public.create_contract(p_customer uuid, p_device uuid, p_total numeric, p_down numeric, p_markup numeric, p_count integer, p_frequency text, p_start date, p_grace integer)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
declare cid uuid; fin numeric; per numeric; i int; amt numeric; d date; tid uuid;
begin
  tid := public.active_tenant_id();
  if auth.uid() is null or tid is null then raise exception 'Signed-in active shop required'; end if;
  if p_count is null or p_total is null or p_down is null or p_markup is null or p_start is null
     or p_count < 1 or p_count > 120 or p_total <= 0 or p_down < 0 or p_down > p_total or p_markup < 0
     or coalesce(p_grace, 0) < 0 or p_frequency not in ('monthly', 'weekly') then
    raise exception 'invalid contract values';
  end if;
  if not exists (select 1 from public.customers where id = p_customer and tenant_id = tid and deleted_at is null) then
    raise exception 'customer not found';
  end if;
  if p_device is not null then
    if not exists (select 1 from public.devices where id = p_device and tenant_id = tid and customer_id = p_customer and deleted_at is null and not is_test) then
      raise exception 'device not found';
    end if;
    if exists (select 1 from public.contracts where device_id = p_device and status = 'active') then
      raise exception 'device already has an active contract';
    end if;
  end if;
  fin := p_total - p_down + p_markup;
  per := ceil(fin / p_count);
  insert into public.contracts (tenant_id, customer_id, device_id, total_price, down_payment, financed_amount, markup, installments_count, frequency, start_date, grace_days)
    values (tid, p_customer, p_device, p_total, p_down, fin, p_markup, p_count, p_frequency, p_start, coalesce(p_grace, 0)) returning id into cid;
  for i in 1..p_count loop
    amt := case when i = p_count then fin - per * (p_count - 1) else per end;
    d := case when p_frequency = 'weekly' then p_start + (i-1) * 7 else (p_start + ((i-1) || ' months')::interval)::date end;
    insert into public.installments (tenant_id, contract_id, seq_no, due_date, amount) values (tid, cid, i, d, amt);
  end loop;
  return cid;
end $function$;
REVOKE ALL ON FUNCTION public.create_contract(uuid, uuid, numeric, numeric, numeric, integer, text, date, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_contract(uuid, uuid, numeric, numeric, numeric, integer, text, date, integer) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.approve_payment(p_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
declare pay public.payments; ct public.contracts; inst public.installments; remaining numeric; applied numeric; need numeric; unpaid int; overdue int;
begin
  if not public.can_manage_payments() then raise exception 'Only the shop owner can approve payments'; end if;
  select * into pay from public.payments where id = p_id for update;
  if not found or pay.tenant_id <> public.active_tenant_id() then raise exception 'payment not found'; end if;
  if pay.status = 'approved' then return; end if;
  if pay.status <> 'pending' or pay.amount <= 0 then raise exception 'payment cannot be approved'; end if;
  select * into ct from public.contracts where id = pay.contract_id and tenant_id = pay.tenant_id for update;
  if not found then raise exception 'contract not found'; end if;
  remaining := pay.amount;
  for inst in select * from public.installments where contract_id = ct.id and status <> 'paid' order by seq_no for update loop
    exit when remaining <= 0;
    need := inst.amount - inst.paid_amount;
    applied := least(need, remaining);
    update public.installments set paid_amount = paid_amount + applied,
      status = case when paid_amount + applied >= amount then 'paid' else 'partial' end,
      paid_at = case when paid_amount + applied >= amount then now() else paid_at end,
      updated_at = now()
      where id = inst.id;
    remaining := remaining - applied;
  end loop;
  update public.payments set status = 'approved', approved_by = auth.uid(), approved_at = now() where id = p_id;
  select count(*) into unpaid from public.installments where contract_id = ct.id and status <> 'paid';
  select count(*) into overdue from public.installments where contract_id = ct.id and status <> 'paid' and due_date + ct.grace_days < current_date;
  if unpaid = 0 then
    update public.contracts set status = 'completed', updated_at = now() where id = ct.id;
    if ct.device_id is not null then
      insert into public.device_commands (tenant_id, device_id, type) values (ct.tenant_id, ct.device_id, 'release');
    end if;
  elsif overdue = 0 and ct.device_id is not null then
    insert into public.device_commands (tenant_id, device_id, type) values (ct.tenant_id, ct.device_id, 'unlock');
  end if;
  insert into public.audit_logs (tenant_id, user_id, action, entity, entity_id, diff_json)
    values (ct.tenant_id, auth.uid(), 'payment_approved', 'payment', p_id, jsonb_build_object('amount', pay.amount));
end $function$;

CREATE OR REPLACE FUNCTION public.record_payment(p_contract uuid, p_amount numeric, p_method text, p_ref text, p_key text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
declare pid uuid; ct public.contracts;
begin
  if not public.can_manage_payments() then raise exception 'Only the shop owner can record payments'; end if;
  select * into ct from public.contracts where id = p_contract and tenant_id = public.active_tenant_id();
  if not found then raise exception 'contract not found'; end if;
  if ct.status <> 'active' then raise exception 'contract is not active'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'invalid amount'; end if;
  if p_key is not null then
    select id into pid from public.payments where idempotency_key = p_key and tenant_id = ct.tenant_id;
    if found then return pid; end if;
  end if;
  insert into public.payments (tenant_id, contract_id, amount, method, reference_no, status, submitted_by, idempotency_key)
    values (ct.tenant_id, p_contract, p_amount, coalesce(nullif(left(p_method, 30), ''), 'cash'), nullif(left(p_ref, 100), ''), 'pending', 'staff', p_key) returning id into pid;
  perform public.approve_payment(pid);
  return pid;
end $function$;

CREATE OR REPLACE FUNCTION public.reject_payment(p_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
begin
  if not public.can_manage_payments() then raise exception 'Only the shop owner can reject payments'; end if;
  update public.payments set status = 'rejected', approved_by = auth.uid(), approved_at = now()
    where id = p_id and tenant_id = public.active_tenant_id() and status = 'pending';
  if found then
    insert into public.audit_logs (tenant_id, user_id, action, entity, entity_id)
      values (public.active_tenant_id(), auth.uid(), 'payment_rejected', 'payment', p_id);
  end if;
end $function$;

REVOKE ALL ON FUNCTION public.approve_payment(uuid), public.reject_payment(uuid), public.record_payment(uuid, numeric, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_payment(uuid), public.reject_payment(uuid), public.record_payment(uuid, numeric, text, text, text) TO authenticated, service_role;

-- Consent needs the signed agreement file to exist; the time comes from the server
CREATE OR REPLACE FUNCTION public.guard_customer_consent()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
begin
  if TG_OP = 'UPDATE' and old.consent_at is not null then
    if new.consent_at is distinct from old.consent_at or new.agreement_url is distinct from old.agreement_url then
      raise exception 'Recorded consent cannot be changed';
    end if;
    return new;
  end if;
  if new.consent_at is not null then
    if new.agreement_url is null or new.agreement_url not like new.tenant_id::text || '/%'
       or not exists (select 1 from storage.objects where bucket_id = 'agreements' and name = new.agreement_url) then
      raise exception 'A signed agreement file is required before recording consent';
    end if;
    new.consent_at := now();
  end if;
  return new;
end $function$;
REVOKE ALL ON FUNCTION public.guard_customer_consent() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER guard_customer_consent BEFORE INSERT OR UPDATE OF consent_at, agreement_url ON public.customers
  FOR EACH ROW EXECUTE FUNCTION public.guard_customer_consent();