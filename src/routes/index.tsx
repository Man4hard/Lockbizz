import { createFileRoute, Link } from "@tanstack/react-router";
import {
  BellRing,
  Check,
  ChevronDown,
  Languages,
  LayoutDashboard,
  Lock,
  MessageCircle,
  Phone,
  ShieldCheck,
  Smartphone,
  Tv,
  Wallet,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "Lockbizz — Installment lock software for mobile & TV shops" },
      {
        name: "description",
        content:
          "Lockbizz helps Pakistani shops manage installment sales, payment reminders and device locks for Android phones and TVs. Explore the software in Urdu and English.",
      },
      { property: "og:title", content: "Lockbizz — Mobile & TV installment lock software" },
      {
        property: "og:description",
        content:
          "Your shop. Your installments. Your control. Discover device locks, offline unlock codes and direct-to-shop payments with Lockbizz.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: WelcomePage,
});

function WelcomePage() {
  const { lang, setLang } = useI18n();
  const [interactive, setInteractive] = useState(false);
  useEffect(() => setInteractive(true), []);
  const ur = lang === "ur";
  const whatsappUrl = `https://wa.me/923436937400?text=${encodeURIComponent(ur ? "السلام علیکم، میں اپنی دکان کے لیے لاک بز کی معلومات چاہتا ہوں۔" : "Hello, I would like information about Lockbizz for my shop.")}`;
  const text = (en: string, اردو: string) => (ur ? اردو : en);
  const features = [
    {
      icon: Lock,
      title: text("Installment device locks", "قسط کی عدم ادائیگی پر لاک"),
      detail: text(
        "Manage device locks when installments are unpaid. Keep the due date and your shop’s contact details on the lock screen.",
        "قسط ادا نہ ہونے پر ڈیوائس لاک کا انتظام کریں۔ لاک اسکرین پر ادائیگی کی تاریخ اور دکان کی رابطہ معلومات دکھائیں۔",
      ),
    },
    {
      icon: BellRing,
      title: text("Reminders before the due date", "قسط سے پہلے یاد دہانی"),
      detail: text(
        "Phones show reminders 2 days and 1 day before the due date, helping customers remember their next payment.",
        "موبائل پر قسط کی تاریخ سے ۲ دن اور ۱ دن پہلے یاد دہانی دکھائی جاتی ہے تاکہ گاہک وقت پر ادائیگی یاد رکھے۔",
      ),
    },
    {
      icon: ShieldCheck,
      title: text("Offline unlock codes", "انٹرنیٹ کے بغیر اَن لاک کوڈ"),
      detail: text(
        "Give customers a time-limited unlock code when their device is offline. No internet on the device is needed to enter it.",
        "ڈیوائس پر انٹرنیٹ نہ ہو تو گاہک کو محدود مدت کا اَن لاک کوڈ دیں۔ کوڈ درج کرنے کے لیے ڈیوائس کا آن لائن ہونا ضروری نہیں۔",
      ),
    },
    {
      icon: Wallet,
      title: text("Payments go directly to you", "رقم سیدھی آپ کے اکاؤنٹ میں"),
      detail: text(
        "Show your own Easypaisa, JazzCash or Raast details. Check the payment yourself, record it, and unlock the device.",
        "اپنا ایزی پیسہ، جاز کیش یا راست نمبر دکھائیں۔ ادائیگی خود چیک کریں، اسے درج کریں اور ڈیوائس اَن لاک کریں۔",
      ),
    },
    {
      icon: LayoutDashboard,
      title: text("One clear shop dashboard", "دکان کا مکمل حساب ایک جگہ"),
      detail: text(
        "Keep customer records, installment schedules, payments and device status together. Spend less time chasing paperwork.",
        "گاہکوں کی معلومات، قسطوں کا شیڈول، ادائیگیاں اور ڈیوائس کی حالت ایک جگہ دیکھیں۔ کاغذی حساب میں وقت ضائع نہ کریں۔",
      ),
    },
    {
      icon: Tv,
      title: text("Phones and Android TVs", "موبائل اور اینڈرائیڈ ٹی وی"),
      detail: text(
        "Manage phone and TV sales under the right shop plan. TV installation and protection depend on the device’s setup capabilities.",
        "دکان کے مناسب پلان کے ساتھ موبائل اور ٹی وی کی فروخت سنبھالیں۔ ٹی وی کی انسٹالیشن اور حفاظت اس کی سیٹ اپ سہولتوں پر منحصر ہے۔",
      ),
    },
  ];
  const steps = [
    {
      title: text("Save the sale", "فروخت کی تفصیل درج کریں"),
      detail: text(
        "Add your customer, signed agreement and installment schedule.",
        "گاہک کی معلومات، دستخط شدہ معاہدہ اور قسطوں کا شیڈول شامل کریں۔",
      ),
    },
    {
      title: text("Set up the device", "ڈیوائس کا سیٹ اپ کریں"),
      detail: text(
        "Enroll a phone with its QR code. For TV setup, use the separate Wi-Fi helper and enter the binding code.",
        "موبائل کو کیو آر کوڈ سے شامل کریں۔ ٹی وی کے لیے الگ وائی فائی ہیلپر استعمال کریں اور بائنڈنگ کوڈ درج کریں۔",
      ),
    },
    {
      title: text("Manage every installment", "ہر قسط کا حساب رکھیں"),
      detail: text(
        "Track due payments, record collections and manage locks from your shop dashboard.",
        "ڈیش بورڈ سے واجب الادا اقساط دیکھیں، وصولی درج کریں اور لاک کا انتظام کریں۔",
      ),
    },
  ];
  const faqs = [
    [
      text("What is Lockbizz?", "لاک بز کیا ہے؟"),
      text(
        "Lockbizz is installment-lock and shop-management software for Android phone and TV sellers. It brings customers, due dates, payments and device controls into one place.",
        "لاک بز اینڈرائیڈ موبائل اور ٹی وی قسطوں پر فروخت کرنے والی دکانوں کے لیے لاک اور حساب کا سافٹ ویئر ہے۔ گاہک، قسطوں کی تاریخیں، ادائیگیاں اور ڈیوائس کنٹرول ایک جگہ ملتے ہیں۔",
      ),
    ],
    [
      text("Does Lockbizz collect my customer’s payment?", "کیا لاک بز گاہک سے رقم وصول کرتا ہے؟"),
      text(
        "No. Your customer pays your own shop account. You verify the payment and record it in Lockbizz before unlocking the device.",
        "نہیں۔ گاہک رقم آپ کی دکان کے اکاؤنٹ میں ادا کرتا ہے۔ آپ ادائیگی چیک کرکے لاک بز میں درج کرتے ہیں اور ڈیوائس اَن لاک کرتے ہیں۔",
      ),
    ],
    [
      text("Will it work on every Android TV?", "کیا یہ ہر اینڈرائیڈ ٹی وی پر چلتا ہے؟"),
      text(
        "Hardware support must be checked before a customer sale. TV protection needs supported setup permissions, and the Wi-Fi helper needs a TV that accepts network debugging. There is no guarantee for every model.",
        "گاہک کو فروخت سے پہلے ٹی وی پر سافٹ ویئر چیک کریں۔ حفاظت کے لیے سیٹ اپ کی اجازت اور وائی فائی ہیلپر کے لیے نیٹ ورک ڈیبگنگ ضروری ہے۔ ہر ماڈل کی ضمانت نہیں دی جاتی۔",
      ),
    ],
    [
      text(
        "Can a locked phone still make emergency calls?",
        "کیا لاک موبائل سے ایمرجنسی کال ہو سکتی ہے؟",
      ),
      text(
        "Yes. Calls and the emergency dialer remain available. Customer consent and a signed agreement are required before enrollment.",
        "جی ہاں۔ کال اور ایمرجنسی ڈائلر دستیاب رہتے ہیں۔ ڈیوائس شامل کرنے سے پہلے گاہک کی رضامندی اور دستخط شدہ معاہدہ ضروری ہے۔",
      ),
    ],
    [
      text("How are shop plans charged?", "دکان کے پلان کی ادائیگی کیسے ہوتی ہے؟"),
      text(
        "Shop licenses last one year. Device enrollments use prepaid slots, with separate phone and TV balances. Your assigned rate is confirmed when your shop is set up.",
        "دکان کا لائسنس ایک سال کے لیے ہوتا ہے۔ ڈیوائس شامل کرنے کے لیے پہلے سے ادا شدہ سلاٹس استعمال ہوتے ہیں، موبائل اور ٹی وی کا بیلنس الگ ہے۔ دکان بناتے وقت آپ کا ریٹ طے کیا جاتا ہے۔",
      ),
    ],
  ];

  return (
    <div className="lb-welcome" dir={ur ? "rtl" : "ltr"}>
      <header className="welcome-header">
        <div className="welcome-wrap flex items-center justify-between gap-3 py-4">
          <Link
            to="/"
            className="flex items-center gap-2 font-display text-2xl font-extrabold"
            aria-label="Lockbizz home"
            dir="ltr"
          >
            <Lock className="size-6 text-primary" strokeWidth={2.5} />
            Lockbizz<span className="text-primary">.</span>
          </Link>
          <nav
            aria-label={text("Main navigation", "مرکزی مینو")}
            className="hidden items-center gap-7 text-sm font-semibold lg:flex"
          >
            <a href="#features">{text("Features", "خصوصیات")}</a>
            <a href="#how-it-works">{text("How it works", "استعمال کا طریقہ")}</a>
            <a href="#questions">{text("Questions", "سوالات")}</a>
          </nav>
          <div className="flex shrink-0 items-center gap-2 sm:gap-4">
            <button
              className="welcome-language"
              disabled={!interactive}
              onClick={() => setLang(ur ? "en" : "ur")}
            >
              <Languages className="size-4" />
              {ur ? "English" : "اردو"}
            </button>
            <Link to="/auth" className="welcome-button welcome-button-small">
              {text("Shop login", "دکان لاگ ان")}
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="welcome-wrap welcome-hero">
          <div className="welcome-hero-copy">
            <p className="welcome-eyebrow">
              <span className="size-2 rounded-full bg-primary" />
              {text(
                "BUILT FOR INSTALLMENT SHOPS IN PAKISTAN",
                "پاکستان میں قسطوں پر فروخت کرنے والی دکانوں کے لیے",
              )}
            </p>
            <h1>
              {text("Mobile & TV", "موبائل اور ٹی وی")}
              <br />
              <span className="text-primary">{text("installment lock", "قسطوں کا لاک")}</span>
              <br />
              {text("software.", "سافٹ ویئر")}
            </h1>
            <p className="welcome-intro">
              {text(
                "Sell on installments. Keep control of your devices, payments and due dates — all from one simple shop dashboard.",
                "قسطوں پر فروخت کریں۔ ڈیوائس لاک، ادائیگیوں اور قسطوں کی تاریخوں کا انتظام دکان کے ایک آسان ڈیش بورڈ سے کریں۔",
              )}
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="welcome-button"
              >
                <MessageCircle className="size-5" />
                {text("Contact on WhatsApp", "واٹس ایپ پر رابطہ کریں")}
              </a>
              <Link to="/auth" className="welcome-button welcome-button-outline">
                {text("Shop login", "دکان لاگ ان")}
              </Link>
            </div>
            <p className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">
              <ShieldCheck className="size-4 shrink-0 text-primary" />
              {text(
                "Your shop. Your payments. Your control.",
                "آپ کی دکان۔ آپ کی وصولی۔ آپ کا کنٹرول۔",
              )}
            </p>
          </div>
          <div
            className="welcome-product"
            aria-label={text(
              "Illustration of Lockbizz device protection",
              "لاک بز ڈیوائس حفاظت کی مثال",
            )}
          >
            <div className="welcome-product-grid" />
            <div className="welcome-product-label" dir="ltr">
              <span className="size-2 rounded-full bg-success" />
              LOCKBIZZ PROTECTION
            </div>
            <div className="welcome-tv">
              <div className="welcome-tv-screen">
                <Tv className="size-7 opacity-60" />
                <span className="text-xs font-semibold">
                  {text("ANDROID TV", "اینڈرائیڈ ٹی وی")}
                </span>
                <Lock className="my-2 size-10 text-accent" />
                <p className="font-display text-lg font-bold">
                  {text("Installment protection", "قسطوں کی حفاظت")}
                </p>
                <span className="text-xs opacity-70">
                  {text("Connected to your shop", "آپ کی دکان سے منسلک")}
                </span>
              </div>
              <div className="welcome-tv-stand" />
            </div>
            <div className="welcome-phone">
              <div className="welcome-phone-camera" />
              <div className="welcome-phone-content">
                <p className="text-xs font-bold" dir="ltr">
                  Lockbizz
                </p>
                <span className="welcome-lock-icon">
                  <Lock className="size-7" />
                </span>
                <p className="font-display text-lg font-bold">
                  {text("Payment due", "قسط واجب الادا")}
                </p>
                <p className="text-xs text-muted-foreground">
                  {text("Contact your shop to pay", "ادائیگی کے لیے دکان سے رابطہ کریں")}
                </p>
                <div className="welcome-phone-due">
                  <span>{text("Next installment", "اگلی قسط")}</span>
                  <strong>{text("Your due date", "آپ کی قسط کی تاریخ")}</strong>
                </div>
                <span className="welcome-phone-pay">
                  {text("Shop payment details", "دکان کی ادائیگی کی تفصیل")}
                </span>
                <span className="mt-3 flex items-center justify-center gap-1 text-[10px] text-muted-foreground">
                  <Phone className="size-3" />
                  {text("Emergency calls available", "ایمرجنسی کال دستیاب ہے")}
                </span>
              </div>
            </div>
            <div className="welcome-floating">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-success/10 text-success">
                <Check className="size-5" />
              </span>
              <div>
                <strong>{text("Stay in control", "کنٹرول آپ کے ہاتھ میں")}</strong>
                <p>{text("Manage from your dashboard", "اپنے ڈیش بورڈ سے انتظام کریں")}</p>
              </div>
            </div>
            <p className="welcome-demo-note">
              {text(
                "Illustration · Device screens may vary",
                "صرف مثال · ڈیوائس کی اسکرین مختلف ہو سکتی ہے",
              )}
            </p>
          </div>
        </section>

        <div className="welcome-strip">
          <div className="welcome-wrap grid gap-5 py-6 sm:grid-cols-3">
            <p>
              <Smartphone />
              {text("Android phones & TVs", "اینڈرائیڈ موبائل اور ٹی وی")}
            </p>
            <p>
              <Wallet />
              {text("Direct payments to your shop", "ادائیگی سیدھی آپ کی دکان کو")}
            </p>
            <p>
              <Languages />
              {text("Urdu & English", "اردو اور انگریزی")}
            </p>
          </div>
        </div>

        <section id="features" className="welcome-wrap welcome-section">
          <div className="welcome-section-heading">
            <p className="welcome-eyebrow">
              {text("LESS PAPERWORK. MORE CONTROL.", "حساب آسان۔ کنٹرول بہتر۔")}
            </p>
            <h2>
              {text(
                "Everything your installment shop needs.",
                "قسطوں کے کاروبار کا انتظام، ایک جگہ۔",
              )}
            </h2>
            <p>
              {text(
                "Practical tools for the way your shop already works.",
                "آپ کی دکان کے روزمرہ کام کے لیے آسان سہولتیں۔",
              )}
            </p>
          </div>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {features.map(({ icon: Icon, title, detail }) => (
              <article key={title} className="welcome-feature">
                <span className="welcome-feature-icon">
                  <Icon className="size-6" />
                </span>
                <h3>{title}</h3>
                <p>{detail}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="how-it-works" className="welcome-how">
          <div className="welcome-wrap welcome-section">
            <div className="welcome-section-heading">
              <p className="welcome-eyebrow">
                {text("FROM SALE TO COLLECTION", "فروخت سے وصولی تک")}
              </p>
              <h2>
                {text("Three steps. One simpler business.", "تین مراحل۔ کاروبار کا آسان انتظام۔")}
              </h2>
            </div>
            <div className="grid gap-8 md:grid-cols-3">
              {steps.map((step, i) => (
                <article key={step.title} className="welcome-step">
                  <span dir="ltr">0{i + 1}</span>
                  <h3>{step.title}</h3>
                  <p>{step.detail}</p>
                </article>
              ))}
            </div>
            <p className="mt-9 flex items-start gap-2 border-t border-border pt-5 text-sm text-muted-foreground">
              <ShieldCheck className="mt-1 size-5 shrink-0 text-primary" />
              {text(
                "Always enroll with customer consent and a signed agreement. Check device compatibility before making a sale.",
                "ہمیشہ گاہک کی رضامندی اور دستخط شدہ معاہدے کے ساتھ ڈیوائس شامل کریں۔ فروخت سے پہلے ڈیوائس پر سافٹ ویئر چیک کریں۔",
              )}
            </p>
          </div>
        </section>

        <section
          id="questions"
          className="welcome-wrap welcome-section grid gap-10 lg:grid-cols-[0.8fr_1.2fr]"
        >
          <div className="welcome-section-heading">
            <p className="welcome-eyebrow">{text("GOOD TO KNOW", "ضروری معلومات")}</p>
            <h2>{text("Clear answers, before you start.", "شروع کرنے سے پہلے، آپ کے سوالات۔")}</h2>
            <p>
              {text(
                "Understand what Lockbizz does and how it fits your shop.",
                "جانیں کہ لاک بز کیا کرتا ہے اور آپ کی دکان کے لیے کیسے مفید ہے۔",
              )}
            </p>
          </div>
          <div>
            {faqs.map(([q, a]) => (
              <details key={q} className="welcome-faq">
                <summary>
                  {q}
                  <ChevronDown className="size-5 shrink-0 text-primary" />
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="welcome-wrap pb-16">
          <div className="welcome-cta">
            <div>
              <p className="welcome-eyebrow">{text("MADE FOR YOUR SHOP", "آپ کی دکان کے لیے")}</p>
              <h2>{text("Your next sale. Better managed.", "اگلی فروخت، بہتر انتظام کے ساتھ۔")}</h2>
              <p>
                {text(
                  "Talk to us about setting up your shop, pricing and device compatibility. Already registered? Use Shop login above.",
                  "دکان کے اکاؤنٹ، قیمت اور ڈیوائس کی مطابقت کے لیے ہم سے رابطہ کریں۔ اکاؤنٹ پہلے سے ہے؟ اوپر دکان لاگ ان کھولیں۔",
                )}
              </p>
            </div>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="welcome-button shrink-0"
            >
              <MessageCircle className="size-5" />
              {text("Let’s talk on WhatsApp", "واٹس ایپ پر بات کریں")}
            </a>
          </div>
        </section>
      </main>
      <footer className="border-t border-border">
        <div className="welcome-wrap flex flex-col items-start justify-between gap-4 py-7 sm:flex-row sm:items-center">
          <span className="font-display text-xl font-extrabold" dir="ltr">
            Lockbizz.
          </span>
          <p className="text-sm text-muted-foreground">
            {text(
              "Installment lock software for Pakistani shops.",
              "پاکستانی دکانوں کے لیے قسطوں کا لاک سافٹ ویئر۔",
            )}
          </p>
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 text-sm font-semibold text-primary"
          >
            <MessageCircle className="size-4" />
            <span dir="ltr">0343 6937400</span>
          </a>
        </div>
      </footer>
      <a
        href={whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="welcome-whatsapp-float"
        aria-label={text("Chat with Lockbizz on WhatsApp", "واٹس ایپ پر لاک بز سے رابطہ کریں")}
        title={text("Chat on WhatsApp", "واٹس ایپ پر رابطہ کریں")}
      >
        <MessageCircle className="size-7" aria-hidden="true" />
      </a>
    </div>
  );
}
