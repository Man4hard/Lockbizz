// Pure billing rules for monthly per-phone shop billing (client-safe).

/** UTC instants for the start/end of a calendar month in Pakistan time (UTC+5). month = "YYYY-MM". */
export function monthRangePk(month: string): { start: string; end: string } {
  const [y = 1970, m = 1] = month.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 1, 1, -5));
  const end = new Date(Date.UTC(y, m, 1, -5));
  return { start: start.toISOString(), end: end.toISOString() };
}

export function billAmount(phones: number, rate: number): number {
  return Math.max(0, Math.round(phones)) * Math.max(0, rate);
}

export function monthLabel(month: string): string {
  const [y = 1970, m = 1] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
}

export function invoiceText(p: { shop: string; month: string; phones: number; rate: number; paymentInfo?: string | null | undefined }): string {
  const total = billAmount(p.phones, p.rate);
  const lines = [
    `Lockbizz bill — ${monthLabel(p.month)}`,
    `Shop: ${p.shop}`,
    `Phones enrolled: ${p.phones}`,
    `Rate: Rs. ${p.rate.toLocaleString("en-PK")} per phone`,
    `Total payable: Rs. ${total.toLocaleString("en-PK")}`,
  ];
  if (p.paymentInfo?.trim()) lines.push("", "Pay to:", p.paymentInfo.trim());
  lines.push("", `اس مہینے ${p.phones} فون رجسٹر ہوئے۔ کل رقم: Rs. ${total.toLocaleString("en-PK")}`);
  return lines.join("\n");
}

/** Phones billed per shop: every phone added in the month except the shop's one free test phone. */
export function billablePhonesByShop(devices: { id: string; tenant_id: string }[], testDeviceIds: Iterable<string | null | undefined>): Record<string, number> {
  const free = new Set([...testDeviceIds].filter(Boolean));
  const count: Record<string, number> = {};
  for (const d of devices) if (!free.has(d.id)) count[d.tenant_id] = (count[d.tenant_id] ?? 0) + 1;
  return count;
}
