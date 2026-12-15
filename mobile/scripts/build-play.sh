#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
if [ -d .toolchain/node_modules/.bin ]; then export PATH="$PWD/.toolchain/node_modules/.bin:$PATH"; fi
if [ -d .toolchain/jdk21 ]; then export JAVA_HOME="$PWD/.toolchain/jdk21"; fi
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
if [ "${1:-}" = "--unsigned" ]; then
  unset MOVENOTES_UPLOAD_KEYSTORE MOVENOTES_UPLOAD_STORE_PASSWORD MOVENOTES_UPLOAD_KEY_ALIAS MOVENOTES_UPLOAD_KEY_PASSWORD
else
  : "${MOVENOTES_UPLOAD_KEYSTORE:?Provide the approved upload keystore path, or use --unsigned for inspection only}"
  : "${MOVENOTES_UPLOAD_STORE_PASSWORD:?Provide upload keystore password}"
  : "${MOVENOTES_UPLOAD_KEY_ALIAS:?Provide upload key alias}"
  : "${MOVENOTES_UPLOAD_KEY_PASSWORD:?Provide upload key password}"
fi
npm test
npm run web:build
node --input-type=module -e 'import fs from"node:fs";const c=JSON.parse(fs.readFileSync("verification/build-environment.json"));if(c.backend.startsWith("local") && process.env.MOVENOTES_PLAY_SANDBOX!=="1")throw Error("Play bundles require explicit hosted production configuration");'
./node_modules/.bin/tsc -p tsconfig.json
npx cap sync android
./android/gradlew -p android :app:bundleRelease --max-workers=2
mkdir -p artifacts
if [ "${1:-}" = "--unsigned" ]; then
  output="artifacts/MoveNotes-play-UNSIGNED.aab"
elif [ "${MOVENOTES_PLAY_SANDBOX:-0}" = "1" ]; then
  output="artifacts/MoveNotes-play-sandbox-v13.aab"
else
  output="artifacts/MoveNotes-play-release.aab"
fi
cp android/app/build/outputs/bundle/release/app-release.aab "$output"
sha256sum "$output" > "$output.sha256"
printf 'Prepared %s\n' "$output"
