import fs from 'node:fs';
import path from 'node:path';
import {mobile} from './update-common.mjs';
const expected=JSON.parse(fs.readFileSync(path.join(mobile,'native-release.json')));
const actual=JSON.parse(fs.readFileSync(path.join(mobile,'verification/update-build.json')));
if(expected.nativeId!==actual.nativeId)throw Error(`Native app changed: recorded APK ${expected.nativeId} (v${expected.versionName}/code${expected.versionCode}) does not match prepared bundle ${actual.nativeId}. Build/install the new APK and record its native release before publishing live updates.`);
console.log(`Compatible with Android APK ${expected.versionName} (code${expected.versionCode}).`);
