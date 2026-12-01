import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, PageHeader, StatusBadge, waNumber } from "@/components/brand";
import { amISuperAdmin, getBilling, saveBillingSettings, setBillStatus } from "@/lib/admin.functions";
import { invoiceText, monthLabel } from "@/lib/billing";

export const Route = createFileRoute("/_authenticated/admin_/billing")({
  head: () => ({
    meta: [
      { title: "Monthly Billing — Lockbizz" },
      { name: "description", content: "Bill each shop monthly for the phones it enrolls." },
      { property: "og:title", content: "Monthly Billing — Lockbizz" },
      { property: "og:description", content: "Bill each shop monthly for the phones it enrolls." },
    ],
  }),
  component: BillingPage,
});

const thisMonth = () => {
  const d = new Date(Date.now() + 5 * 3600_000);
  return d.toISOString().slice(0, 7);
};
const rs = (n: number) => `Rs. ${n.toLocaleString("en-PK")}`;

function BillingPage() {
  const qc = useQueryClient();
  const who = useQuery({ queryKey: ["am-super-admin"], queryFn: () => amISuperAdmin() });
  const [month, setMonth] = useState(thisMonth());
  const get = useServerFn(getBilling);
  const { data, isLoading } = useQuery({ queryKey: ["billing", month], queryFn: () => get({ data: { month } }), enabled: !!who.data?.isSuperAdmin });
  const setStatus = useServerFn(setBillStatus);
  const mark = useMutation({
    mutationFn: (v: { tenantId: string; paid: boolean }) => setStatus({ data: { ...v, month } }),
    onSuccess: () => { toast.success("Saved"); qc.invalidateQueries({ queryKey: ["billing", month] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  if (who.isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (!who.data?.isSuperAdmin) return <EmptyState>This page is only for the Lockbizz super admin.</EmptyState>;

  const rows = data?.rows ?? [];
  const totalPhones = rows.reduce((a, r) => a + r.phones, 0);
  const billed = rows.reduce((a, r) => a + r.amount, 0);
  const collected = rows.filter((r) => r.status === "paid").reduce((a, r) => a + r.amount, 0);

  return (
    <>
      <PageHeader title="Monthly Billing" subtitle={`Phones enrolled by each shop in ${monthLabel(month)}`} actions={
        <Input type="month" aria-label="Month" value={month} max={thisMonth()} onChange={(e) => e.target.value && setMonth(e.target.value)} className="w-44" />
      } />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[["Phones enrolled", String(totalPhones)], ["Total billed", rs(billed)], ["Collected", rs(collected)], ["Pending", rs(billed - collected)]].map(([k, v]) => (
          <div key={k} className="lb-card p-4"><p className="text-xs text-muted-foreground">{k}</p><p className="font-display text-xl font-bold">{v}</p></div>
        ))}
      </div>
      {data && <BillingSettings rate={data.rate} paymentInfo={data.paymentInfo} />}
      <h2 className="mb-2 mt-6 font-display text-lg font-bold">Shops</h2>
      {isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : !rows.length ? <EmptyState>No shops yet.</EmptyState> : (
        <div className="grid gap-3">
          {rows.map((r) => {
            const text = invoiceText({ shop: r.name, month, phones: r.phones, rate: r.rate, paymentInfo: data?.paymentInfo });
            return (
              <div key={r.id} className="lb-card space-y-3 p-4 text-sm">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{r.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{r.slug ? `@${r.slug}` : ""}{r.phone ? ` · ${r.phone}` : ""}</p>
                  </div>
                  <StatusBadge status={r.status} />
                </div>
                <p>{r.phones} phones × {rs(r.rate)} = <span className="font-bold">{rs(r.amount)}</span>{r.hasTestPhone && <span className="text-xs text-muted-foreground"> · 1 free test phone (not billed)</span>}</p>
                <div className="flex flex-wrap gap-2">
                  {r.status === "paid"
                    ? <Button size="sm" variant="outline" onClick={() => mark.mutate({ tenantId: r.id, paid: false })}>Mark as pending</Button>
                    : <Button size="sm" onClick={() => mark.mutate({ tenantId: r.id, paid: true })}>Mark as paid</Button>}
                  {r.phone && (
                    <Button size="sm" className="bg-[#25D366] text-white hover:bg-[#1ebe5a]" onClick={() => {
                      const w = window.open(`https://wa.me/${waNumber(r.phone)}?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
                      if (!w) { navigator.clipboard.writeText(text); toast.info("WhatsApp couldn't open here. The bill is copied — paste it in WhatsApp."); }
                    }}><MessageCircle /> WhatsApp bill</Button>
                  )}
                  <Button size="sm" variant="outline" onClick={() => { navigator.clipboard.writeText(text); toast.success("Bill copied"); }}>Copy bill</Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

function BillingSettings({ rate, paymentInfo }: { rate: number; paymentInfo: string }) {
  const qc = useQueryClient();
  const [r, setR] = useState(String(rate));
  const [info, setInfo] = useState(paymentInfo);
  useEffect(() => { setR(String(rate)); setInfo(paymentInfo); }, [rate, paymentInfo]);
  const save = useServerFn(saveBillingSettings);
  const m = useMutation({
    mutationFn: () => save({ data: { rate: Number(r), paymentInfo: info } }),
    onSuccess: () => { toast.success("Saved"); qc.invalidateQueries({ queryKey: ["billing"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <div className="lb-card space-y-3 p-5">
      <h2 className="font-display text-lg font-bold">Billing settings</h2>
      <div className="space-y-1.5"><Label htmlFor="rate">Rate per phone (Rs.)</Label><Input id="rate" type="number" min={0} value={r} onChange={(e) => setR(e.target.value)} className="w-40" /></div>
      <div className="space-y-1.5"><Label htmlFor="pinfo">Your payment details (shown on bills)</Label><Textarea id="pinfo" value={info} onChange={(e) => setInfo(e.target.value)} placeholder="Easypaisa 03xx-xxxxxxx — Your Name" /></div>
      <Button size="sm" onClick={() => m.mutate()} disabled={m.isPending}>Save</Button>
    </div>
  );
}
