import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { phoneTiming } from "@/lib/phone-timing";

const Body = z.object({ code: z.string().max(40), device_type: z.enum(["phone","tv"]).optional() });

/**
 * Backup enrollment: the phone app sends the one-time link code shown next to the setup QR
 * and gets the same details the QR carries. The code itself is the caller's proof: 10 random
 * characters, single use, 1-hour expiry, only for a phone that has never checked in.
 */
export const Route = createFileRoute("/api/public/device/v1/link")({
  staticData: { sitemap: false },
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
          .select("id, tenant_id, last_seen_at, enrollment_status, deleted_at, device_type")
          .eq("id", sec.device_id)
          .maybeSingle();
        if (!dev || (parsed.data.device_type && parsed.data.device_type !== dev.device_type) || dev.last_seen_at || dev.deleted_at || dev.enrollment_status === "released") return notFound();

        const { data: tenant } = await supabaseAdmin
          .from("tenants")
          .select("name, phone, support_phone, status, easypaisa_title, easypaisa_number, jazzcash_title, jazzcash_number, raast_title, raast_number")
          .eq("id", dev.tenant_id)
          .single();
        if (!tenant || tenant.status !== "active") return notFound();

        const {data:ct}=await supabaseAdmin.from("contracts").select("installments(due_date,amount,paid_amount,status,seq_no)").eq("device_id",dev.id).eq("status","active").maybeSingle();
        const next=ct?.installments?.filter(i=>i.status!=="paid").sort((a,b)=>a.seq_no-b.seq_no)[0];
        return Response.json({
          device_type:dev.device_type,
          due_date_millis:next?new Date(next.due_date+"T00:00:00+05:00").getTime():0,
          due_amount:next?String(Math.round(Number(next.amount)-Number(next.paid_amount))):"0",
          wallets:[["easypaisa","Easypaisa",tenant.easypaisa_title,tenant.easypaisa_number],["jazzcash","JazzCash",tenant.jazzcash_title,tenant.jazzcash_number],["raast","Raast / Bank",tenant.raast_title,tenant.raast_number]].filter(w=>!!w[3]).map(w=>({id:w[0],label:w[1],title:w[2]??"",number:w[3]??""})),
          device_id: dev.id,
          enroll_token: sec.enroll_token,
          device_secret: sec.secret_hex,
          shop_name: tenant.name,
          support_phone: tenant.support_phone ?? tenant.phone ?? "",
          ...phoneTiming(),
        });
      },
    },
  },
});
