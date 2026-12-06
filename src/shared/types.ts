import type {NarrationCue} from './narration';
export const templateIds = ['auto','showcase','story','retail','clinic','kinetic'] as const;
export const templates = {
 auto:'AI Tự Do Sáng Tạo',
 showcase:'Tự do · Sang trọng',
 story:'Tự do · Phân tích',
 retail:'Tự do · Năng động',
 clinic:'Tự do · Tối giản',
 kinetic:'Tự do · Đồ họa động',
} as const;
export type Template = keyof typeof templates;
export type Channel = 'Facebook'|'TikTok'|'Threads';
export interface ChannelOutro {media:string;audio?:string;frames:number;holdFrame:number;narration:string}
export interface ChannelProfile {name:string;topic:string;preset?:'chuyen-doi-so-viet'|'custom';instructions?:string;outro?:ChannelOutro}
export const defaultChannelProfile:ChannelProfile={name:'Chuyển Đổi Số Việt',topic:'Chuyển đổi số',preset:'chuyen-doi-so-viet'};
export type Format = 'post'|'video';
export type CanvasTheme = 'dark-grid'|'light-grid'|'dark-concrete'|'light-paper'|'custom';

export const channelVideoRules:Record<Channel,{idealMinSec:number;idealMaxSec:number}>={
 TikTok:{idealMinSec:22,idealMaxSec:45},Facebook:{idealMinSec:30,idealMaxSec:60},Threads:{idealMinSec:15,idealMaxSec:30}
};

export const tracks = ['visual','text','voice','music'] as const;
export type Track = typeof tracks[number];
export interface Brand {name:string;color:string;tone:string;voice:string;template:Template;contact:string;preferred:string;avoid:string;logo:string;dictionary:Record<string,string>}
export interface BackdropSpec {color:string;svg?:string;svgOpacity?:number;media?:string;opacity:number;blur:number;panY:number}
export interface VisualIdentity {domain:string;concept:string;material:string;lighting:string;layout:string;environment:string;motif:string;palette:string[];alternatives:{concept:string;material:string;layout:string;reason:string}[];differenceFromRecent:string}
export interface Clip {
 code?:string; tsx?:string; sfx?:boolean; backdrop?:BackdropSpec;
 svg?:string; background?:string; canvasTheme?:CanvasTheme; cues?:NarrationCue[]; sounds?:Plan['scenes'][number]['sounds']; cuePhrase?:string; cueFallback?:number; cueTiming?:NarrationCue; speechFrames?:number; motionFrames?:number; id:string; scene:string; label:string; start:number; duration:number; offset:number;
 sourceFrames?:number; media?:string; text?:string; spoken?:string; volume?:number; x?:number;y?:number;
 keywords?:string[]; size?:number; role?:'title'|'subtitle'|'price'|'logo'|'cta'; fit?:'cover'|'contain'; focalX?:number;focalY?:number;isVideo?:boolean;
}
export interface TimelineState {fps:30;width:1080;height:number;format:Format;channel:Channel;template:Template;color:string;tracks:Record<Track,Clip[]>}
export const duration=(t:TimelineState)=>Math.max(1,...tracks.flatMap(k=>t.tracks[k].map(c=>c.start+c.duration)));
export type Box={x:number;y:number;w:number;h:number;label:string};
export interface Source {id:number;kind:'image'|'text'|'pdf'|'url';label:string;media:string|null;extracted:string|null;error:string|null;analysis:{boxes?:Box[];width?:number;height?:number;vision?:boolean;reader?:string;inputHash?:string;pages?:{number:number;media:string;text?:string}[];facts?:Fact[]}|null}
export interface Fact {source:number;quote:string}
export interface Plan {visualIdentity?:VisualIdentity;artDirection?:string;title?:string;keywords?:string[];captions?:Record<Channel,string>;engine:string;warning:string;angle:string;caption:string;facts:Fact[];musicMood?:'piano'|'cello'|'upbeat'|'none';scenes:{sceneId?:string;sourcePage?:number;backdrop?:BackdropSpec;visualBrief?:string;screenText?:string[];tsx?:string;durationSeconds?:number;sounds?:{effect:'whoosh'|'pop'|'click';at:number;word?:string;volume?:number}[];svg?:string;background?:string;canvasTheme?:CanvasTheme;line:string;source:number|null;keywords?:string[];focus?:{x:number;y:number};beat?:string}[];price:string;cta:string}
export interface Version {id:number;number:number;caption:string;timeline:TimelineState;approved:number;created:string;approved_at?:string;finalized?:{frames:number;hash:string;design?:{channel:{name:string;preset?:ChannelProfile['preset']};skillId:string|null;visualIdentity?:Omit<VisualIdentity,'alternatives'|'differenceFromRecent'>;artDirection?:string}}}
export interface Draft {published?:unknown;channelProfile?:ChannelProfile|null;topic?:string;id:string;format:Format;channel:Channel;template:Template;created:string;status:'queued'|'running'|'done'|'failed';stage:string;progress:number;error:string|null;title?:string;approved?:number}
export interface Skill {id:string;name:string;instructions:string;settings:Partial<Brand>&{referenceVideos?:string[];algorithmTrace?:boolean;productionSkills?:'marketing';referenceGroups?:{science:string[];algorithm:string[]}}}
export interface PendingPublication {revision:number;media:string;file:string;response:unknown;createdAt:string}
export interface Detail extends Draft {events:{agent:string;message:string;created:string}[];sources:Source[];output:Version|null;plan:Plan|null;brand:Brand;skill:Skill|null;state:Record<string,any>;published:unknown;publishing:PendingPublication[]|null;export_path:string|null}
export type DraftStatus=Pick<Detail,'status'|'published'|'publishing'> & {revision:number|null;approved:boolean;layerEdit:string|null;jobRun:string};

export const visualReviewVersion="phone-delivery-v6";

export function cutNeedsAttention(d:Detail|null|undefined){
 return d?.status==='failed'&&!!d.state.currentcut?.outstanding?.length&&
  ['review-needed','two-round-exhaustion','preserve-scenes'].includes(d.state.stopreason);
}

export function pendingSourceCorrection(d:Detail|null|undefined){
 const round=d?.state.repairs?.rounds?.at(-1);
 return !!d&&!d.state.request&&!d.state.preservedart&&round?.kind==='rough'&&round.status==='rejected'&&!!round.plan&&!!round.fidelity&&
  (!round.fidelity.pass||round.fidelity.issues?.length>0)&&Number(round.sourceCorrections||0)<2&&round.recovery?.phase!=='rejected';
}

export function requiresNewRequest(d:Detail|null|undefined){
 return d?.status==='failed'&&['review-needed','two-round-exhaustion','preserve-scenes','runtime-repair-exhaustion'].includes(d.state.stopreason)&&
  !(d.state.stopreason==='review-needed'&&pendingSourceCorrection(d));
}
