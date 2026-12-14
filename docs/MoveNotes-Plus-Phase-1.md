# MoveNotes Plus • Phase 1 handback

The switch starts **off**. No live products, store release, price, offer, production data change or customer charge was authorized. Keep the switch off until the sandbox checks and owner approvals below are complete.

## What runs where

- The shared React UI in `src/plus` adds Settings access, one Photos card from 40 stored photos and inline warnings from 45. Dismissal is stored per account for campaign `photos-v1`. No startup marketing. The free allowance is 50 current photos, independent of month and device. An existing account at or over the limit keeps every photo and can remove photos or continue without new ones.
- `src/plus/store.ts` loads RevenueCat Web Billing on demand. Android substitutes `mobile/src/plus-store.ts` at build time through the existing Capacitor Vite adapter. Play packages are purchased natively. Both use the signed-in Supabase UUID and the same RevenueCat entitlement. Account changes invalidate previous checkout actions. A future StoreKit adapter should implement `Billing` and use the same UUID and entitlement. No iOS implementation.
- `supabase/functions/plus` accepts a validated user JWT, a dedicated RevenueCat webhook bearer secret or a separate cleanup bearer secret. Webhook event bodies identify accounts to refresh, including transfers. The server reads current RevenueCat subscriber state using the v1 API. Only a newer provider timestamp updates the membership for that environment. Identical notifications cannot accumulate access. Cancelled plans retain paid time. Grace requires a provider billing issue and grace end. Refunds, missing entitlement and expiry end access. Network failure preserves the last verified period. A receipt, local preference or redirect cannot grant Plus.
- `20261214000000_plus.sql` enables RLS and restricts writes. Current counts use the normalized rows or one legacy cover when no rows exist. No counter backfill or recompression. An account lock serializes reservations and finalization. A ten-minute lease protects each batch. Finalization checks ownership, membership, five per entry and quota in one transaction. Failure releases capacity and the cleanup job sweeps expired files every five minutes. The old upload route is available only with rollout disabled. With rollout enabled, direct client storage writes to both photo buckets are restricted to avatar and challenge cover namespaces, and those paths cannot be attached as Journal photos. Existing read, sharing and deletion permissions remain in effect. Existing deletion guards and Auth cascades cover local Plus records.
- `weekly-companion` and the existing access, claim and finish functions check Plus, including automatic generation on Journal open. No new scheduler was added. Existing consent and owner-only manual diagnostics remain. Subscription alone does not opt anyone in. Settings → MoveNotes Plus gives read-only access and JSON export of prior thoughts and responses, excluding dismissed posts and redacted thought text. The ordinary private export and account deletion remain independent.
- Both upload forms use the existing GPS/metadata handling and canvas JPEG encoding. Profile constants in `supabase/functions/_shared/plus.ts` set Free to 1600 px at 0.75, Plus to 2560 px at 0.88, thumbnails to 480 px at 0.70. No enlargement. The server checks JPEG headers, edge dimensions and byte ceilings of 3 MB, 7 MB and 0.5 MB respectively, with a 38 MB request cap. The canvas quality parameter is client-side and cannot be proven from JPEG bytes. The server does not decode/re-encode pixels. Confirm hosted request limits and representative camera samples before accepting these settings.

## Sandbox setup and order

1. Create a separate test RevenueCat project with entitlement `plus`. Link one monthly and one annual auto-renewing product per platform. Assign them to the monthly and annual packages in the current offering. Use standard recurring base plans only. Disable trials, discounts and prepaid offers. Configure restore behavior to keep purchases tied to their original account. Test cross-account restores. See the [Web SDK](https://www.revenuecat.com/docs/web/web-billing/web-sdk), [Capacitor SDK](https://www.revenuecat.com/docs/getting-started/installation/capacitor) and [webhook setup](https://www.revenuecat.com/docs/integrations/webhooks).
2. Configure test web billing and the Android app ID `app.movenotes.android`. Set public client keys `VITE_RC_WEB_SANDBOX` for the PWA and `VITE_RC_ANDROID_SANDBOX` in the Android build environment. Use Google Play license testers with a Play-installed test build and verify the test payment method before confirming. A closed track alone does not guarantee test billing. See [license testing](https://www.revenuecat.com/docs/test-and-launch/sandbox/google-play-store). Never distribute a sandbox Play build to ordinary customers.
3. Before releasing the frontend, review and apply the migration to the designated test project. The new upload client requires the status RPC even when rollout is off. Store `RC_SANDBOX_SECRET` (RevenueCat server key), `RC_WEBHOOK_SECRET` and `PLUS_CLEANUP_SECRET` as Edge secrets. Use separate random tokens for the last two. The function uses Supabase-provided `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. Never use VITE for privileged credentials.

```bash
npx supabase migration list --linked
npx supabase db push --linked --dry-run
npx supabase db push --linked
npx supabase functions deploy plus --no-verify-jwt
npx supabase functions deploy weekly-companion
```

4. Configure Vault names `plus_cleanup_url` with the deployed HTTPS endpoint ending in `/functions/v1/plus` and `plus_cleanup_secret` with the exact Edge cleanup token. Configure RevenueCat webhooks for all lifecycle events to the same URL with the Authorization header set to Bearer followed by a space and the webhook token. The gateway check is disabled only on the new endpoint because it handles three authentication methods. The handler checks each credential. Enable webhooks for the selected environment only. The disabled handler returns 503 for billing events. Run the test webhook after enabling in isolation.
5. Run `scripts/plus-audit.sql` in the authorized project's SQL editor. Check aggregate counts, existing subscriptions, both storage buckets, MIME types and object sizes. Deploy the shared UI and build a **new native Android release** for testers. The plugin changes the native shell. Follow the normal signing and native release recording procedure before live updates. Older clients cannot directly upload Journal photos once the switch turns on.
6. Only on the isolated sandbox, enable the rollout after the above setup.

```sql
update public.plus_config set enabled = true, sandbox = true where singleton;
```

7. For rollback set `enabled = false` on that row. This hides Plus, restores legacy uploads and the original Companion allowlist, and keeps memberships and photos intact. It does not cancel external subscriptions. If there are paying users, pause acquisition and arrange access and billing support before rolling back. Reconcile accounts again on reactivation.

## Verification and release gates

From the repository root with Node 20+ for web, Node 22+ for Capacitor, Docker, the local Supabase CLI, Deno, Android SDK and JDK 21 installed, run the following. Android needs a local-only environment file with the emulator backend URL and public test key.

```bash
npm ci
npm ci --prefix mobile
npm test
npm run build
npm run lint
deno check --no-lock supabase/functions/plus/index.ts
MOVENOTES_VERIFY_PLUS=1 npm run supabase:verify-local
MOVENOTES_ANDROID_ENV=/absolute/path/to/local-fixture.env npm run android:build --prefix mobile
```

- The isolated SQL tests roll back. The optional local check uses only port 55321, synthetic accounts, real Supabase Auth and Storage, and an intercepted provider request. It checks direct write denial, an oversized free upload, two parallel submissions at 49, upgrade, retry after provider failure and expiry. No hosted verification was performed.
- Local tests cover normalized and legacy counts, over-limit access, rejected stale events, opt-in and generation gates, archival isolation, dismissals, JPEG dimensions and provider offering logic. Chromium fixture checks covered 340 and 1280 px, keyboard dismissal, cancellation, pending status, restore and keeping draft text. The Android debug build used a local fixture backend. Device testing, screen reader and dark theme checks remain open. Repository-wide lint has pre-existing errors.
- Before enabling billing, test both monthly and annual checkout, cancellation, interrupted payment, restore, purchase on one device and access on another, sign-out and second-account isolation, webhook replays, transfers, grace, renewal, refund, management link and expiry in the provider sandbox. Check the real gateway with a five-photo batch, abandoned object cleanup, account deletion and privacy controls. Verify large history downloads on Android and Companion opt-in after renewal. Check card dismissal after reinstall and photo editing at 49, 50 and above.
- Production account counts, existing external subscriptions and invoices were unavailable. No repository billing integration preceded this work. Synthetic checks reached 51 stored photos and preserved them after expiry. For planning only, 1,000 additional photos averaging 1 MB plus 50 KB thumbnails use about 1.05 GB. Full-size downloads at that volume transfer another 1 GB per 1,000 uncached downloads. Multiply measured incremental GB-month and egress by the provider's current marginal rates after included allowances. The larger image has up to 2.56 times the pixels, not a guaranteed byte ratio.
- Obtain owner approval for actual prices, launch wording, quality caps, personal-use terms, legal merchant agreements and any future promotions. Update privacy disclosures, external provider deletion/retention procedures, subscription cancellation instructions and Play Data safety before launch. The billing provider receives a stable UUID during reconciliation even for free accounts. Deleting a Supabase user does not itself cancel a store contract or erase external billing records.
- Live configuration requires separate `VITE_RC_WEB_PRODUCTION`, `VITE_RC_ANDROID_PRODUCTION`, `RC_PRODUCTION_SECRET`, project-specific webhook and cleanup tokens, and a production project configured with `sandbox = false`. Never flip the sandbox switch on a production database for testing.

## Completion checklist • 14 December 2026

- [x] 351 unit tests, 19 mobile checks, TypeScript, PWA build, Android Capacitor sync and Gradle debug build. Local debug output was `/tmp/plus-check.apk`, built with emulator host 10.0.2.2 and a placeholder public key. This verifies compilation only. Rebuild with the correct local key for a functional test.
- [x] Deno check of the Plus handler, full isolated schema suite and local integration check passed. New files passed focused lint. The whole repository lint run reported 181 errors and 22 warnings. Comparing edited files with their baseline found no additional lint findings at the time checked.
- [ ] Next, configure the separate RevenueCat sandbox, run the aggregate audit, and exercise the real web and Play flows with test accounts. No emulator or physical device was used. No release signing, production deployment or store publication was performed.
