import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { TvTopupDialog, type TvTopupShop } from "@/components/TvTopupDialog";
import { shopLabel, type ShopType } from "@/lib/shop-type";
import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { Copy, Plus, QrCode, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PhoneTopupDialog, type TopupShop } from "@/components/PhoneTopupDialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState, PageHeader, StatusBadge } from "@/components/brand";
import {
  amISuperAdmin, createShop, deleteShop, getShopDeleteInfo, listShops, resetOwnerPassword, savePlatformSettings, updateShop,
} from "@/lib/admin.functions";
import { fmtDate, money } from "@/lib/format";
import { billAmount, effectiveRate } from "@/lib/billing";
import { deleteConfirmWord, deleteShopBlockReason } from "@/lib/shop-delete";
import { TestSoftwareButton } from "@/components/TestPhoneDialog";
import { saveTvSettings } from "@/lib/tv.functions";

export const Route = createFileRoute("/_authenticated/admin")({
  staticData: { sitemap: false },
  validateSearch: (s: Record<string, unknown>): { type?: string } => typeof s["type"] === "string" ? { type: s["type"] } : {},
  head: () => ({
    meta: [
      { title: "Super Admin — Lockbizz" },
      { name: "description", content: "Create shops, manage licenses and phone limits, and share each shop's admin app." },
      { property: "og:title", content: "Super Admin — Lockbizz" },
      { property: "og:description", content: "Create shops, manage licenses and phone limits, and share each shop's admin app." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AdminPage,
});

async function resizeLogo(file: File): Promise<string> {
  const img = await createImageBitmap(file);
  const c = document.createElement("canvas");
  c.width = c.height = 192;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("Could not resize logo");
  const s = Math.min(img.width, img.height);
  ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 192, 192);
  return c.toDataURL("image/png");
}

const inOneYear = () => { const d = new Date(); d.setFullYear(d.getFullYear() + 1); return d.toISOString().slice(0, 10); };

function AdminPage() {
  const qc = useQueryClient();
  const who = useQuery({ queryKey: ["am-super-admin"], queryFn: () => amISuperAdmin() });
  const list = useServerFn(listShops);
  const { data, isLoading } = useQuery({ queryKey: ["admin-shops"], queryFn: () => list(), enabled: !!who.data?.isSuperAdmin });
  const upd = useServerFn(updateShop);
  const reset = useServerFn(resetOwnerPassword);
  const act = useMutation({
    mutationFn: (v: Parameters<typeof upd>[0]["data"]) => upd({ data: v }),
    onSuccess: () => { toast.success("Saved"); qc.invalidateQueries({ queryKey: ["admin-shops"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const [newOpen, setNewOpen] = useState(false);
  const [tvTopupShop, setTvTopupShop] = useState<TvTopupShop | null>(null);
  const { type } = Route.useSearch();
  const filter = type === "mobile" || type === "tv" || type === "hybrid" ? type : "all";
  const [topupShop, setTopupShop] = useState<TopupShop | null>(null);
  const [qrFor, setQrFor] = useState<string | null>(null);
  const [deleteFor, setDeleteFor] = useState<{ id: string; name: string; slug: string | null } | null>(null);

  if (who.isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (!who.data?.isSuperAdmin) return <EmptyState>This page is only for the Lockbizz super admin.</EmptyState>;

  const linkFor = (slug: string) => `${window.location.origin}/s/${slug}`;
  return (
    <>
      <PageHeader title="Super Admin" subtitle="All shops using Lockbizz" actions={<><TestSoftwareButton always label="Test the software" /><Button onClick={() => setNewOpen(true)}><Plus /> New shop</Button></>} />
      {data && <div className="grid gap-4 xl:grid-cols-2">
        <PlatformCard initial={data.settings} />
        <TvAppCard initial={data.settings} />
      </div>}
      <h2 className="mb-2 mt-6 font-display text-lg font-bold">Shops</h2>
      <div className="mb-4 flex flex-wrap gap-2">{["all","mobile","tv","hybrid"].map(v=><Button key={v} asChild variant={filter===v?"default":"outline"}><Link to="/admin" search={v==="all"?{}:{type:v}}>{v==="all"?"All shops":shopLabel(v)}</Link></Button>)}</div>
      {isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : !data?.shops.length ? <EmptyState>No shops yet.</EmptyState> : (
        <div className="grid gap-3">
          {data.shops.filter(s=>filter === "all" || s.shop_type === filter).map((s) => (
            <div key={s.id} className="lb-card space-y-3 p-4 text-sm">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  {s.logo_url ? <img src={s.logo_url} alt="" className="size-10 shrink-0 rounded-lg object-cover" /> : <span className="size-10 shrink-0 rounded-lg bg-muted" />}
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{s.name}</p>
                    <p className="break-words text-xs text-muted-foreground">{shopLabel(s.shop_type)} · {s.slug ? `@${s.slug}` : "no username"} · {s.devices_used} devices · {s.shop_type === "hybrid" ? `${s.prepaid_remaining} phone slots / ${s.tv_prepaid_remaining} TV slots` : `${s.shop_type === "tv" ? s.tv_prepaid_remaining : s.prepaid_remaining} slots`} left · {s.shop_type === "tv" ? (s.tv_billing_rate ?? data.settings.tvRate) === null ? "TV price not set" : `${money(s.tv_billing_rate ?? data.settings.tvRate ?? 0)} per TV` : `${money(effectiveRate(s.billing_rate,data.settings.rate))} per phone`}{s.shop_type === "hybrid" && <> · {(s.tv_billing_rate ?? data.settings.tvRate) === null ? "TV price not set" : `${money(s.tv_billing_rate ?? data.settings.tvRate ?? 0)} per TV`}</>} · valid until {fmtDate(s.license_expiry)}{s.tv_test_shop ? " · TV compatibility test shop" : ""}</p>
                  </div>
                </div>
                <StatusBadge status={s.status} />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => act.mutate({ tenantId: s.id, action: "renew" })}>Renew 1 year</Button>
                <Button size="sm" variant="outline" onClick={() => s.shop_type === "tv" ? setTvTopupShop(s) : setTopupShop(s)}><Plus /> {s.shop_type === "hybrid" ? "Add paid phone slots" : "Add paid slots"}</Button>
                {s.shop_type === "hybrid" && <Button size="sm" variant="outline" onClick={() => setTvTopupShop(s)}><Plus /> Add paid TV slots</Button>}
                {s.status === "active"
                  ? <Button size="sm" variant="outline" onClick={() => act.mutate({ tenantId: s.id, action: "suspend" })}>Suspend</Button>
                  : <Button size="sm" variant="outline" onClick={() => act.mutate({ tenantId: s.id, action: "reactivate" })}>Reactivate</Button>}
                <Button size="sm" variant="outline" onClick={async () => {
                  const pw = prompt("New starting password (min 8 characters)");
                  if (!pw) return;
                  try { await reset({ data: { tenantId: s.id, password: pw } }); toast.success("Password reset. Owner must change it at next login."); }
                  catch (e) { toast.error(e instanceof Error ? e.message : "Failed"); }
                }}>Reset password</Button>
                {s.slug && <>
                  <Button size="sm" variant="secondary" onClick={() => { navigator.clipboard.writeText(linkFor(s.slug ?? "")); toast.success("Link copied"); }}><Copy /> Admin app link</Button>
                  <Button size="sm" variant="secondary" onClick={() => setQrFor(s.slug)}><QrCode /> Install QR</Button>
                </>}
                <Button size="sm" variant="destructive" onClick={() => setDeleteFor({ id: s.id, name: s.name, slug: s.slug })}><Trash2 /> Delete shop</Button>
              </div>
            </div>
          ))}
        </div>
      )}
      <NewShopDialog open={newOpen} onOpenChange={setNewOpen} rate={data?.settings.rate ?? 200} tvRate={data?.settings.tvRate ?? null} />
      {topupShop && data && <PhoneTopupDialog key={topupShop.id} shop={topupShop} rate={data.settings.rate} onClose={() => setTopupShop(null)} />}
      {tvTopupShop && data && <TvTopupDialog shop={tvTopupShop} rate={data.settings.tvRate} onClose={() => setTvTopupShop(null)} />}
      {deleteFor && <DeleteShopDialog key={deleteFor.id} shop={deleteFor} onClose={() => setDeleteFor(null)} />}
      <Dialog open={!!qrFor} onOpenChange={(o) => !o && setQrFor(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Install the shop admin app</DialogTitle>
            <DialogDescription>The shop owner scans this, opens the link and taps "Add to Home screen".</DialogDescription>
          </DialogHeader>
          {qrFor && <div className="flex flex-col items-center gap-2 rounded-xl bg-white p-4"><QRCodeSVG value={linkFor(qrFor)} size={240} /><p className="break-all text-xs text-black">{linkFor(qrFor)}</p></div>}
        </DialogContent>
      </Dialog>
    </>
  );
}

function DeleteShopDialog({ shop, onClose }: { shop: { id: string; name: string; slug: string | null }; onClose: () => void }) {
  const qc = useQueryClient();
  const loadInfo = useServerFn(getShopDeleteInfo);
  const remove = useServerFn(deleteShop);
  const info = useQuery({ queryKey: ["shop-delete-info", shop.id], queryFn: () => loadInfo({ data: { tenantId: shop.id } }), gcTime: 0 });
  const [typed, setTyped] = useState("");
  const [accepted, setAccepted] = useState(false);
  const word = deleteConfirmWord(shop.slug);
  const active = info.data?.activePhones ?? 0;
  const blocked = !info.data ? "Checking this shop…" : deleteShopBlockReason({ isAdminShop: info.data.isAdminShop, slug: shop.slug, typed, activePhones: active, activePhonesConfirmed: accepted });
  const m = useMutation({
    mutationFn: () => remove({ data: { tenantId: shop.id, typed, confirmActivePhones: accepted } }),
    onSuccess: () => { toast.success(`${shop.name} was deleted`); qc.invalidateQueries({ queryKey: ["admin-shops"] }); qc.invalidateQueries({ queryKey: ["admin-billing"] }); onClose(); },
    onError: (e: Error) => { toast.error(e.message); info.refetch(); },
  });
  return (
    <Dialog open onOpenChange={(o) => !o && !m.isPending && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Delete {shop.name}?</DialogTitle>
          <DialogDescription>This permanently removes the shop, its owner login, customers, sales, payments and devices. It cannot be undone.</DialogDescription>
        </DialogHeader>
        {info.isLoading ? <p className="text-sm text-muted-foreground">Checking this shop…</p>
          : info.error ? <p className="text-sm text-destructive">{info.error.message}</p>
          : info.data?.isAdminShop ? <p className="text-sm text-destructive">This is your own Super Admin shop. It cannot be deleted.</p>
          : (
            <div className="space-y-4 text-sm">
              <p className="text-muted-foreground">{info.data?.customers ?? 0} customers · {active} active {active === 1 ? "device" : "devices"}</p>
              {active > 0 && (
                <div role="alert" className="space-y-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3">
                  <p className="font-semibold text-destructive">Warning: {active} {active === 1 ? "device is" : "devices are"} still with customers.</p>
                  <p>After deleting, {active === 1 ? "that device" : "those devices"} can no longer be unlocked or released from Lockbizz. Release {active === 1 ? "it" : "them"} first if the customers have finished paying.</p>
                  <div className="flex items-start gap-2">
                    <Checkbox id="del-active" checked={accepted} onCheckedChange={(v) => setAccepted(v === true)} className="mt-0.5" />
                    <Label htmlFor="del-active" className="leading-snug">I understand. Delete this shop and its {active} active {active === 1 ? "device" : "devices"} anyway.</Label>
                  </div>
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="del-word">Type <span className="font-mono font-semibold">{word}</span> to confirm</Label>
                <Input id="del-word" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="none" />
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={onClose} disabled={m.isPending}>Cancel</Button>
                <Button variant="destructive" onClick={() => m.mutate()} disabled={!!blocked || m.isPending}><Trash2 /> {m.isPending ? "Deleting…" : "Delete shop"}</Button>
              </div>
            </div>
          )}
      </DialogContent>
    </Dialog>
  );
}

function PlatformCard({ initial }: { initial: { apk_url: string; apk_checksum: string } }) {
  const [url, setUrl] = useState(initial.apk_url);
  const [sum, setSum] = useState(initial.apk_checksum);
  useEffect(() => { setUrl(initial.apk_url); setSum(initial.apk_checksum); }, [initial.apk_url, initial.apk_checksum]);
  const save = useServerFn(savePlatformSettings);
  const m = useMutation({ mutationFn: () => save({ data: { apkUrl: url.trim(), apkChecksum: sum.trim() } }), onSuccess: () => toast.success("Saved for all shops"), onError: (e: Error) => toast.error(e.message) });
  return (
    <div className="lb-card space-y-3 p-5">
      <h2 className="font-display text-lg font-bold">Mobile lock app (Mobile and Hybrid shops)</h2>
      <div className="space-y-1.5"><Label htmlFor="apk">APK download link (https)</Label><Input id="apk" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://github.com/…/app-release.apk" /></div>
      <div className="space-y-1.5"><Label htmlFor="sum">Signature checksum (base64url SHA-256)</Label><Input id="sum" value={sum} onChange={(e) => setSum(e.target.value)} /></div>
      <Button size="sm" onClick={() => m.mutate()} disabled={m.isPending}>Save</Button>
    </div>
  );
}

function TvAppCard({ initial }: { initial: { tv_apk_url: string; tv_apk_checksum: string; tvRate: number | null } }) {
  const qc = useQueryClient();
  const [url, setUrl] = useState(initial.tv_apk_url);
  const [sum, setSum] = useState(initial.tv_apk_checksum);
  useEffect(() => { setUrl(initial.tv_apk_url); setSum(initial.tv_apk_checksum); }, [initial.tv_apk_url, initial.tv_apk_checksum]);
  const save = useServerFn(saveTvSettings);
  const m = useMutation({
    mutationFn: () => save({ data: { rate: initial.tvRate, apkUrl: url.trim(), apkChecksum: sum.trim() } }),
    onSuccess: () => {
      toast.success("TV settings saved");
      qc.invalidateQueries({ queryKey: ["admin-shops"] });
      qc.invalidateQueries({ queryKey: ["tv-billing"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <form className="lb-card space-y-3 p-5" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
      <h2 className="font-display text-lg font-bold">TV lock app (TV and Hybrid shops)</h2>
      <div className="space-y-1.5"><Label htmlFor="admin-tv-apk">TV APK download link (https)</Label><Input id="admin-tv-apk" type="url" dir="ltr" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://github.com/…/app-release.apk" /></div>
      <div className="space-y-1.5"><Label htmlFor="admin-tv-checksum">TV signature checksum</Label><Input id="admin-tv-checksum" dir="ltr" value={sum} onChange={(e) => setSum(e.target.value)} /></div>
      <p className="text-sm text-muted-foreground">Separate from the mobile app. TV pricing stays in Prepaid Shops → TV slots.</p>
      <Button size="sm" type="submit" disabled={m.isPending}>{m.isPending ? "Saving TV settings…" : "Save TV settings"}</Button>
    </form>
  );
}

function NewShopDialog({ open, onOpenChange, rate, tvRate }: { open: boolean; onOpenChange: (o: boolean) => void; rate: number; tvRate: number | null }) {
  const qc = useQueryClient();
  const create = useServerFn(createShop);
  const [shopType, setShopType] = useState<ShopType>("mobile");
  const [initialTvs, setInitialTvs] = useState("0");
  const [hybridTvRate, setHybridTvRate] = useState(tvRate === null ? "" : String(tvRate));
  const [tvTestShop, setTvTestShop] = useState(false);
  const blank = { name: "", ownerName: "", phone: "", username: "", password: "", plan: "standard", initialPhones: "0", paymentReceived: false, licenseExpiry: inOneYear(), brandColor: "#0f1b3d", logoUrl: "" };
  const [f, setF] = useState(blank);
  const [rateInput, setRateInput] = useState(String(rate));
  useEffect(() => { setRateInput(String(rate)); }, [rate]);
  const price = Number(rateInput) || 0;
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const m = useMutation({
    mutationFn: () => create({ data: {
      name: f.name, ownerName: f.ownerName, phone: f.phone, username: f.username, password: f.password, plan: f.plan,
      shopType, tvTestShop: shopType === "tv" && tvTestShop, initialPhones: Number(f.initialPhones), initialTvs: shopType === "hybrid" ? Number(initialTvs) : 0, ...(shopType === "hybrid" && hybridTvRate.trim() ? {tvRate: Number(hybridTvRate)} : {}), ...(rateInput.trim() ? {rate: price} : {}), paymentReceived: f.paymentReceived, licenseExpiry: f.licenseExpiry, brandColor: f.brandColor, ...(f.logoUrl ? { logoUrl: f.logoUrl } : {}),
    } }),
    onSuccess: (r) => { toast.success(`Shop created. Login: ${r.slug}`); setF(blank); setInitialTvs("0"); onOpenChange(false); for (const key of ["admin-shops", "prepaid-billing", "tv-billing"]) qc.invalidateQueries({ queryKey: [key] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader><DialogTitle>New shop</DialogTitle><DialogDescription>Creates the shop and its owner login.</DialogDescription></DialogHeader>
        <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
          <div className="space-y-1.5"><Label htmlFor="shop-type">Shop type</Label><select id="shop-type" className="h-10 w-full rounded-md border bg-background px-3" value={shopType} onChange={e=>{const v: ShopType=e.target.value==="tv"?"tv":e.target.value==="hybrid"?"hybrid":"mobile";setShopType(v);setRateInput(v==="tv"?tvRate===null?"":String(tvRate):String(rate));}}><option value="mobile">Mobile shop</option><option value="tv">TV shop</option><option value="hybrid">Hybrid shop (Mobile + TV)</option></select><p className="text-xs text-muted-foreground">Shop type cannot be changed after setup. Hybrid shops enroll phones and TVs with separate prepaid balances.</p></div>
          {shopType==="tv" && <label className="flex gap-3 text-sm"><Checkbox checked={tvTestShop} onCheckedChange={v=>setTvTestShop(v===true)} aria-label="TV compatibility test shop"/>Super Admin TV compatibility test shop (not customer sales)</label>}
          <div className="space-y-1.5"><Label htmlFor="n">Shop name</Label><Input id="n" required value={f.name} onChange={set("name")} /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5"><Label htmlFor="o">Owner name</Label><Input id="o" value={f.ownerName} onChange={set("ownerName")} /></div>
            <div className="space-y-1.5"><Label htmlFor="ph">Owner phone</Label><Input id="ph" value={f.phone} onChange={set("phone")} /></div>
            <div className="space-y-1.5"><Label htmlFor="un">Username</Label><Input id="un" required autoCapitalize="none" value={f.username} onChange={set("username")} placeholder="alimobiles" /></div>
            <div className="space-y-1.5"><Label htmlFor="pw">Starting password</Label><Input id="pw" required minLength={8} value={f.password} onChange={set("password")} /></div>
            <div className="space-y-1.5"><Label htmlFor="pl">Plan</Label><Input id="pl" required value={f.plan} onChange={set("plan")} /></div>
            <div className="space-y-1.5"><Label htmlFor="q">{shopType === "tv" ? "Initial paid TV slots" : "Initial paid phone slots"}</Label><Input id="q" type="number" min={0} max={100000} required value={f.initialPhones} onChange={set("initialPhones")} /></div>
            <div className="space-y-1.5"><Label htmlFor="rt">{shopType === "tv" ? "Price per TV (Rs.)" : "Price per phone (Rs.)"}</Label><Input id="rt" type="number" min={0} max={100000} step="0.01" required={Number(f.initialPhones)>0 || shopType!=="tv"} value={rateInput} onChange={(e) => setRateInput(e.target.value)} /></div>
            {shopType === "hybrid" && <>
              <div className="space-y-1.5"><Label htmlFor="initial-tvs">Initial paid TV slots</Label><Input id="initial-tvs" type="number" min={0} max={100000} required value={initialTvs} onChange={e=>setInitialTvs(e.target.value)} /></div>
              <div className="space-y-1.5"><Label htmlFor="hybrid-tv-rate">Price per TV (Rs.)</Label><Input id="hybrid-tv-rate" type="number" min={0} max={100000} step="0.01" required={Number(initialTvs)>0} value={hybridTvRate} onChange={e=>setHybridTvRate(e.target.value)} /></div>
            </>}
            <div className="space-y-1.5"><Label htmlFor="ex">License valid until</Label><Input id="ex" type="date" required value={f.licenseExpiry} onChange={set("licenseExpiry")} /></div>
            <div className="space-y-1.5"><Label htmlFor="c">Brand color</Label><Input id="c" type="color" value={f.brandColor} onChange={set("brandColor")} /></div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="lg">Logo</Label>
            <Input id="lg" type="file" accept="image/*" onChange={async (e) => { const file = e.target.files?.[0]; if (file) setF({ ...f, logoUrl: await resizeLogo(file) }); }} />
            {f.logoUrl && <img src={f.logoUrl} alt="Logo preview" className="size-16 rounded-lg" />}
          </div>
          {Number(f.initialPhones) > 0 && <p className="text-sm text-muted-foreground">{Number(f.initialPhones)} {shopType === "tv" ? "TVs" : "phones"} × {money(price)} = <b className="text-foreground">{money(billAmount(Number(f.initialPhones), price))}</b></p>}
          {shopType === "hybrid" && Number(initialTvs)>0 && <p className="text-sm text-muted-foreground">{Number(initialTvs)} TVs × {money(Number(hybridTvRate))} = <b>{money(billAmount(Number(initialTvs), Number(hybridTvRate)))}</b></p>}
          {(Number(f.initialPhones) > 0 || (shopType === "hybrid" && Number(initialTvs)>0)) && <label className="flex items-start gap-3 text-sm"><Checkbox checked={f.paymentReceived} onCheckedChange={(v) => setF({ ...f, paymentReceived: v === true })} /><span>I have received payment for all initial paid slots.</span></label>}
          <Button type="submit" disabled={m.isPending || ((Number(f.initialPhones) > 0 || (shopType === "hybrid" && Number(initialTvs)>0)) && !f.paymentReceived)}>{m.isPending ? "Creating…" : "Create shop"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
