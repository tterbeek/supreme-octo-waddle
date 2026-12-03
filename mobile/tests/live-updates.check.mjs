import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign,webcrypto} from 'node:crypto';
import {verifyUpdate,stageUpdate} from '../src/live-update-policy.ts';
const keys=generateKeyPairSync('ed25519'),publicKey=keys.publicKey.export({format:'jwk'});
const base='https://project.supabase.co/storage/v1/object/public/mobile-updates/android/native/';
const good={schema:1,nativeId:'native',version:'2',sequence:2,url:base+'2.zip',sha256:'a'.repeat(64)};
function signed(m=good){const payload=JSON.stringify(m);return{payload,signature:sign(null,Buffer.from(payload),keys.privateKey).toString('base64')};}
test('accepts a signed compatible newer release',async()=>{
 assert.equal((await verifyUpdate(signed(),publicKey,base,'native',1)).sequence,2);
});
test('rejects tampering and a different publisher',async()=>{
 const e=signed();e.payload=e.payload.replace('"sequence":2','"sequence":3');
 await assert.rejects(verifyUpdate(e,publicKey,base,'native'));
 const other=generateKeyPairSync('ed25519').publicKey.export({format:'jwk'});
 await assert.rejects(verifyUpdate(signed(),other,base,'native'));
});
test('rejects stale, incompatible or redirected update manifests',async()=>{
 await assert.rejects(verifyUpdate(signed(),publicKey,base,'native',2));
 await assert.rejects(verifyUpdate(signed(),publicKey,base,'different'));
 for(const url of ['http://project.supabase.co/2.zip','https://evil.example/2.zip',base+'../other/2.zip',base+'2.zip?redirect=true'])await assert.rejects(verifyUpdate(signed({...good,url}),publicKey,base,'native'));
});
test('rejects bad checksum and malformed envelope',async()=>{
 await assert.rejects(verifyUpdate(signed({...good,sha256:'bad'}),publicKey,base,'native'));
 await assert.rejects(verifyUpdate({},publicKey,base,'native'));
});

function installer(status) {
 const calls=[];
 const plugin={current:async()=>({bundle:{id:'builtin',version:'1'}}),
 list:async()=>({bundles:status?[{id:'cached',version:'2',status}]:[]}),
 download:async options=>{calls.push(['download',options]);return{id:'new',version:'2',status:'pending'};},
 setMultiDelay:async options=>{calls.push(['delay',options]);},
 next:async options=>{calls.push(['next',options]);}};
 return {calls,plugin};
}
test('stages verified bytes for a full restart without reloading current UI',async()=>{
 const {plugin,calls}=installer();
 assert.equal(await stageUpdate(plugin,good),true);
 assert.deepEqual(calls.map(c=>c[0]),['download','delay','next']);
 assert.equal(calls[0][1].checksum,good.sha256);
 assert.deepEqual(calls[1][1],{delayConditions:[{kind:'kill'}]});
});
test('does not retry known failed bundles or reinstall current version',async()=>{
 const failed=installer('error');assert.equal(await stageUpdate(failed.plugin,good),false);assert.equal(failed.calls.length,0);
 const current=installer();current.plugin.current=async()=>({bundle:{id:'same',version:'2'}});
 assert.equal(await stageUpdate(current.plugin,good),false);assert.equal(current.calls.length,0);
});
test('does not schedule an update if its download fails',async()=>{
 const {plugin,calls}=installer();plugin.download=async()=>{throw Error('checksum failure');};
 await assert.rejects(stageUpdate(plugin,good));assert.equal(calls.length,0);
});
