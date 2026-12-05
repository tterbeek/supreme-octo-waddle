# Android live updates

MoveNotes still has one UI codebase. The Android build uses the same PWA sources
and adds only native adapters. This setup uses the open-source Capgo updater plugin
in manual mode, with signed manifests/bundles hosted on your Supabase storage.
There is no Capgo account, subscription, analytics endpoint or update API dependency.

## What the phone does

- After React starts, acknowledge startup to the updater's 60-second watchdog.
- Fetch the signed `latest.json` for this backend/native compatibility ID.
- Verify its Ed25519 signature, version, compatibility ID and allowed bundle URL.
- Download the bundle with its SHA256 checksum. Reject bad signatures/checksums,
  stale versions and known failed bundles. Offline/404 leaves the current app intact.
- Stage the update with the native `kill` delay: apply only after a full app restart,
  not during a form, camera capture or normal foreground/background transition.
- A bundle that cannot start/acknowledge readiness is eligible for the plugin's
  native rollback. This is a startup safeguard, not a guarantee against later bugs.

One new APK installation is required to enable this mechanism. Native changes
(permissions, plugins, Java, Capacitor configuration) still need another APK.
Increment Android versionCode/versionName for native releases. The compatibility
fingerprint separates native changes and backend origins into different channels.
Website deployment alone does not publish an Android bundle; use the commands below.

## Keys

Generated public trust key: `update-public-key.json` (safe to commit).
Private publisher key: `.keys/update-private.pem` (ignored, mode0600).
**Back up this private key securely.** Losing it requires a new APK trust key before
publishing more updates. Never commit it, upload it to public storage, or use a
VITE-prefixed secret. Set MOVENOTES_UPDATE_PRIVATE_KEY for a securely stored copy.
Only public frontend configuration is in bundles; keep secrets out of VITE variables.

## Build the enabling APK

From `mobile/`, use Node22+ (isolated Node24 is installed here):

```bash
MOVENOTES_ANDROID_ENV="$PWD/.env.production.local" \
MOVENOTES_ALLOW_HOSTED_BUILD=1 npm run android:build
```

Install `artifacts/MoveNotes-capacitor-debug.apk` over the existing app. This is still
a development-signed manually installed APK, not a Play Store release.

## Prepare a minor update (no uploads)

```bash
export PATH="$PWD/.toolchain/node_modules/.bin:$PATH"
MOVENOTES_ANDROID_ENV="$PWD/.env.production.local" \
MOVENOTES_ALLOW_HOSTED_BUILD=1 npm run updates:prepare
```

The command writes `artifacts/live/VERSION/VERSION.zip` and a signed `latest.json`.
Review/test the build against the intended database schema before publishing.
The archive is the Android web build, including the native adapters, not root dist/.
Backend changes/migrations must be handled separately and remain compatible with
older clients. Updates don't repair missing backend APIs automatically.

## Publish (explicit production action)

Set server-only SUPABASE_URL and SUPABASE_SECRET_KEY (the sb_secret_ key from Supabase API Keys) in an ignored file such
as `.env.updates.local`. Do not paste credentials into source or command arguments.
Then, after reviewing the prepared release:

```bash
node --env-file=.env.updates.local scripts/publish-update.mjs \
  artifacts/live/VERSION --publish
```

First publish creates the public-read `mobile-updates` bucket (no client write
policies are added), then uploads the immutable ZIP followed by latest.json.
Later publishes reuse the bucket. A failed ZIP upload never changes latest.json.
This command uses the service key only in the local publishing process; the app
never receives it. Copy public manifests/bundles only; no personal records here.

No update has been published by this implementation run. Publishing requires owner
approval and server-only credentials. No production table migrations are required
for this mechanism.

To withdraw a release, remove the channel's latest.json using trusted admin tools;
that prevents new downloads, but does not uninstall updates already downloaded.
To roll users back, prepare/sign a known-good older source snapshot as a **newer**
sequence using the same native configuration and publish that release. A lower
sequence is intentionally rejected. Never reuse immutable ZIP names.

## Verification limits

Automated tests cover signing/tampering, URL/native compatibility, replay prevention,
restart-only staging, failed download and failed-version avoidance. Build and APK
signature checks are separate from device tests. An attempted Pixel_8 emulator did
not become available through ADB. Actual install, successful OTA switch, persisted
login/data, camera-background behavior and native watchdog rollback are **not verified
on a device for this updater build**. Test these before wider distribution.

Plugin references:
https://capgo.app/docs/plugins/updater/self-hosted/manual-update/
https://capgo.app/docs/plugins/updater/api/

Legacy SUPABASE_SERVICE_ROLE_KEY remains supported. Modern sb_secret_ keys are sent only as apikey; legacy JWT keys also use Authorization. Neither is included in builds.

## Automatic publishing from GitHub

The existing CI workflow now has a `Publish Android UI update` job. On a push to
main, it waits for the existing web tests/build/local-schema job, builds the signed
Android web bundle and uploads it. Pull requests never publish. This is separate
from Vercel deployment: both are triggered by the same push, but Android waits on
GitHub CI, not Vercel's deployment status.

One-time setup in GitHub repository **Settings → Secrets and variables → Actions →
New repository secret**:

| Name | Value to copy (do not paste into chat) |
| --- | --- |
| `ANDROID_PUBLIC_ENV` | Entire contents of `mobile/.env.production.local` (public VITE configuration) |
| `ANDROID_UPDATE_PRIVATE_KEY` | Entire contents of `mobile/.keys/update-private.pem`, including BEGIN/END lines |
| `SUPABASE_SECRET_KEY` | Your Supabase `sb_secret_...` key, same value used in `.env.updates.local` |

Commit the workflow, mobile implementation, **update-public-key.json** and
**native-release.json**; keep all .env.local/.keys files out of Git. The prepared
workflow fails clearly if a secret is absent. Nothing was pushed or configured on
GitHub by this implementation run. Publishing credentials are removed from the
runner workspace even if a step fails; they are never uploaded as build artifacts.

The job serializes production publications and skips older commits when main has
advanced. It also checks `native-release.json`: native changes stop OTA publication
until a matching new APK has been built/installed. This prevents incompatible
JavaScript reaching an older native shell. To record a new native release:

```bash
# After building/reviewing a hosted APK and arranging its installation:
npm run android:record-release
```

Commit the resulting native-release.json with the native release. A new compatibility
channel does not update older installed shells; install that new APK first. For
UI-only changes, no native release recording or APK installation is needed.

APK v1.3/code4 includes MoveNotes green system-bar/window colors with white icons and a padded Android12
splash icon. Install it once to receive updates in this new native channel. The
previous v1.1 shell remains on its separate channel. Production storage and GitHub
secrets have not been changed by this native/automation implementation run.
