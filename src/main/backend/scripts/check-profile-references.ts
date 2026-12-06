import assert from 'node:assert/strict';
import {mock} from 'node:test';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import * as actual from '../src/config/db';
const root=await mkdtemp(path.join(os.tmpdir(),'studio-profile-references-'));
mock.module('../src/config/db.ts',{exports:{...actual,storage:root}});
mock.module('../src/services/agents/cli.ts',{exports:{model:'reference-isolation-fixture',ask:async()=>{throw Error('This cache routing test must not call a model');}}});
try{
 const {fileIdentity}=await import('../src/services/artifacts');
 const {assignedReferences,projectReferences,referenceLibrary,referenceNames}=await import('../src/services/creative');
 const videos=path.join(root,'references/videos'),cache=path.join(root,'references/analysis');
 await mkdir(videos,{recursive:true});await mkdir(cache,{recursive:true});
 for(const name of ['marketing.mp4','science.mp4']){
  const file=path.join(videos,name);await writeFile(file,'Owned reference routing fixture: '+name);
  const hash=await fileIdentity(file);
  await writeFile(path.join(cache,hash+'.json'),JSON.stringify({version:'visual-reference-v2',name,hash,medium:'fixture',material:'fixture',lighting:'fixture',composition:'fixture',environment:'fixture',suitableFor:[],limitations:[],techniques:[name],narrative:{opening:'fixture',closing:'fixture',beats:[],techniques:[],limitations:['Fixture captions only']}}));
  for(let i=0;i<4;i++)await writeFile(path.join(cache,hash+'-'+i+'.jpg'),'Cache existence fixture; not visual evidence');
 }
 const marketing={id:'marketing',name:'Same display name',instructions:'Marketing only',settings:{referenceVideos:['marketing.mp4']}};
 const science={id:'science',name:'Same display name',instructions:'Science only',settings:{referenceVideos:['science.mp4']}};
 assert.deepEqual(await referenceNames(),['marketing.mp4','science.mp4']);
 assert.deepEqual((await referenceLibrary({skill:marketing})).map(r=>r.name),['marketing.mp4']);
 assert.deepEqual((await referenceLibrary({skill:science})).map(r=>r.name),['science.mp4']);
 assert.deepEqual(await referenceLibrary({skill:null}),[]);
 assert.deepEqual(await referenceLibrary({skill:{...science,settings:{}}}),[]);
 assert.deepEqual(await referenceLibrary({skill:{...science,settings:{referenceVideos:[]}}}),[]);
 await assert.rejects(assignedReferences({...science,settings:{referenceVideos:['../marketing.mp4']}}));
 await assert.rejects(assignedReferences({...science,settings:{referenceVideos:['missing.mp4']}}));
 await assert.rejects(assignedReferences({...science,settings:{referenceVideos:['science.mp4','science.mp4']}}));
 const library=Array.from({length:11},(_,i)=>'worked-example-'+i+'.mp4');
 for(const name of library)await writeFile(path.join(videos,name),'Selection fixture');
 assert.deepEqual(await assignedReferences({...science,settings:{referenceVideos:library}}),library);
 const education={...science,settings:{algorithmTrace:true,referenceVideos:library,referenceGroups:{algorithm:library.slice(6),science:library.slice(0,6)}}};
 assert.deepEqual(await projectReferences({skill:education,sources:[]}),library.slice(0,6));
 const trace={analysis:{reader:'algorithm-trace-v1'}} as import('../../../shared/types').Source;
 assert.deepEqual(await projectReferences({skill:education,sources:[trace]}),library.slice(6));
 await assert.rejects(assignedReferences({...science,settings:{referenceVideos:library,referenceGroups:{algorithm:[library[0]],science:[library[0]]}}}));
 console.log('PASS selected profiles receive only their assigned cached references; same names stay separate, unselected/empty profiles receive none, invalid selections fail. Cache contents are fixtures; no media-quality or live-model claim.');
}finally{await actual.db.end();assert.equal(path.dirname(root),os.tmpdir());await rm(root,{recursive:true,force:true});}
