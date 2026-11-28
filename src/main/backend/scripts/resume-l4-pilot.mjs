import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
const dir=path.resolve('../../../storage/l4-voiced-pilot'),{id}=JSON.parse(await readFile(path.join(dir,'submission.json'),'utf8'));
const health=await (await fetch('http://localhost:3000/api/health')).json();
await writeFile(path.join(dir,'reload-check.json'),JSON.stringify({checkedAt:new Date().toISOString(),health,requiredSourceGateVersion:'source-constraints-v1',requiredRoughCutReviewVersion:'voiced-cut-v5',retryRequested:process.argv.includes('--retry')},null,2));
if(health.sourceGateVersion!=='source-constraints-v1'||health.roughCutReviewVersion!=='voiced-cut-v5')throw Error('Backend still lacks the corrected source gate. Manually restart the backend after its draft lock drains; no retry was submitted.');
const d=await (await fetch('http://localhost:3000/api/drafts/'+id)).json();if(!d.topic?.endsWith('[L4 TEST]'))throw Error('Refusing to retry a different draft');
if(!process.argv.includes('--retry')){console.log('Fresh source-gate process verified; pilot status:',d.status);process.exit(0);}
if(d.status!=='failed')throw Error('Pilot is not in failed/recoverable state; no retry submitted');
const result=await fetch('http://localhost:3000/api/drafts/'+id+'/retry',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
if(!result.ok)throw Error(await result.text());console.log('Resumed the held pilot through its existing retry endpoint:',id);
