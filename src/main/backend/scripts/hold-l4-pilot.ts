import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {db,storage} from '../src/config/db';
import {detail} from '../src/models/studio';
import {inclusiveDateIssues,conditionGroups} from '../src/services/fidelity';
const file=path.join(storage,'l4-voiced-pilot/submission.json');const {id}=JSON.parse(await readFile(file,'utf8'));
try{
 const d=await detail(id);if(!d.topic?.endsWith('[L4 TEST]')||d.published||d.output)throw Error('Only the unfinished labeled pilot may be held');
 const issues=inclusiveDateIssues(d.sources,d.state.copy,d.state.story);if(!issues.length)throw Error('No demonstrated source contradiction to hold');
 const hold={at:new Date().toISOString(),previousRun:d.state.run,reason:'Observed source-fidelity false pass; hold before export while installing source-derived checks',issues,groups:conditionGroups(d.sources)};
 await writeFile(path.join(storage,'l4-voiced-pilot/source-qa-false-pass.json'),JSON.stringify({hold,detail:d},null,2));
 // Let the admitted art request finish and keep its valid artifacts. Rotating the
 // run rejects subsequent n8n stages; this is a recorded development hold, not a
 // creative revision or a claim of automatic repair.
 await db.query("UPDATE jobs SET status='failed',error=?,state=JSON_SET(state,'$.run',?,'$.sourcehold',CAST(? AS JSON)) WHERE draft_id=? AND JSON_UNQUOTE(JSON_EXTRACT(state,'$.run'))=?",[hold.reason,crypto.randomUUID(),JSON.stringify(hold),id,d.state.run]);
 console.log('Held labeled pilot before export; artifacts retained:',id);
}finally{await db.end();}
