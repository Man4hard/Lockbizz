import { describe, expect, it } from "vitest";
import { phoneTopupInput } from "@/lib/prepaid";
import { billAmount } from "@/lib/billing";

const input = { requestId: "11111111-1111-4111-8111-111111111111", tenantId: "22222222-2222-4222-8222-222222222222", phones: 3, paymentReceived: true, reference: "Received" };

describe("prepaid top-ups", () => {
  it("requires confirmation that payment was received", () => {
    expect(phoneTopupInput.safeParse({ ...input, paymentReceived: false }).success).toBe(false);
    expect(phoneTopupInput.safeParse({ ...input, paymentReceived: undefined }).success).toBe(false);
    expect(phoneTopupInput.safeParse(input).success).toBe(true);
  });
  it("three prepaid phones at Rs. 200 cost Rs. 600", () => {
    expect(billAmount(phoneTopupInput.parse(input).phones, 200)).toBe(600);
  });
  it("accepts whole positive phone slots only", () => {
    expect(phoneTopupInput.safeParse({ ...input, phones: 0 }).success).toBe(false);
    expect(phoneTopupInput.safeParse({ ...input, phones: 1.5 }).success).toBe(false);
  });
});