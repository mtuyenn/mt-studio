/** Narrow, source-derived checks for explicit contradictions. This does not
 * certify legal completeness or replace independent original-source review. */
export const sourceGateVersion='source-constraints-v1';
export function inclusiveDateIssues(sources:{id:number;extracted?:string|null;text?:string|null}[],copy:unknown,story:unknown){
 const sourceText=sources.map(s=>({source:s.id,text:s.extracted||s.text||''}));
 const statements:{agent:'CopywriterAgent'|'StoryboardAgent';text:string}[]=[];
 const collect=(value:unknown,agent:'CopywriterAgent'|'StoryboardAgent')=>{if(typeof value==='string')statements.push({agent,text:value});else if(value&&typeof value==='object')for(const v of Object.values(value))collect(v,agent);};
 collect(copy,'CopywriterAgent');collect(story,'StoryboardAgent');
 const issues:{agent:'CopywriterAgent'|'StoryboardAgent';reason:string}[]=[];
 for(const s of sourceText)for(const match of s.text.matchAll(/(?:đến\s+hết(?:\s+ngày)?|chậm\s+nhất(?:\s+hết)?(?:\s+ngày)?)\s+(\d{1,2}\/\d{1,2}\/\d{4})/giu)){
  const date=match[1],pattern=new RegExp('trước\\s+(?:ngày\\s+)?'+date.replaceAll('/','\\/'),'iu');
  for(const statement of statements)if(pattern.test(statement.text))issues.push({agent:statement.agent,reason:`Source ${s.source}: inclusive wording "${match[0]}" contradicts "${statement.text}". Preserve the source's inclusive deadline.`});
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
 const issues:{agent:'StoryboardAgent';reason:string}[]=[];
 const normalize=(s:string)=>s.normalize('NFC').replace(/\s+/g,' ').toLocaleLowerCase('vi');
 const contains=(claim:string)=>!!claim.trim()&&artifacts.some(s=>normalize(s).includes(normalize(claim)));
 for(const group of groups){const record=coverage.find(c=>c.source===group.source&&c.scope===group.scope);if(!record)throw Error('QA did not account for source condition group: '+group.scope);
  if(!record.applies)continue;
  if(!contains(record.scopeClaim))throw Error('QA scope claim is not a verbatim candidate passage');
  for(const [i,quote] of group.conditions.entries()){const item=record.items.find(c=>c.index===i+1);
   if(!item?.representedBy.length)issues.push({agent:'StoryboardAgent',reason:`Source ${group.source}, ${group.scope}, condition ${i+1}/${group.conditions.length} missing: "${quote}"`});
   else if(item.representedBy.some(c=>!contains(c)))throw Error('QA condition evidence is not a verbatim candidate passage');
  }
 }
 return issues;
}
export function artifactStrings(value:unknown):string[]{return typeof value==='string'?[value]:value&&typeof value==='object'?Object.values(value).flatMap(artifactStrings):[];}
