import { createFileRoute } from "@tanstack/react-router";

/**
 * Hands the signed-in shop the official TV app file, so the dashboard can put it on a TV over USB.
 * The browser cannot read the saved download link itself (other sites refuse cross-site reads),
 * so the file is passed through here without being held in memory.
 */
export const Route = createFileRoute("/api/tv-apk")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const auth = request.headers.get("authorization") ?? "";
        const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
        if (token.split(".").length !== 3) return new Response("Unauthorized", { status: 401 });

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: who, error: authError } = await supabaseAdmin.auth.getClaims(token);
        if (authError || !who?.claims.sub) return new Response("Unauthorized", { status: 401 });

        const { data: settings } = await supabaseAdmin.from("platform_settings").select("tv_apk_url").single();
        const url = settings?.tv_apk_url?.trim() ?? "";
        if (!url.startsWith("https://")) return new Response("No TV app link saved", { status: 404 });

        let upstream: Response;
        try {
          upstream = await fetch(url, { redirect: "follow" });
        } catch {
          return new Response("TV app download failed", { status: 502 });
        }
        if (!upstream.ok || !upstream.body) return new Response("TV app download failed", { status: 502 });

        const headers = new Headers({ "Content-Type": "application/vnd.android.package-archive", "Cache-Control": "private, no-store" });
        const length = upstream.headers.get("content-length");
        if (length) headers.set("Content-Length", length);
        return new Response(upstream.body, { headers });
      },
    },
  },
});
