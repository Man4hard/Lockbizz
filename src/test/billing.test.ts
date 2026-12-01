import { describe, expect, it } from "vitest";
import { billAmount, billablePhonesByShop, monthRangePk } from "@/lib/billing";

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

describe("free test phone", () => {
  const devs = [{ id: "t1", tenant_id: "A" }, { id: "p2", tenant_id: "A" }, { id: "p3", tenant_id: "B" }];
  it("the shop's test phone is not billed, the next phone is", () => {
    expect(billablePhonesByShop(devs, ["t1"])).toEqual({ A: 1, B: 1 });
  });
  it("a phone added after the test phone was deleted is still billed", () => {
    // test phone t1 is gone from this month's list, but the shop's free test id still points at it
    expect(billablePhonesByShop([{ id: "p9", tenant_id: "A" }], ["t1"])).toEqual({ A: 1 });
  });
});
