export type ShopType = "mobile" | "tv" | "hybrid";
export type TvCategory = "android_tv" | "google_tv" | "tv_box";
export const TV_CATEGORIES = ["android_tv", "google_tv", "tv_box"] as const;
export function shopLabel(type: string, ur = false): string {
  if (type === "hybrid") return ur ? "ہائبرڈ شاپ" : "Hybrid shop";
  return type === "tv" ? (ur ? "ٹی وی شاپ" : "TV shop") : (ur ? "موبائل شاپ" : "Mobile shop");
}
export function deviceMatchesShop(shopType: string, deviceType: string): boolean {
  if (shopType === "hybrid") return deviceType === "phone" || deviceType === "tv";
  return shopType === "tv" ? deviceType === "tv" : shopType === "mobile" && deviceType === "phone";
}
export function allowanceFor(t: { shop_type: string; prepaid_remaining: number; tv_prepaid_remaining: number }, deviceType?: "phone" | "tv"): number {
  return (deviceType ?? (t.shop_type === "tv" ? "tv" : "phone")) === "tv" ? t.tv_prepaid_remaining : t.prepaid_remaining;
}
export function tvRate(override: number | null, fallback: number | null): number | null {
  return override ?? fallback;
}
