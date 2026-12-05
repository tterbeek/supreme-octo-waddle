#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
if [ -d .toolchain/node_modules/.bin ]; then export PATH="$PWD/.toolchain/node_modules/.bin:$PATH"; fi
if [ -d .toolchain/jdk21 ]; then export JAVA_HOME="$PWD/.toolchain/jdk21"; fi
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
node --version
npm test
npm run web:build
./node_modules/.bin/tsc -p tsconfig.json
npx cap sync android
./android/gradlew -p android :app:assembleDebug --max-workers=2
mkdir -p artifacts
output="${MOVENOTES_DEBUG_APK:-artifacts/MoveNotes-capacitor-debug.apk}"
cp android/app/build/outputs/apk/debug/app-debug.apk "$output"
if [ "$output" = "artifacts/MoveNotes-capacitor-debug.apk" ]; then
  sha256sum "$output" > artifacts/SHA256SUMS
else
  sha256sum "$output" > "$output.sha256"
fi
