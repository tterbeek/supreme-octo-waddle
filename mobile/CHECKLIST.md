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
