import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { addPhoneTopup } from "@/lib/admin.functions";
import { billAmount, effectiveRate } from "@/lib/billing";
import { money } from "@/lib/format";

export type TopupShop = { id: string; name: string; prepaid_remaining: number; billing_rate: number | null };

export function PhoneTopupDialog({ shop, rate, onClose }: { shop: TopupShop; rate: number; onClose: () => void }) {
  const [phones, setPhones] = useState("10");
  const [price, setPrice] = useState(String(effectiveRate(shop.billing_rate, rate)));
  const [reference, setReference] = useState("");
  const [received, setReceived] = useState(false);
  const [requestId] = useState(() => crypto.randomUUID());
  const qc = useQueryClient();
  const add = useServerFn(addPhoneTopup);
  const m = useMutation({
    mutationFn: () => add({ data: { requestId, tenantId: shop.id, phones: Number(phones), rate: unit, reference, paymentReceived: true } }),
    onSuccess: (r) => {
      toast.success(`${shop.name}: ${r.remaining} phone slots available`);
      for (const key of ["prepaid-billing", "admin-shops", "phone-allowance", "tenant-full"]) qc.invalidateQueries({ queryKey: [key] });
      onClose();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const valid = Number.isInteger(Number(phones)) && Number(phones) > 0 && Number(phones) <= 100000;
  const unit = effectiveRate(price.trim() === "" || !Number.isFinite(Number(price)) ? null : Number(price), rate);
  return (
    <Dialog open onOpenChange={(o) => { if (!o && !m.isPending) onClose(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader><DialogTitle>Add paid phone slots</DialogTitle><DialogDescription>{shop.name}</DialogDescription></DialogHeader>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (received && valid) m.mutate(); }}>
          <div className="space-y-1.5"><Label htmlFor="topup-phones">Phones paid for</Label><Input id="topup-phones" type="number" min={1} max={100000} required value={phones} onChange={(e) => setPhones(e.target.value)} /></div>
          <div className="space-y-1.5">
            <Label htmlFor="topup-rate">Price per phone (Rs.)</Label>
            <Input id="topup-rate" type="number" min={0} max={100000} step="0.01" required value={price} onChange={(e) => setPrice(e.target.value)} />
            <p className="text-xs text-muted-foreground">This shop's own price. Changing it here saves it for this shop.</p>
          </div>
          <p className="text-sm">{valid ? Number(phones) : 0} phones × {money(unit)} = <b>{money(billAmount(valid ? Number(phones) : 0, unit))}</b></p>
          <div className="space-y-1.5"><Label htmlFor="topup-ref">Payment reference / note (optional)</Label><Input id="topup-ref" maxLength={200} value={reference} onChange={(e) => setReference(e.target.value)} /></div>
          <label className="flex items-start gap-3 text-sm"><Checkbox checked={received} onCheckedChange={(v) => setReceived(v === true)} aria-label="Payment received" /><span>I have received the payment for these phone slots.</span></label>
          <Button type="submit" className="w-full" disabled={!received || !valid || m.isPending}>{m.isPending ? "Adding…" : "Confirm payment & add slots"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
