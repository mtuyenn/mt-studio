import {createHash} from 'node:crypto';
import path from 'node:path';
export interface ContextFile {name:string;content:string}
export interface AgentContextFiles {files:ContextFile[];required:(result:unknown)=>string[]}
export const contextName=(id:string)=>'context-'+createHash('sha256').update(id).digest('hex').slice(0,24)+'.txt';
export function validateContextFiles(context:AgentContextFiles|undefined){
 const files=context?.files||[];
 if(new Set(files.map(f=>f.name)).size!==files.length||files.some(f=>!/^context-[a-f0-9]{24}\.txt$/.test(f.name)||typeof f.content!=='string'))throw Error('Invalid optional agent context files');
 return files;
}
export function requireReadContext(context:AgentContextFiles|undefined,result:unknown,groups:Map<string,string[]>,complete:ReadonlySet<string>){
 if(!context)return;
 for(const name of new Set(context.required(result))){
  const parts=groups.get(name);
  if(!parts?.length||parts.some(part=>!complete.has(path.resolve(part).toLowerCase())))throw Error('Agent chưa đọc đủ mã ngữ cảnh của phần được sửa: '+name);
 }
}
