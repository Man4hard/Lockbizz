import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertSuperAdmin, deleteShopData, shopDeleteInfo } from "./admin.server";
import { deleteShopBlockReason, SHOP_DATA_DELETE_ORDER } from "./shop-delete";
import { normalizeUsername, renewOneYear, USERNAME_DOMAIN } from "./license";
import { phoneTopupInput } from "./prepaid";
import { effectiveRate } from "./billing";

export const amISuperAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "super_admin" });
    return { isSuperAdmin: !!data };
  });

export const listShops = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [shopsResult, settingsResult] = await Promise.all([
      supabaseAdmin.from("tenants").select("id, name, slug, phone, plan, license_expiry, status, brand_color, logo_url, created_at, test_device_id, prepaid_remaining, prepaid_used, billing_rate, shop_type, tv_prepaid_remaining, tv_prepaid_used, tv_billing_rate, tv_test_shop, devices(count)").is("devices.deleted_at", null).order("created_at", { ascending: false }).limit(1000),
      supabaseAdmin.from("platform_settings").select("apk_url, apk_checksum, billing_rate, tv_billing_rate, tv_apk_url, tv_apk_checksum").maybeSingle(),
    ]);
    if (shopsResult.error || settingsResult.error) throw new Error(shopsResult.error?.message ?? settingsResult.error?.message);
    const shops = shopsResult.data;
    const settings = settingsResult.data;
    return {
      shops: (shops ?? []).map((s) => ({ ...s, devices_used: s.devices[0]?.count ?? 0 })),
      settings: { apk_url: settings?.apk_url ?? "", apk_checksum: settings?.apk_checksum ?? "", rate: Number(settings?.billing_rate ?? 200), tvRate: settings?.tv_billing_rate ?? null, tv_apk_url: settings?.tv_apk_url ?? "", tv_apk_checksum: settings?.tv_apk_checksum ?? "" },
    };
  });

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export const createShop = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      name: z.string().trim().min(2).max(80),
      shopType: z.enum(["mobile", "tv", "hybrid"]).default("mobile"),
      tvTestShop: z.boolean().default(false),
      ownerName: z.string().trim().max(80).optional(),
      phone: z.string().trim().max(20).optional(),
      username: z.string().trim().min(3).max(30).regex(/^[a-zA-Z0-9-]+$/, "Letters, numbers and - only"),
      password: z.string().min(8).max(72),
      plan: z.string().trim().min(1).max(30),
      initialPhones: z.number().int().min(0).max(100000),
      rate: z.number().min(0).max(100000).optional(),
      initialTvs: z.number().int().min(0).max(100000).default(0),
      tvRate: z.number().min(0).max(100000).optional(),
      paymentReceived: z.boolean(),
      licenseExpiry: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      brandColor: hex.optional(),
      logoUrl: z.string().max(200000).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if ((data.initialPhones > 0 || data.initialTvs > 0) && !data.paymentReceived) throw new Error("Confirm payment received before adding phone slots");
    if (data.shopType !== "hybrid" && data.initialTvs > 0) throw new Error("Separate initial TV slots are only for Hybrid shops");
    if ((data.shopType === "tv" && data.initialPhones > 0) || data.initialTvs > 0) {
      const { data: settings, error } = await supabaseAdmin.from("platform_settings").select("tv_billing_rate").single();
      if (error) throw new Error(error.message);
      if ((data.shopType === "hybrid" ? data.tvRate : data.rate) == null && settings?.tv_billing_rate == null) throw new Error("Set a TV price before adding paid slots");
    }
    const username = normalizeUsername(data.username);
    const { data: taken } = await supabaseAdmin.from("tenants").select("id").eq("slug", username).maybeSingle();
    if (taken) throw new Error("That username is already used by another shop");
    const { data: u, error } = await supabaseAdmin.auth.admin.createUser({
      email: `${username}@${USERNAME_DOMAIN}`,
      password: data.password,
      email_confirm: true,
      user_metadata: { shop_name: data.name, name: data.ownerName || data.name, phone: data.phone ?? "" },
    });
    if (error || !u.user) throw new Error(error?.message ?? "Could not create login");
    const { data: prof } = await supabaseAdmin.from("profiles").select("tenant_id").eq("id", u.user.id).single();
    if (!prof) throw new Error("Shop record was not created");
    await supabaseAdmin.from("profiles").update({ must_change_password: true }).eq("id", u.user.id);
    const { error: e2 } = await supabaseAdmin.from("tenants").update({
      slug: username, plan: data.plan, prepaid_remaining: 0, license_expiry: data.licenseExpiry,
      brand_color: data.brandColor ?? null, logo_url: data.logoUrl || null, phone: data.phone || null,
      shop_type: data.shopType, tv_test_shop: data.shopType === "tv" && data.tvTestShop,
      billing_rate: data.shopType !== "tv" ? data.rate ?? null : null,
      tv_billing_rate: data.shopType === "tv" ? data.rate ?? null : data.shopType === "hybrid" ? data.tvRate ?? null : null,
    }).eq("id", prof.tenant_id);
    if (e2) throw new Error(e2.message);
    if (data.initialPhones > 0) {
      const { data: settings, error: settingsError } = await supabaseAdmin.from("platform_settings").select("billing_rate, tv_billing_rate").single();
      if (settingsError) throw new Error(settingsError.message);
      const tv = data.shopType === "tv";
      const rate = tv ? data.rate ?? settings?.tv_billing_rate : effectiveRate(data.rate, Number(settings?.billing_rate));
      if (rate == null) throw new Error("Set a TV price before adding paid slots");
      const { error: topupError } = tv ? await supabaseAdmin.rpc("add_tv_topup", {
        p_id: crypto.randomUUID(), p_tenant: prof.tenant_id, p_slots: data.initialPhones,
        p_rate: rate, p_reference: "Initial prepaid allowance", p_recorded_by: context.userId,
      }) : await supabaseAdmin.rpc("add_phone_topup", {
        p_id: crypto.randomUUID(), p_tenant: prof.tenant_id, p_phones: data.initialPhones,
        p_rate: rate, p_reference: "Initial prepaid allowance", p_recorded_by: context.userId,
      });
      if (topupError) throw new Error(topupError.message);
    }
    if (data.shopType === "hybrid" && data.initialTvs > 0) {
      const { data: settings, error } = await supabaseAdmin.from("platform_settings").select("tv_billing_rate").single();
      if (error) throw new Error(error.message);
      const rate = data.tvRate ?? settings?.tv_billing_rate;
      if (rate == null) throw new Error("Set a TV price before adding paid slots");
      const { error: topupError } = await supabaseAdmin.rpc("add_tv_topup", {
        p_id: crypto.randomUUID(), p_tenant: prof.tenant_id, p_slots: data.initialTvs, p_rate: rate,
        p_reference: "Initial prepaid allowance", p_recorded_by: context.userId,
      });
      if (topupError) throw new Error(topupError.message);
    }
    return { tenantId: prof.tenant_id, slug: username };
  });

export const updateShop = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      tenantId: z.string().uuid(),
      action: z.enum(["renew", "suspend", "reactivate", "brand"]),
      brandColor: hex.optional(),
      logoUrl: z.string().max(200000).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: t } = await supabaseAdmin.from("tenants").select("license_expiry").eq("id", data.tenantId).single();
    if (!t) throw new Error("Shop not found");
    const patch: Record<string, unknown> = {};
    if (data.action === "renew") patch["license_expiry"] = renewOneYear(t.license_expiry, new Date().toISOString().slice(0, 10));
    if (data.action === "suspend") patch["status"] = "suspended";
    if (data.action === "reactivate") patch["status"] = "active";
    if (data.action === "brand") {
      if (data.brandColor) patch["brand_color"] = data.brandColor;
      if (data.logoUrl !== undefined) patch["logo_url"] = data.logoUrl || null;
    }
    const { error } = await supabaseAdmin.from("tenants").update(patch as never).eq("id", data.tenantId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const getShopDeleteInfo = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ tenantId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const info = await shopDeleteInfo(supabaseAdmin, data.tenantId);
    return { isAdminShop: info.isAdminShop, activePhones: info.activePhones, customers: info.customers };
  });

export const deleteShop = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ tenantId: z.string().uuid(), typed: z.string().max(60), confirmActivePhones: z.boolean() }))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: shop, error } = await supabaseAdmin.from("tenants").select("id, slug").eq("id", data.tenantId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!shop) throw new Error("Shop not found");
    const info = await shopDeleteInfo(supabaseAdmin, data.tenantId);
    const blocked = deleteShopBlockReason({
      isAdminShop: info.isAdminShop || info.userIds.includes(context.userId), slug: shop.slug, typed: data.typed,
      activePhones: info.activePhones, activePhonesConfirmed: data.confirmActivePhones,
    });
    if (blocked) throw new Error(blocked);
    await deleteShopData(supabaseAdmin, data.tenantId, info.userIds, SHOP_DATA_DELETE_ORDER);
    return { ok: true };
  });

export const resetOwnerPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ tenantId: z.string().uuid(), password: z.string().min(8).max(72) }))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: profs } = await supabaseAdmin.from("profiles").select("id").eq("tenant_id", data.tenantId);
    const { data: roles } = await supabaseAdmin.from("user_roles").select("user_id").eq("role", "shop_owner").in("user_id", (profs ?? []).map((p) => p.id));
    const owner = roles?.[0];
    if (!owner) throw new Error("No owner login for this shop");
    const { error } = await supabaseAdmin.auth.admin.updateUserById(owner.user_id, { password: data.password });
    if (error) throw new Error(error.message);
    await supabaseAdmin.from("profiles").update({ must_change_password: true }).eq("id", owner.user_id);
    return { ok: true };
  });

export const savePlatformSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ apkUrl: z.string().url().startsWith("https://").or(z.literal("")), apkChecksum: z.string().trim().max(100) }))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("platform_settings").update({
      apk_url: data.apkUrl || null, apk_checksum: data.apkChecksum || null, updated_at: new Date().toISOString(),
    }).eq("id", true);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const getPrepaidBilling = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ offset: z.number().int().min(0).default(0) }))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [shops, topups, settings] = await Promise.all([
      supabaseAdmin.from("tenants").select("id, name, slug, prepaid_remaining, prepaid_used, test_device_id, billing_rate").in("shop_type", ["mobile", "hybrid"]).order("name").limit(1000),
      supabaseAdmin.from("phone_topups").select("id, tenant_id, phones, rate, amount, payment_reference, created_at, tenants(name)", { count: "exact" }).order("created_at", { ascending: false }).order("id").range(data.offset, data.offset + 49),
      supabaseAdmin.from("platform_settings").select("billing_rate, billing_payment_info").single(),
    ]);
    if (shops.error || topups.error || settings.error) throw new Error(shops.error?.message ?? topups.error?.message ?? settings.error?.message);
    return { rows: shops.data ?? [], topups: topups.data ?? [], topupCount: topups.count ?? 0, rate: Number(settings.data?.billing_rate ?? 200), paymentInfo: settings.data?.billing_payment_info ?? "" };
  });

export const addPhoneTopup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(phoneTopupInput)
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [settings, shop] = await Promise.all([
      supabaseAdmin.from("platform_settings").select("billing_rate").single(),
      supabaseAdmin.from("tenants").select("billing_rate").in("shop_type", ["mobile", "hybrid"]).eq("id", data.tenantId).maybeSingle(),
    ]);
    if (settings.error || !settings.data) throw new Error("Could not load the phone rate");
    if (shop.error) throw new Error(shop.error.message);
    if (!shop.data) throw new Error("Shop not found");
    const rate = effectiveRate(data.rate ?? shop.data.billing_rate, Number(settings.data.billing_rate));
    if (data.rate !== undefined && data.rate !== Number(shop.data.billing_rate ?? Number.NaN)) {
      const { error: saved } = await supabaseAdmin.from("tenants").update({ billing_rate: data.rate }).eq("id", data.tenantId);
      if (saved) throw new Error(saved.message);
    }
    const { data: remaining, error } = await supabaseAdmin.rpc("add_phone_topup", {
      p_id: data.requestId, p_tenant: data.tenantId, p_phones: data.phones, p_rate: rate,
      p_reference: data.reference, p_recorded_by: context.userId,
    });
    if (error) throw new Error(error.message);
    return { remaining, rate };
  });

export const saveBillingSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ rate: z.number().min(0).max(100000), paymentInfo: z.string().max(500) }))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("platform_settings").update({ billing_rate: data.rate, billing_payment_info: data.paymentInfo.trim() || null, updated_at: new Date().toISOString() }).eq("id", true);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
