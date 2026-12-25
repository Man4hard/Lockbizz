import { cleanShopSlug } from "@/lib/shop-slug";
import { createFileRoute } from "@tanstack/react-router";

// Public, read-only: returns only the shop's display name and color for the installable admin app.
export const Route = createFileRoute("/api/public/shop/$slug/manifest")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async ({ params }) => {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data } = await supabaseAdmin.rpc("tenant_brand", { p_slug: cleanShopSlug(params.slug) });
        const t = data?.[0];
        if (!t) return new Response("Not found", { status: 404 });
        const color = t.brand_color ?? "#0f1b3d";
        return Response.json(
          {
            name: `${t.name} Admin`,
            short_name: t.name.slice(0, 12),
            start_url: `/s/${t.slug}`,
            scope: "/",
            display: "standalone",
            background_color: color,
            theme_color: color,
            id: `/s/${t.slug}`,
            orientation: "portrait",
            icons: [
              ...(t.logo_url ? [{ src: `/api/public/shop/${t.slug}/icon`, sizes: "192x192", type: "image/png", purpose: "any" }] : []),
              { src: `/api/public/shop/${t.slug}/icon-svg`, sizes: "any", type: "image/svg+xml", purpose: "any" },
              { src: `/api/public/shop/${t.slug}/icon-svg`, sizes: "512x512", type: "image/svg+xml", purpose: "maskable" },
            ],
          },
          { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=300" } },
        );
      },
    },
  },
});
