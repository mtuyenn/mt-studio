/** Narrow, source-derived checks for explicit contradictions. This does not
 * certify legal completeness or replace independent original-source review. */
export const sourceGateVersion='source-constraints-v1';
export function inclusiveDateIssues(sources:{id:number;extracted?:string|null;text?:string|null}[],copy:unknown,story:unknown){
 const sourceText=sources.map(s=>({source:s.id,text:s.extracted||s.text||''}));
 const statements:{agent:'CopywriterAgent'|'StoryboardAgent';text:string}[]=[];
 const collect=(value:unknown,agent:'CopywriterAgent'|'StoryboardAgent')=>{if(typeof value==='string')statements.push({agent,text:value});else if(value&&typeof value==='object')for(const v of Object.values(value))collect(v,agent);};
 collect(copy,'CopywriterAgent');collect(story,'StoryboardAgent');
 const issues:{agent:'CopywriterAgent'|'StoryboardAgent';claim:string;reason:string}[]=[];
 for(const s of sourceText)for(const match of s.text.normalize('NFC').matchAll(/(?:đến\s+hết(?:\s+ngày)?|chậm\s+nhất(?:\s+hết)?(?:\s+ngày)?)\s+(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?!\d)/giu)){
  const pattern=new RegExp('trước\\s+(?:ngày\\s+)?0?'+Number(match[1])+'[/-]0?'+Number(match[2])+'[/-]'+match[3]+'(?!\\d)','iu');
  for(const statement of statements)if(pattern.test(statement.text))issues.push({agent:statement.agent,claim:statement.text,reason:`Source ${s.source}: inclusive wording "${match[0]}" contradicts "${statement.text}". Preserve the source's inclusive deadline.`});
 }
 return [...new Map(issues.map(i=>[i.reason,i])).values()];
}

export function conditionGroups(sources:{id:number;extracted?:string|null;text?:string|null}[]){
 const groups:{source:number;scope:string;heading:string;conditions:string[]}[]=[];
 for(const s of sources){const lines=(s.extracted||s.text||'').split(/\r?\n/);
  for(let i=0;i<lines.length;i++){const heading=lines[i],match=/đáp\s+ứng\s+đủ\s+(\d+)\s+điều\s+kiện/iu.exec(heading);if(!match)continue;
   const total=Number(match[1]);if(total<1||total>30)throw Error('Unsupported source condition group size');
   const conditions:string[]=[];for(let n=1;n<=total;n++){const item=new RegExp('^\\s*'+n+'[.)]?\\s+(.+)$').exec(lines[i+n]||'');if(!item)throw Error('Source condition list is incomplete; re-extract original evidence');conditions.push(item[1]);}
   groups.push({source:s.id,scope:lines[i-1]||heading,heading,conditions});
  }
 }
 return groups;
}
export function conditionIssues(groups:ReturnType<typeof conditionGroups>,coverage:{source:number;scope:string;applies:boolean;scopeClaim:string;items:{index:number;representedBy:string[]}[]}[],artifacts:string[]){
 const issues:{agent:'StoryboardAgent';claim:string;reason:string}[]=[];
 const normalize=(s:string)=>s.normalize('NFC').replace(/\s+/g,' ').toLocaleLowerCase('vi');
 const contains=(claim:string)=>!!claim.trim()&&artifacts.some(s=>normalize(s).includes(normalize(claim)));
 for(const group of groups){const records=coverage.filter(c=>c.source===group.source&&c.scope===group.scope);
  if(records.length!==1)throw Error('QA did not account for source condition group exactly once: '+group.scope);
  const record=records[0];
  if(!record.applies){
   if(record.scopeClaim.trim()||record.items.some(item=>item.representedBy.length))throw Error('QA condition evidence contradicts its non-applicable classification');
   continue;
  }
  if(!contains(record.scopeClaim))throw Error('QA scope claim is not a verbatim candidate passage');
  const indices=new Set(record.items.map(item=>item.index));
  if(indices.size!==record.items.length||record.items.some(item=>item.index<1||item.index>group.conditions.length))throw Error('QA condition evidence has duplicate or unknown indices');
  for(const [i,quote] of group.conditions.entries()){const item=record.items.find(c=>c.index===i+1);
   if(!item?.representedBy.length)issues.push({agent:'StoryboardAgent',claim:record.scopeClaim,reason:`Source ${group.source}, ${group.scope}, condition ${i+1}/${group.conditions.length} missing: "${quote}"`});
   else {
    if(item.representedBy.some(c=>!contains(c)))throw Error('QA condition evidence is not a verbatim candidate passage');
    const wording=normalize(item.representedBy.join(' '));
    const required=[...normalize(quote).matchAll(/(?:khoản|điều)\s+\d+[a-zđ]?(?![\p{L}\d])/gu)].map(m=>m[0]);
    const cited=new Set([...wording.matchAll(/(?:khoản|điều)\s+\d+[a-zđ]?(?![\p{L}\d])/gu)].map(m=>m[0]));
    const missing=required.filter(ref=>!cited.has(ref));
    if(normalize(quote).includes('nếu có')&&!/nếu (?:có|phát sinh)|khi (?:có|phát sinh)|trường hợp (?:có|phát sinh)/u.test(wording))missing.push('nếu có');
    if(missing.length)for(const claim of item.representedBy)issues.push({agent:'StoryboardAgent',claim,reason:`Source ${group.source}, condition ${i+1} lacks its reference or qualifier: ${missing.join(', ')}`});
   }
  }
 }
 return issues;
}
export function artifactStrings(value:unknown):string[]{return typeof value==='string'?[value]:value&&typeof value==='object'?Object.values(value).flatMap(artifactStrings):[];}

export function locateClaim(claim:string,copy:unknown,scenes:unknown[]){
 const normalize=(text:string)=>text.normalize('NFC').replace(/\s+/g,' ').trim().toLocaleLowerCase('vi');
 const quote=normalize(claim);
 const contains=(value:unknown)=>artifactStrings(value).some(text=>quote&&normalize(text).includes(quote));
 return {copy:contains(copy),scenes:scenes.flatMap((scene,i)=>contains(scene)?[i+1]:[])};
}
