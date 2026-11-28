import {templateIds,duration,tracks,type TimelineState,type Detail} from '../../../../shared/types';
import {z} from 'zod';
import {Problem,storage} from '../config/db';
import {existsSync} from 'node:fs';
import path from 'node:path';

const frames=z.number().int().min(0).max(18000);
const unit=z.number().min(0).max(1);
const media=z.string().regex(/^\/media\/(uploads|voice|music|templates)\/[\w.-]+\.(?:jpg|png|webp|wav|mp3|mp4)$/i);
const clip=z.object({
 tsx:z.string().optional(),code:z.string().optional(),sfx:z.boolean().optional(),
 svg:z.string().max(60000).optional(),
 background:z.string().regex(/^#[a-fA-F0-9]{6}$/).optional(),
 canvasTheme:z.enum(['dark-grid','light-grid','dark-concrete','light-paper','custom']).optional(),
 motionFrames:frames.optional(),
 cues:z.array(z.object({word:z.string().max(240),at:frames})).max(1500).optional(),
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
 color:z.string().regex(/^#[0-9a-f]{6}$/i),
 tracks:z.object({visual:track,text:track,voice:track,music:track}),
});

export function validate(value:unknown,d:Detail):TimelineState{
 const t=schema.parse(value);
 const ids=new Set<string>();
 if(t.format!==d.format||t.channel!==d.channel||t.height!==(d.format==='video'?1920:1350)||duration(t)>18000)throw new Problem(400,'Khung dựng không hợp lệ');
 for(const k of tracks)for(const c of t.tracks[k]){
  if(ids.has(c.id))throw new Problem(400,'Clip bị trùng mã định danh');
  if(k!=='music'&&c.sourceFrames&&c.offset+c.duration>c.sourceFrames)throw new Problem(400,'Clip vượt thời lượng nguồn');
  ids.add(c.id);
  if(c.media&&!existsSync(path.join(storage,c.media.slice(7))))throw new Problem(400,'Thiếu tệp của clip '+c.label);
  if((k==='voice'||k==='music')&&(!c.media||!c.media.startsWith('/media/'+k+'/')))throw new Problem(400,'Thiếu nguồn âm thanh hợp lệ');
 }
 if(!t.tracks.visual.length)throw new Problem(400,'Bản dựng cần có hình ảnh');
 return t;
}
