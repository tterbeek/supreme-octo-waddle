import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {mobile} from './update-common.mjs';
const apk=path.join(mobile,'artifacts/MoveNotes-capacitor-debug.apk');
if(!fs.existsSync(apk))throw Error('Build the APK first');
const metadata=JSON.parse(fs.readFileSync(path.join(mobile,'verification/update-build.json')));
if(!metadata.enabled)throw Error('Record a production/hosted APK, not a local test build');
// Metadata must match the actual packaged assets, not a later prepared bundle.
execFileSync('python3',['-c',`import sys,zipfile
with zipfile.ZipFile(sys.argv[1]) as z:
 data=b'\\n'.join(z.read(n) for n in z.namelist() if n.startswith('assets/public/assets/') and n.endswith('.js'))
 assert sys.argv[2].encode() in data, 'APK does not match current native metadata'
`,apk,metadata.nativeId]);
const gradle=fs.readFileSync(path.join(mobile,'android/app/build.gradle'),'utf8');
const release={nativeId:metadata.nativeId,versionName:gradle.match(/versionName "([^"]+)"/)[1],versionCode:Number(gradle.match(/versionCode (\d+)/)[1])};
fs.writeFileSync(path.join(mobile,'native-release.json'),JSON.stringify(release,null,2)+'\n');
console.log('Recorded native APK compatibility. Commit mobile/native-release.json with this native release.');
