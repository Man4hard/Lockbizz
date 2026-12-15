DO $$
DECLARE definition text;
BEGIN
 SELECT pg_get_functiondef('public.guard_tv_shop_fields()'::regprocedure) INTO definition;
 IF position('NEW.shop_type NOT IN (''mobile'',''tv'')' IN definition)=0 THEN RAISE EXCEPTION 'Unexpected shop guard definition'; END IF;
 EXECUTE replace(definition, 'NEW.shop_type NOT IN (''mobile'',''tv'')', 'NEW.shop_type NOT IN (''mobile'',''tv'',''hybrid'')');
 SELECT pg_get_functiondef('public.guard_phone_topup_type()'::regprocedure) INTO definition;
 IF position('shop_type=''mobile''' IN definition)=0 THEN RAISE EXCEPTION 'Unexpected phone top-up guard'; END IF;
 EXECUTE replace(replace(definition, 'shop_type=''mobile''', 'shop_type IN (''mobile'',''hybrid'')'), 'Phone slots are only for Mobile shops', 'Phone slots are only for Mobile or Hybrid shops');
 SELECT pg_get_functiondef('public.add_tv_topup(uuid,uuid,integer,numeric,text,uuid,boolean)'::regprocedure) INTO definition;
 IF position('shop.shop_type<>''tv''' IN definition)=0 THEN RAISE EXCEPTION 'Unexpected TV top-up definition'; END IF;
 EXECUTE replace(replace(definition, 'shop.shop_type<>''tv''', 'shop.shop_type NOT IN (''tv'',''hybrid'')'), 'TV shop required', 'TV or Hybrid shop required');
 SELECT pg_get_functiondef('public.create_tv_sale(uuid,jsonb,jsonb,jsonb)'::regprocedure) INTO definition;
 IF position('shop_type=''tv''' IN definition)=0 THEN RAISE EXCEPTION 'Unexpected TV sale definition'; END IF;
 EXECUTE replace(replace(definition, 'shop_type=''tv''', 'shop_type IN (''tv'',''hybrid'')'), 'Signed-in TV shop required', 'Signed-in TV or Hybrid shop required');
END $$;