import {detail,checkpoint,logEvent} from '../models/studio';
import {writeJob} from './activity';
import {fingerprint,sourceImages,fileIdentity,visualSource,codeIdentity} from './artifacts';
import {designPictures,photoRoles,backdropPictures} from './designPictures';
import {briefFor} from './agents';
import {agentSkill,videoSubject} from './agents/agentSkills';
import {motionDirection} from './agents/motionDirection';
import {ask,model} from './agents/cli';
import {sceneAgentConfig} from './agents/modelRouting';
import {paintScene,foregroundScene,foregroundIdentity} from './agents/StoryboardAgent';
import {compileScene,patchScene,scenePatchSchema} from './sceneCode';
import {checkSceneContent,contentKey} from './sceneContent';
import {correctSceneText} from './sceneCorrection';
import {voice} from './voice';
import {ingest} from './ingest';
import {FactExtractorAgent,requireSources} from './agents/FactExtractorAgent';
import type {Detail} from '../../../../shared/types';
import {transaction,Problem} from '../config/db';
import {prepareAlgorithmRun,traceInputKey,traceReader,traceText} from './algorithmTrace';

export const sceneWorkKey=(id:string)=>'scene'+id.replace(/[^a-z0-9]/gi,'').toLowerCase();
export async function readSourceTask(id:string,sourceId:number){
 const d=await detail(id),original=d.sources.find(s=>s.id===sourceId);
 if(!original)throw Error('Unknown assigned source');
 if(original.analysis?.reader===traceReader)return {sourceId};
 const source=original.kind==='pdf'||original.analysis?.vision&&!original.error?original:await ingest(original);
 const value=await FactExtractorAgent([source],message=>logEvent(id,'Nguồn',message),{topic:d.topic,request:briefFor(d).request});
 await checkpoint(id,'source'+sourceId,value);
 return {sourceId};
}
export async function commitSourcesTask(id:string){
 const d=await detail(id);requireSources(d.sources);
 const originalSources=d.sources.filter(s=>s.analysis?.reader!==traceReader);
 const values=originalSources.map(s=>d.state['source'+s.id]);
 if(values.some(v=>!v))throw Error('n8n has not completed every source task');
 const evidence={facts:values.flatMap(v=>v.facts),omitted:values.flatMap(v=>v.omitted)};
 if(d.skill?.settings.algorithmTrace===true){
  const inputKey=traceInputKey(d);
  const previous=d.sources.find(s=>s.analysis?.reader===traceReader);
  const prior=previous?.analysis?.inputHash===inputKey?previous:undefined;
  const run=prior?undefined:await prepareAlgorithmRun(d);
  let text=prior?.extracted;
  let source=prior?.id;
  if(run||previous&&!prior){
   const computed=run?traceText(run):undefined;
   const stored=await transaction(async c=>{
    const [jobs]=await c.query<import('mysql2').RowDataPacket[]>('SELECT state FROM jobs WHERE draft_id=? FOR UPDATE',[id]);
    if(jobs[0]?.state.run!==d.state.run||jobs[0]?.state.dispatchrun!==d.state.dispatchrun)throw new Problem(409,'Lượt dựng đã đổi');
    const [existing]=await c.query<import('mysql2').RowDataPacket[]>("SELECT id,extracted,analysis FROM sources WHERE draft_id=? AND analysis->>'$.reader'=?",[id,traceReader]);
    const entry=existing[0];
    if(entry?.analysis.inputHash===inputKey)return {source:Number(entry.id),text:String(entry.extracted)};
    if(!run){if(entry)await c.query('DELETE FROM sources WHERE id=? AND draft_id=?',[entry.id,id]);return;}
    const label='Chạy thuật toán · '+run.title,analysis=JSON.stringify({reader:traceReader,inputHash:inputKey});
    if(entry){await c.query('UPDATE sources SET label=?,extracted=?,analysis=? WHERE id=?',[label,computed,analysis,entry.id]);return {source:Number(entry.id),text:computed};}
    const [row]=await c.query<import('mysql2').ResultSetHeader>("INSERT INTO sources(draft_id,kind,label,extracted,analysis) VALUES (?,'text',?,?,?)",[id,label,computed,analysis]);
    return {source:row.insertId,text:computed};
   });
   source=stored?.source;text=stored?.text;
  }
  if(source&&text)evidence.facts.push(...text.split('\nJavaScript (executed in QuickJS):')[0].split('\n').map(quote=>({source,quote,category:'executed-example'})));
 }
 await checkpoint(id,'evidence',evidence);return {committed:true};
}
async function scenePacket(d:Detail,sceneId:string){
 if(!d.plan)throw Error('Missing approved plan');
 const i=d.plan.scenes.findIndex(s=>s.sceneId===sceneId),original=d.plan.scenes[i];
 if(!original)throw Error('Unknown assigned scene');
 const segment=d.format==='video'&&original.line.trim()?await voice(original.line,d.brand):null;
 const images=await sourceImages(d.sources.filter(s=>s.id===original.source).map(s=>visualSource(s,original.sourcePage)));
 const {images:allImages,evidence,visualIdentity,...shared}=briefFor(d);
 const board=!visualIdentity?d.state.designcontext?.board:undefined,prior=!visualIdentity?d.state.priorpictures:undefined;
 const stylePhotos=await designPictures(board,prior);
 const backgrounds=original.backdrop?.svg||original.backdrop?.media?await backdropPictures(d,[original]):[];
 const roles=photoRoles(images.length,0,board,prior?.length||0,0,backgrounds.length);
 images.push(...stylePhotos,...backgrounds.map(p=>p.file));
 const productionNotes=d.state.productionnotes?.[sceneId]||[];
 const brief={...shared,angle:d.plan.angle,visualIdentity:foregroundIdentity(visualIdentity),photoRoles:roles,images:allImages.filter(s=>s.id===original.source),...(productionNotes.length?{productionNotes}:{})};
 const scene=foregroundScene(original,segment),otherScenes=[d.plan.scenes[i-1],d.plan.scenes[i+1]].filter(Boolean).map(s=>({sceneId:s.sceneId,brief:s.visualBrief}));
 const input=fingerprint({artist:[await agentSkill('scene',videoSubject(d)),await motionDirection(),model,sceneAgentConfig(),await codeIdentity(['src/services/agents/StoryboardAgent.ts','src/services/agents/codexCli.ts','src/services/agents/modelRouting.ts','src/services/sceneCode.ts','src/services/sceneTasks.ts'])],brief,scene,index:i,otherScenes,images:await Promise.all(images.map(fileIdentity))});
 return {input,brief,scene,original,otherScenes,images,index:i};
}
export async function sceneTask(id:string,sceneId:string,operation:'generate'|'repair-code'|'audit'|'repair-text'){
 const d=await detail(id),packet=await scenePacket(d,sceneId),key=sceneWorkKey(sceneId);
 let work=d.state[key]?.input===packet.input?d.state[key]:undefined;
 if(operation==='generate'){
  if(!work){const painted=await paintScene(packet.brief,packet.scene,packet.index,packet.otherScenes,packet.images);work={tsx:painted.tsx,input:packet.input,corrections:0};}
 }else if(!work)throw Error('n8n must generate the assigned scene before checking it');
 if(operation==='repair-code'){
  if(!work.compileError)throw Error('No compilation finding to repair');
  const patch=await ask(scenePatchSchema,'Fix only the supplied compilation failure. Preserve wording, art and timing.',{tsx:work.tsx,error:work.compileError},undefined,undefined,{effort:'medium',role:'scene'});
  work.tsx=patchScene(work.tsx,patch.replacements);delete work.audit;
 }
 if(operation==='repair-text'){
  if(!work.audit||work.audit.pass)throw Error('No scene-content finding to repair');
  work.tsx=await correctSceneText({...packet.original,tsx:work.tsx},work.audit.issues);
  work.corrections=Number(work.corrections||0)+1;delete work.audit;
 }
 try{await compileScene(work.tsx);delete work.compileError;}catch(error){work.compileError=(error as Error).message;}
 if(operation==='audit'&&!work.compileError){
  const scene={...packet.original,tsx:work.tsx};
  if(work.audit?.key!==contentKey(scene))work.audit=await checkSceneContent(scene);
 }
 if((await scenePacket(await detail(id),sceneId)).input!==packet.input)throw Error('Scene inputs changed during task');
 await checkpoint(id,key,work);
 return {sceneId,compiled:!work.compileError,error:work.compileError,pass:work.audit?.pass===true,issues:work.audit?.issues||[],corrections:work.corrections||0};
}
export async function commitArtTask(id:string){
 const d=await detail(id);if(!d.plan)throw Error('Missing plan');
 for(const scene of d.plan.scenes){
  const packet=await scenePacket(d,scene.sceneId!),work=d.state[sceneWorkKey(scene.sceneId!)];
  if(work?.input!==packet.input||work.compileError||work.audit?.key!==contentKey({...scene,tsx:work.tsx})||!work.audit.pass)throw Error('Scene has not passed its assigned checks: '+scene.sceneId);
  scene.tsx=work.tsx;
 }
 await writeJob(id,'plan=?',[JSON.stringify(d.plan)]);await checkpoint(id,'art',true);return {committed:true};
}
