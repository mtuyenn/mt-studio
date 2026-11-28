import assert from 'node:assert/strict';
import {readFile,writeFile,rename,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {db,storage} from '../src/config/db';
import {candidateKey} from '../src/services/roughCut';
import {fingerprint,fileIdentity} from '../src/services/artifacts';
const root=path.join(storage,'l4-voiced-pilot/offline-repair');
const d=JSON.parse(await readFile(path.join(storage,'l4-voiced-pilot/live-resume/observed-terminal.json'),'utf8')).detail;
const packet=path.join(storage,'roughcuts',d.id,'prepared-repair.json');
const evidence=path.join(root,'packet-check-input.txt');await mkdir(path.dirname(packet),{recursive:true});
let existing:string|undefined;try{existing=await readFile(packet,'utf8');}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;}
try{
 if(existing)await rename(packet,path.join(root,'saved-packet-'+Date.now()+'.json'));
 const before=await candidateKey(d.state.timeline,d);await writeFile(evidence,'scoped consumed evidence');
 const body={version:1,draftId:d.id,base:{timelineHash:fingerprint(d.state.timeline),encodedHash:d.state.currentcut.encodedHash,encodedFile:d.state.currentcut.file,sourcesHash:fingerprint(d.sources)},files:[{file:evidence,hash:await fileIdentity(evidence),kind:'measurement'}],findings:[{scene:'scene-2',reason:'Actual date-window repair evidence'}],recommendations:{scope:'advisory-only'}};
 await writeFile(packet,JSON.stringify(body));
 const bound=await candidateKey(d.state.timeline,d);assert.notEqual(bound,before,'candidate must bind relevant prepared evidence before review or cached repair reuse');
 body.findings[0].reason='Changed critical date mapping';await writeFile(packet,JSON.stringify(body));assert.notEqual(await candidateKey(d.state.timeline,d),bound);
 await writeFile(evidence,'changed evidence bytes');await assert.rejects(candidateKey(d.state.timeline,d),/stale|changed|evidence/i);
 await writeFile(evidence,'scoped consumed evidence');
 const {preparedRepair}=await import('../src/services/preparedRepair');
 body.base.timelineHash='0'.repeat(64);await writeFile(packet,JSON.stringify(body));const stale=await preparedRepair(d);assert.equal(stale.status,'not-applicable');assert.equal(stale.data,undefined);assert.equal(stale.images,undefined);
 body.base.timelineHash=fingerprint(d.state.timeline);body.files[0].file=path.resolve('../../../README.md');body.files[0].hash=await fileIdentity(body.files[0].file);await writeFile(packet,JSON.stringify(body));await assert.rejects(preparedRepair(d),/outside storage/i);
 body.draftId=crypto.randomUUID();await writeFile(packet,JSON.stringify(body));await assert.rejects(preparedRepair(d),/identity/i);
 console.log('PASS candidate key consumes prepared packet and rejects changed evidence bytes; no draft/budget writes');
}finally{
 try{await rename(packet,path.join(root,'packet-check-result-'+Date.now()+'.json'));}catch{}
 if(existing)await writeFile(packet,existing);
 await db.end();
}
