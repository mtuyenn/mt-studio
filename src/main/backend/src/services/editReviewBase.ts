import {fingerprint} from './artifacts';
import type {Detail,TimelineState} from '../../../../shared/types';

export type ReviewBase={review:any;timeline:TimelineState;caption:string};
export type CutScope={slots:{scene:string;start:number;duration:number}[];targets:string[];caption:boolean};
export function captureEditReviewBase(d:Pick<Detail,'state'|'output'>&{plan?:Detail['plan']}):ReviewBase|undefined{
 if(d.state.editqa?.pass===false)return;
 const review=d.state.cutreview,timeline=d.state.timeline,caption=d.state.caption??d.plan?.caption??d.output?.caption??'';
 if(review?.pass&&review.reuseContext&&timeline&&review.timelineHash===fingerprint(timeline)&&review.captionHash===fingerprint(caption))return {review,timeline,caption};
 // A newer failed or unbound verdict supersedes an older passing baseline.
 // Never hide a known blocker by falling back to an earlier good review.
 if(review)return;
 return d.state.editreviewbase;
}
function inputs(t:TimelineState,start:number,duration:number){
 return (['visual','text','voice','music'] as const).map(track=>t.tracks[track].filter(c=>c.start<start+duration&&c.start+c.duration>start).map(({id:_id,label:_label,...c})=>({...c,start:c.start-start,offset:track==='music'&&!c.sfx?c.offset:c.offset+Math.max(0,start-c.start),duration:Math.min(start+duration,c.start+c.duration)-Math.max(start,c.start)})));
}
export function initialEditScope(base:ReviewBase,t:TimelineState,caption:string,targets:string[]|undefined):CutScope|undefined{
 if(!targets?.length||!base.review.pass||!base.review.reuseContext||base.review.timelineHash!==fingerprint(base.timeline)||base.review.captionHash!==fingerprint(base.caption))return;
 const before=base.timeline,old=before.tracks.visual,after=t.tracks.visual;
 if(fingerprint({...before,tracks:undefined})!==fingerprint({...t,tracks:undefined})||old.length!==after.length||new Set(old.map(c=>c.scene)).size!==old.length||old.some((c,i)=>c.scene!==after[i].scene)||targets.some(id=>!after.some(c=>c.scene===id)))return;
 const affected=new Set(targets);
 for(const [i,clip] of old.entries())if(fingerprint(inputs(before,clip.start,clip.duration))!==fingerprint(inputs(t,after[i].start,after[i].duration)))affected.add(clip.scene);
 // Transitions and narrative handoffs depend on both sides of an edit.
 for(const id of [...affected]){const at=after.findIndex(c=>c.scene===id);for(const i of [at-1,at+1])if(after[i])affected.add(after[i].scene);}
 return {slots:old.map(({scene,start,duration})=>({scene,start,duration})),targets:[...affected],caption:caption!==base.caption};
}
