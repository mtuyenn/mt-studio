import {templateIds,duration,tracks,type TimelineState,type Detail} from '../../../../shared/types';
import {z} from 'zod';
import {Problem,storage} from '../config/db';
import {existsSync} from 'node:fs';
import path from 'node:path';

const hexColor=z.string().regex(/^#[a-fA-F0-9]{6}$/);
// Direction may describe a gradient or texture. Only a flat color belongs on the clip wrapper.
export function clipBackground(direction:string|undefined,fallback:string){
 const color=hexColor.safeParse(direction?.trim());
 return color.success?color.data:fallback;
}

const frames=z.number().int().min(0).max(18000);
const unit=z.number().min(0).max(1);
const media=z.string().regex(/^\/media\/(uploads|voice|music|templates)\/[\w.-]+\.(?:jpg|png|webp|wav|mp3|mp4)$/i);
const clip=z.object({
 backdrop:z.object({color:hexColor,svg:z.string().max(30000).optional(),svgOpacity:unit.optional(),media:media.optional(),opacity:unit,blur:z.number().min(0).max(30),panY:z.number().min(-1500).max(1500)}).optional(),
 tsx:z.string().optional(),code:z.string().optional(),sfx:z.boolean().optional(),
 svg:z.string().max(60000).optional(),
 background:hexColor.optional(),
 canvasTheme:z.enum(['dark-grid','light-grid','dark-concrete','light-paper','custom']).optional(),
 motionFrames:frames.optional(),speechFrames:frames.optional(),
 sounds:z.array(z.object({effect:z.enum(['whoosh','pop','click']),at:z.number().nonnegative(),word:z.string().optional(),volume:unit.optional()})).optional(),
 cuePhrase:z.string().optional(),cueFallback:frames.optional(),cueTiming:z.object({word:z.string(),at:frames,end:frames.optional(),provenance:z.enum(['native','audio-aligned','verified-anchor','estimate']).optional(),granularity:z.enum(['word','phrase','sentence','utterance','token']).optional(),evidence:z.string().optional()}).optional(),
 cues:z.array(z.object({word:z.string().max(5000),at:frames,end:frames.optional(),provenance:z.enum(['native','audio-aligned','verified-anchor','estimate']).optional(),granularity:z.enum(['word','phrase','sentence','utterance','token']).optional(),evidence:z.string().max(1000).optional()})).max(1500).optional(),
 id:z.string().max(80),
 scene:z.string().max(100),
 keywords:z.array(z.string().max(120)).max(30).optional(),
 label:z.string().max(500),
 start:frames,
 duration:frames.min(1),
 offset:frames,
 sourceFrames:frames.optional(),
 media:media.optional(),
 text:z.string().max(5000).optional(),
 spoken:z.string().max(2000).optional(),
 volume:unit.optional(),
 x:unit.optional(),
 y:unit.optional(),
 size:z.number().min(12).max(220).optional(),
 role:z.enum(['title','subtitle','price','logo','cta']).optional(),
 fit:z.enum(['contain','cover']).optional(),
 focalX:unit.optional(),
 focalY:unit.optional(),
 isVideo:z.boolean().optional(),
});
const track=z.array(clip).max(180);
const schema=z.object({
 format:z.enum(['post','video']),
 channel:z.enum(['Facebook','TikTok','Threads']),
 template:z.enum(templateIds),
 width:z.literal(1080),
 height:z.union([z.literal(1350),z.literal(1920)]),
 fps:z.literal(30),
 color:hexColor,
 tracks:z.object({visual:track,text:track,voice:track,music:track}),
});

export function validate(value:unknown,d:Detail):TimelineState{
 const t=schema.parse(value);
 const ids=new Set<string>();
 if(t.format!==d.format||t.channel!==d.channel||t.height!==(d.format==='video'?1920:1350)||duration(t)>18000)throw new Problem(400,'Khung dựng không hợp lệ');
 for(const k of tracks)for(const c of t.tracks[k]){
  if(ids.has(c.id))throw new Problem(400,'Clip bị trùng mã định danh');
  ids.add(c.id);
  checkClip(k,c);
 }
 if(!t.tracks.visual.length)throw new Problem(400,'Bản dựng cần có hình ảnh');
 return t;
}

function checkClip(k:typeof tracks[number],c:z.infer<typeof clip>){
 if(k!=='music'&&c.sourceFrames&&c.offset+c.duration>c.sourceFrames)throw new Problem(400,'Clip vượt thời lượng nguồn');
 if(c.media&&!existsSync(path.join(storage,c.media.slice(7))))throw new Problem(400,'Thiếu tệp của clip '+c.label);
 if(c.backdrop?.media&&!existsSync(path.join(storage,c.backdrop.media.slice(7))))throw new Problem(400,'Thiếu ảnh nền của clip '+c.label);
 if((k==='voice'||k==='music')&&(!c.media||!c.media.startsWith('/media/'+k+'/')))throw new Problem(400,'Thiếu nguồn âm thanh hợp lệ');
}
export function validateLayer(k:typeof tracks[number],value:unknown){
 const c=clip.parse(value);
 checkClip(k,c);
 return c;
}
