# One free test phone per shop

## Goal
Each new shop gets one free test phone, so the owner can see the software works before paying. Every other phone is billed as it is today.

## Change
- The free test phone is for checking the software only, not for a real sale. The shop adds it from a "Test the software" button without entering a customer, CNIC or installments.
- After the test (check-in, lock, unlock), the owner taps "Finish test". The phone is released, so restrictions are removed and the owner can use or reset it.
- A test phone can't be linked to a sale. For a real customer, the owner uses Add a Device, which is billed.
- Each shop gets one test phone, and it is never billed. Once used, the "Test the software" button disappears.
- Every phone added with Add a Device is billed in the month it was added, as Monthly Billing works today.
- Monthly Billing and the Super Admin shop list show the free test phone separately ("1 free test phone"), so the counts are clear.
- Deleting the test phone and adding a new one does not give another free phone. Each shop gets only one.
- Bills you already marked as paid stay as they are.

## Technical details
- `tenants.test_device_id uuid` (nullable), set only by a security-definer `create_test_device()` function that refuses if it's already set. It creates a device with no customer. Owners can't update the column directly.
- A trigger blocks linking a test device to a customer or contract.
- Backfill: existing shops start with no test phone, so each one still gets its free test.
- Test dialog adds "Finish test", which sends the release command (existing release flow).
- `getBilling` and `setBillStatus` leave out `devices.id = tenants.test_device_id` when counting a month.
- Devices list labels the test phone "Test"; the Test phone dialog opens from "Test the software" on the dashboard and Devices.
- Pure helper in `src/lib/billing.ts` (billable devices given test id) with tests: the test phone is not billed; the second phone is billed; a deleted test phone doesn't make the next one free.
- Update the shop-billing memory and the AGENTS.md billing rule: "first phone per shop is free test".
