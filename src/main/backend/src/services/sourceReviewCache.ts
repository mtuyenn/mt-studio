import {fingerprint,codeIdentity} from './artifacts';
import {QACriticAgent,sourceReviewInput,type PriorSourceReview} from './agents/QACriticAgent';
import {conditionGroups,artifactStrings} from './fidelity';

export interface SourceReviewCache {
 version:1;context:string;input:string;copy:unknown;story:any;
 review:Awaited<ReturnType<typeof QACriticAgent>>;hash:string;
}
const seal=(record:Omit<SourceReviewCache,'hash'>):SourceReviewCache=>({...record,hash:fingerprint(record)});
function valid(record:SourceReviewCache|undefined,context:string):record is SourceReviewCache{
 if(!record||record.version!==1||record.context!==context)return false;
 const {hash,...body}=record;return hash===fingerprint(body);
}
/** Rejudge changed wording and its local context; reuse only source-bound proof. */
export async function reviewSourceChanges(brief:any,copy:unknown,story:any,images:string[],previous?:SourceReviewCache){
 const context=fingerprint([await sourceReviewInput(brief,{}, {scenes:[]},images),await codeIdentity(['src/services/sourceReviewCache.ts'])]);
 const input=fingerprint([await sourceReviewInput(brief,copy,story,images),copy,story]);
 const prior=valid(previous,context)?previous:undefined;
 if(prior?.input===input)return {review:prior.review,cache:prior,reused:true,scoped:false};
 let focus:PriorSourceReview|undefined;
 // Conditions couple claims across the whole artifact. Re-evaluate the whole
 // condition group whenever its wording changes instead of retaining fragments.
 if(prior?.review.pass&&!prior.review.issues.length&&!conditionGroups(brief.sources||[]).length){
  const before=prior.story?.scenes||[],after=story?.scenes||[];
  const ids=(scenes:any[])=>scenes.map((s,i)=>s.sceneId??String(i));
  const oldIds=ids(before),newIds=ids(after),sameOrder=fingerprint(oldIds)===fingerprint(newIds)&&new Set(newIds).size===newIds.length;
  if(sameOrder){
   const changed=new Set<number>();
   for(let i=0;i<after.length;i++)if(fingerprint(before[i])!==fingerprint(after[i]))for(const n of [i-1,i,i+1])if(n>=0&&n<after.length)changed.add(n);
   const claims=[...changed].flatMap(i=>artifactStrings([before[i],after[i]]));
   // A changed story can change the interpretation of its summary caption.
   if(changed.size)claims.push(...artifactStrings([prior.copy,copy]));
   focus={copy:prior.copy,story:prior.story,review:prior.review,claims:[...new Set(claims)],findings:[]};
  }
 }
 const review=await QACriticAgent(brief,copy,story,focus?[]:images,focus);
 return {review,cache:seal({version:1,context,input,copy,story,review}),reused:false,scoped:!!focus};
}
