import {fingerprint,codeIdentity,fileIdentity,mediaFile,mediaIdentity} from './artifacts';
import {motionDirection} from './agents/motionDirection';
import {agentSkill} from './agents/agentSkills';
import {model} from './agents/cli';
import {rendererKey} from './render';
import {storage,Problem} from '../config/db';
import path from 'node:path';
import type {Detail,Source} from '../../../../shared/types';

async function sourcesWithBytes(sources:Source[]){
 return Promise.all(sources.map(async source=>({...source,bytes:source.media?await fileIdentity(await mediaFile(source.media)):null})));
}

const voiceCode=['src/services/voice.ts','src/services/narrationTiming.ts','scripts/local-voice.py','../../shared/narration.ts'];
const assemblerCode=['src/services/post.ts','src/services/video.ts','src/services/videoLength.ts','src/services/scene.ts','src/services/sceneCode.ts','src/services/channelOutro.ts','src/services/audio.ts','src/services/validate.ts'];
const reviewCode=['src/services/agents/QACriticAgent.ts','src/services/fidelity.ts','src/services/outroReview.ts'];
const directorCode=['src/services/designPictures.ts','scripts/reference-board.py','src/services/creative.ts','src/services/agents/StoryboardAgent.ts','src/services/agents/CopywriterAgent.ts'];
const cli='src/services/agents/cli.ts';
const agentJson='src/services/agents/agentJson.ts';

export async function runtimeRecoveryKey(d:Detail){
 return fingerprint({timeline:d.state.timeline,plan:d.plan,caption:d.state.caption,
  sources:await sourcesWithBytes(d.sources),brand:d.brand,channelProfile:d.channelProfile,
  topic:d.topic,skill:d.skill,request:d.state.request,head:d.output?.id,run:d.state.run});
}
export async function hasRuntimeRecovery(d:Detail){
 return !!d.state.renderfailure?.binding&&d.state.renderfailure.binding===await runtimeRecoveryKey(d);
}

export async function stageInstructionKey(stage:string){
 const roles:Record<string,('source'|'direction'|'scene'|'review')[]>={
  evidence:['source'],creative:['direction'],qa:['review','direction'],art:['scene'],
  edit:['direction','scene','review'],visual:['review','direction','scene'],media:[],render:[]
 };
 return fingerprint(await Promise.all((roles[stage]||[]).map(agentSkill)));
}

export async function stepKey(d:Detail,stage:string){
 const {state,plan}=d;
 const authorBrief={designNote:d.state.designNote,topic:d.topic,channelProfile:d.channelProfile,channel:d.channel,format:d.format,skill:d.skill?.instructions,settings:d.skill?.settings,evidence:state.evidence,
  images:d.sources.filter(s=>!s.error&&s.media&&s.kind!=='text').map(s=>({id:s.id,pages:s.analysis?.pages?.map(({text,...p})=>p),boxes:s.analysis?.boxes||[]})),request:d.sources.filter(s=>s.kind==='text').map(s=>s.extracted)};
 const narration={voice:d.brand.voice,dictionary:d.brand.dictionary,provider:process.env.VOICE_PROVIDER||'auto'};
 const key=(inputs:unknown)=>fingerprint({stage,inputs});
 switch(stage){
  case 'evidence':
   return key([await sourcesWithBytes(d.sources),await agentSkill('source'),model,await codeIdentity([cli,agentJson,'src/services/ingest.ts','src/services/agents/FactExtractorAgent.ts','src/services/agents/manualSource.ts','scripts/render-pdf.py','scripts/ocr.ps1'])]);
  case 'creative':
   return key([authorBrief,state.designcontext,state.priorpictures,model,await agentSkill('direction'),await codeIdentity([cli,agentJson,...directorCode])]);
  case 'qa':
   return key([authorBrief,await sourcesWithBytes(d.sources),state.copy,state.story,model,await agentSkill('review'),await codeIdentity([cli,agentJson,...reviewCode])]);
  case 'art':
   return key([authorBrief,state.designcontext?.board,state.priorpictures,plan?.visualIdentity,plan?.artDirection,plan?.scenes.map(({tsx,...scene})=>scene),await sourcesWithBytes(d.sources.filter(s=>plan?.scenes.some(scene=>scene.source===s.id))),
    narration,model,await agentSkill('scene'),await motionDirection(),await codeIdentity([cli,agentJson,'src/services/agents/StoryboardAgent.ts','src/services/sceneCode.ts','src/services/sceneContent.ts',...voiceCode])]);
  case 'media':{
   const images=d.sources.filter(s=>!s.error&&s.kind!=='text'&&s.media);
   const relevant=d.format==='post'?images:images.filter(s=>plan?.scenes.some(scene=>scene.source===s.id));
   return key([d.format,d.channel,d.template,d.brand.color,d.format==='post'?[d.brand.name,d.brand.logo,plan]:[narration,d.channelProfile?.outro,plan?.musicMood,plan?.scenes],
    await sourcesWithBytes(relevant),await codeIdentity([...assemblerCode,...(d.format==='video'?voiceCode:[])]),
    d.format==='video'?await fileIdentity(path.join(storage,'music/catalog.json')):null]);
  }
  case 'edit':
   return key([d.output?.id,state.request,authorBrief,d.brand,plan?.facts,await sourcesWithBytes(d.sources),model,await agentSkill('direction'),await agentSkill('scene'),await agentSkill('review'),await motionDirection(),await codeIdentity([cli,agentJson,'src/services/chatEdit.ts','src/services/reviewEvidence.ts',...assemblerCode,...reviewCode,...voiceCode])]);
  case 'visual':
   return key([state.priorpictures,state.designNote,state.designcontext?.recentVisuals,state.timeline,await mediaIdentity(state.timeline),state.caption??plan?.caption,plan?.facts,await sourcesWithBytes(d.sources),state.request,model,await agentSkill('review'),await rendererKey(),await codeIdentity([cli,agentJson,'src/services/roughCut.ts','src/services/frameSampling.ts','src/services/frameSelection.ts','src/services/motionEvidence.ts','scripts/motion-strips.py','src/services/reviewEvidence.ts','src/services/preparedRepair.ts',...reviewCode])]);
  case 'render':
   return key([state.timeline,await mediaIdentity(state.timeline),state.caption??plan?.caption,state.cutreview?.receiptHash,await rendererKey()]);
  default: throw Error('Unknown stage: '+stage);
 }
}

export async function requireDependencies(d:Detail,stage:string){
 if(d.state.request)return; // Edits are checked against their exact output revision.
 // A retained MP4 is independently re-read against original sources in recovery;
 // it must not be replaced by replaying an obsolete authoring prefix.
 if(['visual','render'].includes(stage)&&await hasRuntimeRecovery(d))return;
 if(['visual','render'].includes(stage)&&d.state.currentcut?.file&&d.state.repairs?.rounds?.some((r:any)=>r.kind==='rough'))return;
 const dependencies:Record<string,string[]>={creative:['evidence'],qa:['evidence','creative'],art:['evidence','creative','qa'],media:['evidence','creative','qa','art'],visual:['evidence','creative','qa','art','media'],render:['evidence','creative','qa','art','media']};
 for(const dependency of dependencies[stage]||[]){
  if(!d.state[dependency]||d.state.stepkeys?.[dependency]!==await stepKey(d,dependency))
   throw new Problem(409,'Đầu vào hoặc hướng dẫn của bước '+dependency+' đã đổi. Dừng trước '+stage+'; thử lại để kiểm tra lại đúng bước và giữ các checkpoint còn hợp lệ.');
 }
}
