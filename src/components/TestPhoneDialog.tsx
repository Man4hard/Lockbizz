import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { QRCodeSVG } from "qrcode.react";
import { CheckCircle2, Circle, Loader2, Lock, Unlock, BadgeCheck, FlaskConical } from "lucide-react";
import { createTestDevice, getEnrollPayload } from "@/lib/devices.functions";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { fmtDateTime } from "@/lib/format";
import { LinkCode } from "@/components/LinkCode";

const RECENT_MS = 15 * 60 * 1000;

/** The shop's free test phone id (null until used). */
export function useTestDeviceId() {
  return useQuery({
    queryKey: ["test-device-id"],
    queryFn: async () => (await supabase.from("tenants").select("test_device_id").single()).data?.test_device_id ?? null,
  });
}

/** "Test the software" button, shown until the shop has used its one free test phone. */
export function TestSoftwareButton({ label, always }: { label: string; always?: boolean }) {
  const qc = useQueryClient();
  const { data: testId, isLoading } = useTestDeviceId();
  const { data: isAdmin } = useQuery({
    queryKey: ["is-super-admin"],
    queryFn: async () => ((await supabase.from("user_roles").select("role").eq("role", "super_admin")).data?.length ?? 0) > 0,
  });
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const create = useServerFn(createTestDevice);
  const m = useMutation({
    mutationFn: () => create(),
    onSuccess: (r) => { setDeviceId(r.deviceId); qc.invalidateQueries({ queryKey: ["devices"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <>
      {(always || (!isLoading && (!testId || isAdmin))) && (
        <Button variant="outline" disabled={m.isPending} onClick={() => m.mutate()}><FlaskConical /> {label}</Button>
      )}
      {deviceId && (
        <TestPhoneDialog deviceId={deviceId} showQr open={!!deviceId}
          onOpenChange={(o) => { if (!o) { setDeviceId(null); qc.invalidateQueries({ queryKey: ["test-device-id"] }); } }} />
      )}
    </>
  );
}

/** Free test run: scan QR, check-in, test lock, test unlock, then finish (release). */
export function TestPhoneDialog({ deviceId, open, onOpenChange, showQr }: { deviceId: string; open: boolean; onOpenChange: (o: boolean) => void; showQr?: boolean }) {
  const qc = useQueryClient();
  const { data: d } = useQuery({
    queryKey: ["device-test", deviceId],
    enabled: open,
    refetchInterval: open ? 5000 : false,
    queryFn: async () =>
      (await supabase.from("devices").select("id, lock_state, enrollment_status, last_seen_at").eq("id", deviceId).single()).data,
  });
  const { data: cmds } = useQuery({
    queryKey: ["device-test-cmds", deviceId],
    enabled: open,
    refetchInterval: open ? 5000 : false,
    queryFn: async () =>
      (await supabase.from("device_commands").select("type, status, created_at").eq("device_id", deviceId)
        .in("type", ["lock", "unlock"]).order("created_at", { ascending: false }).limit(10)).data ?? [],
  });

  const send = useMutation({
    mutationFn: async (type: "lock" | "unlock") => {
      const { error } = await supabase.from("device_commands").insert({ device_id: deviceId, type });
      if (error) throw error;
    },
    onSuccess: (_d, t) => { toast.success(t === "lock" ? "Test lock sent" : "Unlock sent"); qc.invalidateQueries({ queryKey: ["device-test-cmds", deviceId] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const qr = useQuery({
    queryKey: ["test-qr", deviceId],
    enabled: open && !!showQr,
    retry: false,
    queryFn: () => getEnrollPayload({ data: { deviceId } }),
  });
  const confirm = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("device_commands").insert({ device_id: deviceId, type: "release" });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Test finished. The phone is released at its next check-in.");
      qc.invalidateQueries({ queryKey: ["devices"] });
      onOpenChange(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const checkedIn = !!d?.last_seen_at && Date.now() - new Date(d.last_seen_at).getTime() < RECENT_MS;
  const lockDone = (cmds ?? []).some((c) => c.type === "lock" && c.status === "acked");
  const lockSent = (cmds ?? []).some((c) => c.type === "lock");
  const unlockDone = lockDone && (cmds ?? []).some((c) => c.type === "unlock" && c.status === "acked") && d?.lock_state !== "locked";
  const unlockSent = (cmds ?? []).some((c) => c.type === "unlock");
  const confirmed = d?.lock_state === "released" || d?.enrollment_status === "released";

  const Step = ({ ok, waiting, title, hint, children }: { ok: boolean; waiting?: boolean; title: string; hint: string; children?: React.ReactNode }) => (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 rounded-lg border p-3">
      {ok ? <CheckCircle2 className="size-5 text-success" /> : waiting ? <Loader2 className="size-5 animate-spin text-muted-foreground" /> : <Circle className="size-5 text-muted-foreground" />}
      <div className="min-w-0 space-y-2">
        <p className="text-sm font-semibold">{title}</p>
        <p className="text-xs text-muted-foreground">{hint}</p>
        {children}
      </div>
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Test the software</DialogTitle>
          <DialogDescription>Your free test phone, not billed. Use a spare phone, not a customer's. Try lock and unlock, then finish the test.</DialogDescription>
        </DialogHeader>
        <div className="max-h-[60vh] space-y-3 overflow-y-auto">
          {showQr && (
            <div className="space-y-2 rounded-lg border p-3">
              <p className="text-sm font-semibold">0. Set up the phone</p>
              <p className="text-xs text-muted-foreground">Factory-reset a spare phone, tap the welcome screen 6 times and scan this QR.</p>
              {qr.isLoading ? <p className="text-xs text-muted-foreground">Loading QR…</p> : qr.error ? (
                <p className="text-xs text-destructive">{qr.error.message}</p>
              ) : qr.data && (
                <div className="flex justify-center rounded-xl bg-white p-3"><QRCodeSVG value={qr.data.json} size={220} level="L" marginSize={1} /></div>
              )}
              {qr.data && <LinkCode code={qr.data.linkCode} />}
            </div>
          )}
          <Step ok={checkedIn} waiting={!checkedIn} title="1. Phone is connected"
            hint={d?.last_seen_at ? `Last check-in: ${fmtDateTime(d.last_seen_at)}` : "Waiting for the first check-in. Keep the phone on the internet and open the Lockbizz app."} />
          <Step ok={lockDone} waiting={lockSent && !lockDone} title="2. Test lock"
            hint={lockSent && !lockDone ? "Sent. The phone gets it at its next check-in. To speed it up, open the Lockbizz app on the phone." : "The phone should show the lock screen. Calls and emergency keep working."}>
            {!lockDone && <Button size="sm" variant="destructive" disabled={!checkedIn || send.isPending} onClick={() => send.mutate("lock")}><Lock /> Send test lock</Button>}
          </Step>
          <Step ok={unlockDone} waiting={unlockSent && !unlockDone} title="3. Test unlock"
            hint={unlockSent && !unlockDone ? "Sent. The phone gets it at its next check-in. To speed it up, open the Lockbizz app on the phone." : "The phone should go back to normal."}>
            {lockDone && !unlockDone && <Button size="sm" variant="outline" disabled={send.isPending} onClick={() => send.mutate("unlock")}><Unlock /> Send unlock</Button>}
          </Step>
        </div>
        {confirmed ? (
          <p className="rounded-lg bg-success/15 p-3 text-sm font-medium text-success"><BadgeCheck className="mr-1 inline size-4" /> Test finished. This phone is released.</p>
        ) : (
          <Button className="w-full" disabled={!(checkedIn && lockDone && unlockDone) || confirm.isPending} onClick={() => confirm.mutate()}>
            <BadgeCheck /> Everything works, finish test
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}
