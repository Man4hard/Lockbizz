/**
 * When the customer's phone reminds and locks. There are no grace days: the phone locks the moment the
 * due date starts, so the installment must be paid before that day. Sent to phones by the enrollment QR, the backup link and every check-in, so all three agree.
 */

/** Days before the due date on which the phone shows a payment reminder. */
export const REMINDER_DAYS_BEFORE = [2, 1] as const;

/**
 * Days after the due date *starts* at which the phone locks. 0 = the phone locks at 12:00 am
 * Pakistan time on the due date (the owner's choice). Phones read this from the `grace_days` field, including app versions
 * already in customers' hands, so the field name stays.
 */
export const LOCK_DAYS_AFTER_DUE_START = 0;

/** Extra days stored on a new contract before an unpaid installment counts as late. */
export const CONTRACT_GRACE_DAYS = 0;

export function phoneTiming() {
  return { grace_days: LOCK_DAYS_AFTER_DUE_START, reminder_days: [...REMINDER_DAYS_BEFORE] };
}

/** Pakistan-time moment (epoch millis) at which a phone locks for an installment due on `dueDate` (YYYY-MM-DD). */
export function lockAtMillis(dueDate: string): number {
  return new Date(dueDate + "T00:00:00+05:00").getTime() + LOCK_DAYS_AFTER_DUE_START * 86_400_000;
}
