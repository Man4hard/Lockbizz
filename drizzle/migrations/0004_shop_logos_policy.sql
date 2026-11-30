CREATE POLICY "super admin uploads logos" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'shop-logos' AND (select public.has_role((select auth.uid()), 'super_admin')));
CREATE POLICY "super admin updates logos" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'shop-logos' AND (select public.has_role((select auth.uid()), 'super_admin')));