/** Cleans a shop slug copied from chat apps: decodes, trims, strips trailing slashes/punctuation, lowercases. */
export function cleanShopSlug(raw: string): string {
  let s = raw;
  try { s = decodeURIComponent(raw); } catch { /* keep raw */ }
  return s.trim().replace(/[\s/.,;:!?'")\]]+$/g, "").replace(/^[\s/]+/, "").toLowerCase();
}
