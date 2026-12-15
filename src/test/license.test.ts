import { describe, expect, it } from "vitest";
import { enrollBlockReason, loginEmail, renewOneYear } from "@/lib/license";

describe("license rules", () => {
  it("Hybrid TV sales use only the TV balance", () => {
    const shop = {status:"active",license_expiry:"2030-01-01",shop_type:"hybrid",prepaid_remaining:10,tv_prepaid_remaining:0};
    expect(enrollBlockReason(shop,"2026-12-14","tv")).toMatch(/TV allowance exhausted/);
    expect(enrollBlockReason({...shop,tv_prepaid_remaining:1,prepaid_remaining:0},"2026-12-14","tv")).toBeNull();
  });
  it("Hybrid phone sales use only the phone balance", () => {
    const shop = {status:"active",license_expiry:"2030-01-01",shop_type:"hybrid",prepaid_remaining:0,tv_prepaid_remaining:10};
    expect(enrollBlockReason(shop,"2026-12-14","phone")).toMatch(/Phone allowance exhausted/);
    expect(enrollBlockReason({...shop,prepaid_remaining:1,tv_prepaid_remaining:0},"2026-12-14","phone")).toBeNull();
  });
  it("renewal adds one year to a future expiry", () => {
    expect(renewOneYear("2027-03-10", "2026-11-30")).toBe("2028-03-10");
  });
  it("renewal of an expired license starts from today", () => {
    expect(renewOneYear("2026-01-01", "2026-11-30")).toBe("2027-11-30");
  });
  it("suspended shop cannot enroll", () => {
    expect(enrollBlockReason({ status: "suspended", license_expiry: "2030-01-01", prepaid_remaining: 10 }, "2026-11-30")).toMatch(/not active/);
  });
  it("zero prepaid slots blocks a new sale phone", () => {
    expect(enrollBlockReason({ status: "active", license_expiry: "2030-01-01", prepaid_remaining: 0 }, "2026-12-02")).toMatch(/allowance exhausted/);
  });
  it("a paid slot allows a new sale phone", () => {
    expect(enrollBlockReason({ status: "active", license_expiry: "2030-01-01", prepaid_remaining: 1 }, "2026-12-02")).toBeNull();
  });
  it("paid slots do not override an expired annual license", () => {
    expect(enrollBlockReason({ status: "active", license_expiry: "2026-12-01", prepaid_remaining: 10 }, "2026-12-02")).toMatch(/License expired/);
  });
  it("username maps to internal login address", () => {
    expect(loginEmail("AliMobiles")).toBe("alimobiles@shops.lockbizz.local");
  });
});
