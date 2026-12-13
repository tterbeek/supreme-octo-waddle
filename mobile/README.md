# MoveNotes Android — Capacitor

This packages the **existing PWA**. Screens, React components, styles, validation, services and backend contracts come directly from `../index.html`, `../src` and `../public`. There are no copied screens and no separate mobile UI.

The independent package/lock here contains Capacitor tooling/plugins only. The root PWA dependencies, web build/deployment settings and backend remain unchanged. The owner-requested GitHub CI publishing job is documented in LIVE_UPDATES.md. iOS can use the same wrapper/adapters later; no iOS project has been created.

## Install / rebuild

APK: `mobile/artifacts/MoveNotes-capacitor-debug.apk` (ignored by Git). It is debug-signed, development ID `app.movenotes.android.dev`, and bundles the PWA assets; no Metro or web dev server is required to render it.

```bash
# Repository root, Node22+ (tested24) and full JDK21, Android SDK36
npm ci
cd mobile
npm ci
export JAVA_HOME=/path/to/jdk21
export ANDROID_HOME="$HOME/Android/Sdk"
npm run android:build
adb install -r artifacts/MoveNotes-capacitor-debug.apk
adb shell am start -n app.movenotes.android.dev/.MainActivity
```

The build script uses `.toolchain/node_modules/.bin` and `.toolchain/jdk21` when those isolated tools exist. Android Studio can open `mobile/android`. Root dependency installation is only needed on a fresh checkout; this implementation did not change the root package or lockfile. Debug signing only; store signing/distribution remains a separate authorized task.

## Backend

**Default APK uses the existing local Supabase**, reading only the root `.env.development.local` and translating localhost to emulator host **10.0.2.2**. It never implicitly loads production `.env.local`. Keep your local Supabase stack running. This is real local PWA data, not a simulated UI.

Optional mobile overrides: copy `.env.example` to **mobile/.env.local**. For a physical phone, provide an accessible backend address and review development network configuration; the supplied network exception is restricted to emulator host10.0.2.2.

To deliberately package another backend, set `MOVENOTES_ANDROID_ENV=/absolute/path/to/public-config.env` and `MOVENOTES_ALLOW_HOSTED_BUILD=1` before building. This opt-in authorizes packaging configuration, not production test writes or deployment. Every `VITE_*` value is public/embedded: anonymous/publishable and public Mapbox keys only. Never put client secrets, service-role keys, passwords or AI keys there.

The local default auth email contains a verification **link**, while the existing PWA asks for an OTP code. Testing used its own local verification mail to establish a session through the debug WebView, without changing auth configuration. For interactive local OTP login, the owner must configure a local mail template containing `{{ .Token }}`; no template/server change was made here. Production's existing OTP template was not tested.

## Thin native adapters

- `vite.config.ts` imports the existing web build config and builds the existing PWA sources directly into `web-dist/`; Tailwind runs with the repository root as its working directory. Only native bootstrap and service-worker alias are added.
- `src/runtime.ts` connects Android Back to the **existing** overlay stack/unsaved-change guards, dispatches resume events, and bridges the existing `navigator.share` image/text output to Android sharing through cache files.
- The native bundle does not register a PWA service worker: the APK already carries its offline assets and APK installs update that bundle. The browser PWA's service worker is untouched.
- Public invite URLs in the Android build use `VITE_PUBLIC_APP_URL` (local default `http://localhost:5173`, hosted default `https://movenotes.app`), rather than the internal WebView origin `https://localhost`.
- The development Android manifest disables account backup, supports `movenotes://` links, allows network cleartext only for emulator10.0.2.2, and resizes for the keyboard. WebView inspection is disabled by default. Enable it only for controlled QA with `MOVENOTES_WEBVIEW_DEBUG=1` when building; do not enable it for normal/release use.
- Activity photos use the existing PWA forms with a native media adapter. Android selected-file/system photo selection and the external camera return original photo data and available EXIF coordinates. Browser/PWA behavior stays unchanged. See MEDIA.md for permissions and verification.

## Integration limits

Login by email OTP uses the existing PWA/Supabase flow. **Fresh Polar/Strava authorization and email-change redirects still need owner-approved mobile redirect configuration.** Current services construct callbacks from the WebView origin; the Polar backend accepts its configured exact web callback. No live auth/provider configuration was changed. Do not treat the custom-scheme receiver as proof that provider authorization works. Existing connected-account status/sync still uses the original PWA services, and live imports were not tested.

Maps, photos, Circle, Memories, Direction, Tiny Tweaks and Companion are the existing implementations and retain their existing availability/privacy rules. Packaging them does not mean every flow is now device-certified. See [VERIFICATION.md](VERIFICATION.md) and [CHECKLIST.md](CHECKLIST.md).

Builds include the PWA snapshot at build time; make normal changes in the existing PWA, then run `npm run android:build` here. You do not maintain a second UI.

## Checks

```bash
cd mobile
./node_modules/.bin/tsc -p tsconfig.json
npm test
# Root PWA checks with outputs/cache under mobile:
cd ..
node node_modules/typescript/bin/tsc -p tsconfig.app.json --incremental --tsBuildInfoFile mobile/.cache/web-typecheck.tsbuildinfo
node node_modules/vitest/vitest.mjs run --config mobile/vitest.config.ts
node mobile/scripts/check-boundary.mjs
```

Android smoke scripts under `scripts/` use ADB/WebView debugging and fictional local users only; they are not production tooling. Test sessions/tokens are never written to reports. Retained local user/activity identifiers are test fixtures, not credentials. Test scripts can create local records; do not run against hosted data.

References: [Capacitor setup](https://capacitorjs.com/docs/getting-started), [Android](https://capacitorjs.com/docs/android), [App Back/lifecycle](https://capacitorjs.com/docs/apis/app), [native sharing](https://capacitorjs.com/docs/apis/share).

## Live updates

Self-hosted signed Android updates are prepared under mobile/. See [LIVE_UPDATES.md](LIVE_UPDATES.md) for the one-time APK install, publishing commands, private-key backup and verification limits. No updates are published automatically by a website deployment.

## Google Play release preparation

Permanent store package: `app.movenotes.android`. Development builds keep
`app.movenotes.android.dev` via debug applicationIdSuffix. Java namespace remains
internal implementation detail; release manifest verification confirms the store ID.
The store app is a separate installation from the development APK; sign in again to
access the same cloud account. No account data is migrated or deleted by packaging.

Owner approved generation/use of a new upload key. Keep these backed up securely:

- `.keys/android-upload.p12`: private Play upload keystore.
- `.env.upload.local`: ignored generated passwords/path/alias. Never commit or share.
- `.keys/update-private.pem`: separate live-update signing key, not the Play key.

Public upload certificate: `play/upload-certificate.pem`. Play App Signing should
manage the distribution app-signing key; this local key signs upload bundles only.

Rebuild a signed AAB after updating the versionCode for each Play upload:

```bash
cd mobile
node --env-file=.env.upload.local scripts/build-play.mjs
```

This selects the existing production public frontend configuration and packages
locally. It does not upload to Google Play, deploy the website, or publish live updates.
Without approved signing credentials, use `npm run android:bundle -- --unsigned`
with explicit production build env; the resulting UNSIGNED.aab cannot be uploaded.
No store credentials are required for ordinary live-update bundles.

Prepared artifact: `artifacts/MoveNotes-play-release.aab` (v1.5.6/code12).
It embeds MoveMiles and uses native update channel `e3539fa04051e7f0887681b8`,
matching the already-published MoveMiles bundle. Signature and package checks are
recorded in verification/play-release-results.json.
Draft listing fields are in play/store-listing-draft.json; play/store-icon.png reuses
the existing512px icon. Feature graphic and genuine phone screenshots remain needed.

Owner next steps in Play Console:

1. Create MoveNotes with package app.movenotes.android and review language/free/paid choices.
2. Test and release → Testing → Internal testing → Create release. Configure Google
   Play App Signing and upload the signed AAB; add your tester email and use the
   resulting opt-in link to install the Play version.
3. Test sign-in, Journal, activity save/reflection, camera/photos, maps, Back and
   update/restart behavior. Native provider authorization/email callbacks remain
   documented mobile blockers; do not claim they are production-verified.
4. Before review, supply the dedicated test account credentials via **App access**.
   The mobile login screen offers password sign-in under **More sign-in options**.
5. Complete store listing, content rating, target audience, ads declaration, Data
   safety and Health apps declaration using actual functionality. Fitness/activity
   records, account identifiers, uploaded photos, photo GPS/route coordinates, private
   notes and optional Companion processing need accurate treatment. Service-provider
   processing is not automatically equivalent to public sharing. Draft listing is
   not a completed/legal-approved declaration.
6. Review existing /privacy against current photo-GPS, route sharing and Companion
   processing. It currently has legacy statements about route sharing/privacy; no
   policy text was changed in this run. Verify its deletion-request section is
   prominent and describes actual processing, and provide that public URL to Play.
7. Personal accounts created after13Nov2023 need the applicable closed-test gate:
   currently12 testers opted in continuously14 days before applying for production.
   Older personal accounts are treated differently; follow the Console's actual gate.

No store upload, tester invitations, account changes or public rollout performed.
No actual Play-installed runtime result is claimed yet.

### Move from internal to closed testing

1. In Play Console, open **Test and release → Testing → Closed testing → Manage track**.
   In **Testers**, add the testers' Google account emails and a contact for feedback.
2. In **Create release**, select the existing Play bundle from the library if the
   group should start with the internal-tested build. To test the live recorder,
   upload the newly signed bundle with an unused version code. Review and submit
   the release on the closed track.
3. Share the closed-track opt-in link once the release is available. Internal
   testers need to leave the internal test before joining the closed one. For the
   personal-account gate, keep at least 12 testers opted in continuously for 14 days.

The recorder build adds a location foreground service. Complete its declaration
under **App content** if requested. Suggested description:

> The user starts a GPS recording from the Journal. The service records the route
> and distance while the screen is locked, with an ongoing Android notification.
> Pausing, finishing or discarding stops location collection. Duration-only
> recording uses no location access.

For the demonstration video, show the GPS method, permission prompts, Start,
the ongoing notification and Finish. Testers use their own email login codes.
Google's **App access** section requests separate, reusable reviewer sign-in
details. Use the confirmed reviewer account's email and password. In the review
instructions, tell reviewers to open **More sign-in options** on the login screen,
enter the password, and tap **Sign in with password**. The reviewer account needs
the Companion access migration applied to the backend used by the Play build.
During review the account can opt in to Companion from Settings.

References: [Closed testing setup](https://support.google.com/googleplay/android-developer/answer/9845334),
[foreground-service declaration](https://support.google.com/googleplay/android-developer/answer/13392821),
and [reviewer sign-in requirements](https://support.google.com/googleplay/android-developer/answer/15748846).

Official references checked during preparation:
- https://support.google.com/googleplay/android-developer/answer/9859152
- https://support.google.com/googleplay/android-developer/answer/14151465
- https://support.google.com/googleplay/android-developer/answer/15748846
- https://support.google.com/googleplay/android-developer/answer/13327111
- https://support.google.com/googleplay/android-developer/answer/14738291

Live updates remain limited to interpreted web assets. They must comply with Play
policies; they cannot be used to replace native APKs or bypass review requirements.
https://support.google.com/googleplay/android-developer/answer/16559646

## Local QA output

Verification captures and release checksums are generated locally under
`mobile/verification/` and `mobile/artifacts/`. Before changing the Android
workspace, run `node mobile/scripts/check-boundary.mjs --record` from the
repository root to snapshot the tracked non-mobile files. Run the same command
without `--record` afterward to check for changes.
