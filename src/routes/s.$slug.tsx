import { cleanShopSlug } from "@/lib/shop-slug";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Lock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { loginEmail } from "@/lib/license";

export const Route = createFileRoute("/s/$slug")({
  staticData: { sitemap: false },
  head: ({ params }) => ({
    meta: [
      { title: "Shop sign in — Lockbizz" },
      { name: "description", content: "Sign in to your shop's installment admin app." },
      { property: "og:title", content: "Shop sign in — Lockbizz" },
      { property: "og:description", content: "Sign in to your shop's installment admin app." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
    ],
    links: [
      { rel: "manifest", href: `/api/public/shop/${cleanShopSlug(params.slug)}/manifest` },
      { rel: "apple-touch-icon", href: `/api/public/shop/${cleanShopSlug(params.slug)}/icon` },
    ],
  }),
  component: ShopSignIn,
});

function ShopSignIn() {
  const slug = cleanShopSlug(Route.useParams().slug);
  const nav = useNavigate();
  const { data: brand, isLoading } = useQuery({
    queryKey: ["brand", slug],
    queryFn: async () => (await supabase.rpc("tenant_brand", { p_slug: slug })).data?.[0] ?? null,
  });
  const [u, setU] = useState(slug);
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: loginEmail(u), password: pw });
    setBusy(false);
    if (error) { toast.error("Wrong username or password"); return; }
    nav({ to: "/dashboard" });
  }

  const color = brand?.brand_color ?? undefined;
  return (
    <div className="grid min-h-screen place-items-center p-6 [background:var(--gradient-hero)]">
      <form onSubmit={submit} className="lb-card w-full max-w-sm space-y-5 p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          {brand?.logo_url ? (
            <img src={brand.logo_url} alt={`${brand.name} logo`} className="size-20 rounded-2xl object-cover" />
          ) : (
            <span className="grid size-16 place-items-center rounded-2xl bg-primary text-primary-foreground" style={color ? { backgroundColor: color } : undefined}>
              <Lock className="size-7" />
            </span>
          )}
          <h1 className="font-display text-2xl font-bold">{isLoading ? "…" : brand?.name ?? "Shop not found"}</h1>
          <p className="text-xs text-muted-foreground">Installment admin · powered by Lockbizz</p>
        </div>
        {brand && (
          <>
            <div className="space-y-1.5"><Label htmlFor="u">Username</Label><Input id="u" autoCapitalize="none" autoComplete="username" required value={u} onChange={(e) => setU(e.target.value)} /></div>
            <div className="space-y-1.5"><Label htmlFor="pw">Password</Label><Input id="pw" type="password" autoComplete="current-password" required value={pw} onChange={(e) => setPw(e.target.value)} /></div>
            <Button type="submit" className="w-full" disabled={busy} style={color ? { backgroundColor: color } : undefined}>{busy ? "Please wait…" : "Sign in"}</Button>
            <p className="text-center text-xs text-muted-foreground">To open it like a real app without the browser bar: Chrome menu ⋮ → "Install app" / "Add to Home screen" (iPhone: Safari Share → "Add to Home Screen"), then open it from the new icon.</p>
          </>
        )}
      </form>
    </div>
  );
}
