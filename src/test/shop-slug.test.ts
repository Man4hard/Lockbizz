import { describe, it, expect } from "vitest";
import { cleanShopSlug } from "@/lib/shop-slug";
describe("cleanShopSlug", () => {
  it("strips trailing slash, dot, space", () => {
    for (const v of ["shahbaz", "shahbaz/", "shahbaz.", "shahbaz ", "Shahbaz%20", "shahbaz./"]) expect(cleanShopSlug(v)).toBe("shahbaz");
  });
});
