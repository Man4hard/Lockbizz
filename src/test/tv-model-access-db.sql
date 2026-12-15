-- Run through Lovable Cloud's data tool; all fixtures roll back.
DO $$
DECLARE approved uuid := gen_random_uuid(); pending uuid := gen_random_uuid(); admin_id uuid; visible integer;
BEGIN
 BEGIN
  SELECT user_id INTO admin_id FROM public.user_roles WHERE role='super_admin' LIMIT 1;
  IF admin_id IS NULL THEN RAISE EXCEPTION 'Super Admin required for access test'; END IF;
  INSERT INTO public.tv_compatible_models(id,brand,model,tv_category,verified_at)
  VALUES (approved,'Access test','Approved fixture','android_tv',now()),
         (pending,'Access test','Unapproved fixture','android_tv',NULL);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',gen_random_uuid())::text,true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  SELECT count(*) INTO visible FROM public.tv_compatible_models WHERE id=approved;
  IF visible<>1 THEN RAISE EXCEPTION 'Signed-in user cannot read approved model'; END IF;
  SELECT count(*) INTO visible FROM public.tv_compatible_models WHERE id=pending;
  IF visible<>0 THEN RAISE EXCEPTION 'Signed-in user can read unapproved model'; END IF;
  EXECUTE 'RESET ROLE';
  PERFORM set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',admin_id)::text,true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  SELECT count(*) INTO visible FROM public.tv_compatible_models WHERE id IN (approved,pending);
  IF visible<>2 THEN RAISE EXCEPTION 'Super Admin cannot read both model states'; END IF;
  EXECUTE 'RESET ROLE';
  PERFORM set_config('request.jwt.claims','{"role":"anon"}',true);
  EXECUTE 'SET LOCAL ROLE anon';
  BEGIN
   SELECT count(*) INTO visible FROM public.tv_compatible_models WHERE id IN (approved,pending);
   IF visible<>0 THEN RAISE EXCEPTION 'Signed-out user can read model records'; END IF;
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  EXECUTE 'RESET ROLE';
  RAISE EXCEPTION USING ERRCODE='Z0001',MESSAGE='rollback successful access fixtures';
 EXCEPTION WHEN SQLSTATE 'Z0001' THEN NULL;
 END;
END $$;