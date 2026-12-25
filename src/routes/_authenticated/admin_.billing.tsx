import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, PageHeader } from "@/components/brand";
import { PhoneTopupDialog, type TopupShop } from "@/components/PhoneTopupDialog";
import { amISuperAdmin, getPrepaidBilling, saveBillingSettings } from "@/lib/admin.functions";
import { fmtDateTime, money } from "@/lib/format";
import { TvAdminPanel } from "@/components/TvAdminPanel";
import { effectiveRate } from "@/lib/billing";

export const Route = createFileRoute("/_authenticated/admin_/billing")({
  staticData: { sitemap: false },
  validateSearch: (s: Record<string, unknown>): { type?: string; tvOffset?: number } => ({ ...(typeof s["type"] === "string" ? {type:s["type"]} : {}), ...(typeof s["tvOffset"] === "number" ? {tvOffset:s["tvOffset"]} : {}) }),
  head: () => ({ meta: [
    { title: "Prepaid Phones — Lockbizz" },
    { name: "description", content: "Manage prepaid shop phone allowances and received payments." },
    { property: "og:title", content: "Prepaid Phones — Lockbizz" },
    { property: "og:description", content: "Manage prepaid shop phone allowances and received payments." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: PrepaidPage,
});

function PrepaidPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const tv = search.type === "tv";
  const tvOffset = Math.max(0, Math.floor(search.tvOffset ?? 0));
  const who = useQuery({ queryKey: ["am-super-admin"], queryFn: () => amISuperAdmin() });
  const [offset, setOffset] = useState(0);
  const [shop, setShop] = useState<TopupShop | null>(null);
  const get = useServerFn(getPrepaidBilling);
  const { data, isLoading, error } = useQuery({ queryKey: ["prepaid-billing", offset], queryFn: () => get({ data: { offset } }), enabled: !!who.data?.isSuperAdmin });
  if (who.isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (!who.data?.isSuperAdmin) return <EmptyState>This page is only for the Lockbizz super admin.</EmptyState>;
  const rows = data?.rows ?? [];
  const tabs = <div className="mb-5 flex gap-3"><Button asChild variant={!tv?"default":"outline"}><Link to="/admin/billing" search={{}}>Phone slots (Mobile + Hybrid)</Link></Button><Button asChild variant={tv?"default":"outline"}><Link to="/admin/billing" search={{type:"tv"}}>TV slots (TV + Hybrid)</Link></Button></div>;
  if(tv) return <><PageHeader title="Prepaid TVs" subtitle="TV allowances, releases and real-model compatibility"/>{tabs}<TvAdminPanel offset={tvOffset} onOffset={n=>navigate({search:prev=>({...prev,tvOffset:n})})}/></>;
  return <>
    <PageHeader title="Prepaid Phones" subtitle="Phone allowances and received payments" />
    {tabs}
    <div className="mb-5 grid grid-cols-2 gap-4 border-y py-4 md:grid-cols-4">
      {[
        ["Prepaid shops", rows.length],
        ["Slots remaining", rows.reduce((n, s) => n + s.prepaid_remaining, 0)],
        ["Paid slots used", rows.reduce((n, s) => n + s.prepaid_used, 0)],
        ["Payments recorded", data?.topupCount ?? 0],
      ].map(([label, value]) => <div key={label}><p className="text-xs text-muted-foreground">{label}</p><p className="font-display text-2xl font-bold">{isLoading ? "…" : value}</p></div>)}
    </div>
    {data && <PrepaidSettings rate={data.rate} paymentInfo={data.paymentInfo} />}
    <h2 className="mb-3 mt-6 font-display text-lg font-bold">Shop allowances</h2>
    {error ? <EmptyState>{error.message}</EmptyState> : isLoading ? <p>Loading…</p> : !rows.length ? <EmptyState>No shops yet.</EmptyState> : <div className="divide-y border-y">
      {rows.map((s) => <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
        <div className="min-w-0">
          <p className="break-words font-semibold">{s.name}</p>
          <p className="text-sm text-muted-foreground">{s.prepaid_remaining} slots remaining · {s.prepaid_used} paid slots used · {money(effectiveRate(s.billing_rate, data?.rate ?? 200))} per phone</p>
          {s.test_device_id && <p className="text-xs text-muted-foreground">1 free test phone · no paid slot used</p>}
        </div>
        <Button size="sm" onClick={() => setShop(s)}><Plus /> Add paid slots</Button>
      </div>)}
    </div>}
    <h2 className="mb-3 mt-8 font-display text-lg font-bold">Payment history</h2>
    {!data?.topups.length ? <EmptyState>No prepaid payments recorded yet.</EmptyState> : <div className="divide-y border-y">
      {data.topups.map((p) => <div key={p.id} className="flex flex-wrap items-start justify-between gap-2 py-4 text-sm">
        <div><p className="font-semibold">{p.tenants?.name ?? "Shop"}</p><p className="text-muted-foreground">{fmtDateTime(p.created_at)} · {p.phones} phones × {money(Number(p.rate))}</p>{p.payment_reference && <p className="break-all text-muted-foreground">{p.payment_reference}</p>}</div>
        <p className="font-semibold text-success">{money(Number(p.amount))} received</p>
      </div>)}
    </div>}
    {(data?.topupCount ?? 0) > 50 && <div className="mt-4 flex items-center justify-end gap-3">
      <Button variant="outline" size="icon" aria-label="Previous payments" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 50))}><ChevronLeft /></Button>
      <span className="text-sm">{offset + 1}–{Math.min(offset + 50, data?.topupCount ?? 0)} of {data?.topupCount}</span>
      <Button variant="outline" size="icon" aria-label="Next payments" disabled={offset + 50 >= (data?.topupCount ?? 0)} onClick={() => setOffset(offset + 50)}><ChevronRight /></Button>
    </div>}
    {shop && data && <PhoneTopupDialog key={shop.id} shop={shop} rate={data.rate} onClose={() => setShop(null)} />}
  </>;
}

function PrepaidSettings({ rate, paymentInfo }: { rate: number; paymentInfo: string }) {
  const qc = useQueryClient();
  const [r, setR] = useState(String(rate));
  const [info, setInfo] = useState(paymentInfo);
  useEffect(() => { setR(String(rate)); setInfo(paymentInfo); }, [rate, paymentInfo]);
  const save = useServerFn(saveBillingSettings);
  const m = useMutation({
    mutationFn: () => save({ data: { rate: Number(r), paymentInfo: info } }),
    onSuccess: () => { toast.success("Saved"); qc.invalidateQueries({ queryKey: ["prepaid-billing"] }); qc.invalidateQueries({ queryKey: ["admin-shops"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  return <form className="space-y-3 border-b pb-5" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
    <h2 className="font-display text-lg font-bold">Prepaid rate</h2>
    <div className="space-y-1.5"><Label htmlFor="rate">Rate per phone (Rs.)</Label><Input id="rate" type="number" min={0} max={100000} step="0.01" required value={r} onChange={(e) => setR(e.target.value)} className="w-40" /></div>
    <div className="space-y-1.5"><Label htmlFor="pinfo">Your payment details</Label><Textarea id="pinfo" maxLength={500} value={info} onChange={(e) => setInfo(e.target.value)} /></div>
    <Button size="sm" type="submit" disabled={m.isPending}>Save</Button>
  </form>;
}
