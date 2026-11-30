alter table public.tenants alter column plan set default 'standard';
alter table public.tenants alter column license_expiry set default (current_date + 365);
update public.tenants set plan = 'standard', license_expiry = greatest(license_expiry, (created_at::date + 365)) where plan = 'trial';