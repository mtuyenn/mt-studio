import {createHash} from 'node:crypto';
import {readFile,stat} from 'node:fs/promises';
import type {Detail} from '../../../../../shared/types';

const skillFiles = {
  source: 'source-reading.md',
  direction: 'video-direction.md',
  scene: 'remotion-scene-building.md',
  review: 'video-review.md',
} as const;

type Role = keyof typeof skillFiles;
const projectSkills = new URL('../../../resources/skills/video-agents/', import.meta.url);
const repositorySkills = new URL('../../../../../../.agents/skills/', import.meta.url);
const documents = new Map<string,{stamp:string;content:Promise<string>}>();

// Reuse unchanged documents, but let edits affect prompts and existing checkpoint keys.
async function document(file:URL) {
  const info=await stat(file,{bigint:true});
  const stamp=`${info.mtimeNs}:${info.ctimeNs}:${info.size}`;
  let cached=documents.get(file.href);
  if(cached?.stamp!==stamp){
    cached={stamp,content:readFile(file,'utf8').then(text=>text.replace(/\r\n/g,'\n'))};
    documents.set(file.href,cached);
    const pending=cached;
    cached.content.catch(()=>{if(documents.get(file.href)===pending)documents.delete(file.href);});
  }
  return cached.content;
}

// Select complete paragraphs instead of truncating a document or recursively loading its links.
async function excerpt(file:string,heading:string,paragraphs?:number[]) {
  const text=await document(new URL(file,repositorySkills));
  const lines=text.split('\n');
  const start=lines.findIndex(line=>line===`## ${heading}`);
  if(start<0)throw Error(`Missing skill section: ${file} / ${heading}`);
  let end=start+1;
  while(end<lines.length&&!/^#{1,2} /.test(lines[end]))end++;
  const blocks=lines.slice(start+1,end).join('\n').trim().split(/\n\s*\n/);
  const selected=paragraphs?paragraphs.map(index=>{
    if(!blocks[index])throw Error(`Missing skill paragraph: ${file} / ${heading} / ${index}`);
    return blocks[index];
  }).join('\n\n'):blocks.join('\n\n');
  // These extracts are self-contained runtime guidance; links are not extra read requests.
  return `### ${file} / ${heading}\n${selected.replace(/\[([^\]]+)\]\([^)]+\)/g,'$1')}`;
}

async function repositoryGuidance(role:Role) {
  if(role==='source')return '';
  const customer='customer-video-direction/SKILL.md';
  const extracts=[excerpt(customer,'Verify the handoff',[0])];
  if(role==='direction')extracts.push(
    excerpt(customer,'Select the client and project',[0]),
    excerpt(customer,'Maintain feedback at its intended scope',[1]),
  );
  if(role==='scene')extracts.push(
    excerpt('remotion-best-practices/remotion-markup/REFERENCE.md','General rules',[0,1,2,3]),
  );
  return [
    '## Selected repository skill guidance',
    'The backend has already selected the customer profile and supplied its snapshot, settings, assets and current request in this packet. Use only that customer. Profile lookup, API calls and persistence belong to the backend; do not fetch profiles or update them. These extracts require no additional files or tools.',
    'Preserve factual and runtime constraints and mandatory brand requirements. The current project brief and selected client instructions take priority over flexible style and platform defaults below. Duration suggestions apply only to video when the brief leaves runtime open. Visual examples are optional techniques, never required templates or aesthetic QA blockers. Review only supplied evidence and explicit requirements.',
    ...await Promise.all(extracts),
  ].join('\n\n');
}

export type VideoSubject = 'algorithm'|'science'|'marketing';
export function videoSubject(d:Pick<Detail,'skill'|'sources'>):VideoSubject|undefined {
  if(d.skill?.settings.productionSkills==='marketing')return 'marketing';
  if(d.skill?.settings.algorithmTrace===true)
    return d.sources.some(source=>source.analysis?.reader==='algorithm-trace-v1')?'algorithm':'science';
}
export function briefSubject(brief:unknown):VideoSubject|undefined {
  const value=(brief as {videoSubject?:unknown}|undefined)?.videoSubject;
  if(value==='marketing'||value==='science'||value==='algorithm')return value;
}
export async function subjectInstructions(role:Role|'facts',subject?:VideoSubject) {
  if(!subject||role==='source')return '';
  const filename=subject+'-video/SKILL.md';
  const content=await document(new URL('../'+filename,projectSkills));
  const section=content.split(/^## /m).slice(1).find(s=>s.startsWith(role+'\n'));
  if(!section)throw Error('Missing '+role+' section in '+filename);
  return filename+' · '+role+'\n'+section.slice(role.length+1).trim();
}
export async function agentSkill(role: keyof typeof skillFiles,subject?:VideoSubject) {
  const parts=await Promise.all([
    document(new URL(skillFiles[role],projectSkills)),
    role==='direction'?document(new URL('customer-direction.md',projectSkills)):Promise.resolve(''),
    repositoryGuidance(role),
    subjectInstructions(role,subject),
  ]);
  return parts.filter(Boolean).join('\n\n');
}

// Editing a skill must invalidate results produced with the previous instructions.
export async function agentSkillsKey() {
  const contents = await Promise.all((Object.keys(skillFiles) as Role[]).map(role=>agentSkill(role)));
  return createHash('sha256').update(JSON.stringify(contents)).digest('hex');
}
