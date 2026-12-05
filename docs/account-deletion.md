# Account and data deletion

## User and store entry points

Use **Settings → Account → Delete account** or open the public URL
`https://movenotes.app/delete-account` from any browser. The Privacy Policy
links there. In Play Console, use that URL for the **Account deletion URL**
once it is deployed and the flow has passed a production-bound smoke test
with a dedicated test account.

The page requests a Supabase email OTP for an existing account. The user
enters it and explicitly confirms permanent deletion. The Edge Function
verifies the code without returning its Auth session to the browser. The
request receipt keeps the browser able to show progress after Auth is banned
or removed. The successful page returns to the welcome screen.

If someone cannot sign in, they can verify deletion on the public page with
access to their account email. If that inbox is inaccessible, the page also
opens a support request. Support must establish account ownership using an
independent verified channel or reliable evidence already associated with the
account, confirm the person actually wants permanent deletion, and record
the verification through the private support process. A matching email in
a request or knowledge of public profile details is insufficient. Support
never asks for passwords or one-time codes. If ownership cannot be
established, do not delete the account. After approval, an operator may queue
the same job from the production SQL editor with the verified account UUID:

```sql
select public.account_deletion_begin(
  'VERIFIED_USER_UUID'::uuid,
  encode(sha256(convert_to(gen_random_uuid()::text, 'UTF8')), 'hex')
);
```

Check its completion in `account_deletion_jobs` and notify the requester by
the verified channel. Keep any support correspondence only for the period
specified in the operator's reviewed support-retention policy.

## Scope

- PostgreSQL authentication cascades remove activities (including imported
  activities and encoded routes), Journal and reflection entries, tags,
  photo metadata, equipment, presets, goals, Tiny Tweaks, Companion state
  and feedback, Memories, preferences, consent, connections, invite links,
  conversation contributions, moderation reports tied to the account, and
  provider credentials. The worker explicitly clears legacy unowned lookup
  cache entries, the departing user's scoped lookup cache, pending and
  historical Strava events linked to the account, and activity report
  references that could otherwise survive a deleted comment. Scoped lookup
  caching preserves other accounts' entries.
- The worker removes Storage objects before removing Auth. It checks every
  bucket by Storage owner and by the app's account-UUID folder prefix. This
  covers both note buckets, legacy photo paths, avatars, and user-uploaded
  challenge covers. It leaves app-wide Android update assets alone. The
  app exports GPX to the local Android cache, with no server-side GPX bucket.
- Communities with other active members transfer to an existing admin first,
  then the longest-standing active member. Communities with no remaining
  active member are removed. Activity records in other people's Journals
  stay intact. Shared challenges retain their rules and other people's
  progress. Titles authored by the deleted account become “Community
  challenge” and that account's challenge covers are removed.
- Strava deauthorization uses the documented API, refreshing when needed.
  A provider outage is retried. After five unconfirmed attempts, local
  deletion continues and the receipt directs the person to Strava settings.
  The audited Polar AccessLink v4 API documents access and token refresh.
  The app removes its Polar credentials and directs affected users to
  disconnect the integration in Polar Flow. Original provider workouts
  remain in the provider's account.
- The web flow clears local Auth, app storage and runtime caches on the device
  that completes the request. Android also cancels the account's recorder,
  stops its foreground notification, and removes app-cached photo, share
  and GPX files. The repository has no server push-token registry. Devices
  offline during deletion cannot be erased remotely. Exports outside the app
  are under the recipient's or device owner's control.

## Configure and deploy

1. MoveNotes currently uses Supabase Free, which does not include automatic
   database backups or PITR. No backup delay applies to deletion. This assumes
   no manual or off-site database exports are retained. Confirm operational
   log retention and any SMTP, Vercel, or provider log arrangements separately.
2. Set the following **Edge Function secrets** on the primary project. The
   worker secret never belongs in Vite, Vercel public variables, Play Console,
   or the APK.

   | Secret | Value |
   | --- | --- |
   | `ACCOUNT_DELETION_WORKER_SECRET` | Random secret of at least 32 characters |
   | `ACCOUNT_DELETION_LOG_DAYS` | Verified operational log window shown on the deletion page |

   The flow stays unavailable until these settings are present.
3. Apply `20261205020000_account_deletion.sql`. Deploy `account-deletion`
   with JWT verification disabled at the gateway as in `supabase/config.toml`.
   The handler verifies OTPs and has a separate worker credential. Redeploy
   `resolve-activity-location`, `polar-import-activities`,
   `strava-import-activities`, and `strava-webhook-worker` so all new
   location lookup cache rows are scoped to the source account.
4. In Vault on the primary project, create or update
   `account_deletion_worker_url` with the deployed `account-deletion` function
   URL and `account_deletion_worker_secret` with the same worker secret used
   in step 2. Use the existing Vault setup workflow. The migration schedules
   deletion retries every minute and receipt expiry hourly. Confirm the
   project's **Magic link or OTP** template sends `{{ .Token }}`.
5. Deploy the shared frontend so the public URL loads without authentication.
   Build the signed Android bundle and exercise the Settings flow from the
   same Play build you intend to submit. Test with disposable accounts that
   have a Journal photo and shared Community activity. Verify Settings and
   public paths, backup/log wording, wrong code rejection, progress recovery,
   Storage and Auth removal, and an unrelated Community member's access.
   Avoid using the reviewer account or real personal account for deletion tests.

## Retention

| Record | Purpose and retention |
| --- | --- |
| Live account, Journal, media, interactions and connection secrets | Removed when the deletion job completes. Pending jobs retain only what the worker needs to finish. |
| Receipt | Account UUID, receipt hash, status and provider flags. The scheduler removes it seven days after completion so the requester can confirm success and clear local app data. |
| Backups and operational logs | No automatic database backup or PITR window applies to the current Free project. Operational logs have their own provider retention and are reported separately. This does not cover manual/off-site exports if an operator creates them. Storage files are removed via the Storage API. |
| Moderation and shared copies | Account-linked reports and contribution records are removed or cascaded. Other people's independent records and anonymous collective totals are retained. External shares and locally exported files remain outside MoveNotes' control. |
| External services | Supabase Auth email delivery, Google geocoding, Mapbox, and optional OpenAI Companion processing follow their own accounts' retention settings and published terms. The repo cannot confirm those account-level settings. OpenAI documents up to 30 days of abuse monitoring logging by default, with separate controls for stored Responses and approved retention configurations. |

If the hosting plan changes or an operator begins retaining database exports,
update this policy before promising immediate removal from those copies.

Sources: [Google Play account deletion](https://support.google.com/googleplay/android-developer/answer/13327111),
[Supabase backups](https://supabase.com/docs/guides/platform/backups),
[Supabase logging](https://supabase.com/docs/guides/observability/logs),
[Supabase Auth user management](https://supabase.com/docs/guides/auth/managing-user-data),
[Strava deauthorization](https://developers.strava.com/docs/authentication/#deauthorization),
[Polar AccessLink v4](https://www.polar.com/polar-api-v4/),
[Google Maps retention](https://developers.google.com/maps/security/compliance/security-compliance),
[OpenAI data controls](https://developers.openai.com/api/docs/guides/your-data/).

## Local verification

`npm run test` covers the request/worker contract. The normal isolated
`npm run supabase:verify-local` suite covers ownership, leases, stale writes
and foreign keys. Set `MOVENOTES_VERIFY_ACCOUNT_DELETION=1` to
also test the real isolated Auth and Storage services through the deletion
handler, using disposable accounts and an isolated local database.
Provide `MOVENOTES_TEST_DENO` if Deno is outside your PATH.

The current request/worker contract passes `npm run test` (327 tests). The
latest isolated schema and Auth/Storage end-to-end rerun is still needed: the
Supabase CLI could not connect to a Docker API socket in this environment.
Run `MOVENOTES_VERIFY_ACCOUNT_DELETION=1 npm run supabase:verify-local` when
Docker is available. The earlier implementation's isolated checks do not
verify the current no-ledger version. Hosted provider revocation, deployed
endpoint and physical Android cleanup also need release checks.
