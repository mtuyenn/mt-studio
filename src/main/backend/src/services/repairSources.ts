import type {Source} from '../../../../shared/types';
import {mediaFile} from './artifacts';

export interface SourcePassage {id:number;source:number;text:string;region:string}

/** Keep stable IDs and verbatim passages even for an article extracted as a single line. */
export function sourcePassages(sources:Pick<Source,'id'|'kind'|'analysis'|'extracted'|'label'>[]):SourcePassage[]{
 const rows:SourcePassage[]=[];
 for(const source of sources){
  const text=source.kind==='text'&&source.analysis?.reader==='manual-text-v1'
   ? (source.analysis.facts||[]).map(f=>f.quote).join('\n'):source.extracted||'';
  for(const [line,raw] of text.split(/\r?\n/).entries()){
   let rest=raw.trim();
   while(rest){
    let end=rest.length;
    if(end>800){
     const head=rest.slice(0,800);
     const sentence=Math.max(head.lastIndexOf('. '),head.lastIndexOf('; '));
     end=sentence>240?sentence+1:head.lastIndexOf(' ');
     if(end<=0)end=800;
    }
    rows.push({id:rows.length+1,source:source.id,text:rest.slice(0,end),region:(source.label||'Source '+source.id)+' · dòng '+(line+1)});
    rest=rest.slice(end).trim();
   }
  }
 }
 return rows;
}

const words=(text:string)=>new Set(text.normalize('NFC').toLocaleLowerCase('vi').match(/[\p{L}\p{N}]+/gu)||[]);
/** Rank against each affected claim separately so one long finding cannot crowd out the others. */
export function relevantPassages(rows:SourcePassage[],claims:string[],pins:{source:number;quote:string}[]=[]){
 const selected=new Set<number>(),tokens=rows.map(row=>words(row.text)),frequency=new Map<string,number>();
 for(const terms of tokens)for(const term of terms)frequency.set(term,(frequency.get(term)||0)+1);
 const include=(index:number)=>{
  for(const i of [index-1,index,index+1])if(rows[i]?.source===rows[index].source)selected.add(rows[i].id);
  // An item inherits its governing introduction (e.g. "the exempt groups
  // are:"). Its leaf paragraph alone can omit that legal or commercial scope.
  const source=rows[index].source;
  const first=rows.find(row=>row.source===source);if(first)selected.add(first.id);
  for(let i=index-1;i>=0&&rows[i].source===source;i--){
   const text=rows[i].text.trim();
   if(text.endsWith(':')&&!/^(?:\(?\d|[-•*]|[a-zđ]\))/iu.test(text)){selected.add(rows[i].id);break;}
  }
 };
 for(const [i,row] of rows.entries())if(pins.some(p=>p.source===row.source&&p.quote===row.text))include(i);
 // Retrieve evidence for each clause of a compound claim. Ranking a whole
 // caption or long narration as one query can hide its shorter predicates.
 const queries=claims.filter(Boolean).flatMap(claim=>[claim,...claim.split(/(?<=[.!?;])\s+|(?<!\d),(?!\d)\s*|\r?\n+/u)]);
 for(const claim of new Set(queries.filter(Boolean))){
  const query=words(claim);
  const ranked=rows.map((row,i)=>{
   let score=0;
   for(const term of query)if(tokens[i].has(term))score+=Math.log(1+(rows.length+.5)/(frequency.get(term)||1));
   return {i,score:score/Math.sqrt(12+tokens[i].size)};
  }).filter(row=>row.score>0).sort((a,b)=>b.score-a.score);
  for(const hit of ranked.slice(0,2))include(hit.i);
 }
 return rows.filter(row=>selected.has(row.id));
}

export async function passageImages(sources:Source[],rows:SourcePassage[],assigned:number[]=[]){
 const files=new Set<string>();
 for(const source of sources){
  const passages=rows.filter(row=>row.source===source.id);
  if(source.kind==='image'&&source.media&&(passages.length||assigned.includes(source.id)))files.add(source.media);
  if(source.kind==='pdf')for(const page of source.analysis?.pages||[]){
   if(page.media&&passages.some(row=>page.text?.includes(row.text)))files.add(page.media);
  }
 }
 return Promise.all([...files].map(mediaFile));
}
