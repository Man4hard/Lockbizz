import { describe, expect, it } from "vitest";
import { CONTRACT_GRACE_DAYS, lockAtMillis, phoneTiming } from "@/lib/phone-timing";

describe("phone reminders and lock time", () => {
  it("reminds 2 days before and again 1 day before the due date", () => {
    expect(phoneTiming().reminder_days).toEqual([2, 1]);
  });

  it("gives no grace days on new contracts", () => {
    expect(CONTRACT_GRACE_DAYS).toBe(0);
  });

  it("locks at 12:00 am Pakistan time when the due date starts, with no extra days", () => {
    // Due 14 Dec 2026: still open at 11:59 pm on 13 Dec, locked from 12:00 am on 14 Dec (Pakistan time).
    const lockAt = lockAtMillis("2026-12-14");
    expect(new Date("2026-12-13T23:59:00+05:00").getTime()).toBeLessThan(lockAt);
    expect(lockAt).toBe(new Date("2026-12-14T00:00:00+05:00").getTime());
    expect(phoneTiming().grace_days).toBe(0);
  });
});
