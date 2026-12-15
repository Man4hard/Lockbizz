import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { addTvTopup } from "@/lib/tv.functions";
import { money } from "@/lib/format";
export type TvTopupShop = {id:string;name:string;tv_billing_rate:number|null};
export function TvTopupDialog({shop,rate,onClose}:{shop:TvTopupShop;rate:number|null;onClose:()=>void}) {
 const inherited=shop.tv_billing_rate??rate;
 const [slots,setSlots]=useState("1"),[price,setPrice]=useState(inherited===null?"":String(inherited)),[changed,setChanged]=useState(false),[received,setReceived]=useState(false),[ref,setRef]=useState("");
 const [requestId]=useState(()=>crypto.randomUUID()); const qc=useQueryClient();const add=useServerFn(addTvTopup);
 const valid=Number.isInteger(Number(slots))&&Number(slots)>0&&Number(slots)<=100000&&price.trim()!==""&&Number.isFinite(Number(price))&&Number(price)>=0&&Number(price)<=100000;
 const m=useMutation({mutationFn:()=>add({data:{requestId,tenantId:shop.id,slots:Number(slots),...(changed?{rate:Number(price)}:{}),paymentReceived:true,reference:ref}}),onSuccess:r=>{toast.success(`${r.remaining} TV slots available`);for(const key of ["tv-billing","admin-shops","phone-allowance","tenant-full"])qc.invalidateQueries({queryKey:[key]});onClose();},onError:(e:Error)=>toast.error(e.message)});
 return <Dialog open onOpenChange={o=>!o&&!m.isPending&&onClose()}><DialogContent><DialogHeader><DialogTitle>Add paid TV slots</DialogTitle><DialogDescription>{shop.name}. TV slots cannot be used for phones.</DialogDescription></DialogHeader><form className="space-y-4" onSubmit={e=>{e.preventDefault();if(valid&&received)m.mutate();}}><Label htmlFor="tv-slots">TVs paid for</Label><Input id="tv-slots" type="number" min={1} max={100000} required value={slots} onChange={e=>setSlots(e.target.value)}/><Label htmlFor="tv-price">Price per TV (Rs.)</Label><Input id="tv-price" type="number" min={0} max={100000} step="0.01" required value={price} onChange={e=>{setPrice(e.target.value);setChanged(true);}}/><p className="text-sm text-muted-foreground">Only an explicitly changed price becomes this shop's price. It is saved together with the top-up.</p><p>{valid?money(Number(slots)*Number(price)):"Set a TV price"}</p><Label htmlFor="tv-ref">Payment note</Label><Input id="tv-ref" maxLength={200} value={ref} onChange={e=>setRef(e.target.value)}/><label className="flex items-center gap-3"><Checkbox checked={received} onCheckedChange={v=>setReceived(v===true)} aria-label="TV payment received"/>I have received payment for these TV slots.</label><Button type="submit" disabled={!valid||!received||m.isPending}>{m.isPending?"Adding…":"Confirm payment & add TV slots"}</Button></form></DialogContent></Dialog>;
}
