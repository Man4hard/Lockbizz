/** Pure shop-license rules shared by server functions and tests. */

export const USERNAME_DOMAIN = "shops.lockbizz.local";

export function normalizeUsername(u: string): string {
  return u.trim().toLowerCase().replace(/[^a-z0-9-]/g, "");
}

/** Username logins map to an internal address; real emails pass through. */
export function loginEmail(input: string): string {
  const v = input.trim().toLowerCase();
  return v.includes("@") ? v : `${normalizeUsername(v)}@${USERNAME_DOMAIN}`;
}

/** Renewal adds one year from the later of today or the current expiry (YYYY-MM-DD). */
export function renewOneYear(currentExpiry: string | null, today: string): string {
  const base = currentExpiry && currentExpiry > today ? currentExpiry : today;
  const [y, m, d] = base.split("-").map(Number) as [number, number, number];
  const next = new Date(Date.UTC(y + 1, m - 1, d));
  if (next.getUTCMonth() !== m - 1) next.setUTCDate(0); // Feb 29 -> Feb 28
  return next.toISOString().slice(0, 10);
}

export type ShopState = { status: string; license_expiry: string | null; prepaid_remaining: number; shop_type?: string; tv_prepaid_remaining?: number };

/** Returns an error message when the shop may not enroll another phone, else null. */
export function enrollBlockReason(t: ShopState, today: string, deviceType: "phone" | "tv" = t.shop_type === "tv" ? "tv" : "phone"): string | null {
  if (t.status !== "active") return "Shop account is not active";
  if (t.license_expiry && t.license_expiry < today) return "License expired. Renew to enroll more devices.";
  if (deviceType === "tv") return (t.tv_prepaid_remaining ?? 0) <= 0 ? "TV allowance exhausted. Contact Super Admin for TV slots." : null;
  if (t.prepaid_remaining <= 0) return "Phone allowance exhausted. Contact Super Admin to pay for more phone slots.";
  return null;
}
