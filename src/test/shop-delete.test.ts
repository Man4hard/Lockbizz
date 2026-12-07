import { describe, expect, it } from "vitest";
import { deleteShopBlockReason } from "@/lib/shop-delete";

const ok = { isAdminShop: false, slug: "shahbaz", typed: "shahbaz", activePhones: 0, activePhonesConfirmed: false };

describe("deleting a shop", () => {
  it("allows a shop with no active phones once its username is typed", () => {
    expect(deleteShopBlockReason(ok)).toBeNull();
    expect(deleteShopBlockReason({ ...ok, typed: " Shahbaz " })).toBeNull();
  });
  it("refuses when the typed username is wrong or empty", () => {
    expect(deleteShopBlockReason({ ...ok, typed: "shahba" })).toMatch(/Type "shahbaz"/);
    expect(deleteShopBlockReason({ ...ok, typed: "" })).toMatch(/Type "shahbaz"/);
  });
  it("warns and refuses while the shop has active phones", () => {
    expect(deleteShopBlockReason({ ...ok, activePhones: 3 })).toMatch(/3 active phones/);
    expect(deleteShopBlockReason({ ...ok, activePhones: 1 })).toMatch(/1 active phone\./);
  });
  it("allows a shop with active phones only after the warning is accepted", () => {
    expect(deleteShopBlockReason({ ...ok, activePhones: 3, activePhonesConfirmed: true })).toBeNull();
  });
  it("never allows the super admin's own shop", () => {
    expect(deleteShopBlockReason({ ...ok, isAdminShop: true, activePhonesConfirmed: true })).toMatch(/cannot be deleted/);
  });
  it("a shop without a username is confirmed with the word delete", () => {
    expect(deleteShopBlockReason({ ...ok, slug: null, typed: "delete" })).toBeNull();
    expect(deleteShopBlockReason({ ...ok, slug: null, typed: "" })).toMatch(/Type "delete"/);
  });
});
