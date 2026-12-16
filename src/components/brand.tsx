import { useEffect, useState, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { LinkCode } from "@/components/LinkCode";
import { TvLinkSteps } from "@/components/TvActivateButton";
import { toast } from "sonner";
import { Copy, Lock, MapPin, MessageSquare, Unlock, KeyRound, ShieldOff, QrCode, FlaskConical } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { generateUnlockCode, getEnrollPayload } from "@/lib/devices.functions";
import { fmtDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { TestPhoneDialog, useTestDeviceId } from "@/components/TestPhoneDialog";

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-2xl font-bold md:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

const TONES: Record<string, string> = {
  paid: "bg-success/15 text-success",
  approved: "bg-success/15 text-success",
  unlocked: "bg-success/15 text-success",
  active: "bg-success/15 text-success",
  completed: "bg-success/15 text-success",
  acked: "bg-success/15 text-success",
  overdue: "bg-destructive/15 text-destructive",
  locked: "bg-destructive/15 text-destructive",
  rejected: "bg-destructive/15 text-destructive",
  failed: "bg-destructive/15 text-destructive",
  partial: "bg-warning/25 text-warning-foreground",
  pending: "bg-muted text-muted-foreground",
  sent: "bg-warning/25 text-warning-foreground",
  released: "bg-primary/15 text-primary",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <Badge variant="outline" className={cn("border-0 font-semibold capitalize", TONES[status] ?? "bg-muted")}>
      {status}
    </Badge>
  );
}

export function Stat({ label, value, tone, hint }: { label: string; value: ReactNode; tone?: "danger" | "ok" | "warn" | undefined; hint?: string | undefined }) {
  return (
    <div className="lb-card p-4 md:p-5">
      <p className="lb-stat-label">{label}</p>
      <p
        className={cn(
          "mt-2 font-display text-2xl font-bold md:text-3xl",
          tone === "danger" && "text-destructive",
          tone === "ok" && "text-success",
        )}
      >
        {value}
      </p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <div className="lb-card p-8 text-center text-sm text-muted-foreground">{children}</div>;
}

export function EnrollQrDialog({ deviceId, open, onOpenChange, tv = false }: { deviceId: string | null; open: boolean; onOpenChange: (o: boolean) => void; tv?: boolean }) {
  const q = useMutation({ mutationFn: (id: string) => getEnrollPayload({ data: { deviceId: id } }) });
  const { mutate } = q;
  useEffect(() => {
    if (open && deviceId) mutate(deviceId);
  }, [open, deviceId, mutate]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{tv ? "Link TV" : "Enrollment QR"}</DialogTitle>
          <DialogDescription>
            {tv ? "Join the TV with a USB cable and tap the button below. The binding code appears once the TV app is installed." : "Factory-reset the phone, tap the welcome screen 6 times, then scan this code. Keep it private — it contains this phone's secret."}
          </DialogDescription>
        </DialogHeader>
        {q.isPending && <p className="py-10 text-center text-sm text-muted-foreground">Generating…</p>}
        {q.error && <p className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{(q.error as Error).message}</p>}
        {q.data && !tv && (
          <div className="flex justify-center rounded-xl bg-white p-4">
            <QRCodeSVG value={q.data.json} size={300} level="L" marginSize={1} />
          </div>
        )}
        {tv ? <TvLinkSteps code={q.data?.linkCode} /> : q.data && <LinkCode code={q.data.linkCode} />}
      </DialogContent>
    </Dialog>
  );
}

type Dev = { id: string; lock_state: string; enrollment_status: string; device_type?: string; is_test?: boolean };

/** Lock / unlock / locate / message / release + offline code generator for one device. */
export function DeviceControls({ device, customerName, customerPhone }: { device: Dev; customerName?: string | undefined; customerPhone?: string | null | undefined }) {
  const qc = useQueryClient();
  const [confirm, setConfirm] = useState<null | "lock" | "release">(null);
  const [codeOpen, setCodeOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [testOpen, setTestOpen] = useState(false);
  const { data: testId } = useTestDeviceId();
  const tv = device.device_type === "tv";
  const isTest = !tv && (device.is_test === true || (!!testId && testId === device.id));

  const send = useMutation({
    mutationFn: async (type: string) => {
      const { error } = await supabase.from("device_commands").insert({ device_id: device.id, type });
      if (error) throw error;
    },
    onSuccess: (_d, type) => {
      toast.success(`“${type}” queued. The ${tv ? "TV" : "phone"} receives it at its next check-in; this is not confirmation that it has finished.`);
      qc.invalidateQueries({queryKey:["devices"]});
      qc.invalidateQueries({queryKey:["customer"]});
      qc.invalidateQueries({ queryKey: ["commands", device.id] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const markReleased = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("devices").update({ lock_state: "released", enrollment_status: "released" }).eq("id", device.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Phone marked as released");
      qc.invalidateQueries({ queryKey: ["devices"] });
      qc.invalidateQueries({ queryKey: ["customer"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (device.lock_state === "released") {
    return (
      <div className="rounded-lg bg-primary/10 p-3 text-sm text-primary">
        <ShieldOff className="mr-1 inline size-4" /> {tv ? "This TV is marked released. Confirm on the TV that management restrictions are removed before handover." : "This phone is released. All restrictions are removed and the customer can uninstall the app."}
      </div>
    );
  }

  return (
    <>
      {isTest && (
        <div className="mb-2 flex flex-wrap items-center gap-2 rounded-lg bg-warning/20 p-3 text-sm">
          <span className="min-w-0 flex-1">Free test phone, not billed. Only for checking the software, not for a sale.</span>
          <Button size="sm" onClick={() => setTestOpen(true)}><FlaskConical /> Test phone</Button>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="destructive" onClick={() => setConfirm("lock")}><Lock /> Lock</Button>
        <Button size="sm" variant="outline" onClick={() => send.mutate("unlock")}><Unlock /> Unlock</Button>
        {!tv && <Button size="sm" variant="outline" onClick={() => send.mutate("locate")}><MapPin /> Locate</Button>}
        <Button size="sm" variant="outline" onClick={() => send.mutate("show_message")}><MessageSquare /> Remind</Button>
        <Button size="sm" variant="secondary" onClick={() => setCodeOpen(true)}><KeyRound /> Offline code</Button>
        <Button size="sm" variant="secondary" onClick={() => setQrOpen(true)}><QrCode /> {tv ? "Link TV" : "Enrollment QR"}</Button>
        <Button size="sm" variant="outline" className="border-primary text-primary" onClick={() => setConfirm("release")}><ShieldOff /> Release device</Button>
      </div>

      <AlertDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm === "lock" ? `Lock this ${tv?"TV":"phone"} now?` : `Release this ${tv?"TV":"phone"} permanently?`}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "lock"
                ? `${customerName ?? "The customer"} will see the lock screen.${tv ? " TV input and reset limits depend on the verified model." : " Calls and emergency dialer keep working."}`
                : "All restrictions are removed and the phone becomes fully free. Do this only after the final installment is paid. The phone is released at its next check-in; if it is offline, use Offline code → Release instead."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => confirm && send.mutate(confirm)}>Confirm</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <CodeDialog onReleased={() => markReleased.mutate()} deviceId={device.id} customerName={customerName} customerPhone={customerPhone} open={codeOpen} onOpenChange={setCodeOpen} />
      <EnrollQrDialog deviceId={device.id} tv={tv} open={qrOpen} onOpenChange={setQrOpen} />
      {isTest && <TestPhoneDialog deviceId={device.id} showQr open={testOpen} onOpenChange={setTestOpen} />}
    </>
  );
}

export function waNumber(phone: string): string {
  const d = phone.replace(/\D/g, "");
  if (d.startsWith("0")) return "92" + d.slice(1);
  return d;
}

function CodeDialog({ onReleased, deviceId, customerName, customerPhone, open, onOpenChange }: { onReleased: () => void; deviceId: string; customerName?: string | undefined; customerPhone?: string | null | undefined; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [action, setAction] = useState<"unlock" | "extend" | "release">("unlock");
  const [hours, setHours] = useState("24");
  const gen = useMutation({
    mutationFn: () => generateUnlockCode({ data: { deviceId, action, hours: Number(hours) } }),
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) gen.reset(); }}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Offline unlock code</DialogTitle>
          <DialogDescription>
            Give this 8-digit code to the customer. Works without internet, one time only.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Code type</Label>
            <Select value={action} onValueChange={(v) => setAction(v as typeof action)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="unlock">Unlock (until next due check)</SelectItem>
                <SelectItem value="extend">Extend 3 days</SelectItem>
                <SelectItem value="release">Release (fully paid)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Valid for</Label>
            <Select value={hours} onValueChange={setHours}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {["1", "6", "24", "48"].map((h) => <SelectItem key={h} value={h}>{h} hour{h === "1" ? "" : "s"}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {gen.data ? (
            <div className="rounded-xl bg-sidebar p-4 text-center text-sidebar-foreground">
              <p className="font-mono text-4xl font-bold tracking-[0.25em] text-sidebar-primary">{gen.data.code}</p>
              <p className="mt-2 text-xs opacity-70">Expires {fmtDateTime(gen.data.expiresAt)}</p>
              <Button size="sm" variant="secondary" className="mt-3" onClick={() => { navigator.clipboard.writeText(gen.data!.code); toast.success("Copied"); }}>
                <Copy /> Copy
              </Button>
              {customerPhone ? (
                <Button size="sm" className="mt-3 ml-2 bg-[#25D366] text-white hover:bg-[#1ebe5a]" asChild>
                  <a
                    target="_blank"
                    rel="noopener noreferrer"
                    href={`https://wa.me/${waNumber(customerPhone)}?text=${encodeURIComponent(`Assalam o Alaikum${customerName ? " " + customerName : ""}, your Lockbizz unlock code is: ${gen.data.code}\nType it on the lock screen. Valid until ${fmtDateTime(gen.data.expiresAt)}.\nآپ کا ان لاک کوڈ: ${gen.data.code}`)}`}
                  >
                    <MessageSquare /> WhatsApp
                  </a>
                </Button>
              ) : null}
              {action === "release" && (
                <Button size="sm" variant="outline" className="mt-3 w-full bg-transparent text-sidebar-foreground" onClick={() => { onReleased(); onOpenChange(false); }}>
                  <ShieldOff /> Customer entered the code — mark as released
                </Button>
              )}
            </div>
          ) : (
            <Button className="w-full" onClick={() => gen.mutate()} disabled={gen.isPending}>
              {gen.isPending ? "Generating…" : "Generate code"}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
