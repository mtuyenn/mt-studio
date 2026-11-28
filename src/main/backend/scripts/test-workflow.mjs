import dotenv from 'dotenv';
dotenv.config({override:true,quiet:true});
import {spawn} from 'node:child_process';
const api=(process.env.PUBLIC_API||'http://127.0.0.1:4000')+'/api/health';
const health=await fetch(api).catch(()=>null);
if(!health?.ok)throw Error('Khởi động API bằng npm start trước khi kiểm thử để phục vụ font và tài nguyên render.');
const checks=[
 'check-agent-json.ts','check-agent-timeout.ts','check-agent-cancellation.ts','check-review-protocol.ts',
 'check-phrase-position.ts','check-narration-evidence.ts','check-reveal-contract.ts',
 'check-scene-correction.ts','check-activity.ts','check-runtime-recovery.ts',
 'check-runtime-preflight.ts','check-motion-evidence.ts','check-craft-gate.ts',
 'check-parallel-repair.ts','check-repair-dependencies.ts','check-workflow-api.ts'
];
for(const file of checks){
 const code=await new Promise((resolve,reject)=>{
  const child=spawn(process.execPath,['--experimental-test-module-mocks','--import','tsx','scripts/'+file],{stdio:'inherit',windowsHide:true});
  child.once('error',reject);child.once('close',resolve);
 });
 if(code!==0){process.exitCode=1;throw Error(file+' failed with exit code '+code);}
}
console.log('PASS '+checks.length+' workflow checks. All model/orchestration responses are local fixtures; no live Gemini request was made.');
