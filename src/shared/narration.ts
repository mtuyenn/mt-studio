/** Frames are scene-local at 30fps. Missing provenance in old drafts is unknown,
 * never evidence that a provider measured a word. */
export interface NarrationCue {
 word:string; at:number; end?:number;
 provenance?:'native'|'audio-aligned'|'verified-anchor'|'estimate';
 granularity?:'word'|'phrase'|'sentence'|'utterance'|'token';
 evidence?:string;
 audioHash?:string;
 /** Exact PCM container, including leading silence. Does not measure words. */
 anchor?:{kind:'synthesis-utterance';sampleRate:number;startSample:number;endSample:number;pcmHash:string};
}
const digits=['không','một','hai','ba','bốn','năm','sáu','bảy','tám','chín'];
function numberVi(n:number):string {
 if(n<10)return digits[n];
 if(n<100){const tens=Math.floor(n/10),unit=n%10;return (tens===1?'mười':digits[tens]+' mươi')+(unit?' '+(unit===1&&tens>1?'mốt':unit===5?'lăm':digits[unit]):'');}
 if(n<1000)return digits[Math.floor(n/100)]+' trăm'+(n%100?' '+(n%100<10?'linh ':'')+numberVi(n%100):'');
 if(n<1000000)return numberVi(Math.floor(n/1000))+' nghìn'+(n%1000?' '+(n%1000<100?'không trăm ':'')+(n%1000<10?'linh ':'')+numberVi(n%1000):'');
 return String(n);
}
const romanHeadings=/(?<![\p{L}\p{N}])(phụ lục|chương|mục|phần|tập|quyển|nghị định)(\s+)([IVXLCDMⅠ-Ⅿ]+)(?![\p{L}\p{N}/])/giu;
const romanValues:Record<string,number>={I:1,V:5,X:10,L:50,C:100,D:500,M:1000};
export function spokenRomanHeadings(text:string,only?:string):string{
 return text.replace(romanHeadings,(match:string,heading:string,space:string,raw:string)=>{
  const roman=raw.normalize('NFKC').toUpperCase();
  if(raw!==raw.toUpperCase()||!roman||!/^M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/.test(roman))return match;
  if(only&&`${heading} ${roman}`.toLocaleLowerCase('vi')!==only)return match;
  const number=[...roman].reduce((sum,s,index)=>sum+(romanValues[s]<(romanValues[roman[index+1]]||0)?-romanValues[s]:romanValues[s]),0);
  return heading+space+numberVi(number);
 });
}
export function speechTokens(text:string):string[]{
 return spokenRomanHeadings(text.normalize('NFC')).toLocaleLowerCase('vi')
 .replace(/\b(\d{1,2})[/.](\d{1,2})(?:[/.](\d{4}))?\b/g,(_,d,m,y)=>numberVi(+d)+' tháng '+numberVi(+m)+(y?' năm '+numberVi(+y):''))
 .replace(/\b\d{1,6}\b/g,n=>numberVi(+n))
 .replace(/\bngàn\b/gu,'nghìn').replace(/\blẻ\b/gu,'linh')
 .match(/[\p{L}\p{N}]+/gu)||[];
}
export function resolveCue(cues:readonly NarrationCue[],phrase:string):NarrationCue|undefined {
 const wanted=speechTokens(phrase);if(!wanted.length)return;
 const tokens=cues.flatMap(c=>{const words=speechTokens(c.word);return words.map((word,index)=>({word,cue:c,index,count:words.length}));});
 for(let i=0;i<=tokens.length-wanted.length;i++)if(wanted.every((w,j)=>tokens[i+j].word===w)){
  const selected=tokens.slice(i,i+wanted.length).map(t=>t.cue),first=selected[0];
  const coarse=selected.some(c=>c.granularity==='sentence'||c.granularity==='utterance');
  const exactAnchor=coarse&&speechTokens(first.word).join(' ')===wanted.join(' ');
  const beginsInside=i>0&&tokens[i-1].cue===first;
  const estimated=beginsInside||selected.some(c=>!c.provenance||c.provenance==='estimate'||c.provenance!==first.provenance||c.audioHash!==first.audioHash)||(coarse&&!exactAnchor);
  const startToken=tokens[i],endToken=tokens[i+wanted.length-1];
  const position=(token:typeof startToken,after=false)=>{
   const cue=token.cue,end=cue.end;
   if(!['utterance','sentence'].includes(cue.granularity||'')||typeof end!=='number'||!Number.isFinite(end)||end<=cue.at)return after?end:cue.at;
   return Math.round(cue.at+(end-cue.at)*(token.index+Number(after))/token.count);
  };
  const at=coarse&&!exactAnchor?position(startToken)!:first.at;
  const end=coarse&&!exactAnchor?position(endToken,true):selected.at(-1)?.end;
  return {word:phrase,at,end,provenance:estimated?'estimate':first.provenance,granularity:exactAnchor?first.granularity:'phrase',audioHash:first.audioHash,anchor:!estimated&&exactAnchor?first.anchor:undefined,evidence:estimated?'Phrase location estimated by token fraction within its utterance span when available; no measured word boundary':first.evidence};
 }
}
export function estimatedCues(spoken:string,frames:number):NarrationCue[]{
 const words=spoken.split(/\s+/).filter(Boolean);
 return words.map((word,i)=>({word,at:Math.round(i/words.length*frames),provenance:'estimate',granularity:'token',evidence:'Uniform spacing over measured WAV duration; no measured word timing'}));
}
