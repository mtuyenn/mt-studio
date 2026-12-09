import assert from 'node:assert/strict';
import {mock} from 'node:test';
import * as actualDB from '../src/config/db';
import * as actualActivity from '../src/services/activity';
import {useExportStorage} from '../src/services/exportStorage';

mock.module('../src/services/backup.ts',{exports:{backupRunning:false,backupIfDue:async()=>{}}});
mock.module('../src/services/agentWorkspaces.ts',{exports:{cleanAgentWorkspaces:async()=>0}});
let jobs=false,draining=false,total=0,idle=0,orphans=0,probes=0;
let watchdogChecks=0;
let publicationChecks=0;
mock.module('../src/services/integrations.ts',{exports:{syncPublications:async()=>{publicationChecks++;}}});
mock.module('../src/config/db.ts',{exports:{...actualDB,rows:async(sql:string)=>{if(sql.startsWith('SELECT draft_id,state FROM jobs')){watchdogChecks++;return [];}return jobs?[{draft_id:'busy'}]:[];}}});
mock.module('../src/services/activity.ts',{exports:{...actualActivity,hasActiveWork:()=>draining}});
mock.module('node:os',{exports:{cpus:()=>{probes++;return [{times:{user:total-idle,nice:0,sys:0,idle,irq:0}}];}}});
mock.module('../src/services/retention.ts',{exports:{cleanOrphanExports:async()=>{orphans++;}}});
const {startMaintenance}=await import('../src/jobs/queue');
const flush=()=>new Promise<void>(resolve=>setImmediate(resolve));
mock.timers.enable({apis:['setInterval','setTimeout']});
const stop=await startMaintenance();
try{
 await flush();total+=1000;idle+=950;mock.timers.tick(1000);await flush();
 assert.equal(orphans,1,'startup sweep runs only after an idle CPU sample');
 mock.timers.tick(60000);await flush();assert.equal(orphans,1,'no minute-by-minute sweep');
 mock.timers.tick(30*60*1000-61000);await flush();total+=1000;idle+=100;mock.timers.tick(1000);await flush();
 assert.equal(orphans,1,'busy CPU skips the entire sweep');
 jobs=true;let previous=probes;mock.timers.tick(30*60*1000-1000);await flush();assert.equal(probes,previous,'queued/running jobs skip even CPU sampling');
 jobs=false;draining=true;mock.timers.tick(30*60*1000);await flush();assert.equal(probes,previous,'workers still draining are not idle');
 draining=false;let release!:()=>void;const hold=new Promise<void>(r=>release=r),rendering=useExportStorage(()=>hold);
 mock.timers.tick(30*60*1000);await flush();assert.equal(probes,previous,'active render storage skips the sweep');release();await rendering;
 mock.timers.tick(30*60*1000);await flush();jobs=true;total+=1000;idle+=950;mock.timers.tick(1000);await flush();assert.equal(orphans,1,'a job arriving during CPU sampling cancels the sweep');
 jobs=false;mock.timers.tick(30*60*1000-1000);await flush();total+=1000;idle+=950;mock.timers.tick(1000);await flush();assert.equal(orphans,2,'next idle half-hour sweep still runs');
 const checked=watchdogChecks;assert.ok(checked>0);
 const checkedPublications=publicationChecks;assert.ok(checkedPublications>0,'scheduled channels receive batched status reconciliation');
 stop();mock.timers.tick(30*60*1000);await flush();assert.equal(orphans,2,'server shutdown cancels maintenance');assert.equal(watchdogChecks,checked,'shutdown also cancels the worker watchdog');assert.equal(publicationChecks,checkedPublications,'shutdown cancels publication status polling');
 console.log('PASS actual maintenance scheduler with fake clock/CPU samples: 30-minute cadence, no minute scans, CPU/job/worker/render idle guards, resampling, and shutdown cancellation.');
}finally{stop();mock.timers.reset();mock.restoreAll();await actualDB.db.end();}
