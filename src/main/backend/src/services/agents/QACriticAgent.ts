import {briefSubject,subjectInstructions} from './agentSkills';
import {sourcePassages,relevantPassages,passageImages} from '../repairSources';
import type {Source} from '../../../../../shared/types';
import {repeatedOutroLine} from '../outroReview';
import type {ChannelProfile} from '../../../../../shared/types';
import {z} from 'zod';
import {ask,model} from './cli';
import {fingerprint,fileIdentity,codeIdentity,sourceDocuments} from '../artifacts';
import {inclusiveDateIssues,conditionGroups,conditionIssues,artifactStrings,locateClaim} from '../fidelity';
export const conditionCoverage=z.array(z.object({source:z.number().int(),scope:z.string(),applies:z.boolean(),scopeClaim:z.string(),items:z.array(z.object({index:z.number().int().positive(),representedBy:z.array(z.string())}))}));
export function reviewCatalog(sources:any[],copy:any,story:any,format?:string,channel?:string){
 const sourceUnits=sourcePassages(sources.map(s=>({...s,extracted:s.extracted||s.text||''})));
 // Direction prose and the source fact ledger are NOT spoken/visible claims.
 // In particular, a source quote copied into plan.facts cannot certify a faulty
 // narration by masquerading as an actual candidate sentence.
 const captions=copy?.captions&&typeof copy.captions==='object'
  ? (channel?[copy.captions[channel]].filter((text:any)=>typeof text==='string'):Object.keys(copy.captions).sort().map(key=>copy.captions[key])):copy?.captions;
 const actualCopy=copy&&typeof copy==='object'&&['captions','caption','title','price','cta'].some(k=>k in copy)
  ? (format==='video'?[captions,copy.caption]:[captions,copy.caption,copy.title,copy.price,copy.cta]) : copy;
 const actualStory=Array.isArray(story?.scenes)?story.scenes.map((s:any)=>[s.line,s.screenText]):story;
 const candidateUnits=[...new Set(artifactStrings([actualCopy,actualStory]).filter(s=>s.trim()))].map((text,i)=>({id:i+1,text}));
 return {sourceUnits,candidateUnits};
}
export async function sourceReviewContentKey(brief:any,copy:unknown,story:unknown,images:string[]=[]){
 const sources=brief.sources||[];
 return fingerprint({
  subjectPolicy:await subjectInstructions('facts',briefSubject(brief)),brief:{format:brief.format,channelProfile:brief.channelProfile,topic:brief.topic,channel:brief.channel,request:brief.request,skill:brief.skill},
  registry:sources.map((s:any)=>({id:s.id,kind:s.kind,label:s.label})),
  catalog:reviewCatalog(sources,copy,story,brief.format,brief.channel),conditions:conditionGroups(sources),
  images:await Promise.all(images.map(fileIdentity)),
  documents:await Promise.all((await sourceDocuments(sources)).map(fileIdentity)),
 });
}
export async function sourceReviewPolicyKey(){return fingerprint({version:'source-fidelity-v3',model,code:await codeIdentity(['src/services/agents/QACriticAgent.ts','src/services/fidelity.ts','src/services/repairSources.ts','src/services/outroReview.ts','src/services/agents/cli.ts','src/services/agents/contextFiles.ts','src/services/agents/agentJson.ts'])});}
export async function sourceReviewInput(brief:any,copy:unknown,story:unknown,images:string[]=[]){return fingerprint({content:await sourceReviewContentKey(brief,copy,story,images),policy:await sourceReviewPolicyKey()});}

export interface PriorSourceReview {
 copy:unknown;story:unknown;
 review:{conditionCoverage?:z.infer<typeof conditionCoverage>;checks?:{candidateId:number;sourceUnitIds:number[];result:'supported'|'nonfactual'|'mismatch'|'uncertain';reason:string}[];coverage?:{claim:string;quote:string;source:number}[]};
 claims:string[];findings:string[];
}
export async function QACriticAgent(brief:unknown,copy:unknown,story:unknown,images?:string[],prior?:PriorSourceReview){
 let correction='';
 for(let attempt=0;attempt<2;attempt++){
  try{return await reviewOnce(brief,copy,story,images,correction,prior);}
  catch(e){if(attempt||!/^QA (?:coverage|source quote|condition evidence|scope claim|did not account)/i.test((e as Error).message))throw e;correction=(e as Error).message+' Use only IDs present in the supplied catalogs and classify every candidate exactly once. This is a reviewer protocol correction, not a new creative round.';}
 }
 throw Error('Review chưa hoàn thành');
}
async function reviewOnce(brief:unknown,copy:unknown,story:unknown,images?:string[],correction='',prior?:PriorSourceReview){
 const sources=(brief as {sources?:{id:number;extracted?:string|null;text?:string|null}[]}).sources||[];
 const groups=conditionGroups(sources),catalog=reviewCatalog(sources,copy,story,(brief as any).format,(brief as any).channel),artifacts=catalog.candidateUnits.map(c=>c.text);
 const {format,channelProfile}=brief as {format?:string;channelProfile?:ChannelProfile};
 if(format==='video'&&channelProfile?.outro){
  const duplicate=repeatedOutroLine(channelProfile.outro.narration,((story as {scenes?:{line?:string}[]}).scenes||[]).map(s=>s.line||''));
  if(duplicate>=0)return {pass:false,coverage:[],conditionCoverage:[],uncertainty:[],issues:[{agent:'StoryboardAgent' as const,scene:duplicate+1,reason:'Cảnh '+(duplicate+1)+' lặp lại câu follow mà backend sẽ đọc ở clip kết. Giữ phần nội dung của cảnh và bỏ câu trùng.'}]};
 }
 const previous=prior?reviewCatalog(sources,prior.copy,prior.story,format,(brief as any).channel).candidateUnits:[];
 const groupWords=new Set(prior?.review.conditionCoverage?.flatMap(record=>[record.scopeClaim,...record.items.flatMap(item=>item.representedBy)]));
 const held=catalog.candidateUnits.flatMap(unit=>{
  if(!prior||(groups.length&&!prior.review.conditionCoverage)||groupWords.has(unit.text)||prior.claims.includes(unit.text))return [];
  const id=previous.find(old=>old.text===unit.text)?.id;
  const check=prior.review.checks?.find(c=>c.candidateId===id);
  return check&&['supported','nonfactual'].includes(check.result)?[{...check,candidateId:unit.id}]:[];
 });
 const pending=catalog.candidateUnits.filter(unit=>!held.some(check=>check.candidateId===unit.id));
 const terms=pending.map(unit=>unit.text);
 const sceneContexts=((story as any)?.scenes||[]).flatMap((s:any,index:number)=>pending.some(unit=>unit.text===s.line||s.screenText?.includes(unit.text))?
  [{scene:index+1,sceneId:s.sceneId,narration:s.line,visibleText:s.screenText}]:[]);
 const contextWords=artifactStrings(sceneContexts.map((s:any)=>[s.narration,s.visibleText]));
 const pins=prior?.review.coverage?.filter(c=>terms.includes(c.claim)||contextWords.includes(c.claim)||prior.claims.includes(c.claim));
 const excerpts=prior?relevantPassages(catalog.sourceUnits,[...terms,...contextWords,...prior.findings],pins):catalog.sourceUnits;
 const selected=new Set(excerpts.map(row=>row.id));
 // Keep every numbered condition and its scope intact, including omitted exceptions.
 if(prior)for(const row of catalog.sourceUnits)if(groups.some(g=>g.source===row.source&&
  [g.scope,g.heading,...g.conditions].some(line=>row.text.includes(line.trim())||line.includes(row.text))))selected.add(row.id);
 const supplied=catalog.sourceUnits.filter(row=>selected.has(row.id));
 const photos=prior?await passageImages(sources as Source[],supplied):images;
 const judged=prior&&!pending.length&&!groups.length?{pass:true,conditionCoverage:[],checks:[],uncertainty:[],issues:[]}:await ask(
  z.object({
   pass:z.boolean(),
   conditionCoverage:z.array(z.object({groupId:z.number().int().positive(),applies:z.boolean(),scopeCandidateId:z.number().int().positive().nullable(),items:z.array(z.object({index:z.number().int().positive(),candidateIds:z.array(z.number().int().positive())}))})),
   checks:z.array(z.object({candidateId:z.number().int().positive(),sourceUnitIds:z.array(z.number().int().positive()),result:z.enum(['supported','mismatch','uncertain','nonfactual']),reason:z.string()})),uncertainty:z.array(z.string()),
   issues:z.array(z.object({
    agent:z.enum(['CopywriterAgent','StoryboardAgent']),
    scene:z.number().int().positive().optional(),
    reason:z.string().min(1),
   })),
  }),
  await subjectInstructions('facts',briefSubject(brief))+'\nKiểm tra mọi dữ kiện và yêu cầu rõ ràng của hồ sơ/người dùng: không bịa cơ chế khoa học, kết quả tính toán, trạng thái thuật toán, độ phức tạp, thông số hay cam kết thương mại. Cảm xúc, tính từ, ẩn dụ, số thứ tự và minh họa được tự do. Không áp hạn ngạch từ, số cảnh, thời lượng kênh, hook, ảnh thật, màu hay kiểu bố cục. Không suy đoán lỗi nhìn hình từ mã: bước visual review sẽ xem khung hình thật. Lỗi caption thuộc CopywriterAgent, lỗi cảnh thuộc StoryboardAgent. Đạt thì pass=true, issues=[].'+
  '\nIndependent source fidelity is mandatory. Inspect ORIGINAL attached sources. sourceUnits rows are [id,source,text]; IDs are opaque identifiers, not consecutive line numbers. Scoped excerpts intentionally omit unrelated passages and sourceRegistry lists only supplied evidence. Missing IDs do not establish missing evidence. candidateUnits contains actual wording to judge; sceneContexts supplies local wording context, not additional claims to classify. Return exactly ONE check per candidateId without rewriting it. Judge semantic support, not identical phrasing: supported needs sourceUnitIds jointly supporting the WHOLE claim, including material qualifiers. A supported subset/example need not list every sibling category, definition or legal citation in the source. Equivalent shorter phrasing is allowed. Never broaden eligibility, omit a material restriction, invent a figure or erase an exception. Use the same scene\'s visible wording to interpret headings; narration alone cannot excuse a misleading visible assertion. A supplied article supports what it actually says; do not demand every linked statute merely because it is mentioned. Flag missing external evidence only for an actual claim that the supplied material cannot support. Record general evidence limitations in uncertainty; blockers must identify affected candidate wording through mismatch/uncertain checks or specific missing conditions. Avoid repeating check explanations and full candidate paragraphs in issues. Verify statutory attribution: an amendment to one appendix/clause does not update unrelated provisions. Use nonfactual only for harmless creative language or supplied channel identity. User requests are creative intent, not proof. For each numbered conditionGroups entry return its groupId; applies=true for eligibility/sufficiency claims with scopeCandidateId pointing to actual wording. For each condition index list supporting candidateIds, or [] and report the missing condition. Each listed candidate must be supported by the source line for that specific condition. Preserve numbered references when they limit the claim, inclusive dates, if-any qualifiers, exceptions and coupled technical limits. applies=false requires null scopeCandidateId and empty items, and is allowed only when no such eligibility claim is made. Dates, percentages and statutory references require factual review. Do not silently reduce three required conditions to two. Never certify unseen evidence.',
  {brief:{format,channelProfile,topic:(brief as any).topic,channel:(brief as any).channel,request:prior?undefined:(brief as any).request,skill:(brief as any).skill},reviewMode:prior?'scoped-claims':'initial-source-review',sourceRegistry:sources.filter((s:any)=>supplied.some(unit=>unit.source===s.id)).map((s:any)=>({id:s.id,kind:s.kind,label:s.label})),sourceUnits:supplied.map(s=>[s.id,s.source,s.text]),candidateUnits:pending,sceneContexts,reportedDefects:prior?.findings,conditionGroups:groups.map((g,i)=>({id:i+1,...g})),reviewCorrection:correction},photos,prior?[]:await sourceDocuments(sources as any),{effort:prior?'high':'xhigh'}
 );
 if(prior&&judged.checks.some(c=>!pending.some(unit=>unit.id===c.candidateId)||c.sourceUnitIds.some(id=>!selected.has(id))))
  throw Error('QA coverage references a candidate or source outside the supplied excerpts');
 judged.checks.push(...held);
 const candidate=(id:number)=>{const unit=catalog.candidateUnits.find(c=>c.id===id);if(!unit)throw Error('QA coverage references an unknown candidate ID; review is unfinished');return unit.text;};
 const checked=new Set(judged.checks.map(c=>c.candidateId));
 if(checked.size!==judged.checks.length||checked.size!==catalog.candidateUnits.length||catalog.candidateUnits.some(c=>!checked.has(c.id)))throw Error('QA coverage must classify every candidate ID exactly once; review is unfinished');
 const coverage=judged.checks.flatMap(check=>{
  const claim=candidate(check.candidateId);
  if(check.result==='nonfactual'){
   if(/\d\s*%|\d{1,2}[/-]\d{1,2}[/-]\d{4}|(?:khoản|điều)\s+\d+/iu.test(claim))throw Error('QA coverage marked a dated, percentage or statutory claim as nonfactual; provide literal source evidence or flag the discrepancy');
   return [];
  }
  if(check.result==='supported'&&!check.sourceUnitIds.length)throw Error('QA coverage has a supported claim without a source reference');
  if(check.result!=='supported'){
   const reason=claim+': '+check.result+' · '+check.reason;
   const scenes=(story as {scenes?:{line?:string;screenText?:string[]}[]})?.scenes||[];
   for(const [index,scene] of scenes.entries())if(artifactStrings([scene.line,scene.screenText]).includes(claim))
    judged.issues.push({agent:'StoryboardAgent',scene:index+1,reason});
   if(artifactStrings(copy).includes(claim))judged.issues.push({agent:'CopywriterAgent',reason});
   if(!judged.issues.some(i=>i.reason===reason))judged.issues.push({agent:'StoryboardAgent',reason});
  }
  return check.sourceUnitIds.map(id=>{const unit=catalog.sourceUnits.find((s:any)=>s.id===id);if(!unit)throw Error('QA coverage references an unknown source ID; review is unfinished');return {source:unit.source,quote:unit.text,region:unit.region,claim,result:check.result};});
 });
 const mappedConditions=judged.conditionCoverage.map(c=>{
  const group=groups[c.groupId-1];if(!group)throw Error('QA coverage references an unknown condition group');
  const conditionUnits=group.conditions.map(condition=>catalog.sourceUnits.filter((s:any)=>s.source===group.source&&s.text.includes(condition.trim())).map((s:any)=>s.id as number));
  if(!c.applies){
   const asserted=judged.checks.some(check=>check.sourceUnitIds.some(id=>conditionUnits.some(ids=>ids.includes(id)))&&
    /(?:đáp ứng|đủ điều kiện|điều kiện để|bạn cần|chỉ cần|phải đáp ứng)/iu.test(candidate(check.candidateId)));
   if(asserted)throw Error('QA condition evidence marks a cited eligibility claim as non-applicable');
  }
  const items=c.items.map(item=>{
   const passages:string[]=[];
   for(const id of item.candidateIds){
    const passage=candidate(id);
    const check=judged.checks.find(row=>row.candidateId===id);
    // A reported discrepancy already targets the offending scene or caption.
    // Carry it into repair instead of asking for another reviewer response.
    if(check?.result==='mismatch'||check?.result==='uncertain')continue;
    if(check?.result!=='supported'||!check.sourceUnitIds.some(sourceId=>conditionUnits[item.index-1]?.includes(sourceId)))
     throw Error('QA condition evidence must cite a supported candidate and the source line for that specific condition');
    passages.push(passage);
   }
   return {index:item.index,representedBy:passages};
  });
  return {source:group.source,scope:group.scope,applies:c.applies,scopeClaim:c.scopeCandidateId?candidate(c.scopeCandidateId):'',items};
 });
 if(new Set(judged.conditionCoverage.map(c=>c.groupId)).size!==judged.conditionCoverage.length)throw Error('QA coverage repeats a condition group');
 const review={...judged,coverage,conditionCoverage:mappedConditions};
 // IDs bind the result to actual submitted words. Neither a paraphrase nor a
 // fact ledger masquerading as narration can mint a source-fidelity receipt.
 const normalize=(s:string)=>s.normalize('NFC').replace(/\s+/g,' ').toLocaleLowerCase('vi');
 if(review.coverage.some(c=>!artifacts.some(a=>normalize(a).includes(normalize(c.claim)))))throw Error('QA coverage must quote actual candidate wording verbatim; review is unfinished');
 if(review.coverage.some(c=>!sources.some(s=>s.id===c.source&&normalize(s.extracted||s.text||'').includes(normalize(c.quote)))))throw Error('QA source quote is not verbatim evidence; review is unfinished');
 for(const issue of [...inclusiveDateIssues(sources,copy,story),...conditionIssues(groups,review.conditionCoverage,artifacts)]){
  const location=locateClaim(issue.claim,copy,(story as {scenes?:unknown[]})?.scenes??[]);
  if(location.copy)review.issues.push({agent:'CopywriterAgent',reason:issue.reason});
  for(const scene of location.scenes)review.issues.push({agent:'StoryboardAgent',scene,reason:issue.reason});
  if(!location.copy&&!location.scenes.length)review.issues.push(issue);
 }
 for(const claim of review.coverage)if(claim.result!=='supported'&&!review.issues.some(i=>i.reason.includes(claim.claim)))review.issues.push({agent:'StoryboardAgent',reason:claim.claim+': '+claim.result+' · '+claim.quote+' · '+claim.region});
 if(photos?.length&&!review.coverage.length&&judged.checks.some(c=>c.result!=='nonfactual'))review.issues.push({agent:'StoryboardAgent',reason:'Original image has no recorded source-fidelity coverage'});
 return {...review,pass:review.pass&&review.issues.length===0};
}
