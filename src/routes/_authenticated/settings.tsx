import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/brand";
import { supabase } from "@/integrations/supabase/client";
import { shopLabel } from "@/lib/shop-type";
import { fmtDate } from "@/lib/format";
import { useServerFn } from "@tanstack/react-start";
import { getShopAppDownload } from "@/lib/tv.functions";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/settings")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Settings — Lockbizz" },
      { name: "description", content: "Edit your Lockbizz shop details, WhatsApp contact number and payment accounts shown on locked phones." },
      { property: "og:title", content: "Settings — Lockbizz" },
      { property: "og:description", content: "Edit your Lockbizz shop details, WhatsApp contact number and payment accounts shown on locked phones." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const { t } = useI18n();
  const download=useServerFn(getShopAppDownload);
  const app=useQuery({queryKey:["shop-app"],queryFn:()=>download()});
  const qc = useQueryClient();
  const { data: tenant } = useQuery({
    queryKey: ["tenant-full"],
    queryFn: async () => (await supabase.from("tenants").select("*").single()).data,
  });
  const EMPTY = { name: "", phone: "", support_phone: "", easypaisa_title: "", easypaisa_number: "", jazzcash_title: "", jazzcash_number: "", raast_title: "", raast_number: "" };
  const [f, setF] = useState(EMPTY);
  useEffect(() => {
    if (tenant) setF({
      name: tenant.name ?? "", phone: tenant.phone ?? "", support_phone: tenant.support_phone ?? "",
      easypaisa_title: tenant.easypaisa_title ?? "", easypaisa_number: tenant.easypaisa_number ?? "",
      jazzcash_title: tenant.jazzcash_title ?? "", jazzcash_number: tenant.jazzcash_number ?? "",
      raast_title: tenant.raast_title ?? "", raast_number: tenant.raast_number ?? "",
    });
  }, [tenant]);
  const s = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  const save = useMutation({
    mutationFn: async () => {
      if (!tenant) throw new Error("Shop not found");
      const { error } = await supabase.from("tenants").update({
        name: f.name, phone: f.phone || null, support_phone: f.support_phone || null,
        easypaisa_title: f.easypaisa_title || null, easypaisa_number: f.easypaisa_number || null,
        jazzcash_title: f.jazzcash_title || null, jazzcash_number: f.jazzcash_number || null,
        raast_title: f.raast_title || null, raast_number: f.raast_number || null,
      }).eq("id", tenant.id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Saved"); qc.invalidateQueries({ queryKey: ["tenant"] }); qc.invalidateQueries({ queryKey: ["tenant-full"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <>
      <PageHeader title={t("settings")} />
      <div className="grid max-w-2xl gap-6">
        <div className="lb-card space-y-4 p-5">
          <h2 className="font-display text-lg font-bold">Shop</h2>
          <div className="space-y-1.5"><Label>Shop name (shown on the lock screen)</Label><Input value={f.name} onChange={s("name")} /></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5"><Label htmlFor="shop-phone">Shop phone</Label><Input id="shop-phone" type="tel" value={f.phone} onChange={s("phone")} /></div>
            <div className="space-y-1.5"><Label htmlFor="shop-whatsapp">WhatsApp / support number</Label><Input id="shop-whatsapp" type="tel" placeholder="+92 3xx xxxxxxx" value={f.support_phone} onChange={s("support_phone")} /></div>
          </div>
        </div>

        <div className="lb-card space-y-4 p-5">
          <h2 className="font-display text-lg font-bold">Payment accounts</h2>
          <p className="text-sm text-muted-foreground">
            Customers pay your accounts directly. Easypaisa appears on the lock screen when set. Check the payment and record it in the dashboard.
          </p>
          {([
            ["easypaisa", "Easypaisa"],
            ["jazzcash", "JazzCash"],
            ["raast", "Raast / Bank"],
          ] as const).map(([k, label]) => (
            <div key={k} className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5"><Label htmlFor={`${k}-title`}>{label} account title</Label><Input id={`${k}-title`} value={f[`${k}_title`]} onChange={s(`${k}_title`)} placeholder="e.g. Raza Mobile Zone" /></div>
              <div className="space-y-1.5"><Label htmlFor={`${k}-number`}>{label} account number</Label><Input id={`${k}-number`} inputMode="numeric" value={f[`${k}_number`]} onChange={s(`${k}_number`)} placeholder={k === "raast" ? "IBAN or Raast ID" : "03xx xxxxxxx"} /></div>
            </div>
          ))}
        </div>

        {app.data && (app.data.type === "hybrid" ? [["Mobile", app.data.mobileUrl], ["TV", app.data.tvUrl]] : [[app.data.type === "tv" ? "TV" : "Mobile", app.data.url]]).map(([label, url]) => <div key={label} className="lb-card space-y-2 p-5"><h2 className="font-display text-lg font-bold">{label} lock app</h2>{url ? <a href={url} target="_blank" rel="noreferrer" className="text-primary underline">Download {label} APK</a> : <p className="text-sm text-muted-foreground">The super admin has not set the {label} app download yet.</p>}</div>)}
        <Button className="w-fit" onClick={() => save.mutate()} disabled={save.isPending || !tenant}>Save settings</Button>

        {tenant && (
          <div className="lb-card p-5 text-sm">
            <h2 className="mb-2 font-display text-lg font-bold">License</h2>
            <p>{shopLabel(tenant.shop_type)} · Plan <b className="capitalize">{tenant.plan}</b> · <b>{tenant.shop_type === "tv" ? tenant.tv_prepaid_remaining : tenant.prepaid_remaining}</b> paid {tenant.shop_type === "tv" ? "TV" : "phone"} slots remaining{tenant.shop_type === "hybrid" && <> · <b>{tenant.tv_prepaid_remaining}</b> paid TV slots remaining</>} · valid until <b>{fmtDate(tenant.license_expiry)}</b></p>
          </div>
        )}
      </div>
    </>
  );
}
