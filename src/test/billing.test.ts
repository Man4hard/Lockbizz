import { describe, expect, it } from "vitest";
import { billAmount, monthRangePk } from "@/lib/billing";

describe("shop billing", () => {
  it("charges the per-phone rate for each phone enrolled", () => {
    expect(billAmount(12, 200)).toBe(2400);
    expect(billAmount(0, 200)).toBe(0);
  });
  it("month boundaries follow Pakistan time", () => {
    expect(monthRangePk("2026-11")).toEqual({ start: "2026-10-31T19:00:00.000Z", end: "2026-11-30T19:00:00.000Z" });
    expect(monthRangePk("2026-12").end).toBe("2026-12-31T19:00:00.000Z");
  });
});
