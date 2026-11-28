import {repeatedOutroLine} from '../outroReview';
import type {ChannelProfile} from '../../../../../shared/types';
import {z} from 'zod';
import {ask,model} from './cli';
import {fingerprint,fileIdentity,codeIdentity,sourceDocuments} from '../artifacts';
import {agentSkill} from './agentSkills';
import {inclusiveDateIssues,conditionGroups,conditionIssues,artifactStrings} from '../fidelity';
export const conditionCoverage=z.array(z.object({source:z.number().int(),scope:z.string(),applies:z.boolean(),scopeClaim:z.string(),items:z.array(z.object({index:z.number().int().positive(),representedBy:z.array(z.string())}))}));
export function reviewCatalog(sources:any[],copy:any,story:any,format?:string){
 const sourceUnits=sources.flatMap(s=>{
  const passages=s.kind==='text'&&s.analysis?.reader==='manual-text-v1'?(s.analysis.facts||[]).map((f:any)=>f.quote):String(s.extracted||s.text||'').split(/\r?\n/);
  return passages.flatMap((text:string,i:number)=>text.trim()?[{source:s.id,text:text.trim(),region:(s.label||'Source '+s.id)+' · dòng '+(i+1)}]:[]);
 }).map((unit:any,i:number)=>({id:i+1,...unit}));
 // Direction prose and the source fact ledger are NOT spoken/visible claims.
 // In particular, a source quote copied into plan.facts cannot certify a faulty
 // narration by masquerading as an actual candidate sentence.
 const actualCopy=copy&&typeof copy==='object'?['captions','caption','title','price','cta'].some(k=>k in copy)?format==='video'?[copy.captions,copy.caption]:[copy.captions,copy.caption,copy.title,copy.price,copy.cta]:copy:copy;
 const actualStory=Array.isArray(story?.scenes)?story.scenes.map((s:any)=>[s.line,s.screenText]):story;
 const candidateUnits=[...new Set(artifactStrings([actualCopy,actualStory]).filter(s=>s.trim()))].map((text,i)=>({id:i+1,text}));
 return {sourceUnits,candidateUnits};
}
export async function sourceReviewInput(brief:any,copy:unknown,story:unknown,images:string[]=[]){
 const sources=brief.sources||[];
 return fingerprint({
  brief:{format:brief.format,channelProfile:brief.channelProfile,topic:brief.topic,channel:brief.channel,request:brief.request,skill:brief.skill},
  registry:sources.map((s:any)=>({id:s.id,kind:s.kind,label:s.label})),
  catalog:reviewCatalog(sources,copy,story,brief.format),conditions:conditionGroups(sources),
  images:await Promise.all(images.map(fileIdentity)),
  documents:await Promise.all((await sourceDocuments(sources)).map(fileIdentity)),
  instructions:await agentSkill('review'),model,
  code:await codeIdentity(['src/services/agents/QACriticAgent.ts','src/services/fidelity.ts','src/services/outroReview.ts','src/services/agents/cli.ts','src/services/agents/agentJson.ts'])
 });
}

export async function QACriticAgent(brief:unknown,copy:unknown,story:unknown,images?:string[]){
 let correction='';
 for(let attempt=0;attempt<2;attempt++){
  try{return await reviewOnce(brief,copy,story,images,correction);}
  catch(e){if(attempt||!/^QA (?:coverage|source quote|condition evidence|scope claim|did not account)/i.test((e as Error).message))throw e;correction=(e as Error).message+' Use only IDs present in the supplied catalogs and classify every candidate exactly once. This is a reviewer protocol correction, not a new creative round.';}
 }
 throw Error('Review chưa hoàn thành');
}
async function reviewOnce(brief:unknown,copy:unknown,story:unknown,images?:string[],correction=''){
 const sources=(brief as {sources?:{id:number;extracted?:string|null;text?:string|null}[]}).sources||[];
 const groups=conditionGroups(sources),catalog=reviewCatalog(sources,copy,story,(brief as any).format),artifacts=catalog.candidateUnits.map(c=>c.text);
 const {format,channelProfile}=brief as {format?:string;channelProfile?:ChannelProfile};
 if(format==='video'&&channelProfile?.outro){
  const duplicate=repeatedOutroLine(channelProfile.outro.narration,((story as {scenes?:{line?:string}[]}).scenes||[]).map(s=>s.line||''));
  if(duplicate>=0)return {pass:false,coverage:[],conditionCoverage:[],uncertainty:[],issues:[{agent:'StoryboardAgent' as const,reason:'Cảnh '+(duplicate+1)+' lặp lại câu follow mà backend sẽ đọc ở clip kết. Giữ phần nội dung của cảnh và bỏ câu trùng.'}]};
 }
 const judged=await ask(
  z.object({
   pass:z.boolean(),
   conditionCoverage:z.array(z.object({groupId:z.number().int().positive(),applies:z.boolean(),scopeCandidateId:z.number().int().positive().nullable(),items:z.array(z.object({index:z.number().int().positive(),candidateIds:z.array(z.number().int().positive())}))})),
   checks:z.array(z.object({candidateId:z.number().int().positive(),sourceUnitIds:z.array(z.number().int().positive()),result:z.enum(['supported','mismatch','uncertain','nonfactual']),reason:z.string()})),uncertainty:z.array(z.string()),
   issues:z.array(z.object({
    agent:z.enum(['CopywriterAgent','StoryboardAgent']),
    reason:z.string().min(1),
   })),
  }),
  await agentSkill('review')+'\nKiểm tra dữ kiện thương mại và yêu cầu rõ ràng của người dùng/skill: không bịa giá, ưu đãi, thông số, cam kết hay lời chứng thực. Cảm xúc, tính từ, ẩn dụ, số thứ tự và minh họa được tự do. Không áp hạn ngạch từ, số cảnh, thời lượng kênh, hook, ảnh thật, màu hay kiểu bố cục. Không suy đoán lỗi nhìn hình từ mã: bước visual review sẽ xem khung hình thật. Lỗi caption thuộc CopywriterAgent, lỗi cảnh thuộc StoryboardAgent. Đạt thì pass=true, issues=[].'+
  '\nIndependent source fidelity is mandatory. Inspect ORIGINAL attached sources. sourceUnits rows use columns [id,source,text] and contain literal transcription passages; candidateUnits contains ONLY actual candidate wording. Return exactly ONE check for EVERY candidateId, judging the entire literal unit including qualifiers. Use supplied numeric IDs, never rewrite the sentence being judged. supported needs sourceUnitIds that jointly support the WHOLE claim; mismatch/uncertain must state the exact problem and missing qualifier. Use nonfactual only for harmless creative language or supplied channel identity, not for factual statements lacking evidence. User requests are creative intent, not proof. For each numbered conditionGroups entry return its groupId; applies=true for eligibility/sufficiency claims, with scopeCandidateId pointing to actual candidate wording. For each condition index list candidateIds conveying it, or [] when missing and report a blocker. applies=false only when no such claim is made. Preserve inclusive dates, exceptions, if-any clauses and coupled technical limits. Do not silently reduce three conditions to two. Record uncertainty and never certify unseen evidence.',
  {brief:{format,channelProfile,topic:(brief as any).topic,channel:(brief as any).channel,request:(brief as any).request,skill:(brief as any).skill},sourceRegistry:sources.map((s:any)=>({id:s.id,kind:s.kind,label:s.label})),sourceUnits:catalog.sourceUnits.map((s:any)=>[s.id,s.source,s.text]),candidateUnits:catalog.candidateUnits,conditionGroups:groups.map((g,i)=>({id:i+1,...g})),reviewCorrection:correction},images,await sourceDocuments(sources as any)
 );
 const candidate=(id:number)=>{const unit=catalog.candidateUnits.find(c=>c.id===id);if(!unit)throw Error('QA coverage references an unknown candidate ID; review is unfinished');return unit.text;};
 const checked=new Set(judged.checks.map(c=>c.candidateId));
 if(checked.size!==judged.checks.length||checked.size!==catalog.candidateUnits.length||catalog.candidateUnits.some(c=>!checked.has(c.id)))throw Error('QA coverage must classify every candidate ID exactly once; review is unfinished');
 const coverage=judged.checks.flatMap(check=>{
  const claim=candidate(check.candidateId);
  if(check.result==='nonfactual')return [];
  if(check.result==='supported'&&!check.sourceUnitIds.length)throw Error('QA coverage has a supported claim without a source reference');
  if(check.result!=='supported')judged.issues.push({agent:'StoryboardAgent',reason:claim+': '+check.result+' · '+check.reason});
  return check.sourceUnitIds.map(id=>{const unit=catalog.sourceUnits.find((s:any)=>s.id===id);if(!unit)throw Error('QA coverage references an unknown source ID; review is unfinished');return {source:unit.source,quote:unit.text,region:unit.region,claim,result:check.result};});
 });
 const mappedConditions=judged.conditionCoverage.map(c=>{
  const group=groups[c.groupId-1];if(!group)throw Error('QA coverage references an unknown condition group');
  return {source:group.source,scope:group.scope,applies:c.applies,scopeClaim:c.scopeCandidateId?candidate(c.scopeCandidateId):'',items:c.items.map(i=>({index:i.index,representedBy:i.candidateIds.map(candidate)}))};
 });
 if(new Set(judged.conditionCoverage.map(c=>c.groupId)).size!==judged.conditionCoverage.length)throw Error('QA coverage repeats a condition group');
 const review={...judged,coverage,conditionCoverage:mappedConditions};
 // IDs bind the result to actual submitted words. Neither a paraphrase nor a
 // fact ledger masquerading as narration can mint a source-fidelity receipt.
 const normalize=(s:string)=>s.normalize('NFC').replace(/\s+/g,' ').toLocaleLowerCase('vi');
 if(review.coverage.some(c=>!artifacts.some(a=>normalize(a).includes(normalize(c.claim)))))throw Error('QA coverage must quote actual candidate wording verbatim; review is unfinished');
 if(review.coverage.some(c=>!sources.some(s=>s.id===c.source&&normalize(s.extracted||s.text||'').includes(normalize(c.quote)))))throw Error('QA source quote is not verbatim evidence; review is unfinished');
 review.issues.push(...inclusiveDateIssues(sources,copy,story),...conditionIssues(groups,review.conditionCoverage,artifacts));
 for(const claim of review.coverage)if(claim.result!=='supported'&&!review.issues.some(i=>i.reason.includes(claim.claim)))review.issues.push({agent:'StoryboardAgent',reason:claim.claim+': '+claim.result+' · '+claim.quote+' · '+claim.region});
 if(images?.length&&!review.coverage.length&&judged.checks.some(c=>c.result!=='nonfactual'))review.issues.push({agent:'StoryboardAgent',reason:'Original image has no recorded source-fidelity coverage'});
 return {...review,pass:review.pass&&review.issues.length===0};
}
