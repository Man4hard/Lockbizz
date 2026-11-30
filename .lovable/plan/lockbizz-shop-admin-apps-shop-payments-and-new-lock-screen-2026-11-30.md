# Lockbizz: Shop Admin apps, shop payments and new lock screen

## Goal
You (Lockbizz owner) sell two things to every shop:
1. **Lock app** (Android, on the customer's phone): one app for all shops, now with a new lock screen.
2. **Shop Admin app** (on the shop owner's phone): branded with the shop's name and logo.

Customers pay the shop directly through the shop's own Easypaisa / JazzCash / Raast number (no merchant account), then call the shop; the owner checks the payment and unlocks the phone.

```text
Lockbizz Super Admin (you)
   |-- create shop -> name, logo, color, plan, phone limit, license date, username
   |-- set lock app link + checksum once for all shops
   v
Shop Admin app (one per shop, branded)
   |-- customers, sales, installments, payments, lock/unlock, reports
   |-- payment accounts (Easypaisa / JazzCash / Raast)
   |-- record customer payment + unlock
   v
Lock app on customer phones (checks in, locks when overdue, Pay Now shows shop's wallet numbers)
```

## 1. Super Admin panel (only you)
- List of all shops: active/suspended, phones used vs limit, license expiry.
- "New shop" form: shop name, owner phone, logo, brand color, plan, phone limit, license date, username + starting password.
- Actions: renew license (one year at a time), change limit, suspend/reactivate, reset owner password.
- Per shop: copyable admin app install link and a QR code to install it.
- Lock app link and checksum set once here and used by every shop.

## 2. Branded Shop Admin app (installable on phone)
- Installable from the shop's own link (e.g. `/s/ali-mobiles`) with the shop's icon, name and color; full screen, no browser bar.
- Mobile-first: big buttons for Today's dues, Record payment, Lock / Unlock code, New sale.
- "Enroll phone" after a sale shows the QR full screen; plus "Share lock app link".
- One owner account per shop, no staff accounts or roles.
- Login with username + password, no email; owner changes password on first login. Each shop sees only its own customers.

## 3. Payment accounts (in Shop Admin Settings)
- "Payment accounts" card: Easypaisa, JazzCash, Raast / bank, each with account title and number.
- Edited by the shop owner.
- Sent to every phone of that shop at its next check-in.

## 4. Customer payment approval
- No TRX ID entry on the phone: the customer pays to the shop's wallet, then taps CALL SHOP.
- The owner checks the payment in their wallet app, taps "Record payment" for that customer (method: Easypaisa / JazzCash / Raast), which updates installments.
- The owner then unlocks the phone with Unlock (next check-in) or gives an offline unlock code over the call.

## 5. New lock screen (Android app), matching the reference image
- Dark navy background with gold accents.
- "INSTALLMENT DUE" with the amount in a gold box; red "Due date … has passed"; installments remaining.
- Progress card: "2 of 10 installments paid" with green / red / grey bars and an overdue line.
- Shop name, "Contact your shop" with phone, "Pay via wallet" buttons (only wallets the shop filled in).
- Gold PAY NOW: shows the shop's wallet account title and number to copy, the amount due, and "After paying, call the shop to unlock".
- Message line, "Enter unlock code" field, UNLOCK, CALL SHOP.
- "Emergency calls remain available" + red EMERGENCY button (always works).
- English + Urdu. Delivered as a new Android zip and pushed to the Lockbizz-app GitHub repo.

## Optional later
- Real Android Shop Admin APK wrapping the same admin app.

## Technical details
- Roles: only `super_admin` (you) and `shop_owner`; no staff role used. Super-admin pages under `/_authenticated/admin/*`, server functions check `has_role` before using the admin client.
- `platform_settings` row (apk_url, apk_checksum), platform-admin only; getEnrollPayload falls back to it.
- `tenants`: add `slug`, `logo_url`, `brand_color`, license renewal extends `license_expiry` by 1 year, and nullable `easypaisa_title/number`, `jazzcash_title/number`, `raast_title/number` (existing owner-only update policy covers them). Logo uploads to a storage bucket.
- Username login maps to `<username>@shops.lockbizz.local`, auto-confirmed, created by the super-admin server function; forced password change on first login.
- `/s/$slug` branded sign-in + dynamic web manifest per slug (no service worker / offline caching).
- Heartbeat response: add `wallets`, `installments_paid`, `installments_total`, `overdue_since`, per-installment status list.
- Android: rewrite LockActivity layout with new palette, PayDialog showing wallets (read-only); dialer/emergency unchanged.
- Tests: suspended shop cannot enroll, quota enforced, license renewal adds one year.
