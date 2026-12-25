import { cleanShopSlug } from "@/lib/shop-slug";
import { createFileRoute } from "@tanstack/react-router";

// Public, read-only: a scalable app icon (shop logo or a lock in the brand color) so phones can install the admin app full-screen.
export const Route = createFileRoute("/api/public/shop/$slug/icon-svg")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async ({ params }) => {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data } = await supabaseAdmin.rpc("tenant_brand", { p_slug: cleanShopSlug(params.slug) });
        const t = data?.[0];
        if (!t) return new Response("Not found", { status: 404 });
        const color = /^#[0-9a-fA-F]{3,8}$/.test(t.brand_color ?? "") ? t.brand_color! : "#0f1b3d";
        const logo = /^data:image\/[a-z+]+;base64,[A-Za-z0-9+/=]+$/.test(t.logo_url ?? "") ? t.logo_url : null;
        const inner = logo
          ? `<image href="${logo}" x="0" y="0" width="512" height="512" preserveAspectRatio="xMidYMid slice"/>`
          : `<g fill="none" stroke="#fff" stroke-width="28" stroke-linecap="round" stroke-linejoin="round"><rect x="146" y="236" width="220" height="170" rx="24"/><path d="M196 236v-50a60 60 0 0 1 120 0v50"/></g>`;
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="${color}"/>${inner}</svg>`;
        return new Response(svg, { headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=300" } });
      },
    },
  },
});
