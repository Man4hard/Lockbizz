import { createFileRoute, Link } from "@tanstack/react-router";
import { PageHeader } from "@/components/brand";
import { usePhoneAllowance } from "@/components/PhoneAllowance";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/enroll-guide")({
  staticData: { sitemap: false },
  validateSearch: (s: Record<string, unknown>): { device?: string } => typeof s["device"] === "string" ? {device:s["device"]} : {},
  head: () => ({
    meta: [
      { title: "Enroll a phone — Lockbizz" },
      { name: "description", content: "Step-by-step guide to enrolling a financed phone with Lockbizz." },
      { property: "og:title", content: "Enroll a phone — Lockbizz" },
      { property: "og:description", content: "Step-by-step guide to enrolling a financed phone with Lockbizz." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Guide,
});

type L = { en: string; ur: string };
type Shot = { src: string; w: number; h: number } & L;
const shot = (name: string, w: number, h: number, en: string, ur: string): Shot => ({ src: `/guide/${name}.webp`, w, h, en, ur });
const STEPS: { title: L; items: L[]; shots?: Shot[] }[] = [
  {
    title: { en: "Before you start", ur: "شروع کرنے سے پہلے" },
    items: [
      { en: "Use a new or factory-reset phone. Do not add a Google account yet.", ur: "نیا یا فیکٹری ری سیٹ موبائل استعمال کریں۔ ابھی گوگل اکاؤنٹ شامل نہ کریں۔" },
      { en: "Keep Wi-Fi ready and the phone charged above 50%.", ur: "وائی فائی تیار رکھیں اور موبائل کی بیٹری 50٪ سے زیادہ ہو۔" },
      { en: "The customer must sign the agreement and agree to the lock and location rules.", ur: "گاہک معاہدے پر دستخط کرے اور لاک اور لوکیشن کی شرائط سے رضامندی دے۔" },
    ],
  },
  {
    title: { en: "Create the contract", ur: "معاہدہ بنائیں" },
    items: [
      { en: "Add the customer, then record the financed sale and phone details.", ur: "گاہک شامل کریں، پھر قسطوں پر فروخت اور موبائل کی تفصیل درج کریں۔" },
      { en: "Open the customer's page and show the enrollment QR code.", ur: "گاہک کا صفحہ کھولیں اور اندراج کا QR کوڈ دکھائیں۔" },
    ],
    shots: [
      shot("add-customer", 1384, 1151, "Add a Device, step 1: customer details, agreement photo and consent.", "ڈیوائس شامل کریں، مرحلہ 1: گاہک کی تفصیل، معاہدے کی تصویر اور رضامندی۔"),
      shot("add-phone", 1384, 535, "Step 2: phone brand, model and IMEI (dial *#06#).", "مرحلہ 2: موبائل کا برانڈ، ماڈل اور IMEI (‎*#06#‎ ملائیں)۔"),
      shot("add-plan", 1384, 1044, "Step 3: price, down payment and installments, then Save & generate QR.", "مرحلہ 3: قیمت، ایڈوانس اور قسطیں، پھر Save & generate QR دبائیں۔"),
    ],
  },
  {
    title: { en: "Scan the QR", ur: "QR اسکین کریں" },
    items: [
      { en: "On the phone's first welcome screen, tap the same spot 6 times.", ur: "موبائل کی پہلی ویلکم اسکرین پر ایک ہی جگہ 6 بار ٹیپ کریں۔" },
      { en: "Connect to Wi-Fi, then scan the QR code from the dashboard.", ur: "وائی فائی سے جڑیں، پھر ڈیش بورڈ کا QR کوڈ اسکین کریں۔" },
      { en: "Wait while Lockbizz installs and becomes the phone's manager. Finish setup.", ur: "Lockbizz کے انسٹال ہونے تک انتظار کریں، پھر سیٹ اپ مکمل کریں۔" },
    ],
    shots: [
      shot("sale-saved-qr", 1384, 1386, "After saving, this QR appears. Scan it with the new phone. (The QR in this picture is only a sample.)", "محفوظ کرنے کے بعد یہ QR آتا ہے۔ نئے موبائل سے اسکین کریں۔ (اس تصویر کا QR صرف نمونہ ہے۔)"),
    ],
  },
  {
    title: { en: "Confirm it worked", ur: "تصدیق کریں" },
    items: [
      { en: "The phone appears on the Devices page with a recent check-in.", ur: "موبائل، موبائل والے صفحے پر حالیہ رابطے کے ساتھ نظر آئے۔" },
      { en: "Test Lock and Unlock once in front of the customer.", ur: "گاہک کے سامنے ایک بار لاک اور اَن لاک آزمائیں۔" },
    ],
    shots: [
      shot("phone-card", 950, 500, "Devices page: the phone shows Enrolled with a recent \"seen\" time, plus Lock and Unlock buttons.", "موبائل والا صفحہ: موبائل Enrolled اور حالیہ رابطے کے ساتھ، اور Lock / Unlock کے بٹن۔"),
      shot("customer-page", 2040, 1040, "Customer page: installments on the left, phone status and controls on the right.", "گاہک کا صفحہ: بائیں طرف قسطیں، دائیں طرف موبائل کی حالت اور بٹن۔"),
    ],
  },
  {
    title: { en: "If the client factory-resets the phone", ur: "اگر گاہک فیکٹری ری سیٹ کر دے" },
    items: [
      { en: "The app is removed, but Google account protection asks for the old account before the phone can be used.", ur: "ایپ ہٹ جاتی ہے، مگر گوگل اکاؤنٹ پروٹیکشن پرانا اکاؤنٹ مانگے گی۔" },
      { en: "Watch the \"last check-in\" time. A phone that stops checking in needs attention.", ur: "\"آخری رابطہ\" کا وقت دیکھتے رہیں۔ رابطہ بند ہو تو توجہ دیں۔" },
      { en: "Contact the customer, collect the phone, and enroll it again with a new QR.", ur: "گاہک سے رابطہ کریں، موبائل واپس لیں اور نئے QR سے دوبارہ اندراج کریں۔" },
    ],
  },
  {
    title: { en: "Releasing the phone", ur: "موبائل آزاد کرنا" },
    items: [
      { en: "When the final payment is approved, the phone is released automatically.", ur: "آخری ادائیگی منظور ہوتے ہی موبائل خود بخود آزاد ہو جاتا ہے۔" },
      { en: "Check the Devices page shows it as released, then the customer can uninstall the app.", ur: "تصدیق کریں کہ موبائل آزاد دکھا رہا ہے، پھر گاہک ایپ ہٹا سکتا ہے۔" },
    ],
    shots: [
      shot("record-payment", 768, 792, "Record payment: open the customer and enter the amount received.", "ادائیگی درج کریں: گاہک کھولیں اور وصول شدہ رقم لکھیں۔"),
    ],
  },
  {
    title: { en: "Rules to remember", ur: "یاد رکھنے کے اصول" },
    items: [
      { en: "Calls and the emergency dialer always work, even when locked.", ur: "لاک ہونے پر بھی کالز اور ایمرجنسی ڈائلر ہمیشہ کام کرتے ہیں۔" },
      { en: "Location is used only with the customer's consent.", ur: "لوکیشن صرف گاہک کی رضامندی سے استعمال ہوتی ہے۔" },
    ],
  },
];

function Guide() {
  const allowance=usePhoneAllowance();
  const { lang } = useI18n();
  const { device } = Route.useSearch();
  const hybrid = allowance.data?.shop_type === "hybrid";
  const choice = hybrid ? <div className="mb-4 flex flex-wrap gap-4"><Link to="/enroll-guide" search={{device:"phone"}} className="text-primary underline">{lang === "ur" ? "موبائل کا اندراج" : "Phone setup guide"}</Link><Link to="/enroll-guide" search={{device:"tv"}} className="text-primary underline">{lang === "ur" ? "ٹی وی سیٹ اپ گائیڈ" : "TV setup guide"}</Link></div> : null;
  if(allowance.data?.shop_type==="tv" || (hybrid && device === "tv"))return <>{choice}<TvGuide/></>;
  return (
    <>
      {choice}
      <PageHeader
        title={lang === "ur" ? "موبائل کا اندراج" : "Enroll a phone"}
        subtitle={lang === "ur" ? "قدم بہ قدم رہنمائی" : "Step-by-step setup for a financed phone."}
      />
      <ol className="space-y-4">
        {STEPS.map((s, i) => (
          <li key={i} className="lb-card p-5">
            <h2 className="mb-3 flex items-center gap-3 font-display text-lg font-bold">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary text-sm text-primary-foreground">{i + 1}</span>
              {s.title[lang]}
            </h2>
            <ul className="list-disc space-y-1.5 ps-12 text-sm text-muted-foreground">
              {s.items.map((it, j) => <li key={j}>{it[lang]}</li>)}
            </ul>
            {s.shots && (
              <div className="mt-4 grid gap-4 ps-0 sm:ps-12">
                {s.shots.map((im) => (
                  <figure key={im.src} className="space-y-1.5">
                    <a href={im.src} target="_blank" rel="noopener" className="block overflow-hidden rounded-lg border bg-muted">
                      <img src={im.src} alt={im[lang]} width={im.w} height={im.h} loading="lazy" className="mx-auto h-auto max-h-[32rem] w-auto max-w-full" />
                    </a>
                    <figcaption className="text-xs text-muted-foreground">{im[lang]}</figcaption>
                  </figure>
                ))}
              </div>
            )}
          </li>
        ))}
      </ol>
    </>
  );
}

function TvGuide() {
 const {lang}=useI18n();
 const steps=[
 ["Choose the TV","Enter any Android TV, Google TV or Android TV box brand and model. No Super Admin model approval is required.","ٹی وی منتخب کریں","اینڈرائیڈ ٹی وی، گوگل ٹی وی یا ٹی وی باکس کا برانڈ اور ماڈل درج کریں۔ سپر ایڈمن سے ماڈل کی منظوری ضروری نہیں۔"],
 ["Customer consent and TV slots","Collect the signed agreement. Check your TV allowance, then add a TV with its model and serial or shop asset reference.","معاہدہ اور گنجائش","دستخط شدہ معاہدہ لیں، ٹی وی کی گنجائش دیکھیں اور ماڈل و سیریل درج کریں۔"],
 ["Install and link","Download the TV APK in Settings. Follow the tested model-specific management setup. Enter the one-time link code with the remote. Linking alone does not prove protection.","انسٹال اور لنک","ٹی وی ایپ انسٹال کریں اور ریموٹ سے لنک کوڈ درج کریں۔ لنک ہونا لاک کی حفاظت کی تصدیق نہیں۔"],
 ["Test before handover","Verify check-in, Home/Back/settings escape attempts, reboot, lock/unlock, offline code and final release. A box cannot block another television input.","گاہک کو دینے سے پہلے آزمائیں","رابطہ، ریموٹ، ری اسٹارٹ، لاک، اَن لاک اور ریلیز آزمائیں۔ باکس ٹی وی کے دوسرے ان پٹ بند نہیں کرتا۔"],
 ["Payments and power-off","Record the customer's payment in their ledger. The TV updates on its next connection. Reminders are 2 and 1 days before due; locking starts at midnight Pakistan time on the due date. A powered-off TV checks its schedule at startup.","ادائیگی اور بجلی","گاہک کی ادائیگی درج کریں۔ ٹی وی اگلے رابطے پر اپ ڈیٹ ہوگا۔ یاد دہانی دو دن اور ایک دن پہلے، لاک آخری تاریخ شروع ہوتے ہی ہوگا۔"],
 ];
 return <><PageHeader title={lang==="ur"?"ٹی وی سیٹ اپ گائیڈ":"TV setup guide"}/><p role="status" className="mb-5 rounded-lg border p-4">{lang==="ur"?"ماڈل کی منظوری کے بغیر ٹی وی کا اندراج کریں۔ گاہک کو دینے سے پہلے ایپ، حفاظت اور لاک و اَن لاک آزمائیں۔":"Enroll any TV model without approval. Install, activate and test protection before customer handover."}</p>{steps.map(([title,text,urTitle,urText],i)=><section key={title} className="lb-card mb-4 space-y-2 p-5"><h2 className="font-display text-lg font-bold">{i+1}. {lang==="ur"?urTitle:title}</h2><p>{lang==="ur"?urText:text}</p></section>)}</>;
}
