import { useI18n } from "@/lib/i18n";

/** Backup for the setup QR: the one-time code typed into the phone app if it shows "Link this phone". */
export function LinkCode({ code }: { code: string }) {
  return (
    <div className="space-y-1 rounded-lg border border-dashed p-3 text-center">
      <p className="text-xs text-muted-foreground">If the phone app asks to "Link this phone", type this code:</p>
      <p className="font-mono text-2xl font-bold tracking-widest">{code}</p>
      <p className="text-[11px] text-muted-foreground">Works once, for 1 hour. Keep it private.</p>
    </div>
  );
}

const TV = {
  code: { en: "Binding code — open Lockbizz TV on the TV and type this code with the remote:", ur: "بائنڈنگ کوڈ — ٹی وی پر لاک بِز ٹی وی کھولیں اور ریموٹ سے یہ کوڈ لکھیں:" },
  once: { en: "Works once, for 1 hour. Keep it private.", ur: "صرف ایک بار، ایک گھنٹے تک چلتا ہے۔ اسے خفیہ رکھیں۔" },
  helper: {
    en: "TV app not on the TV yet? Open the Lockbizz TV Helper app on your phone and tap its button first.",
    ur: "ٹی وی پر ابھی ایپ نہیں لگی؟ پہلے اپنے فون پر لاک بِز ٹی وی ہیلپر ایپ کھولیں اور اس کا بٹن دبائیں۔",
  },
} as const;

/** The TV's one-time binding code, shown as soon as the sale is saved; the phone helper app installs and protects the TV app. */
export function TvBindingCode({ code }: { code: string }) {
  const { lang } = useI18n();
  return (
    <div className={lang === "ur" ? "space-y-1 rounded-lg border border-dashed p-3 text-center [&_p]:leading-loose" : "space-y-1 rounded-lg border border-dashed p-3 text-center"} data-testid="tv-binding-code">
      <p className="text-xs text-muted-foreground">{TV.code[lang]}</p>
      <p dir="ltr" className="font-mono text-2xl font-bold tracking-widest">{code}</p>
      <p className="text-[11px] text-muted-foreground">{TV.once[lang]}</p>
      <p className="pt-1 text-xs text-muted-foreground">{TV.helper[lang]}</p>
    </div>
  );
}
