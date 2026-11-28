import ts from 'typescript';
import {z} from 'zod';
import {ask,model} from './agents/cli';
import {fingerprint} from './artifacts';
import {activity} from './activity';
import type {Plan} from '../../../../shared/types';
const sceneContentInstructions='Inspect candidate scene strings BEFORE full-video rendering. Approved narration and screenText are the only authorized factual wording. Flag any additional factual claim, quantitative value, rate, date, performance claim, legal scope/condition or misleading numerical chart introduced in candidate strings/code. Source facts explain meaning but do not authorize new labels that were not in the approved wording. Harmless labels, neutral illustration, typography, styling and code strings are allowed. Do not report aesthetics. Return exact problematic wording and why. Computed/template strings may combine into factual labels: inspect their context.';
export function sceneWords(source:string){
 const file=ts.createSourceFile('scene.tsx',source,ts.ScriptTarget.ESNext,true,ts.ScriptKind.TSX),words=new Set<string>();
 const visit=(n:ts.Node)=>{
  if(ts.isImportDeclaration(n)||ts.isExportDeclaration(n))return;
  if(ts.isJsxAttribute(n)||ts.isPropertyAssignment(n)&&['style','fontFamily','color','background','backgroundColor','transform','filter','className','id'].includes(n.name.getText(file)))return;
  if(ts.isJsxText(n)||ts.isStringLiteral(n)||ts.isNoSubstitutionTemplateLiteral(n)||ts.isTemplateHead(n)||ts.isTemplateMiddle(n)||ts.isTemplateTail(n)){
   const value=(ts.isJsxText(n)?n.getText(file):n.text).replace(/\s+/g,' ').trim();
   if(value&&!/^#[\da-f]{3,8}$/i.test(value)&&(/[\p{L}\d]/u.test(value))&&!/^(?:https?:|\/media\/|rgba?\(|translate|scale\(|[Mm]\d)/.test(value))words.add(value);
  }
  if(ts.isJsxExpression(n)&&n.expression&&ts.isNumericLiteral(n.expression))words.add(n.expression.text);
  ts.forEachChild(n,visit);
 };visit(file);return [...words];
}
export function contentKey(scene:Plan['scenes'][number],facts:Plan['facts']){return fingerprint({version:'scene-claims-v2',model,instructions:sceneContentInstructions,tsx:scene.tsx,line:scene.line,screenText:scene.screenText,facts});}
function dynamicText(source:string){
 const file=ts.createSourceFile('scene.tsx',source,ts.ScriptTarget.ESNext,true,ts.ScriptKind.TSX);
 const visit=(n:ts.Node):boolean=>{
  if(ts.isJsxAttribute(n))return false;
  if(ts.isJsxExpression(n)&&n.expression&&!ts.isStringLiteral(n.expression)&&!ts.isNumericLiteral(n.expression))return true;
  return ts.forEachChild(n,c=>visit(c)||undefined)===true;
 };return visit(file);
}
export async function checkSceneContent(scene:Plan['scenes'][number],facts:Plan['facts']){
 const allowed=[scene.line,...scene.screenText||[]].map(s=>s.normalize('NFC').replace(/\s+/g,' ').trim());
 const extra=sceneWords(scene.tsx||'').filter(s=>!allowed.some(a=>a.includes(s)));
 if(!extra.length&&!dynamicText(scene.tsx||''))return {key:contentKey(scene,facts),pass:true,issues:[]};
 const result=await activity('Đang kiểm tra chữ và dữ kiện trong cảnh '+scene.sceneId,63,()=>ask(z.object({issues:z.array(z.string())}),
 sceneContentInstructions,
 {approved:{line:scene.line,screenText:scene.screenText},candidateStrings:extra,tsx:scene.tsx}));
 return {key:contentKey(scene,facts),pass:!result.issues.length,issues:result.issues};
}
