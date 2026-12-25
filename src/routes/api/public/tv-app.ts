import { createFileRoute } from "@tanstack/react-router";

/**
 * Tells the Lockbizz TV Helper phone app where the official TV app file is and which checksum it must match.
 * Both values are already public (the link is a public download), so no sign-in is needed and nothing else is returned.
 */
export const Route = createFileRoute("/api/public/tv-app")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async () => {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data } = await supabaseAdmin.from("platform_settings").select("tv_apk_url, tv_apk_checksum").single();
        const url = data?.tv_apk_url?.trim() ?? "";
        if (!url.startsWith("https://")) return Response.json({ error: "No TV app link saved" }, { status: 404 });
        return Response.json(
          { url, checksum: data?.tv_apk_checksum?.trim() || null },
          { headers: { "Cache-Control": "public, max-age=300" } },
        );
      },
    },
  },
});
