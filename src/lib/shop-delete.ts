// Rules for permanently deleting a shop from Super Admin. Shared by the dialog and the server.

/** Tenant-scoped tables, children first, so each delete never hits a row another table still points at. */
export const SHOP_DATA_DELETE_ORDER = [
  "payments", "installments", "unlock_codes", "device_commands", "device_events",
  "contracts", "devices", "customers", "audit_logs", "tv_topups", "phone_topups", "shop_bills",
] as const;

/** What the super admin must type to confirm: the shop username, or "delete" for a shop without one. */
export const deleteConfirmWord = (slug: string | null | undefined) => (slug ?? "").trim().toLowerCase() || "delete";

export type DeleteShopCheck = {
  isAdminShop: boolean;
  slug: string | null;
  typed: string;
  /** Phones still with customers: not removed, not the test phone, not yet released. */
  activePhones: number;
  activePhonesConfirmed: boolean;
};

export function deleteShopBlockReason(c: DeleteShopCheck): string | null {
  if (c.isAdminShop) return "The super admin's own shop cannot be deleted";
  if (c.typed.trim().toLowerCase() !== deleteConfirmWord(c.slug)) return `Type "${deleteConfirmWord(c.slug)}" to confirm`;
  if (c.activePhones > 0 && !c.activePhonesConfirmed) {
    return `This shop still has ${c.activePhones} active ${c.activePhones === 1 ? "phone" : "phones"}. Confirm that you want to delete it anyway.`;
  }
  return null;
}
