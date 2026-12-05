import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {mobile} from './update-common.mjs';
// Explicit Play packaging command: production public config only, no upload.
execFileSync('bash',[path.join(mobile,'scripts/build-play.sh'),...process.argv.slice(2)],{cwd:mobile,stdio:'inherit',env:{...process.env,MOVENOTES_ANDROID_ENV:process.env.MOVENOTES_ANDROID_ENV||path.join(mobile,'.env.production.local'),MOVENOTES_ALLOW_HOSTED_BUILD:'1'}});
