import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const Body = z.object({ code: z.string().max(40) });

/**
 * Backup enrollment: the phone app sends the one-time link code shown next to the setup QR
 * and gets the same details the QR carries. The code itself is the caller's proof: 10 random
 * characters, single use, 1-hour expiry, only for a phone that has never checked in.
 */
export const Route = createFileRoute("/api/public/device/v1/link")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const notFound = () => Response.json({ error: "Code not valid or expired" }, { status: 404 });
        let parsed;
        try {
          parsed = Body.safeParse(await request.json());
        } catch {
          return Response.json({ error: "invalid json" }, { status: 400 });
        }
        if (!parsed.success) return Response.json({ error: "invalid body" }, { status: 400 });
        const code = parsed.data.code.toUpperCase().replace(/[^A-Z0-9]/g, "");
        if (!/^[A-Z2-9]{10}$/.test(code)) return notFound();

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const now = new Date().toISOString();
        // Atomically consume the code so it can be used only once.
        const { data: sec } = await supabaseAdmin
          .from("device_secrets")
          .update({ link_code: null, link_code_expires_at: null })
          .eq("link_code", code)
          .gt("link_code_expires_at", now)
          .select("device_id, secret_hex, enroll_token")
          .maybeSingle();
        if (!sec) return notFound();

        const { data: dev } = await supabaseAdmin
          .from("devices")
          .select("id, tenant_id, last_seen_at, enrollment_status, deleted_at")
          .eq("id", sec.device_id)
          .maybeSingle();
        if (!dev || dev.last_seen_at || dev.deleted_at || dev.enrollment_status === "released") return notFound();

        const [{ data: tenant }, { data: ct }] = await Promise.all([
          supabaseAdmin.from("tenants").select("name, phone, support_phone, status").eq("id", dev.tenant_id).single(),
          supabaseAdmin.from("contracts").select("grace_days").eq("device_id", dev.id).maybeSingle(),
        ]);
        if (!tenant || tenant.status !== "active") return notFound();

        return Response.json({
          device_id: dev.id,
          enroll_token: sec.enroll_token,
          device_secret: sec.secret_hex,
          shop_name: tenant.name,
          support_phone: tenant.support_phone ?? tenant.phone ?? "",
          grace_days: ct?.grace_days ?? 2,
        });
      },
    },
  },
});
