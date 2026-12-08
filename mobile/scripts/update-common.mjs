import fs from 'node:fs';
import path from 'node:path';
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync } from 'node:crypto';
import { fileURLToPath } from 'node:url';
export const mobile = fileURLToPath(new URL('../', import.meta.url));
export const bucket = 'mobile-updates';
export function updateKey() {
 const privateFile=process.env.MOVENOTES_UPDATE_PRIVATE_KEY || path.join(mobile,'.keys/update-private.pem');
 const publicFile=path.join(mobile,'update-public-key.json');
 if (!fs.existsSync(publicFile)) {
  if (!fs.existsSync(privateFile)) {
   const keys=generateKeyPairSync('ed25519');
   fs.mkdirSync(path.dirname(privateFile),{recursive:true});
   fs.writeFileSync(privateFile,keys.privateKey.export({type:'pkcs8',format:'pem'}),{mode:0o600,flag:'wx'});
  }
  fs.writeFileSync(publicFile,JSON.stringify(createPublicKey(fs.readFileSync(privateFile)).export({format:'jwk'}),null,2)+'\n');
 }
 return { privateFile, publicKey:JSON.parse(fs.readFileSync(publicFile,'utf8')) };
}
export function nativeId(backend) {
 const hash=createHash('sha256');
 const include=['capacitor.config.ts','package.json','update-public-key.json'];
 const walk=(folder)=>{
  for(const entry of fs.readdirSync(path.join(mobile,folder),{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){
   const relative=path.posix.join(folder,entry.name);
   if(entry.isDirectory())walk(relative);
   // Capacitor creates this ignored Cordova config during `cap sync`. Its
   // generated presence differs between a clean CI checkout and a local APK
   // build, but the effective plugin/native configuration is fingerprinted
   // separately through the locked Capacitor dependencies and native sources.
   else if(relative!=='android/app/src/main/res/xml/config.xml')include.push(relative);
  }
 };
 walk('android/app/src/main/java');walk('android/app/src/main/res');
 include.push('android/app/src/main/AndroidManifest.xml','android/app/build.gradle','android/variables.gradle','android/build.gradle','android/gradle/wrapper/gradle-wrapper.properties');
 for(const name of include.sort()) {
  let content=fs.readFileSync(path.join(mobile,name));
  if(name==='package.json')content=Buffer.from(JSON.stringify(JSON.parse(content).dependencies));
  // Store version increments do not change native compatibility. Restore the
  // currently recorded shell's version fields before hashing Gradle config so
  // a Play-only release stays on its existing OTA channel.
  if(name==='android/app/build.gradle') {
   const release=JSON.parse(fs.readFileSync(path.join(mobile,'native-release.json'),'utf8'));
   content=Buffer.from(content.toString()
    .replace(/^\s*versionCode\s+\d+\s*$/m,`        versionCode ${release.versionCode}`)
    .replace(/^\s*versionName\s+"[^"]+"\s*$/m,`        versionName "${release.versionName}"`));
  }
  hash.update(name+'\0');hash.update(content);hash.update('\0');
 }
 const dependencies=JSON.parse(fs.readFileSync(path.join(mobile,'package.json'))).dependencies;
 for(const name of Object.keys(dependencies).filter(name=>name.startsWith('@capacitor/')||name.startsWith('@capgo/')).sort()) {
  const resolved=JSON.parse(fs.readFileSync(path.join(mobile,'node_modules',name,'package.json'))).version;
  hash.update(name+'@'+resolved+'\0');
 }
 hash.update(new URL(backend).origin);
 return hash.digest('hex').slice(0,24);
}
export function signingKey() {
 const key=updateKey();
 const privateKey=createPrivateKey(fs.readFileSync(key.privateFile));
 const publicKey=createPublicKey(privateKey).export({format:'jwk'});
 if(publicKey.x!==key.publicKey.x)throw Error('Update signing key does not match the APK trust key');
 return privateKey;
}
