import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { enrollBlockReason } from "./license";
import { phoneTiming } from "./phone-timing";
import { bytesToHex, generateOfflineCode, sha256Hex, MAX_CODE_HOURS } from "./offline-code";

const rand = (n: number) => bytesToHex(crypto.getRandomValues(new Uint8Array(n)));
const LINK_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 chars, no 0/O/1/I
const LINK_TTL_MS = 60 * 60 * 1000;
const newLinkCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => LINK_ALPHABET[b & 31]).join("");

export const enrollDevice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      customerId: z.string().uuid(),
      brand: z.string().trim().max(60).optional(),
      model: z.string().trim().min(1).max(80),
      imei1: z.string().trim().regex(/^\d{14,16}$/, "IMEI must be 14-16 digits"),
      imei2: z.string().trim().regex(/^\d{14,16}$/).optional().or(z.literal("")),
    }),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: tenant } = await supabase.from("tenants").select("license_expiry, status, prepaid_remaining, shop_type").single();
    if (!tenant) throw new Error("Shop account is not active");
    if (tenant.shop_type !== "mobile" && tenant.shop_type !== "hybrid") throw new Error("Phone enrollment is only for Mobile shops");
    const block = enrollBlockReason(tenant, new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10));
    if (block) throw new Error(block);

    const { data: dev, error } = await supabase
      .from("devices")
      .insert({
        customer_id: data.customerId,
        brand: data.brand || null,
        model: data.model,
        imei1: data.imei1,
        imei2: data.imei2 || null,
      })
      .select("id")
      .single();
    if (error || !dev) throw new Error(error?.message ?? "Could not create device");

    // Secrets are reachable only by the server (no RLS policies on device_secrets).
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error: e2 } = await supabaseAdmin
      .from("device_secrets")
      .insert({ device_id: dev.id, secret_hex: rand(32), enroll_token: rand(24) });
    if (e2) throw new Error(e2.message);
    return { deviceId: dev.id };
  });

/** Builds the Android Device Owner provisioning QR payload for one device. */
export const getEnrollPayload = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ deviceId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    let { data: dev } = await supabase.from("devices").select("id, customer_id, tenant_id, device_type, is_test").eq("id", data.deviceId).single();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (!dev) {
      const { assertSuperAdmin } = await import("./admin.server");
      await assertSuperAdmin(context.supabase, context.userId);
      const candidate = await supabaseAdmin.from("devices").select("id,customer_id,tenant_id,device_type,is_test").eq("id",data.deviceId).eq("device_type","tv").eq("is_test",true).single();
      dev = candidate.data;
    }
    if (!dev) throw new Error("Device not found");
    const { data: tenant } = await supabaseAdmin
      .from("tenants")
      .select("name, phone, support_phone, apk_url, apk_checksum, status, tv_test_shop, easypaisa_title, easypaisa_number, jazzcash_title, jazzcash_number, raast_title, raast_number")
      .eq("id",dev.tenant_id).single();
    if (!tenant || tenant.status !== "active") throw new Error("Shop account is not active");
    const { data: ps } = await supabaseAdmin.from("platform_settings").select("apk_url, apk_checksum, tv_apk_url, tv_apk_checksum").maybeSingle();
    const tv = dev.device_type === "tv";
    if (tv && dev.is_test && !tenant.tv_test_shop) throw new Error("TV test shop required");
    const apkUrl = tv ? ps?.tv_apk_url : tenant.apk_url || ps?.apk_url;
    const apkChecksum = tv ? ps?.tv_apk_checksum : tenant.apk_checksum || ps?.apk_checksum;
    if (!tv && (!apkUrl || !apkChecksum))
      throw new Error("The lock app link is not set up yet. Ask Lockbizz support.");
    const { data: ct } = await supabaseAdmin
      .from("contracts")
      .select("installments(due_date, amount, paid_amount, status, seq_no)")
      .eq("device_id", dev.id)
      .eq("status", "active")
      .maybeSingle();
    const next = ct?.installments
      ?.filter((i) => i.status !== "paid")
      .sort((a, b) => a.seq_no - b.seq_no)[0];

    const { data: sec } = await supabaseAdmin
      .from("device_secrets")
      .select("secret_hex, enroll_token, link_code, link_code_expires_at")
      .eq("device_id", dev.id)
      .single();
    if (!sec) throw new Error("Device secret missing");

    // Backup for phones where Android drops the QR details: a one-time code typed into the app.
    let linkCode = sec.link_code;
    const fresh = sec.link_code_expires_at && new Date(sec.link_code_expires_at).getTime() - Date.now() > 10 * 60 * 1000;
    if (!linkCode || !fresh) {
      linkCode = newLinkCode();
      const { error: le } = await supabaseAdmin
        .from("device_secrets")
        .update({ link_code: linkCode, link_code_expires_at: new Date(Date.now() + LINK_TTL_MS).toISOString() })
        .eq("device_id", dev.id);
      if (le) throw new Error(le.message);
    }

    const payload = {
      "android.app.extra.PROVISIONING_DEVICE_ADMIN_COMPONENT_NAME": tv ? "pk.lockbizz.tv/pk.lockbizz.app.LockbizzAdminReceiver" : "pk.lockbizz.app/.LockbizzAdminReceiver",
      "android.app.extra.PROVISIONING_DEVICE_ADMIN_PACKAGE_DOWNLOAD_LOCATION": apkUrl,
      "android.app.extra.PROVISIONING_DEVICE_ADMIN_SIGNATURE_CHECKSUM": apkChecksum,
      "android.app.extra.PROVISIONING_SKIP_ENCRYPTION": false,
      "android.app.extra.PROVISIONING_LEAVE_ALL_SYSTEM_APPS_ENABLED": true,
      "android.app.extra.PROVISIONING_ADMIN_EXTRAS_BUNDLE": {
        device_type: dev.device_type,
        wallets: [["easypaisa","Easypaisa",tenant.easypaisa_title,tenant.easypaisa_number],["jazzcash","JazzCash",tenant.jazzcash_title,tenant.jazzcash_number],["raast","Raast / Bank",tenant.raast_title,tenant.raast_number]].filter(w=>!!w[3]).map(w=>({id:w[0],label:w[1],title:w[2]??"",number:w[3]??""})),
        device_id: dev.id,
        enroll_token: sec.enroll_token,
        device_secret: sec.secret_hex,
        shop_name: tenant.name,
        support_phone: tenant.support_phone ?? tenant.phone ?? "",
        due_date_millis: next ? new Date(next.due_date + "T00:00:00+05:00").getTime() : 0,
        due_amount: next ? String(Math.round(Number(next.amount) - Number(next.paid_amount))) : "0",
        ...phoneTiming(),
      },
    };
    return { json: JSON.stringify(payload), linkCode: `${linkCode.slice(0, 5)}-${linkCode.slice(5)}` };
  });

export const generateUnlockCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      deviceId: z.string().uuid(),
      action: z.enum(["unlock", "release", "extend"]),
      hours: z.number().int().min(1).max(MAX_CODE_HOURS),
    }),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: dev } = await supabase.from("devices").select("id, tenant_id").eq("id", data.deviceId).single();
    if (!dev) throw new Error("Device not found");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: sec } = await supabaseAdmin.from("device_secrets").select("secret_hex").eq("device_id", dev.id).single();
    if (!sec) throw new Error("Device secret missing");

    const { data: last } = await supabase
      .from("unlock_codes")
      .select("counter")
      .eq("device_id", dev.id)
      .order("counter", { ascending: false })
      .limit(1);
    const counter = last?.length ? Number(last[0]?.counter ?? -1) + 1 : 0;
    const expiryHour = Math.floor(Date.now() / 3_600_000) + data.hours;
    const code = await generateOfflineCode(sec.secret_hex, dev.id, counter, expiryHour, data.action);

    const { error } = await supabase.from("unlock_codes").insert({
      device_id: dev.id,
      counter,
      action: data.action,
      code_hash: await sha256Hex(code),
      expires_at: new Date(expiryHour * 3_600_000).toISOString(),
      generated_by: userId,
    });
    if (error) throw new Error(error.message);
    return { code, expiresAt: new Date(expiryHour * 3_600_000).toISOString() };
  });

/** Adds the shop's one free test phone (no customer, never billed). */
export const createTestDevice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase } = context;
    const { data: tenant } = await supabase.from("tenants").select("id, status, test_device_id, shop_type").single();
    if (!tenant || tenant.status !== "active") throw new Error("Shop account is not active");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (tenant.shop_type !== "mobile" && tenant.shop_type !== "hybrid") throw new Error("Ask Super Admin to create a TV compatibility test");
    if (tenant.test_device_id) {
      // Only the super admin's own shop may create more than one test phone.
      // Asked as the signed-in user, like every other super admin check: the service key may lack access to has_role on a self-hosted database.
      const { data: isAdmin, error: roleError } = await supabase.rpc("has_role", { _user_id: context.userId, _role: "super_admin" });
      if (roleError) throw new Error(`Could not check your super admin account: ${roleError.message}`);
      if (!isAdmin) throw new Error("Your shop has already used its free test phone.");
    }
    // The database atomically reserves the one test phone without using a paid slot.
    const { data: dev, error } = await supabaseAdmin
      .from("devices")
      .insert({ tenant_id: tenant.id, model: "Test phone", brand: "Lockbizz", is_test: true })
      .select("id")
      .single();
    if (error || !dev) throw new Error(error?.message ?? "Could not create test phone");
    const { error: e2 } = await supabaseAdmin
      .from("device_secrets")
      .insert({ device_id: dev.id, secret_hex: rand(32), enroll_token: rand(24) });
    if (e2) throw new Error(e2.message);
    return { deviceId: dev.id };
  });
