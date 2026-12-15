export const SETUP_STEPS = [
  { key: "agreement", en: "Agreement signed & consent", ur: "معاہدہ اور رضامندی" },
  { key: "reset", en: "Phone reset, no Google account", ur: "موبائل ری سیٹ، گوگل اکاؤنٹ نہیں" },
  { key: "qr", en: "QR scanned & app installed", ur: "QR اسکین اور ایپ انسٹال" },
  { key: "checkin", en: "Phone checked in", ur: "موبائل کا رابطہ ہوا" },
  { key: "locktest", en: "Lock/unlock tested", ur: "لاک/اَن لاک آزمایا" },
] as const;

export const TV_SETUP_STEPS = [
 {key:"agreement",en:"Agreement signed & consent",ur:"معاہدہ اور رضامندی"},
 {key:"installed",en:"TV app installed & linked",ur:"ٹی وی ایپ انسٹال اور لنک"},
 {key:"checkin",en:"TV checked in",ur:"ٹی وی کا رابطہ ہوا"},
 {key:"management",en:"Device management verified",ur:"ڈیوائس انتظام کی تصدیق"},
 {key:"locktest",en:"Remote, lock/unlock & release tested",ur:"ریموٹ، لاک اور ریلیز آزمایا"},
] as const;
export type SetupSteps = Record<string, boolean>;

export function setupProgress(steps: unknown, tv = false): { done: number; total: number; complete: boolean } {
  const s = (steps && typeof steps === "object" ? steps : {}) as SetupSteps;
  const list = tv ? TV_SETUP_STEPS : SETUP_STEPS;
  const done = list.filter((x) => s[x.key] === true).length;
  return { done, total: list.length, complete: done === list.length };
}
