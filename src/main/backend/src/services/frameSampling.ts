import ts from 'typescript';
import {resolveCue} from '../../../../shared/narration';
import type {Clip} from '../../../../shared/types';

const coarse=new Set(['utterance','sentence','phrase']);
export function reviewTiming(clip:Clip){
 const phrases=new Set((clip.sounds||[]).flatMap(s=>s.word?[s.word]:[]));
 const tree=ts.createSourceFile('scene.tsx',clip.tsx||'',ts.ScriptTarget.ESNext,true,ts.ScriptKind.TSX);
 const visit=(node:ts.Node)=>{
  if(ts.isCallExpression(node)){
   const name=ts.isIdentifier(node.expression)?node.expression.text:ts.isPropertyAccessExpression(node.expression)?node.expression.name.text:'';
   const first=node.arguments[0];if(['cueFrame','resolveCue'].includes(name)&&first&&ts.isStringLiteralLike(first))phrases.add(first.text);
  }
  ts.forEachChild(node,visit);
 };visit(tree);
 const cues=clip.cues||[];
 return {cues:cues.filter(c=>coarse.has(c.granularity||'')),referencedCues:[...phrases].flatMap(phrase=>{const cue=resolveCue(cues,phrase);return cue?[cue]:[];}),estimatedTokenCount:cues.filter(c=>c.granularity==='token').length,wordCueCount:cues.filter(c=>c.granularity==='word'||!c.granularity).length};
}
export function mixedSceneTiming(clip:Clip,music:Clip[]){
 const end=clip.start+clip.duration;
 const mixedEffects=music.filter(effect=>effect.sfx&&effect.duration>0&&effect.start<end&&effect.start+effect.duration>clip.start)
  .map(effect=>({label:effect.label,phrase:effect.cuePhrase,startFrame:effect.start,localStartFrame:effect.start-clip.start,
   frames:effect.duration,volume:effect.volume,alignment:effect.cueTiming?.provenance}));
 return {...reviewTiming(clip),mixedEffects};
}
export function cueReviewFrames(clip:Clip,fps=30){
 const timing=reviewTiming(clip),cues=clip.cues||[];
 // A word boundary alone does not establish a visual change. Sample coarse
 // anchors, actual literal resolver calls, SFX, and cue-map bounds instead of
 // creating hundreds of images just because a provider returned word timings.
 const at=[...timing.cues,...timing.referencedCues,...(cues.length?[cues[0],cues.at(-1)!]:[])].map(c=>c.at);
 for(const sound of clip.sounds||[])at.push(resolveCue(cues,sound.word||'')?.at??Math.round(sound.at*fps));
 return [...new Set(at.flatMap(frame=>[frame-8,frame,frame+8]))];
}
