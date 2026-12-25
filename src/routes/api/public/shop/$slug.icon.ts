import { cleanShopSlug } from "@/lib/shop-slug";
import { createFileRoute } from "@tanstack/react-router";

// Public, read-only: serves the shop's logo (stored as a small data URL) as an image.
export const Route = createFileRoute("/api/public/shop/$slug/icon")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async ({ params }) => {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data } = await supabaseAdmin.rpc("tenant_brand", { p_slug: cleanShopSlug(params.slug) });
        const m = data?.[0]?.logo_url?.match(/^data:(image\/[a-z+]+);base64,(.+)$/);
        if (!m || !m[1] || !m[2]) return new Response("Not found", { status: 404 });
        const bytes = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));
        return new Response(bytes, { headers: { "Content-Type": m[1], "Cache-Control": "public, max-age=300" } });
      },
    },
  },
});
