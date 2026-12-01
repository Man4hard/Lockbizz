import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertSuperAdmin } from "./admin.server";
import { normalizeUsername, renewOneYear, USERNAME_DOMAIN } from "./license";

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
    const [{ data: shops }, { data: devs }, { data: settings }] = await Promise.all([
      supabaseAdmin.from("tenants").select("id, name, slug, phone, plan, device_quota, license_expiry, status, brand_color, logo_url, created_at, test_device_id").order("created_at", { ascending: false }),
      supabaseAdmin.from("devices").select("tenant_id").is("deleted_at", null),
      supabaseAdmin.from("platform_settings").select("apk_url, apk_checksum").maybeSingle(),
    ]);
    const used: Record<string, number> = {};
    for (const d of devs ?? []) used[d.tenant_id] = (used[d.tenant_id] ?? 0) + 1;
    return {
      shops: (shops ?? []).map((s) => ({ ...s, devices_used: used[s.id] ?? 0 })),
      settings: { apk_url: settings?.apk_url ?? "", apk_checksum: settings?.apk_checksum ?? "" },
    };
  });

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export const createShop = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      name: z.string().trim().min(2).max(80),
      ownerName: z.string().trim().max(80).optional(),
      phone: z.string().trim().max(20).optional(),
      username: z.string().trim().min(3).max(30).regex(/^[a-zA-Z0-9-]+$/, "Letters, numbers and - only"),
      password: z.string().min(8).max(72),
      plan: z.string().trim().min(1).max(30),
      deviceQuota: z.number().int().min(1).max(100000),
      licenseExpiry: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      brandColor: hex.optional(),
      logoUrl: z.string().max(200000).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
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
      slug: username, plan: data.plan, device_quota: data.deviceQuota, license_expiry: data.licenseExpiry,
      brand_color: data.brandColor ?? null, logo_url: data.logoUrl || null, phone: data.phone || null,
    }).eq("id", prof.tenant_id);
    if (e2) throw new Error(e2.message);
    return { tenantId: prof.tenant_id, slug: username };
  });

export const updateShop = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      tenantId: z.string().uuid(),
      action: z.enum(["renew", "limit", "suspend", "reactivate", "brand"]),
      deviceQuota: z.number().int().min(1).max(100000).optional(),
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
    if (data.action === "limit" && data.deviceQuota) patch["device_quota"] = data.deviceQuota;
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

const monthStr = z.string().regex(/^\d{4}-\d{2}$/);

export const getBilling = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ month: monthStr }))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { monthRangePk, billAmount, billablePhonesByShop } = await import("./billing");
    const { start, end } = monthRangePk(data.month);
    const monthDate = `${data.month}-01`;
    const [{ data: shops }, { data: devs }, { data: bills }, { data: settings }] = await Promise.all([
      supabaseAdmin.from("tenants").select("id, name, slug, phone, support_phone, test_device_id").order("name"),
      supabaseAdmin.from("devices").select("id, tenant_id").gte("created_at", start).lt("created_at", end),
      supabaseAdmin.from("shop_bills").select("tenant_id, phones, rate, amount, status, paid_at").eq("month", monthDate),
      supabaseAdmin.from("platform_settings").select("billing_rate, billing_payment_info").maybeSingle(),
    ]);
    const rate = Number(settings?.billing_rate ?? 200);
    const count = billablePhonesByShop(devs ?? [], (shops ?? []).map((s) => s.test_device_id));
    const rows = (shops ?? []).map((s) => {
      const bill = (bills ?? []).find((b) => b.tenant_id === s.id);
      const phones = bill?.status === "paid" ? bill.phones : count[s.id] ?? 0;
      const r = bill?.status === "paid" ? Number(bill.rate) : rate;
      return { id: s.id, name: s.name, slug: s.slug, phone: s.phone ?? s.support_phone ?? "", phones, rate: r, amount: billAmount(phones, r), status: bill?.status === "paid" ? "paid" : "pending", paid_at: bill?.paid_at ?? null, hasTestPhone: !!s.test_device_id };
    });
    return { rows, rate, paymentInfo: settings?.billing_payment_info ?? "" };
  });

export const setBillStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ tenantId: z.string().uuid(), month: monthStr, paid: z.boolean() }))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { monthRangePk, billAmount } = await import("./billing");
    const { start, end } = monthRangePk(data.month);
    const [{ data: devs }, { data: settings }, { data: shop }] = await Promise.all([
      supabaseAdmin.from("devices").select("id, tenant_id").eq("tenant_id", data.tenantId).gte("created_at", start).lt("created_at", end),
      supabaseAdmin.from("platform_settings").select("billing_rate").maybeSingle(),
      supabaseAdmin.from("tenants").select("test_device_id").eq("id", data.tenantId).maybeSingle(),
    ]);
    const { billablePhonesByShop } = await import("./billing");
    const rate = Number(settings?.billing_rate ?? 200);
    const phones = billablePhonesByShop(devs ?? [], [shop?.test_device_id])[data.tenantId] ?? 0;
    const { error } = await supabaseAdmin.from("shop_bills").upsert({
      tenant_id: data.tenantId, month: `${data.month}-01`, phones, rate, amount: billAmount(phones, rate),
      status: data.paid ? "paid" : "pending", paid_at: data.paid ? new Date().toISOString() : null, updated_at: new Date().toISOString(),
    }, { onConflict: "tenant_id,month" });
    if (error) throw new Error(error.message);
    return { ok: true };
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
