import {readFile,writeFile,copyFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
const root=path.resolve('../../..'),evidence=path.join(root,'storage/l4-voiced-pilot');await mkdir(evidence,{recursive:true});
const retained=path.join(process.env.TEMP,'marketing-studio-l2-evidence');
const reference=JSON.parse(await readFile(path.join(retained,'20d4be1f-2ebf-4498-9630-1afa14e33e65.json'),'utf8'));
const image=await readFile(path.join(retained,'reference-original.jpg'));
const sha256=createHash('sha256').update(image).digest('hex');
if(sha256!=='9f91c082af249260ffdc9a65c5c33ec6f8242b923bc2b01c52da59d05172218b')throw Error('Tax source bytes differ from retained L2 evidence');
if(process.argv.includes('--recheck')){
 const before=JSON.parse(await readFile(path.join(evidence,'historical-before.json'),'utf8'));
 const after=await Promise.all(before.map(async d=>(await fetch('http://localhost:3000/api/drafts/'+d.id)).json()));
 const changed=after.filter((d,i)=>JSON.stringify(d)!==JSON.stringify(before[i])).map(d=>d.id);
 await writeFile(path.join(evidence,'historical-recheck.json'),JSON.stringify({checkedAt:new Date().toISOString(),count:after.length,changed},null,2));
 if(changed.length)throw Error('Historical drafts changed: '+changed.join(', '));
 console.log('PASS historical drafts unchanged:',after.length);process.exit(0);
}
const prior=await readFile(path.join(evidence,'submission.json'),'utf8').catch(()=>null);if(prior)throw Error('Pilot already submitted; resume its recorded draft, do not create another');
const list=await (await fetch('http://localhost:3000/api/drafts')).json();
await writeFile(path.join(evidence,'historical-before.json'),JSON.stringify(await Promise.all(list.map(async d=>(await fetch('http://localhost:3000/api/drafts/'+d.id)).json())),null,2));
await copyFile(path.join(retained,'reference-original.jpg'),path.join(evidence,'source.jpg'));
const form=new FormData();for(const [key,value] of Object.entries({format:'video',channel:'TikTok',template:'auto',voice:'vieneu-hai-dang',topic:reference.topic.replace(' [L2 TEST]','')+' [L4 TEST]'}))form.set(key,value);
form.set('files',new Blob([image],{type:'image/jpeg'}),reference.sources[0].label);
const startedAt=new Date().toISOString(),response=await fetch('http://localhost:3000/api/drafts',{method:'POST',body:form});const body=await response.json();
const receipt={startedAt,status:response.status,...body,sourceSHA256:sha256,command:'node scripts/run-l4-pilot.mjs (multipart POST http://localhost:3000/api/drafts)',url:'http://localhost:3000/drafts/'+body.id};
await writeFile(path.join(evidence,'submission.json'),JSON.stringify(receipt,null,2));console.log(receipt);if(!response.ok)process.exitCode=1;
