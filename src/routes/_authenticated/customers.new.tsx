import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { LinkCode } from "@/components/LinkCode";
import { TvActivateButton } from "@/components/TvActivateButton";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { PhoneAllowance, usePhoneAllowance } from "@/components/PhoneAllowance";
import { PageHeader } from "@/components/brand";
import { enrollDevice, getEnrollPayload } from "@/lib/devices.functions";
import { money, todayStr } from "@/lib/format";
import { cleanImei, imei2Ok, imeiOk } from "@/lib/imei";
import { createTvSale } from "@/lib/tv.functions";
import { TV_CATEGORIES, type TvCategory } from "@/lib/shop-type";
import { CONTRACT_GRACE_DAYS } from "@/lib/phone-timing";

export const Route = createFileRoute("/_authenticated/customers/new")({
  validateSearch: (s: Record<string, unknown>): { device?: string } => typeof s["device"] === "string" ? { device: s["device"] } : {},
  head: () => ({
    meta: [
      { title: "New financed sale — Lockbizz" },
      { name: "description", content: "Register a customer, enroll their phone and create the installment plan." },
      { property: "og:title", content: "New financed sale — Lockbizz" },
      { property: "og:description", content: "Register a customer, enroll their phone and create the installment plan." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SalePage,
});

const STEPS = ["Customer", "Phone", "Plan", "Enroll"];

function SalePage() {
  const { device } = Route.useSearch();
  return <Wizard key={device ?? "default"} />;
}

function Wizard() {
  const shop = usePhoneAllowance();
  const { device } = Route.useSearch();
  const tv = shop.data?.shop_type === "tv" || (shop.data?.shop_type === "hybrid" && device === "tv");
  const allowance = usePhoneAllowance(tv ? "tv" : "phone");
  const saveTv = useServerFn(createTvSale);
  const [tvCategory,setTvCategory] = useState<TvCategory>("android_tv");
  const [serial,setSerial] = useState("");
  const [saleId] = useState(()=>crypto.randomUUID());
  const steps = tv ? ["Customer", "TV", "Plan", "Link TV"] : STEPS;
  const qc = useQueryClient();
  const enroll = useServerFn(enrollDevice);
  const payload = useServerFn(getEnrollPayload);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [result, setResult] = useState<{ customerId: string; qr?: string | undefined; linkCode?: string | undefined; qrError?: string | undefined } | null>(null);
  const [c, setC] = useState({ name: "", cnic: "", phone: "", whatsapp: "", address: "", gname: "", gphone: "" });
  const [d, setD] = useState({ brand: "", model: "", imei1: "", imei2: "" });
  const [p, setP] = useState({ total: "", down: "0", markup: "0", count: "6", frequency: "monthly", start: todayStr() });
  const sc = (k: keyof typeof c) => (e: React.ChangeEvent<HTMLInputElement>) => setC({ ...c, [k]: e.target.value });
  const sd = (k: keyof typeof d) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setD({ ...d, [k]: k === "imei1" || k === "imei2" ? cleanImei(e.target.value) : e.target.value });
  const sp = (k: keyof typeof p) => (e: React.ChangeEvent<HTMLInputElement>) => setP({ ...p, [k]: e.target.value });

  const financed = Math.max(0, Number(p.total || 0) - Number(p.down || 0) + Number(p.markup || 0));
  const per = p.count ? Math.ceil(financed / Number(p.count)) : 0;

  const valid = [
    c.name && /^\d{5}-?\d{7}-?\d$/.test(c.cnic) && c.phone && consent && file,
    d.model.trim() && (tv ? d.brand.trim() && serial.trim() : imeiOk(d.imei1) && imei2Ok(d.imei2)),
    Number(p.total) > 0 && Number(p.count) > 0 && Number(p.down) <= Number(p.total),
  ][step];

  async function submit() {
    if (!tv && (!imeiOk(d.imei1) || !imei2Ok(d.imei2))) {
      toast.error("IMEI must be 14 to 16 digits. Go back and correct it.");
      return;
    }
    if (!file || !allowance.data || allowance.data.block) {
      toast.error(allowance.data?.block ?? "Could not load your phone allowance");
      return;
    }
    setBusy(true);
    try {
      const { data: tenantId } = await supabase.rpc("current_tenant_id");
      const customerId = tv ? saleId : crypto.randomUUID();
      const ext = file.name.split(".").pop() ?? "jpg";
      const path = `${tenantId}/${customerId}/agreement.${ext}`;
      const up = await supabase.storage.from("agreements").upload(path, file, {upsert:tv});
      if (up.error) throw up.error;

      let deviceId: string;
      if(tv) {
        const saved = await saveTv({data:{requestId:customerId,customer:{name:c.name,cnic:c.cnic,phone:c.phone,whatsapp:c.whatsapp,address:c.address,guarantor_name:c.gname,guarantor_phone:c.gphone,agreement_url:path,consent:true},device:{brand:d.brand,model:d.model,serial_number:serial,tv_category:tvCategory},plan:{total:Number(p.total),down:Number(p.down),markup:Number(p.markup),count:Number(p.count),frequency:p.frequency==="weekly"?"weekly":"monthly",start:p.start}}});
        deviceId=saved.deviceId;
      } else {
      const ins = await supabase.from("customers").insert({
        id: customerId, name: c.name, cnic: c.cnic, phone: c.phone, whatsapp: c.whatsapp || null,
        address: c.address || null, guarantor_name: c.gname || null, guarantor_phone: c.gphone || null,
        agreement_url: path, consent_at: new Date().toISOString(),
      });
      if (ins.error) throw ins.error;

      const enrolled = await enroll({ data: { customerId, ...d } });
      deviceId = enrolled.deviceId;
      qc.invalidateQueries({ queryKey: ["phone-allowance"] });
      const ct = await supabase.rpc("create_contract", {
        p_customer: customerId, p_device: deviceId, p_total: Number(p.total), p_down: Number(p.down),
        p_markup: Number(p.markup), p_count: Number(p.count), p_frequency: p.frequency,
        p_start: p.start, p_grace: CONTRACT_GRACE_DAYS,
      });
      if (ct.error) throw ct.error;
      }
      for(const key of ["phone-allowance","devices","dashboard","customers"])qc.invalidateQueries({queryKey:[key]});

      let qr: string | undefined, linkCode: string | undefined, qrError: string | undefined;
      try { const p = await payload({ data: { deviceId } }); qr = p.json; linkCode = p.linkCode; }
      catch (e) { qrError = (e as Error).message; }
      setResult({ customerId, qr, linkCode, qrError });
      setStep(3);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title="New financed sale" subtitle={tv?"Customer consent, TV enrollment and installment plan":"Customer consent, phone enrollment and installment plan"} />
      {shop.data?.shop_type === "hybrid" && step < 3 && <div className="mb-4 flex flex-wrap gap-3"><Button asChild variant={!tv ? "default" : "outline"}><Link to="/customers/new" search={{device:"phone"}}>Add a phone</Link></Button><Button asChild variant={tv ? "default" : "outline"}><Link to="/customers/new" search={{device:"tv"}}>Add a TV</Link></Button></div>}
      {step < 3 && <PhoneAllowance deviceType={tv ? "tv" : "phone"} />}
      <ol className="mb-6 flex gap-2">
        {steps.map((s, i) => (
          <li key={s} className={`flex-1 rounded-lg px-3 py-2 text-center text-xs font-semibold ${i === step ? "bg-primary text-primary-foreground" : i < step ? "bg-success/15 text-success" : "bg-muted text-muted-foreground"}`}>
            {i + 1}. {s}
          </li>
        ))}
      </ol>

      <div className="lb-card max-w-2xl space-y-4 p-5 md:p-6">
        {step === 0 && (
          <>
            <Grid>
              <F label="Full name"><Input value={c.name} onChange={sc("name")} /></F>
              <F label="CNIC (13 digits)"><Input placeholder="35202-1234567-1" value={c.cnic} onChange={sc("cnic")} /></F>
              <F label="Phone"><Input type="tel" value={c.phone} onChange={sc("phone")} /></F>
              <F label="WhatsApp"><Input type="tel" value={c.whatsapp} onChange={sc("whatsapp")} /></F>
              <F label="Guarantor name"><Input value={c.gname} onChange={sc("gname")} /></F>
              <F label="Guarantor phone"><Input type="tel" value={c.gphone} onChange={sc("gphone")} /></F>
            </Grid>
            <F label="Address"><Input value={c.address} onChange={sc("address")} /></F>
            <F label="Signed agreement / CNIC photo (required)">
              <Input type="file" accept="image/*,application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </F>
            <label className="flex items-start gap-3 rounded-lg bg-muted p-3 text-sm">
              <Checkbox checked={consent} onCheckedChange={(v) => setConsent(v === true)} className="mt-0.5" />
              <span>
                The customer has read and signed the installment agreement and consents to device locking and location
                tracking while installments are unpaid.
              </span>
            </label>
          </>
        )}
        {tv && step < 3 && <p role="status" className="mb-4 rounded-lg border p-3 text-sm">TV pilot: this exact brand, model and category must pass real-device protection testing before a customer sale can be saved.</p>}
        {step === 1 && (
          <Grid>
            <F label="Brand"><Input value={d.brand} onChange={sd("brand")} /></F>
            <F label="Model"><Input value={d.model} onChange={sd("model")} /></F>
            {tv ? <><F label="TV category"><select aria-label="TV category" className="h-10 w-full rounded-md border bg-background px-3" value={tvCategory} onChange={e=>setTvCategory(e.target.value as TvCategory)}>{TV_CATEGORIES.map(c=><option key={c} value={c}>{c.replaceAll("_"," ")}</option>)}</select></F><F label="Serial number / shop asset reference"><Input aria-label="Serial number / shop asset reference" maxLength={100} value={serial} onChange={e=>setSerial(e.target.value)}/></F></> : <>
            <F label="IMEI 1 (dial *#06#)"><Input inputMode="numeric" value={d.imei1} onChange={sd("imei1")} /></F>
            <F label="IMEI 2 (optional)"><Input inputMode="numeric" value={d.imei2} onChange={sd("imei2")} /></F>
            </>}
            {!tv && ((d.imei1 && !imeiOk(d.imei1)) || !imei2Ok(d.imei2)) && (
              <p className="text-sm text-destructive sm:col-span-2">
                Each IMEI must be 14 to 16 digits. Leave IMEI 2 empty if the phone has only one.
              </p>
            )}
          </Grid>
        )}
        {step === 2 && (
          <>
            <Grid>
              <F label={tv?"TV price (Rs)":"Phone price (Rs)"}><Input type="number" value={p.total} onChange={sp("total")} /></F>
              <F label="Down payment (Rs)"><Input type="number" value={p.down} onChange={sp("down")} /></F>
              <F label="Markup / profit (Rs)"><Input type="number" value={p.markup} onChange={sp("markup")} /></F>
              <F label="Number of installments"><Input type="number" min={1} max={36} value={p.count} onChange={sp("count")} /></F>
              <F label="Frequency">
                <Select value={p.frequency} onValueChange={(v) => setP({ ...p, frequency: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="monthly">Monthly</SelectItem>
                    <SelectItem value="weekly">Weekly</SelectItem>
                  </SelectContent>
                </Select>
              </F>
              <F label="First due date"><Input type="date" value={p.start} onChange={sp("start")} /></F>
            </Grid>
            <div className="rounded-lg bg-secondary p-4 text-sm">
              Financed <b>{money(financed)}</b> → <b>{money(per)}</b> × {p.count || 0} installments
            </div>
            <p className="text-sm text-muted-foreground">
              No grace days: the device reminds the customer 2 days before and 1 day before each due date, and locks at 12:00 am on the due date if the installment is still unpaid.
            </p>
          </>
        )}
        {step === 3 && result && (
          <div className="space-y-4 text-center">
            <div className="mx-auto grid size-12 place-items-center rounded-full bg-success/15 text-success"><Check /></div>
            <p className="font-display text-lg font-bold">Sale saved</p>
            {result.qr ? (
              <>
                <p className="text-sm text-muted-foreground">
                  {tv ? "Install the TV APK, complete the model-specific management setup and enter the private link code below with the remote. Linking alone is not proof of protection." : "Factory-reset the phone, tap the welcome screen 6 times and scan this QR. Keep it private."}
                </p>
                {!tv && <div className="mx-auto w-fit rounded-xl bg-white p-4">
                  <QRCodeSVG value={result.qr} size={280} level="L" marginSize={1} />
                </div>}
                {result.linkCode && <div className="mx-auto max-w-sm"><LinkCode code={result.linkCode} /></div>}
                {tv && <div className="mx-auto max-w-sm"><TvActivateButton /></div>}
              </>
            ) : (
              <p className="rounded-lg bg-warning/25 p-3 text-sm">
                {result.qrError} — add it in <Link to="/settings" className="font-semibold underline">Settings</Link>, then open the customer and press “Enrollment QR”.
              </p>
            )}
            <Button asChild><Link to="/customers/$customerId" params={{ customerId: result.customerId }}>Open customer</Link></Button>
          </div>
        )}

        {step < 3 && (
          <div className="flex justify-between pt-2">
            <Button variant="ghost" disabled={step === 0 || busy} onClick={() => setStep(step - 1)}><ArrowLeft /> Back</Button>
            {step < 2 ? (
              <Button disabled={!valid || !allowance.data || !!allowance.data.block} onClick={() => setStep(step + 1)}>Next <ArrowRight /></Button>
            ) : (
              <Button disabled={!valid || busy || !allowance.data || !!allowance.data.block} onClick={submit}>{busy ? "Saving…" : tv ? "Save & link TV" : "Save & generate QR"}</Button>
            )}
          </div>
        )}
      </div>
    </>
  );
}

const Grid = ({ children }: { children: React.ReactNode }) => <div className="grid gap-4 sm:grid-cols-2">{children}</div>;
const F = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="space-y-1.5"><Label>{label}</Label>{children}</div>
);
