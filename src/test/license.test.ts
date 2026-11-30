import { describe, expect, it } from "vitest";
import { enrollBlockReason, loginEmail, renewOneYear } from "@/lib/license";

describe("license rules", () => {
  it("renewal adds one year to a future expiry", () => {
    expect(renewOneYear("2027-03-10", "2026-11-30")).toBe("2028-03-10");
  });
  it("renewal of an expired license starts from today", () => {
    expect(renewOneYear("2026-01-01", "2026-11-30")).toBe("2027-11-30");
  });
  it("suspended shop cannot enroll", () => {
    expect(enrollBlockReason({ status: "suspended", license_expiry: "2030-01-01", device_quota: 10 }, 0, "2026-11-30")).toMatch(/not active/);
  });
  it("quota is enforced", () => {
    expect(enrollBlockReason({ status: "active", license_expiry: "2030-01-01", device_quota: 2 }, 2, "2026-11-30")).toMatch(/quota/);
    expect(enrollBlockReason({ status: "active", license_expiry: "2030-01-01", device_quota: 2 }, 1, "2026-11-30")).toBeNull();
  });
  it("username maps to internal login address", () => {
    expect(loginEmail("AliMobiles")).toBe("alimobiles@shops.lockbizz.local");
  });
});
