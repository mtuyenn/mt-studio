import {defaultChannelProfile,templateIds} from '../../../../shared/types';
import {voices} from '../../../../shared/voices';
import type {Request,Response} from 'express';
import {z} from 'zod';
import {Problem} from '../config/db';
import {createDraft,type Input} from '../models/studio';
import {rm} from 'node:fs/promises';

export const template=z.enum(templateIds);
const voiceIds=voices.map(v=>v.id);

export const draftForm=z.object({
  channelName:z.string().trim().min(1).max(160).default(defaultChannelProfile.name),
  channelTopic:z.string().trim().max(240).default(''),
  channelPreset:z.enum(['chuyen-doi-so-viet','custom']).optional(),
  channelInstructions:z.string().trim().max(8000).optional(),
  skillId:z.string().uuid().optional(),
  format:z.enum(['post','video']),
  channel:z.enum(['Facebook','Threads','TikTok']),
  template:template.default('auto'),
  topic:z.string().trim().max(240).optional(),
  voice:z.string().refine(v=>!v||voiceIds.includes(v as (typeof voices)[number]['id']),'Mã giọng không hợp lệ').optional(),
  text:z.string().max(60000).default(''),
  urls:z.string().max(30000).default(''),
 });

export async function submit(req:Request,res:Response){
 try{
 const {format,channel,template:design,text,urls,topic,voice,skillId,channelName,channelTopic,channelPreset,channelInstructions}=draftForm.parse(req.body);

 const inputs:Input[]=(req.files as Express.Multer.File[]||[]).map(f=>({
  kind:f.mimetype==='application/pdf'?'pdf':'image',
  label:Buffer.from(f.originalname,'latin1').toString('utf8'),
  media:'/media/uploads/'+f.filename,
 }));
 if(text.trim())inputs.push({kind:'text',label:'Nội dung nhập tay',extracted:text.trim()});
 const links=urls.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
 if(links.length>8)throw new Problem(400,'Tối đa 8 URL trong một lượt');
 for(const label of links)inputs.push({kind:'url',label});
 if(!inputs.length&&topic?.trim())inputs.push({kind:'text',label:'Chủ đề sáng tạo',extracted:topic.trim()});
 if(!inputs.length)throw new Problem(400,'Hãy tải tệp, dán URL, nhập nội dung hoặc chủ đề để AI sáng tạo.');

 const id=crypto.randomUUID();
 await createDraft(
  id,
  format,
  channel,
  design,
  inputs,
  topic?.trim()||null,
  format==='video'&&voice?voice:undefined,
  skillId,
  {name:channelName,topic:channelTopic,preset:channelPreset,instructions:channelInstructions}
 );
 res.status(202).json({id});
 }catch(error){
  await Promise.all((req.files as Express.Multer.File[]||[]).map(file=>rm(file.path,{force:true})));
  throw error;
 }
}
