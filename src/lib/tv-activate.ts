/** One-tap TV protection: what the TV answered, turned into a result the shop owner can act on. */
export const TV_PACKAGE = "pk.lockbizz.tv";
export const TV_ADMIN = "pk.lockbizz.tv/pk.lockbizz.app.LockbizzAdminReceiver";

export type TvActivationResult =
  | "activated"
  | "already_active"
  | "app_missing"
  | "accounts"
  | "users"
  | "other_owner"
  | "unsupported"
  | "failed";

export type TvActivationFacts = {
  /** Output of `pm path <package>`; empty when the TV app is not installed. */
  pmPath: string;
  /** Output of `pm list features`. */
  features: string;
  /** Output of `dpm set-device-owner`. */
  dpm: string;
  /** Output of `dumpsys device_policy`, read after a refusal. */
  policy: string;
};

const ownsTv = (policy: string) =>
  new RegExp(`Device Owner[\\s\\S]{0,400}${TV_PACKAGE.replace(/\./g, "\\.")}/`, "i").test(policy);

export function classifyTvActivation(f: TvActivationFacts): TvActivationResult {
  if (!f.pmPath.includes("package:")) return "app_missing";
  if (/Success/i.test(f.dpm)) return "activated";
  if (ownsTv(f.policy)) return "already_active";
  if (/account/i.test(f.dpm)) return "accounts";
  if (/several users|already.*users/i.test(f.dpm)) return "users";
  if (/already (set|has)|owner is already/i.test(f.dpm)) return "other_owner";
  if (!f.features.includes("android.software.device_admin")) return "unsupported";
  return "failed";
}

type Text = { en: string; ur: string };

export const TV_ACTIVATION_TEXT: Record<TvActivationResult, Text> = {
  activated: {
    en: "Done. TV protection is on and the customer cannot remove the app.",
    ur: "ہو گیا۔ ٹی وی پروٹیکشن آن ہے اور گاہک ایپ نہیں ہٹا سکتا۔",
  },
  already_active: {
    en: "TV protection was already on. Nothing more to do.",
    ur: "ٹی وی پروٹیکشن پہلے سے آن ہے۔ مزید کچھ کرنے کی ضرورت نہیں۔",
  },
  app_missing: {
    en: "The Lockbizz TV app is not installed on this TV. Install it first, then tap again.",
    ur: "اس ٹی وی پر لاک بِز ٹی وی ایپ انسٹال نہیں ہے۔ پہلے انسٹال کریں، پھر دوبارہ دبائیں۔",
  },
  accounts: {
    en: "Remove the Google account from the TV (Settings → Accounts), tap again, then sign back in.",
    ur: "ٹی وی سے گوگل اکاؤنٹ ہٹائیں (سیٹنگز ← اکاؤنٹس)، دوبارہ دبائیں، پھر اکاؤنٹ واپس لگا لیں۔",
  },
  users: {
    en: "This TV has more than one user profile. Remove the extra profiles in TV settings, then tap again.",
    ur: "اس ٹی وی میں ایک سے زیادہ یوزر پروفائل ہیں۔ اضافی پروفائل ہٹائیں، پھر دوبارہ دبائیں۔",
  },
  other_owner: {
    en: "Another management app already controls this TV. It needs a factory reset before Lockbizz can protect it.",
    ur: "اس ٹی وی پر پہلے سے کوئی اور مینجمنٹ ایپ لگی ہے۔ لاک بِز لگانے سے پہلے ٹی وی کو فیکٹری ری سیٹ کرنا ہوگا۔",
  },
  unsupported: {
    en: "This TV model does not support app protection, so the customer could remove the app. Do not sell it on installments with Lockbizz.",
    ur: "یہ ٹی وی ماڈل ایپ پروٹیکشن کو سپورٹ نہیں کرتا، اس لیے گاہک ایپ ہٹا سکتا ہے۔ اسے لاک بِز کے ساتھ قسطوں پر نہ بیچیں۔",
  },
  failed: {
    en: "The TV refused. Protection is NOT on. Send this message to Lockbizz support:",
    ur: "ٹی وی نے انکار کر دیا۔ پروٹیکشن آن نہیں ہوئی۔ یہ پیغام لاک بِز سپورٹ کو بھیجیں:",
  },
};

/** Why the dashboard could not get a usable TV app file by itself. */
export type TvApkProblem = "no_link" | "download" | "not_apk" | "checksum";

/** Where the TV keeps the app file for the few seconds the install takes. */
export const TV_APK_TMP = "/data/local/tmp/lockbizz-tv.apk";

/** An Android app file is a zip archive, which always starts with "PK". */
export const looksLikeApk = (bytes: Uint8Array) => bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;

/**
 * True when the file's SHA-256 is the one saved in Super Admin. The saved value may be the 64-character
 * form a computer prints or the 43-character form used in phone setup codes. With nothing saved, any file passes.
 */
export function checksumMatches(sha256Hex: string, saved: string | null | undefined): boolean {
  const want = (saved ?? "").trim();
  if (!want) return true;
  const hex = sha256Hex.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(hex)) return false;
  if (/^[0-9a-f]{64}$/i.test(want)) return want.toLowerCase() === hex;
  const bytes = hex.match(/../g)?.map((b) => String.fromCharCode(parseInt(b, 16))).join("") ?? "";
  const b64url = btoa(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return want.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") === b64url;
}

/** The TV says "Success" only when the app really went on. */
export const tvInstallOk = (pmInstall: string) => /^\s*Success\b/m.test(pmInstall) && !/Failure/i.test(pmInstall);

export const tvActivationOk = (r: TvActivationResult) => r === "activated" || r === "already_active";

/** The binding code is shown only once the TV app is on the TV, whether or not protection switched on. */
export const tvAppOnTv = (result: TvActivationResult) => result !== "app_missing";
