import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, FileUp, Loader2, ShieldCheck, TriangleAlert, Usb } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { TV_ACTIVATION_TEXT, checksumMatches, looksLikeApk, tvActivationOk, tvAppOnTv, type TvActivationResult, type TvApkProblem } from "@/lib/tv-activate";
import { getTvAppFile } from "@/lib/tv.functions";
import { activateTvOverUsb, type TvApkSource, type TvUsbStage } from "@/lib/tv-usb";

type State =
  | { step: "idle" }
  | { step: "connect" | TvUsbStage; percent?: number }
  | { step: "no_usb" }
  | { step: "need_file"; reason: TvApkProblem }
  | { step: "install_failed"; detail: string }
  | { step: "error"; detail: string; busy: boolean }
  | { step: "done"; result: TvActivationResult; detail: string; installed: boolean };

const T = {
  title: { en: "Install the TV app and turn on protection", ur: "ٹی وی ایپ لگائیں اور پروٹیکشن آن کریں" },
  intro: {
    en: "Puts the Lockbizz TV app on the TV if it is not there, then stops the customer from removing it. Join this phone or computer to the TV with a USB cable, then tap the button.",
    ur: "اگر ٹی وی پر لاک بِز ٹی وی ایپ نہیں ہے تو لگا دیتا ہے، پھر گاہک اسے ہٹا نہیں سکتا۔ اس فون یا کمپیوٹر کو یو ایس بی کیبل سے ٹی وی کے ساتھ جوڑیں، پھر بٹن دبائیں۔",
  },
  button: { en: "Install and activate TV", ur: "ایپ لگائیں اور ٹی وی ایکٹیویٹ کریں" },
  again: { en: "Try again", ur: "دوبارہ کوشش کریں" },
  connect: { en: "Choose the TV in the list that opened, then tap Connect.", ur: "جو فہرست کھلی ہے اس میں ٹی وی چنیں، پھر Connect دبائیں۔" },
  approve: {
    en: "Look at the TV screen. If it asks “Allow USB debugging?”, press OK with the remote.",
    ur: "ٹی وی کی اسکرین دیکھیں۔ اگر “Allow USB debugging?” پوچھے تو ریموٹ سے OK دبائیں۔",
  },
  download: { en: "Getting the Lockbizz TV app…", ur: "لاک بِز ٹی وی ایپ حاصل کی جا رہی ہے…" },
  install: { en: "Putting the app on the TV. Keep the cable connected…", ur: "ایپ ٹی وی پر لگ رہی ہے۔ کیبل لگی رہنے دیں…" },
  working: { en: "Turning on protection…", ur: "پروٹیکشن آن ہو رہی ہے…" },
  installed: { en: "The Lockbizz TV app was installed on this TV.", ur: "لاک بِز ٹی وی ایپ اس ٹی وی پر لگا دی گئی ہے۔" },
  noUsb: {
    en: "This browser cannot talk to a TV. Open Lockbizz in Google Chrome on an Android phone or a computer.",
    ur: "یہ براؤزر ٹی وی سے بات نہیں کر سکتا۔ لاک بِز کو اینڈرائیڈ فون یا کمپیوٹر پر گوگل کروم میں کھولیں۔",
  },
  busy: {
    en: "Another program is already using this TV connection. Close it (for example Android Studio), unplug and plug the cable, then try again.",
    ur: "کوئی اور پروگرام پہلے سے یہ کنکشن استعمال کر رہا ہے۔ اسے بند کریں، کیبل نکال کر دوبارہ لگائیں، پھر کوشش کریں۔",
  },
  error: {
    en: "Could not reach the TV. Check the cable, make sure USB debugging is on in the TV's developer settings, then try again.",
    ur: "ٹی وی سے رابطہ نہیں ہو سکا۔ کیبل چیک کریں، ٹی وی کی ڈیولپر سیٹنگز میں USB debugging آن کریں، پھر دوبارہ کوشش کریں۔",
  },
  installFailed: {
    en: "The TV did not accept the app, so nothing was installed and protection is NOT on. Send this message to Lockbizz support:",
    ur: "ٹی وی نے ایپ قبول نہیں کی، اس لیے ایپ نہیں لگی اور پروٹیکشن آن نہیں ہوئی۔ یہ پیغام لاک بِز سپورٹ کو بھیجیں:",
  },
  pick: { en: "Choose the TV app file", ur: "ٹی وی ایپ کی فائل چنیں" },
  picked: { en: "File chosen:", ur: "چنی گئی فائل:" },
} as const;

const NEED_FILE: Record<TvApkProblem, { en: string; ur: string }> = {
  no_link: {
    en: "The TV app is not on this TV, and no TV app download is saved in Lockbizz yet. Choose the TV app file from this phone or computer, then tap the button again.",
    ur: "اس ٹی وی پر ٹی وی ایپ نہیں ہے، اور لاک بِز میں ابھی ٹی وی ایپ کا ڈاؤن لوڈ محفوظ نہیں۔ اس فون یا کمپیوٹر سے ٹی وی ایپ کی فائل چنیں، پھر بٹن دوبارہ دبائیں۔",
  },
  download: {
    en: "The TV app is not on this TV, and Lockbizz could not download it. Choose the TV app file from this phone or computer, then tap the button again.",
    ur: "اس ٹی وی پر ٹی وی ایپ نہیں ہے، اور لاک بِز اسے ڈاؤن لوڈ نہیں کر سکا۔ اس فون یا کمپیوٹر سے ٹی وی ایپ کی فائل چنیں، پھر بٹن دوبارہ دبائیں۔",
  },
  not_apk: {
    en: "That is not an Android app file. Choose the Lockbizz TV app file (it ends in .apk), then tap the button again.",
    ur: "یہ اینڈرائیڈ ایپ کی فائل نہیں ہے۔ لاک بِز ٹی وی ایپ کی فائل چنیں (جس کے آخر میں ‎.apk‎ ہو)، پھر بٹن دوبارہ دبائیں۔",
  },
  checksum: {
    en: "That file is not the official Lockbizz TV app, so it was not installed. Choose the correct file, then tap the button again.",
    ur: "یہ فائل لاک بِز ٹی وی کی اصل ایپ نہیں ہے، اس لیے نہیں لگائی گئی۔ درست فائل چنیں، پھر بٹن دوبارہ دبائیں۔",
  },
};

const sha256Hex = async (bytes: Uint8Array) =>
  Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes as BufferSource)), (b) => b.toString(16).padStart(2, "0")).join("");

/** One tap: installs Lockbizz TV when missing and makes it the TV's managing app, over a USB cable, straight from the browser. */
export function TvActivateButton({ onInstalled }: { onInstalled?: () => void } = {}) {
  const { lang } = useI18n();
  const appFile = useServerFn(getTvAppFile);
  const [s, setS] = useState<State>({ step: "idle" });
  const [file, setFile] = useState<File | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const running = s.step === "connect" || s.step === "approve" || s.step === "download" || s.step === "install" || s.step === "working";

  /** The official file from Lockbizz, or the one the owner chose; either must match the saved checksum. */
  const loadApk: TvApkSource = async () => {
    let info: { hasLink: boolean; checksum: string | null };
    try {
      info = await appFile();
    } catch {
      return { ok: false, reason: "download" };
    }
    let bytes: Uint8Array;
    if (file) {
      bytes = new Uint8Array(await file.arrayBuffer());
      if (!looksLikeApk(bytes)) return { ok: false, reason: "not_apk" };
    } else {
      if (!info.hasLink) return { ok: false, reason: "no_link" };
      try {
        const { data } = await supabase.auth.getSession();
        const res = await fetch("/api/tv-apk", { headers: { Authorization: `Bearer ${data.session?.access_token ?? ""}` } });
        if (!res.ok) return { ok: false, reason: "download" };
        bytes = new Uint8Array(await res.arrayBuffer());
      } catch {
        return { ok: false, reason: "download" };
      }
      if (!looksLikeApk(bytes)) return { ok: false, reason: "download" };
    }
    if (!checksumMatches(await sha256Hex(bytes), info.checksum)) return { ok: false, reason: file ? "checksum" : "download" };
    return { ok: true, bytes };
  };

  const run = async () => {
    setS({ step: "connect" });
    try {
      const out = await activateTvOverUsb((step, percent) => setS(percent === undefined ? { step } : { step, percent }), loadApk);
      if (out.kind === "no_usb") setS({ step: "no_usb" });
      else if (out.kind === "cancelled") setS({ step: "idle" });
      else if (out.kind === "need_file") {
        setFile(null);
        setS({ step: "need_file", reason: out.reason });
      } else if (out.kind === "install_failed") setS({ step: "install_failed", detail: out.detail });
      else {
        setS({ step: "done", result: out.result, detail: out.detail, installed: out.installed });
        if (tvAppOnTv(out.result)) onInstalled?.();
      }
    } catch (e) {
      const err = e instanceof Error ? e : new Error(String(e));
      if (err.name === "NotFoundError") setS({ step: "idle" }); // picker closed without choosing
      else setS({ step: "error", detail: err.message, busy: /busy|claim|in use/i.test(`${err.name} ${err.message}`) });
    }
  };

  const ok = s.step === "done" && tvActivationOk(s.result);

  return (
    <div className={lang === "ur" ? "space-y-2 rounded-lg border p-3 text-start [&_p]:leading-loose" : "space-y-2 rounded-lg border p-3 text-start"} data-testid="tv-activate">
      <p className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck className="size-4 shrink-0 text-primary" /> {T.title[lang]}</p>
      <p className="text-xs text-muted-foreground">{T.intro[lang]}</p>

      {running && (
        <p className="flex items-start gap-2 rounded-md bg-secondary p-2 text-sm" role="status">
          <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin" />
          <span className="min-w-0">
            {T[s.step][lang]}
            {s.step === "install" && s.percent !== undefined && <span dir="ltr" className="ms-1 font-semibold tabular-nums">{s.percent}%</span>}
          </span>
        </p>
      )}
      {s.step === "no_usb" && <p className="rounded-md bg-warning/25 p-2 text-sm" role="alert">{T.noUsb[lang]}</p>}
      {s.step === "need_file" && (
        <div className="space-y-2 rounded-md bg-warning/25 p-2 text-sm" role="alert">
          <p>{NEED_FILE[s.reason][lang]}</p>
          <input
            ref={picker}
            type="file"
            accept=".apk,application/vnd.android.package-archive"
            className="sr-only"
            aria-label={T.pick[lang]}
            data-testid="tv-apk-file"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
          <Button type="button" variant="outline" size="sm" className="w-full" onClick={() => picker.current?.click()}>
            <FileUp /> {T.pick[lang]}
          </Button>
          {file && <p className="text-xs">{T.picked[lang]} <span dir="ltr" className="break-all font-mono">{file.name}</span></p>}
        </div>
      )}
      {s.step === "install_failed" && (
        <div className="rounded-md bg-destructive/10 p-2 text-sm text-destructive" role="alert">
          <p className="flex items-start gap-2"><TriangleAlert className="mt-0.5 size-4 shrink-0" /> <span className="min-w-0">{T.installFailed[lang]}</span></p>
          {s.detail && <p dir="ltr" className="mt-2 break-words font-mono text-[11px]">{s.detail}</p>}
        </div>
      )}
      {s.step === "error" && (
        <div className="rounded-md bg-destructive/10 p-2 text-sm text-destructive" role="alert">
          <p className="flex items-start gap-2"><TriangleAlert className="mt-0.5 size-4 shrink-0" /> <span className="min-w-0">{(s.busy ? T.busy : T.error)[lang]}</span></p>
        </div>
      )}
      {s.step === "done" && (
        <div className={ok ? "rounded-md bg-success/15 p-2 text-sm text-success" : "rounded-md bg-destructive/10 p-2 text-sm text-destructive"} role={ok ? "status" : "alert"}>
          {s.installed && <p className="mb-1 flex items-start gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0" /> <span className="min-w-0">{T.installed[lang]}</span></p>}
          <p className="flex items-start gap-2">
            {ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" /> : <TriangleAlert className="mt-0.5 size-4 shrink-0" />}
            <span className="min-w-0">{TV_ACTIVATION_TEXT[s.result][lang]}</span>
          </p>
          {s.result === "failed" && s.detail && <p dir="ltr" className="mt-2 break-words font-mono text-[11px]">{s.detail}</p>}
        </div>
      )}

      {!ok && (
        <Button className="w-full" onClick={run} disabled={running || (s.step === "need_file" && !file)}>
          <Usb /> {s.step === "idle" || s.step === "need_file" || running ? T.button[lang] : T.again[lang]}
        </Button>
      )}
    </div>
  );
}

const L = {
  wait: { en: "The binding code will appear here after the TV app is installed.", ur: "ٹی وی ایپ لگنے کے بعد بائنڈنگ کوڈ یہاں نظر آئے گا۔" },
  code: { en: "Binding code — open Lockbizz TV on the TV and type this code with the remote:", ur: "بائنڈنگ کوڈ — ٹی وی پر لاک بِز ٹی وی کھولیں اور ریموٹ سے یہ کوڈ لکھیں:" },
  once: { en: "Works once, for 1 hour. Keep it private.", ur: "صرف ایک بار، ایک گھنٹے تک چلتا ہے۔ اسے خفیہ رکھیں۔" },
} as const;

/** TV setup in order: first install and protect over USB, then the binding code once the app is on the TV. */
export function TvLinkSteps({ code }: { code?: string | undefined }) {
  const { lang } = useI18n();
  const [ready, setReady] = useState(false);
  return (
    <div className="space-y-3" data-testid="tv-link-steps">
      <TvActivateButton onInstalled={() => setReady(true)} />
      {code && ready ? (
        <div className={lang === "ur" ? "space-y-1 rounded-lg border border-dashed p-3 text-center [&_p]:leading-loose" : "space-y-1 rounded-lg border border-dashed p-3 text-center"} data-testid="tv-binding-code">
          <p className="text-xs text-muted-foreground">{L.code[lang]}</p>
          <p dir="ltr" className="font-mono text-2xl font-bold tracking-widest">{code}</p>
          <p className="text-[11px] text-muted-foreground">{L.once[lang]}</p>
        </div>
      ) : code ? (
        <div className={lang === "ur" ? "rounded-lg border border-dashed p-3 text-center [&_p]:leading-loose" : "rounded-lg border border-dashed p-3 text-center"}>
          <p className="text-xs text-muted-foreground">{L.wait[lang]}</p>
        </div>
      ) : null}
    </div>
  );
}
