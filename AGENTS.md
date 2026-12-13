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
- Lock app link/checksum live in `platform_settings` (super admin only); tenant apk fields are a legacy override. Why: one lock app for every shop.
- Shop wallet numbers live on `tenants` and reach phones via the heartbeat; customers pay outside the app and the owner records the payment and unlocks. Why: no merchant account (Model 3).
- Shop logos are stored as small PNG data URLs on `tenants.logo_url` (public buckets are blocked). Why: served by /api/public/shop/$slug/icon for the installable app.
- Prepaid phone slots are consumed atomically by the device insert trigger; service-only add_phone_topup records immutable payment snapshots and increases remaining allowance. Why: concurrent enrollments and deleted/released phones must not create unpaid slots.
- All enrollment paths use the non-null prepaid balance, never the deprecated device quota. Why: legacy limits must not authorize unpaid enrollments.
- Share prepaid confirmation validation and top-up/allowance UI across admin and enrollment screens. Why: payment requirements and displayed balances must stay consistent.
- Each shop gets one free test phone (`tenants.test_device_id`, set once by createTestDevice; a DB trigger blocks changing it or linking it to a customer/contract); prepaid consumption skips it. Why: shops can try the software before paying, without a loophole.
- The super admin's own shop (is_admin_shop) may create unlimited test phones; every other shop gets one. Why: the platform owner tests often; clients must not get free phones.
- Backup enrollment: getEnrollPayload issues a one-time 10-char link code (device_secrets.link_code, 1 h); `/api/public/device/v1/link` trades it for the QR details only for a never-checked-in phone. Why: some Android phones drop the QR admin extras.
- Shop deletion runs in server code (deleteShopData in src/lib/admin.server.ts) table by table in the order in src/lib/shop-delete.ts, shop row last, with no database function. Why: the live site uses a separately hosted database, and a failed delete can simply be run again.
- Device deletion sets deleted_at through the user's RLS-scoped client, retaining related records and consumed allowances; customer device controls exclude deleted rows. Why: removing a phone must not erase financial history or create free enrollments.
- Default web language is Urdu with RTL; preserve explicit language choices and scope Noto Nastaliq Urdu typography to Urdu. Why: match the phone lock app while keeping English available.
- Reminder days and the phone lock moment come only from src/lib/phone-timing.ts, spread into the QR, link and heartbeat responses; contracts store zero grace days. Why: the owner replaced grace days with two reminders, and installed phones obey the `grace_days` value the server sends.
