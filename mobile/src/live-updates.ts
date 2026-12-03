import { CapacitorUpdater } from '@capgo/capacitor-updater';
import build from './update-build.json';
import {verifyUpdate,stageUpdate} from './live-update-policy';

/** No backend credentials, device IDs or journal contents leave through this channel. */
export async function installLiveUpdates() {
 // Confirm JS startup only after React renders. A bundle that fails before this
 // point is left pending and the plugin's native watchdog rolls it back.
 let rendered=false;
 for(let attempt=0;attempt<120;attempt++) {
  if(document.getElementById('root')?.childElementCount){rendered=true;break;}
  await new Promise(resolve=>setTimeout(resolve,250));
 }
 if(!rendered)return;
 await CapacitorUpdater.notifyAppReady();
 if(!build.enabled)return;
 const check=async()=>{
  try {
   const response=await fetch(build.base+'latest.json',{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(15000)});
   if(!response.ok)return; // A missing/unreachable update channel is normal/offline-safe.
   const highWater=Number(localStorage.getItem('movenotes-update-sequence:'+build.nativeId)||0);
   const manifest=await verifyUpdate(await response.json(),build.publicKey,build.base,build.nativeId,highWater);
   if(!await stageUpdate(CapacitorUpdater,manifest))return;
   localStorage.setItem('movenotes-update-sequence:'+build.nativeId,String(manifest.sequence));
  }catch{ /* Keep the installed version on offline, signature or download failure. */ }
 };
 void check(); // Download in background; no reload/set while user is working.
}
