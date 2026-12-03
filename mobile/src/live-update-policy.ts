export type UpdateManifest = {
 schema:1; nativeId:string; version:string; sequence:number; url:string; sha256:string;
};
export async function verifyUpdate(envelope:unknown, publicKey:JsonWebKey, base:string, nativeId:string, highWater=0):Promise<UpdateManifest> {
 if(!envelope||typeof envelope!=='object')throw Error('Invalid update');
 const {payload,signature}=envelope as {payload?:unknown;signature?:unknown};
 if(typeof payload!=='string'||typeof signature!=='string'||payload.length>4096||signature.length>200)throw Error('Invalid signed update');
 const bytes=Uint8Array.from(atob(signature),c=>c.charCodeAt(0));
 const key=await crypto.subtle.importKey('jwk',publicKey,{name:'Ed25519'},false,['verify']);
 if(!await crypto.subtle.verify('Ed25519',key,bytes,new TextEncoder().encode(payload)))throw Error('Untrusted update');
 const m=JSON.parse(payload) as UpdateManifest;
 if(m.schema!==1||m.nativeId!==nativeId||!Number.isSafeInteger(m.sequence)||m.sequence<=highWater||m.version!==String(m.sequence)||!/^[a-f0-9]{64}$/.test(m.sha256))throw Error('Incompatible or old update');
 const source=new URL(base), url=new URL(m.url);
 if(source.protocol!=='https:'||url.origin!==source.origin||!url.pathname.startsWith(source.pathname)||url.search||url.hash||url.username||url.password||!url.pathname.endsWith('.zip'))throw Error('Invalid bundle URL');
 return m;
}

type Bundle = {id:string;version:string;status?:string};
type UpdateInstaller = {
 current():Promise<{bundle:Bundle}>;
 list():Promise<{bundles:Bundle[]}>;
 download(options:{version:string;url:string;checksum:string}):Promise<Bundle>;
 setMultiDelay(options:{delayConditions:{kind:'kill'}[]}):Promise<unknown>;
 next(options:{id:string}):Promise<unknown>;
};
/** Staging never reloads the WebView, even when the camera backgrounds the app. */
export async function stageUpdate(plugin:UpdateInstaller,manifest:UpdateManifest):Promise<boolean> {
 if((await plugin.current()).bundle.version===manifest.version)return false;
 const {bundles}=await plugin.list();
 const known=bundles.find(bundle=>bundle.version===manifest.version);
 if(known?.status==='error')return false;
 const bundle=known&&['pending','success'].includes(known.status||'')?known:
  await plugin.download({version:manifest.version,url:manifest.url,checksum:manifest.sha256});
 await plugin.setMultiDelay({delayConditions:[{kind:'kill'}]});
 await plugin.next({id:bundle.id});
 return true;
}
