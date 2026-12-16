<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Lockbizz architecture
- Multi-tenant: every business table has tenant_id defaulting to current_tenant_id(); RLS scopes all reads/writes to it. Why: one database serves many shops.
- Money logic (contract schedule, payment apply, unlock/release queuing) lives in SQL functions (create_contract, record_payment, approve_payment). Why: transactional and not bypassable from the browser.
- Device secrets live in device_secrets (no RLS policies) and are read only in server functions via the admin client. Why: secrets must never reach the browser except inside the enrollment QR.
- src/lib/offline-code.ts must stay byte-identical to OfflineCode.kt in the Android app; src/test/offline-code.test.ts pins reference vectors. Why: codes are verified offline on the phone.
- Installment "overdue" is derived from due_date at read time, never stored. Why: no scheduled job needed.

- Phone check-ins (`/api/public/device/v1/*`) verify the HMAC signature + enroll token in `src/lib/device-auth.server.ts` before any write. Why: these routes bypass site auth, so the handler is the only guard.
- Shop owner logins are usernames mapped to `<username>@shops.lockbizz.local` (src/lib/license.ts); shops are created only by the super admin via src/lib/admin.functions.ts. Why: no email needed, one owner per shop.
- Mobile/TV APK links and checksums live in platform_settings; tenant APK fields override mobile only. Why: each shop type installs its matching app.
- Shop wallet numbers live on `tenants` and reach phones via the heartbeat; customers pay outside the app and the owner records the payment and unlocks. Why: no merchant account (Model 3).
- Shop logos are stored as small PNG data URLs on `tenants.logo_url` (public buckets are blocked). Why: served by /api/public/shop/$slug/icon for the installable app.
- Prepaid phone slots are consumed atomically by the device insert trigger; service-only add_phone_topup records immutable payment snapshots and increases remaining allowance. Why: concurrent enrollments and deleted/released phones must not create unpaid slots.
- All enrollment paths use the non-null prepaid balance, never the deprecated device quota. Why: legacy limits must not authorize unpaid enrollments.
- Share prepaid confirmation validation and top-up/allowance UI across admin and enrollment screens. Why: payment requirements and displayed balances must stay consistent.
- Each shop gets one free test phone (`tenants.test_device_id`, set once by createTestDevice; a DB trigger blocks changing it or linking it to a customer/contract); prepaid consumption skips it. Why: shops can try the software before paying, without a loophole.
- The super admin's own shop (is_admin_shop) may create unlimited test phones; every other shop gets one. Why: the platform owner tests often; clients must not get free phones.
- Backup enrollment: getEnrollPayload issues a one-time 10-char link code (device_secrets.link_code, 1 h); `/api/public/device/v1/link` trades it for the QR details only for a never-checked-in phone. Why: some Android phones drop the QR admin extras.
- Android source deliveries must start from the current external Android repository, not older archives. Why: preserve phone protections and enrollment fixes made after prior downloads.
- Shop deletion runs in server code (deleteShopData in src/lib/admin.server.ts) table by table in the order in src/lib/shop-delete.ts, shop row last, with no database function. Why: the live site uses a separately hosted database, and a failed delete can simply be run again.
- Guide screenshots are repo files in `public/guide/`, not Lovable CDN assets. Why: the live site runs on Cloudflare, where `/__l5e` asset URLs do not exist.
- Device deletion sets deleted_at through the user's RLS-scoped client, retaining related records and consumed allowances; customer device controls exclude deleted rows. Why: removing a phone must not erase financial history or create free enrollments.
- Default web language is Urdu with RTL; preserve explicit language choices and scope Noto Nastaliq Urdu typography to Urdu. Why: match the phone lock app while keeping English available.
- Reminder days and the phone lock moment come only from src/lib/phone-timing.ts, spread into the QR, link and heartbeat responses; contracts store zero grace days. Why: the owner replaced grace days with two reminders, and installed phones obey the `grace_days` value the server sends.

- Super Admin assigns Mobile, TV or Hybrid at creation; Hybrid supports both device types, but slot accounting and prices remain type-specific. Why: one hybrid login must not spend the other device balance.
- TV sales use create_tv_sale and TV credits use add_tv_topup transactions; model verification is informational, never an enrollment gate. Why: any model is allowed; slots stay atomic.
- TV model reads expose verified rows to signed-in users and all rows to Super Admin only. Why: unapproved testing records must not be a general catalog.
- TV source lives in Man4hard/lockbizz-tv, seeded from the latest mobile source; shared security changes need tests in both. Why: separate APK releases without regressing mobile.
- contracts, installments and payments are read-only to the browser; they change only through create_contract, record_payment, approve_payment and reject_payment, which require the shop owner (or super admin) for money actions. Why: a shop member must not mark debts paid or release a device by editing rows.
- Tenant-scoped policies and device check-ins use the active shop (active_tenant_id / tenant status in device-auth.server.ts). Why: a suspended shop must not read records or control phones.
- consent_at is set by the guard_customer_consent trigger only when the agreement file exists in the shop's folder. Why: consent must not be a browser-supplied claim.
- Shop deletion removes the shop's agreement files first (deleteShopFiles). Why: links issued before deletion must stop opening.
- toCsv prefixes formula-like text with a quote. Why: customer-entered text must not run as a spreadsheet formula.

- TV grants expire separately. Why: preserve due dates.
