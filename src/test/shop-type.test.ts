import { describe, expect, it } from "vitest";
import { allowanceFor, deviceMatchesShop, tvRate } from "../lib/shop-type";
describe("separate shop types", () => {
  it("Mobile shops enroll only phones", () => { expect(deviceMatchesShop("mobile", "phone")).toBe(true); expect(deviceMatchesShop("mobile", "tv")).toBe(false); });
  it("TV shops enroll only TVs", () => { expect(deviceMatchesShop("tv", "tv")).toBe(true); expect(deviceMatchesShop("tv", "phone")).toBe(false); });
  it("TV allowance never uses phone slots", () => expect(allowanceFor({shop_type:"tv",prepaid_remaining:30,tv_prepaid_remaining:0})).toBe(0));
  it("Mobile allowance never uses TV slots", () => expect(allowanceFor({shop_type:"mobile",prepaid_remaining:0,tv_prepaid_remaining:30})).toBe(0));
  it("Hybrid shops enroll both phones and TVs but not unknown types", () => { expect(deviceMatchesShop("hybrid", "phone")).toBe(true); expect(deviceMatchesShop("hybrid", "tv")).toBe(true); expect(deviceMatchesShop("hybrid", "laptop")).toBe(false); });
  it("Hybrid phone enrollment never uses TV slots", () => expect(allowanceFor({shop_type:"hybrid",prepaid_remaining:0,tv_prepaid_remaining:30}, "phone")).toBe(0));
  it("Hybrid TV enrollment never uses phone slots", () => expect(allowanceFor({shop_type:"hybrid",prepaid_remaining:30,tv_prepaid_remaining:0}, "tv")).toBe(0));
  it("explicit zero TV price overrides the default", () => expect(tvRate(0,500)).toBe(0));
  it("TV rate is not invented when neither is set", () => expect(tvRate(null,null)).toBeNull());
});
