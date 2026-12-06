import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,mkdir,access,rm} from 'node:fs/promises';
import path from 'node:path';import os from 'node:os';
import {createAgentWorkspace,finishAgentWorkspace,cleanAgentWorkspaces} from '../src/services/agentWorkspaces';
const root=await mkdtemp(path.join(os.tmpdir(),'studio-agent-cleanup-'));
try{
 const live=await createAgentWorkspace(root),owner=JSON.parse(await readFile(path.join(live,'.studio-owner.json'),'utf8'));
 const old={...owner,pid:2147483647,started:Date.now()-7200000,finished:Date.now()-7200000};
 const orphan=path.join(root,'moc-agent-aaaaaa'),foreign=path.join(root,'moc-agent-bbbbbb'),unknown=path.join(root,'moc-agent-cccccc');
 for(const dir of [orphan,foreign,unknown])await mkdir(dir);
 await writeFile(path.join(orphan,'.studio-owner.json'),JSON.stringify(old));await writeFile(path.join(orphan,'task.txt'),'fixture');
 await writeFile(path.join(foreign,'.studio-owner.json'),JSON.stringify({...old,application:'another-project'}));
 assert.equal(await cleanAgentWorkspaces(root),1);await assert.rejects(access(orphan));for(const dir of [live,foreign,unknown])await access(dir);
 await finishAgentWorkspace(live,root);await assert.rejects(access(live));
 console.log('PASS normal agent completion removes its workspace; aged orphan of this app is collected; live, foreign and unmarked directories survive. Isolated OS temp root.');
}finally{assert.equal(path.dirname(root),os.tmpdir());await rm(root,{recursive:true,force:true});}
