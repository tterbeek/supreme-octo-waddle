// Explicit publication only. Credentials are environment-only and never bundled.
import fs from 'node:fs';
import path from 'node:path';
import { createHash,createPublicKey,verify } from 'node:crypto';
import {isMissingBucket} from './storage-errors.mjs';
import {publisherHeaders} from './publisher-auth.mjs';
import { mobile,bucket,updateKey } from './update-common.mjs';
const folder=process.argv[2];
if(!folder||!process.argv.includes('--publish'))throw Error('Usage: node scripts/publish-update.mjs artifacts/live/VERSION --publish');
const envelope=JSON.parse(fs.readFileSync(path.join(folder,'latest.json')));
if(!verify(null,Buffer.from(envelope.payload),createPublicKey({key:updateKey().publicKey,format:'jwk'}),Buffer.from(envelope.signature,'base64')))throw Error('Invalid release signature');
const manifest=JSON.parse(envelope.payload),archive=fs.readFileSync(path.join(folder,`${manifest.version}.zip`));
if(createHash('sha256').update(archive).digest('hex')!==manifest.sha256)throw Error('Bundle checksum mismatch');
const url=new URL(manifest.url),configured=process.env.SUPABASE_URL;
if(!configured||new URL(configured).origin!==url.origin)throw Error('Set SUPABASE_URL to the reviewed target project');
const secret=process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
if(!secret)throw Error('Set server-only SUPABASE_SECRET_KEY; never a VITE variable');
const headers=publisherHeaders(secret);
const exists=await fetch(`${url.origin}/storage/v1/bucket/${bucket}`,{headers});
const bucketResult=await exists.json().catch(()=>({}));
if(isMissingBucket(exists.status,bucketResult)){
 const created=await fetch(`${url.origin}/storage/v1/bucket`,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({id:bucket,name:bucket,public:true,file_size_limit:52428800,allowed_mime_types:['application/zip','application/json']})});
 if(!created.ok)throw Error(`Bucket creation failed HTTP ${created.status}`);
}else if(!exists.ok)throw Error(`Bucket check failed HTTP ${exists.status}`);
else if(!bucketResult.public)throw Error('Update bucket must be public-read; review bucket configuration');
const prefix=`android/${manifest.nativeId}/`;
for(const [file,body,type,cache,upsert]of[
 [`${manifest.version}.zip`,archive,'application/zip','31536000','false'],
 ['latest.json',Buffer.from(JSON.stringify(envelope)),'application/json','0','true'],
]){
 const result=await fetch(`${url.origin}/storage/v1/object/${bucket}/${prefix}${file}`,{method:'POST',headers:{...headers,'Content-Type':type,'cache-control':cache,'x-upsert':upsert},body});
 if(!result.ok)throw Error(`Publishing ${file} failed HTTP ${result.status}; release pointer is uploaded last`);
}
console.log(`Published ${manifest.version} to ${url.hostname}; activates after a full app restart.`);
