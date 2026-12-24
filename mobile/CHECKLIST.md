# Capacitor Android checklist

- [x] Read instructions; owner requires the existing PWA as the only UI.
- [x] Record initial dirty tree and protected-file hashes. Work on main; no production deployment.
- [x] Install independent Capacitor tooling and create Android shell.
- [x] Bundle existing index.html/src/public directly; no copied screens or parallel UI.
- [x] Native Back, resume, sharing and service-worker adapters; document redirect limits.
- [x] Build debug APK; install on running emulator and verify real PWA UI.
- [x] Local verified-session bootstrap, actual Quick Log/API persistence, Back guard, reflection skip, restart, native share image and native picker cancellation. Limits documented.
- [x] Existing tests/typecheck/build and final protected-file comparison.
- [x] Deliver final APK, checksum, README.md and VERIFICATION.md. iOS deferred.

No staging is available. Do not read/write production data. Default Android build uses local Supabase (emulator host10.0.2.2); real native provider redirects require owner-approved configuration.

Observed on emulator-5554 (Android17/API37): actual PWA rendering/login, local verified-session bootstrap, Quick Log save with original metric validation, Android Back unsaved guard, optional reflection skip, process restart/session/activity persistence, PWA-generated image in native share sheet. No message sent. Local OTP template is link-only; interactive code entry not verified. No staging/provider authorization available.

Next: owner review of the existing PWA in the installed app. For live provider/email redirect work, obtain explicit configuration approval. Continue remaining acceptance checks listed in VERIFICATION.md; no staging is available.

## Production Journal compatibility follow-up (2026-11-22)

- Confirmed by a read-only production schema query: `cycling_mode_override` is absent; the old APK's enrichment request failed and suppressed imported rows/pagination.
- Removed that field from shared Journal/calendar reads, activity writes/types and bike-resolution logic. Equipment/import classification remains; historical migrations are preserved, with a new cleanup migration.
- Web build and314 tests pass. Regression test verifies the Journal request excludes the obsolete column and preserves imported rows.
- Production APK has not been rebuilt/reinstalled for this cleanup; no emulator was connected during diagnosis. The currently installed previous APK still needs replacement.
- Pending Dance changes also remain in the working tree and require their migration before using Dance against production. No production writes/migrations/deployments were performed by this follow-up.

## Phone package — 2026-12-03

- Fresh production-connected APK: `artifacts/MoveNotes-capacitor-debug.apk` (~12MB).
- Includes committed Journal cleanup and current uncommitted equipment RPC compatibility fix.
-320 web tests/46 suites and8 mobile tests pass; Android build and APK signature verification pass.
- Bundled production project verified; WebView inspection and mixed content disabled.
- Evidence: `verification/phone-build-results.json`, `verification/phone-build.log`.
- Next: copy APK to owner's phone, install, sign in and manually verify Journal/imported activity/equipment/photo flows. No physical-phone runtime pass claimed. No production data/configuration modified.

## Self-hosted live updates — 2026-12-03

- [x] Open-source updater isolated to mobile/, no separate UI or root web config/CI changes.
- [x] Signed Ed25519 manifests, native/backend compatibility ID, SHA256 bundle verification, stale/tampered update rejection.
- [x] Restart-only staging (`kill` delay); no active-form or camera-background reload. Native startup watchdog enabled; telemetry endpoints disabled.
- [x] Public-read Supabase storage publishing command prepared; ZIP uploaded before channel pointer. No live uploads or bucket changes performed.
- [x] Private key generated under ignored .keys/ with0600 permissions; public trust key committed only when owner commits. Back up private key before rollout.
- [x] Final APKv1.1/code2, signature, release Ed25519 signature, archive SHA256/structure and matching native ID verified.320 web +15 mobile tests pass. Evidence: verification/live-updates-results.json.
- [ ] Device install/OTA switch/login persistence and native rollback smoke test. Existing Pixel_8 launch attempted; emulator exited139 before ADB connected. No emulator dependency for build.
- [ ] Owner-approved production publication with server-only publishing credentials, then install enabling APK on phone.

Commands, release process and limits: LIVE_UPDATES.md. New APK required once to enable
updates. Website deploys do not themselves publish a mobile update. Future native
changes still require APK updates; backend migrations remain separate.

## Automated delivery and native appearance — 2026-12-03

- [x] Add main-only Android publish job after existing CI verification, Node24,
  explicit secrets, cleanup, serialized publication, stale-commit protection and
  native compatibility guard. Root workflow change explicitly requested by owner.
- [x] Replace DayNight/default window colors with fixed warm background + dark
  system icons, reapplied on resume/focus; retain Capacitor's inset/keyboard logic.
- [x] Install AndroidX splash before activity startup and set post-splash theme.
  Explicit padded splash/launcher assets reuse existing MN artwork. Automated
  pixel test confirms logo ink fits inside Android192dp splash circle.
- [x] Build APKv1.2/code3. Root tests320 pass; prior mobile tests15 pass.
- [x] Native-release baseline, APK signature/configuration and signed production-bundle compatibility verified. Evidence: verification/chrome-ci-results.json.
- [ ] Owner adds3 GitHub Actions secrets and commits/pushes when ready; none set or
  published by agent. Install new APK for native fixes/new update channel.
- [ ] Actual cold/warm restart, dark-system mode, camera return and splash visuals
  on phone. Emulator was unavailable/crashed during earlier live-update run.

## Green Android chrome — 2026-12-03

- APKv1.3/code4: MoveNotes green (#5A7A69) native status/navigation backgrounds, white icons, native3-button contrast scrim disabled. WebView/content and splash stay warm.
- Native build and15 mobile tests pass; APK signature and compatibility baseline checked. Phone visual verification remains pending. Install new APK for native colors; no production upload/push performed.

## Google Play preparation — 2026-12-03

- [x] Owner confirmed personal account and permanent app.movenotes.android; nothing uploaded before this run.
- [x] Keep debug .dev suffix; release targets API36/min24, HTTPS-only network policy, WebView debugging off. No native .so libraries found in AAB.
- [x] Build unsigned inspection bundle, then generate/use a new upload key after explicit owner approval. Keystore/password files ignored with0600 permissions; public certificate exported.
- [x] Signed AABv1.4/code5 built and jarsigner verified; record verification/play-release-results.json. Reproducible command and store checklist in README.md.
- [x] Build matching debug APK and record compatibility baseline for live-update CI.
- [ ] Owner securely backs up .keys/android-upload.p12 and .env.upload.local (separate from live-update key).
- [ ] Owner creates Console app/internal release and installs via opt-in; no store API access or upload used here.
- [ ] Resolve OTP reviewer access, native provider/email callbacks, real phone acceptance and accurate policy/deletion disclosures before public review. Complete actual store listing/assets/declarations and any personal-account closed testing gate.

## Movement recorder — 2026-12-04

- [x] Android-only Journal entry point and GPS foreground service with an ongoing notification. Recording state and samples persist locally.
- [x] Pause/resume, offline route preview, recovery, GPX export, existing Quick Log and reflection with stable activity IDs.
- [x] PWA build and 320 web tests, 17 mobile tests and five Android unit tests passed. Both debug APK builds and signature/manifest checks passed. Changes are confined to mobile/.
- [x] Local backend APK: `artifacts/MoveNotes-recorder-local.apk`. Existing production backend phone test APK: `artifacts/MoveNotes-recorder-phone.apk`. Both v1.5/code 6 use the development package. No Play or live-update publication.
- [ ] Physical Android device acceptance. ADB showed no connected device. Follow [RECORDER.md](RECORDER.md) for permissions, lock-screen GPS, battery, offline recovery and save retry testing before preparing a Play candidate.

- [x] Short-walk follow-up. APK v1.5.1/code 7 requests fixes more frequently, accepts moderate accuracy and retains adaptive movement and jump filtering. Recorder distinguishes weak signal, a first fix and a captured route. Mobile tests, Android unit tests, APK build and signature verified. Awaiting outdoor retest on the phone.

- [x] Full-screen recorder replaces the route/metric switches with the preferred metric and a route map. Mapbox opens after the first fix and falls back to the local path on offline or load failure. Phone test APK rebuilt and signed, with 17 mobile tests passing.
- [ ] Verify map rendering, offline fallback, and Pause/Resume/Finish layout on a physical Android phone.

- [x] Recorder v1.5.2/code 8 warms GPS during the type picker, displays second-accurate active time and distance to 0.1 km, uses the X to confirm discard and restores active/paused sessions on Journal launch or app resume. Package, signature and 18 mobile tests verified.
- [ ] Physical phone check for permission prompts, warm-up cancel/handoff, lock and reopen, paused stopwatch and X/Back confirmation.

- [x] Recorder v1.5.3/code 9 shows the Mapbox map from the in-memory warm-up fix before Start. The point is display-only, and recorded positions take over after Start. APK and 18 mobile tests verified. Preview timing and the map transition still need phone verification.

- [x] Centered full-screen recorder decisions cover Finish and discard from the recorder or prefilled Quick Log. The Android test APK builds, signature verifies and all 18 mobile tests pass. Device confirmation layout remains to be checked.

## Recording methods — 2026-12-05

- [x] Added per-activity GPS defaults and a session-level override. GPS setup reserves a map area and shows a blurred Brussels basemap while waiting for a fix. Duration-only mode uses a persisted timer and the existing Quick Log.
- [x] Built `artifacts/MoveNotes-recorder-phone.apk` v1.5.4/code 10 with the existing hosted backend configuration. Type checking, 19 mobile tests, five Android unit tests, APK signature and checksum passed.
- [ ] Physical device verification of both recording methods, lock-screen timer and map transition. ADB found no connected device. Follow [RECORDER.md](RECORDER.md).

## Google Play reviewer sign-in

- [x] Capacitor login keeps email codes as the default. **More sign-in options** opens password sign-in with the existing email field.
- [x] Mobile browser verification with simulated Supabase responses covered password success and failure, switching back to email codes, and redirect after success. The unsigned v1.5.4/code 10 bundle built with 19 mobile checks passing.
- [x] The reviewer entitlement migration and focused SQL test passed in PGlite with a fixture auth schema. The reviewer can use Companion and reserve a weekly thought with Companion enabled. Admin access stays owner-only. The full isolated Supabase suite could not start because Docker was unavailable.
- [ ] Apply the entitlement migration to the review backend, verify login with the dedicated account on a Play-installed build, and supply its credentials through Play Console App access. The unsigned bundle needs approval for signing before upload.

## Account and data deletion

- [x] Shared Account settings entry and public deletion page, Privacy Policy link,
  fresh email verification, deletion confirmation and recoverable receipt.
- [x] Isolated Supabase Auth and Storage test with two disposable accounts, plus
  the browser flow. The Android build compiles recorder and cached-file cleanup.
- [ ] Configure the production worker secret, verified operational-log window
  and Vault dispatch; deploy the migration, Edge Function and frontend. There
  is no backup delay on the current Free project. Verify on a Play-installed
  Android device with a disposable account using
  [the deployment instructions](../docs/account-deletion.md).

## Play update-channel recovery — 2026-12-08

- [x] Pixel confirmed Play package `app.movenotes.android` v1.5.5/code11 had
  embedded update channel `1d68b61264e3017ce3ef617a`; that channel has no
  manifest. The published MoveMiles bundle is on `e3539fa04051e7f0887681b8`.
- [x] Keep Play version increments from changing the native compatibility ID.
  Signed v1.5.6/code12 AAB embeds MoveMiles and the existing `e353…` channel.
  Mobile tests (19), production web build, Gradle release build, upload
  certificate match and AAB signature verification passed.
- [ ] Owner uploads `artifacts/MoveNotes-play-release.aab` to the existing
  Closed testing → Pre-Launch track and installs its opt-in update. No Console
  upload, release, track deletion or production rollout performed.

## Android system bar spacing — 2026-12-24

- [x] Reserve system bar, display cutout and keyboard space in the Android content container.
- [x] `npm --prefix mobile run android:build` passed all 19 mobile checks, the web build, type checking and Gradle debug assembly.
- [x] Installed `mobile/artifacts/MoveNotes-capacitor-debug.apk` on the Pixel 8. The local-backend debug welcome screen rendered between the system bars.
- [ ] Verify the signed build on the Play test track when preparing the next release.
- [x] Built signed Play bundle `mobile/artifacts/MoveNotes-play-1.5.11-v17.aab`. Mobile tests, Gradle release build, upload certificate, checksum, package, billing permission and RevenueCat plugin checks passed.
- [ ] Record the new native update channel after installing version 1.5.11 from Play. The published version 1.5.10 remains the recorded release until then.
