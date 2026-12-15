# Lockbizz mobile and TV management

## Goal and agreed choices
Manage Mobile shops and TV shops under one Lockbizz super-admin dashboard. The super admin chooses exactly one shop type when creating a shop: Mobile shop or TV shop. Each owner sees only the enrollment, app download, setup guide and allowance for that shop type. TV shops support Android TV, Google TV and Android TV boxes. Keep mobile enrollment and the mobile app working unchanged while adding a separate TV app from the current maintained Android repository.

TV shops use TV prepaid slots and a per-TV price; Mobile shops use phone slots and a per-phone price. A shop cannot enroll the other device type or transfer allowances between types. Existing shops remain Mobile shops. Do not convert an existing shop automatically; a business needing both uses two separately created shops in this phase.

No test model was selected. Start with an Android TV emulator for interface and communication testing. Customer TV enrollment remains disabled until at least one real model passes the protection tests. Do not purchase hardware or assume that any brand is supported.

## Proposed experience
```text
Super admin
  Create shop: Mobile shop OR TV shop
  Shop list: All / Mobile shops / TV shops
  Type-specific prices, top-ups and app releases

Mobile shop dashboard             TV shop dashboard
  Phone enrollment                 TV enrollment
  IMEI                             Serial / asset reference
  Phone slots and phone app        TV slots and TV app
  Phone setup guide                TV setup guide

Shared features, isolated per shop
  Customers / agreements / installments / payments
  Device lock / unlock / offline code / confirmed release

Maintained Android source
  Shared communication, offline codes and payment timing
  Mobile app: existing phone screens and setup
  TV app: remote-friendly screens and model-specific setup
```

### Enrollment
1. Determine device type from the shop, not an owner-selectable Phone/TV switch. Reject cross-type enrollment on the server as well as hiding it in the dashboard. TV customers use the same consent, agreement and installment process.
2. Phones keep IMEI validation. TVs request category, brand, model and a serial number or shop asset reference; do not invent an IMEI or assume every model exposes its serial number to the app.
3. Show the relevant prepaid balance before saving. One paid TV enrollment consumes one TV slot atomically; the displayed balance is not a reservation.
4. Provide TV-specific installation and linking instructions. A one-time code typed with the remote pairs the TV to its saved record. Pairing alone is not proof of device-management protection.
5. Show separate setup checks for pairing, check-in, management permission and protection verification. Do not offer customers unsupported models as protected devices.

### TV screen
Use the owner's light-card design adapted to landscape, with large readable Urdu/English text, visible remote focus and no touch-only controls. Show shop name, installment amount, due date and Easypaisa number directly. Include an on-screen offline-code keypad and a contact QR customers can scan with their phone. Contact QR codes contain contact details only, never enrollment credentials.

Use the existing no-grace rule: reminders two days and one day before payment is due, then lock at 12:00 am Pakistan time when the unpaid due date starts. A powered-off TV cannot display reminders or lock at that moment; it must evaluate its cached schedule immediately when it starts. A payment recorded while the TV is offline reaches it on its next successful check-in, or staff can supply an offline code.

Do not copy phone dialer or emergency-call controls onto TV. Preserve those controls on mobile.

### Billing and administration
Each owner sees only the remaining/used balance and price for their shop type. The super admin can filter shops and payment history by Mobile or TV. Add a TV price to platform settings and an optional shop-specific TV price. No TV price is invented: the super admin must set one before paid TV top-ups are enabled.

Only the super admin can add TV slots after confirming payment. TV payment history records slots, the price actually paid and total; later price changes do not alter that history. TV top-ups and an explicitly changed shop rate must succeed or fail together. Retries must not duplicate credits.

Preserve the phone test rules. Use a separate, super-admin-controlled TV test shop for compatibility work; do not turn the existing mobile admin shop into a mixed shop. TV test records have no customer or contract and do not consume paid TV slots. Restrict this exception to a verified super admin in the designated TV test shop. Do not introduce free client-shop TV allowances in this phase.

## Implementation order

### 1. Establish compatibility and verify live assumptions
Read the latest external Android repository before editing it; do not start from an older ZIP. Inspect the actual live allowance functions, triggers, permissions and device constraints before designing the migration, including any differences between Lovable Cloud and the separately hosted live dashboard.

Build an emulator TV prototype and verify remote navigation, linking and shared communication. Prepare a real-hardware checklist covering Device Owner/management availability, supported provisioning, boot behavior and escape paths. Do not promise a universal ADB enrollment command.

### 2. Add TV data and accounting safely
Add a shop type and TV identity/allowances without renaming or removing existing phone fields. Existing shops default to Mobile and existing devices to Phone; newly created TV shops start with zero TV slots. Only the super admin assigns shop type. Keep existing phone balances and financial history unchanged. Do not expose shop-type changes after creation in this phase.

Create transactional TV top-ups and extend insertion-time slot enforcement to select the correct balance. Block later device-type changes from bypassing slot consumption. A failed TV sale must not leave a consumed slot without its intended saved enrollment; QR/link retries operate on the saved record rather than creating a second sale.

### 3. Add dashboard controls
Add the required Mobile shop / TV shop choice to super-admin shop creation and All / Mobile / TV filters to shop administration and billing. Adapt each owner dashboard to its assigned type instead of showing a mixed-device filter. Keep Needs setup and use TV-category filters where useful. Update customer device controls, shop summaries, billing history, deletion warnings and enrollment guides wherever they assume every device is a phone. Prevent owners from changing their shop type.

Refresh the target device after commands on both Devices and the customer page. Distinguish command queued/sent from device-confirmed state; do not claim release is complete before confirmation. Preserve soft deletion, payment history and consumed allowances; deletion does not unlock the device or refund slots.

### 4. Build and host a separate TV APK
The separate private source repository is [Man4hard/lockbizz-tv](https://github.com/Man4hard/lockbizz-tv), created through Tayyab’s GitHub API. It is empty until implementation. Seed it from the latest maintained mobile Android source, without changing the mobile repository; maintain TV-specific changes and releases here. Shared security fixes must be applied and tested in both repositories. Keep source private; distribute the signed TV APK through a download location accessible to enrolled TVs rather than relying on private-repository release links.

The TV app will not use the existing mobile APK. Build a separate signed TV APK in Android Studio and upload it as a separate release file. It can use the same hosting service or GitHub Releases as the mobile APK; no separate website or hosting account is required. Give it its own download URL and checksum in the super-admin settings. Mobile shops receive the mobile APK, and TV shops receive the TV APK. Both apps connect to the same Lockbizz platform, while updates are built and uploaded separately.

Extract shared Android logic only where needed; keep the mobile application ID, signing identity and update path intact. Give the TV app its own application ID, release artifact and TV launcher entry. Reuse the existing signed check-in protocol and byte-identical offline-code algorithm.

Add TV setup, local due-date enforcement, reminder display, remote keypad, language switching and contact QR. Manage allowed navigation according to the model's verified capabilities. Store a separate TV APK link/checksum; phone setup must never download the TV app.

### 5. Verify and enable a limited pilot
Run accounting/security tests, dashboard browser checks and Android unit tests. Test mobile regression separately. Use the emulator for presentation checks only, not as evidence of real-device protection.

Real-hardware testing waits for a device to be available. Enable customer enrollment only for models that pass; show the supported-model list and explicit limits. Begin with a small shop pilot before expanding to other models.

## Technical details
- Add `shop_type` (mobile/tv) on tenants with a mobile default. Make it super-admin-controlled and fixed after creation in this phase. Validate device type against the tenant in enrollment and insertion-time enforcement. Keep the existing tenant-scoped devices, customers, contracts, installments, payments, commands and events. Add defaulted `device_type` (phone/tv), nullable `tv_category` and `serial_number`/asset reference on devices; validate identifiers by type.
- Add default-zero TV remaining/used fields and a nullable TV rate override on tenants, plus TV default-rate and APK/checksum fields on platform settings. Keep the default TV rate unset until supplied.
- Add a separate private `tv_topups` ledger with tenant, slot count, rate, total, payment reference and recorded-by fields, preserving the existing phone ledger's access model. Add indexes for tenant history and device-type listing. Include TV history in shop deletion ordering.
- Apply additive schema migrations with Lovable's migration tool during implementation. Verify live grants/RLS before relying on them; preserve tenant isolation and server-only secrets.
- Extend the existing locked slot-consuming transaction rather than adding competing accounting triggers. Route application eligibility and transactional validation consistently by device type. Prohibit client edits to allowance counters and recorded financial snapshots.
- Keep TanStack server functions for authenticated dashboard actions and public device routes for external app requests. Maintain HMAC plus enrollment-token verification on signed device calls. One-time linking remains single-use, expires and is limited to never-checked-in devices.
- Add fields to phone responses only compatibly. Verify TV enrollment, linking and heartbeat agree on shop contact/wallet information and first unpaid amount/date; retain mobile response formats.
- Add no new customer profile table, payment gateway, native-app platform integration or scheduled database polling for this feature.

## Acceptance checks
- Existing shops remain Mobile with unchanged phone allowances. Mobile shops cannot enroll TVs and TV shops cannot enroll phones, including through direct requests or device-row edits. Owners cannot alter shop type.
- A phone consumes only phone slots; each TV category consumes only TV slots. Zero balances reject the matching paid enrollment.
- Shop creation, dashboard labels, APK downloads, setup guides, balances and top-ups match the assigned shop type; the super admin can filter both shop types and histories.
- Concurrent TV enrollments cannot overdraw the balance. Top-up retries credit once; failed top-ups change neither rate nor balance. Inherited, explicitly zero and changed rates behave correctly.
- Failed enrollment and link retries do not duplicate contracts or consume additional slots. TV identifiers cannot pass through phone IMEI validation or change billing type after insertion.
- Cross-shop requests cannot view, link or control another shop's devices. Bad signatures, expired/used link codes and deleted devices are rejected.
- Partial, early and final payments update the correct installment/command paths. Both apps preserve offline-code vectors and Pakistan-time boundaries.
- Every TV action is reachable with a remote; Urdu/English, contact QR, offline entry and visible focus work. Phone screens, installation and emergency access remain unchanged.
- Real-model tests include reboot, prolonged power-off, reconnect, Home/Back/settings shortcuts, uninstall/reset attempts and final-release removal of restrictions. Report HDMI/live-TV and physical-reset limitations separately; a locked box cannot control the television's other inputs.

## Limits and deferred work
This plan covers app-managed Android devices, not Samsung Tizen, LG webOS or every TV sold as a smart TV. Full-screen locking alone is not strong device protection. Model-specific firmware, management restrictions and other television inputs may prevent the protection level required for financing.

Real-device compatibility approval and customer pilot activation wait for hardware testing. Client-shop free TV tests, mixed shops, converting existing shops between types, shared logins across two shops and manufacturer-specific integrations are deferred rather than assumed.
