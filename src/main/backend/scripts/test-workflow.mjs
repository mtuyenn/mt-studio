import dotenv from 'dotenv';
dotenv.config({override:true,quiet:true});
import {spawn} from 'node:child_process';
import path from 'node:path';
import {studioFetch} from './studio-fetch.mjs';
import {createAgentWorkspace,finishAgentWorkspace,cleanAgentWorkspaces} from '../src/services/agentWorkspaces.ts';
const api=(process.env.PUBLIC_API||'http://127.0.0.1:4000')+'/api/health';
const health=await fetch(api).catch(()=>null);
if(!health?.ok)throw Error('Khởi động API bằng npm start trước khi kiểm thử để phục vụ font và tài nguyên render.');
const draftsResponse=await studioFetch((process.env.PUBLIC_API||'http://127.0.0.1:4000')+'/api/drafts');
if(!draftsResponse.ok)throw Error('Không kiểm tra được lượt dựng đang chạy trước bộ test.');
const drafts=await draftsResponse.json();
if(drafts.some(d=>['running','queued'].includes(d.status)))throw Error('Đang có video được dựng/sửa. Chờ lượt đó kết thúc rồi chạy bộ test đầy đủ để giữ nguyên tài nguyên đang dùng. Các kiểm thử riêng với database cách ly vẫn chạy được.');
const checks=[
 'check-project-safety.ts','check-multichannel-publishing.ts','check-backup-transfer.ts','check-render-isolation.ts','check-render-coordinator.ts','check-render-cancellation.ts','check-production-board.ts','check-agent-workspaces.ts','check-profile-references.ts',
 'check-science-visuals.ts','check-algorithm-trace.ts','check-telegram.ts',
 'check-media-python.ts','check-bundle-cache.ts','check-recent-visuals.ts','check-delete-draft.ts','check-phone-quality.ts',
 'check-export-retention.ts','check-maintenance.ts','check-reading-evidence.ts','check-agent-json.ts','check-agent-timeout.ts','check-agent-input.ts','check-agent-cancellation.ts','check-agent-skills.ts','check-codex-scenes.ts','check-n8n-controller.ts','check-source-cache.ts','check-source-extraction.ts','check-customer-profile.ts','check-review-protocol.ts',
 'check-phrase-position.ts','check-narration-evidence.ts','check-reveal-contract.ts',
 'check-scene-correction.ts','check-scene-content.ts','check-background-production.ts','check-layer-edit.ts','check-layer-queue.ts','check-timeline-scope.ts','check-timeline-context.ts','check-source-review-cache.ts','check-edit-visual-reuse.ts','check-agent-context.ts','check-activity.ts','check-worker-write.ts','check-agent-telemetry.ts','check-worker-watchdog.ts','check-review-frames.ts','check-runtime-recovery.ts',
 'check-runtime-preflight.ts','check-preflight-cache.ts','check-motion-evidence.ts','check-craft-gate.ts',
 'check-parallel-repair.ts','check-repair-dependencies.ts','check-repair-scope.ts','check-delivery-timing.ts','check-workflow-api.ts','check-workflow-api.ts --n8n-lifecycle'
];
await cleanAgentWorkspaces();
const cache=await createAgentWorkspace();
try{for(const file of checks){
 const code=await new Promise((resolve,reject)=>{
  const [script,...args]=file.split(' ');
  const child=spawn(process.execPath,['--experimental-test-module-mocks','--import','tsx','scripts/'+script,...args],{stdio:'inherit',windowsHide:true,env:{...process.env,STUDIO_RENDER_CACHE_DIR:path.join(cache,'bundles'),STUDIO_PREFLIGHT_CACHE_DIR:path.join(cache,'preflight'),STUDIO_PICTURE_CACHE_DIR:path.join(cache,'pictures')}});
  child.once('error',reject);child.once('close',resolve);
 });
 if(code!==0){process.exitCode=1;throw Error(file+' failed with exit code '+code);}
}}finally{
 await finishAgentWorkspace(cache);
}
console.log('PASS '+checks.length+' workflow checks. Model responses are local fixtures; controller logic, HTTP, database and media are exercised. No live Gemini request was made.');
