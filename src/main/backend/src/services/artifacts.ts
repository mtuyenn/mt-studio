import {createHash} from 'node:crypto';
import {readFile,realpath} from 'node:fs/promises';
import path from 'node:path';
import {storage} from '../config/db';
import type {Source,TimelineState} from '../../../../shared/types';
export function canonical(value:unknown):string{return JSON.stringify(value,(_key,item)=>item&&typeof item==='object'&&!Array.isArray(item)?Object.fromEntries(Object.entries(item).sort(([a],[b])=>a.localeCompare(b))):item);}
export function fingerprint(value:unknown){return createHash('sha256').update(canonical(value)).digest('hex');}
export async function fileIdentity(file:string){return createHash('sha256').update(await readFile(file)).digest('hex');}
export async function mediaFile(media:string){
 if(!/^\/media\/(uploads|voice|music|templates)\/[\w.-]+$/.test(media))throw Error('Invalid source media');
 const root=await realpath(storage),file=await realpath(path.resolve(storage,media.slice(7)));
 if(!file.toLowerCase().startsWith((root+path.sep).toLowerCase()))throw Error('Source outside storage');
 return file;
}
export function visualSource(s:Source,page=1):Source{return s.kind==='pdf'?{...s,kind:'image',media:s.analysis?.pages?.find(p=>p.number===page)?.media||null}:s;}
export async function sourceImages(sources:Source[]){return Promise.all(sources.filter(s=>!s.error&&s.media).map(s=>visualSource(s)).filter(s=>s.media&&s.kind!=='text').map(s=>mediaFile(s.media!)));}
export async function sourceDocuments(sources:Source[]){return Promise.all(sources.filter(s=>!s.error&&s.kind==='pdf'&&s.media).map(s=>mediaFile(s.media!)));}
export async function mediaIdentity(t:TimelineState){
 const paths=[...new Set(Object.values(t.tracks).flat().flatMap(c=>[c.media,c.backdrop?.media].filter((v):v is string=>!!v)))].sort();
 return Promise.all(paths.map(async media=>({media,hash:createHash('sha256').update(await readFile(await mediaFile(media))).digest('hex')})));
}
export async function codeIdentity(files:string[]){return fingerprint(await Promise.all(files.map(async file=>[file,await readFile(file,'utf8')])));}
