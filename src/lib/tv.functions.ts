import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertSuperAdmin } from "./admin.server";
import { TV_CATEGORIES, tvRate } from "./shop-type";
const category = z.enum(TV_CATEGORIES);
export const createTvSale = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(z.object({
  requestId: z.string().uuid(),
  customer: z.object({name:z.string().trim().min(1).max(150),cnic:z.string().regex(/^\d{5}-?\d{7}-?\d$/),phone:z.string().min(1).max(30),whatsapp:z.string().max(30),address:z.string().max(500),guarantor_name:z.string().max(150),guarantor_phone:z.string().max(30),agreement_url:z.string().min(1).max(500),consent:z.literal(true)}),
  device:z.object({brand:z.string().trim().min(1).max(60),model:z.string().trim().min(1).max(80),serial_number:z.string().trim().min(1).max(100),tv_category:category}),
  plan:z.object({total:z.number().positive(),down:z.number().min(0),markup:z.number().min(0),count:z.number().int().min(1).max(36),frequency:z.enum(["monthly","weekly"]),start:z.string().regex(/^\d{4}-\d{2}-\d{2}$/)}),
})).handler(async ({data,context}) => {
  if(data.plan.down>data.plan.total) throw new Error("Down payment exceeds price");
  const { data:r,error } = await context.supabase.rpc("create_tv_sale",{p_id:data.requestId,p_customer:data.customer,p_device:data.device,p_plan:data.plan});
  if(error) throw new Error(error.message);
  if(!r || typeof r!=="object" || Array.isArray(r) || typeof r["device_id"]!=="string") throw new Error("Could not save TV sale");
  return {deviceId:r["device_id"],customerId:data.requestId};
});
export const addTvTopup = createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator(z.object({requestId:z.string().uuid(),tenantId:z.string().uuid(),slots:z.number().int().min(1).max(100000),rate:z.number().min(0).max(100000).optional(),paymentReceived:z.literal(true),reference:z.string().trim().max(200)})).handler(async ({data,context}) => {
  await assertSuperAdmin(context.supabase,context.userId);
  const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
  const [shop,settings]=await Promise.all([supabaseAdmin.from("tenants").select("tv_billing_rate,shop_type").eq("id",data.tenantId).single(),supabaseAdmin.from("platform_settings").select("tv_billing_rate").single()]);
  if(shop.error || settings.error || !shop.data || !settings.data) throw new Error("Could not load TV price");
  const rate=tvRate(data.rate ?? shop.data.tv_billing_rate,settings.data.tv_billing_rate);
  if(rate===null) throw new Error("Set a TV price before adding paid slots");
  const {data:remaining,error}=await supabaseAdmin.rpc("add_tv_topup",{p_id:data.requestId,p_tenant:data.tenantId,p_slots:data.slots,p_rate:rate,p_reference:data.reference,p_recorded_by:context.userId,p_override:data.rate!==undefined});
  if(error) throw new Error(error.message); return {remaining,rate};
});
export const getTvBilling = createServerFn({method:"GET"}).middleware([requireSupabaseAuth]).inputValidator(z.object({offset:z.number().int().min(0).default(0)})).handler(async ({data,context})=>{
  await assertSuperAdmin(context.supabase,context.userId);
  const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
  const [shops,topups,settings]=await Promise.all([supabaseAdmin.from("tenants").select("id,name,shop_type,tv_prepaid_remaining,tv_prepaid_used,tv_billing_rate,tv_test_shop").in("shop_type",["tv","hybrid"]).order("name").limit(1000),supabaseAdmin.from("tv_topups").select("*,tenants(name)",{count:"exact"}).order("created_at",{ascending:false}).order("id").range(data.offset,data.offset+49),supabaseAdmin.from("platform_settings").select("tv_billing_rate").single()]);
  if(shops.error || topups.error || settings.error) throw new Error("Could not load TV billing");
  return {rows:shops.data ?? [],topups:topups.data ?? [],topupCount:topups.count ?? 0,rate:settings.data?.tv_billing_rate ?? null};
});
export const saveTvSettings = createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator(z.object({rate:z.number().min(0).max(100000).nullable(),apkUrl:z.string().url().startsWith("https://").or(z.literal("")),apkChecksum:z.string().max(100)})).handler(async ({data,context})=>{
  await assertSuperAdmin(context.supabase,context.userId); const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
  const {error}=await supabaseAdmin.from("platform_settings").update({tv_billing_rate:data.rate,tv_apk_url:data.apkUrl||null,tv_apk_checksum:data.apkChecksum||null}).eq("id",true); if(error) throw new Error(error.message); return {ok:true};
});
export const saveTvModel = createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator(z.object({brand:z.string().trim().min(1).max(60),model:z.string().trim().min(1).max(80),tv_category:category,verified:z.boolean(),notes:z.string().trim().max(1000)})).handler(async ({data,context})=>{
  await assertSuperAdmin(context.supabase,context.userId); const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
  const {data:prior}=await supabaseAdmin.from("tv_compatible_models").select("id").ilike("brand",data.brand).ilike("model",data.model).eq("tv_category",data.tv_category).maybeSingle();
  const row={brand:data.brand,model:data.model,tv_category:data.tv_category,verified_at:data.verified?new Date().toISOString():null,notes:data.notes};
  const {error}=prior ? await supabaseAdmin.from("tv_compatible_models").update(row).eq("id",prior.id) : await supabaseAdmin.from("tv_compatible_models").insert(row);
  if(error) throw new Error(error.message); return {ok:true};
});
export const createTvTestDevice = createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator(z.object({tenantId:z.string().uuid(),brand:z.string().trim().min(1).max(60),model:z.string().trim().min(1).max(80),tv_category:category})).handler(async ({data,context})=>{
  await assertSuperAdmin(context.supabase,context.userId); const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
  const {data:shop}=await supabaseAdmin.from("tenants").select("id").eq("id",data.tenantId).eq("shop_type","tv").eq("tv_test_shop",true).single(); if(!shop) throw new Error("Designated TV test shop required");
  const {data:dev,error}=await supabaseAdmin.from("devices").insert({tenant_id:data.tenantId,device_type:"tv",is_test:true,brand:data.brand,model:data.model,tv_category:data.tv_category}).select("id").single(); if(error||!dev) throw new Error(error?.message ?? "Could not create TV test");
  const random=(n:number)=>Array.from(crypto.getRandomValues(new Uint8Array(n)),b=>b.toString(16).padStart(2,"0")).join("");
  const {error:e}=await supabaseAdmin.from("device_secrets").insert({device_id:dev.id,secret_hex:random(32),enroll_token:random(24)}); if(e) throw new Error("Could not prepare TV test secrets"); return {deviceId:dev.id};
});
export const getShopAppDownload = createServerFn({method:"GET"}).middleware([requireSupabaseAuth]).handler(async ({context})=>{
  const {data:shop}=await context.supabase.from("tenants").select("shop_type,apk_url").single(); if(!shop) throw new Error("Shop not found");
  const {supabaseAdmin}=await import("@/integrations/supabase/client.server"); const {data:settings}=await supabaseAdmin.from("platform_settings").select("apk_url,tv_apk_url").single();
  return {type:shop.shop_type,url:shop.shop_type==="tv" ? settings?.tv_apk_url ?? null : shop.apk_url || settings?.apk_url || null, mobileUrl:shop.shop_type!=="tv" ? shop.apk_url || settings?.apk_url || null : null, tvUrl:shop.shop_type!=="mobile" ? settings?.tv_apk_url ?? null : null};
});
/** Whether an official TV app file is saved, and the checksum a file must match before it goes onto a TV. */
export const getTvAppFile = createServerFn({method:"GET"}).middleware([requireSupabaseAuth]).handler(async ()=>{
  const {supabaseAdmin}=await import("@/integrations/supabase/client.server"); const {data:settings}=await supabaseAdmin.from("platform_settings").select("tv_apk_url,tv_apk_checksum").single();
  return {hasLink:(settings?.tv_apk_url ?? "").trim().startsWith("https://"),checksum:settings?.tv_apk_checksum?.trim() || null};
});
