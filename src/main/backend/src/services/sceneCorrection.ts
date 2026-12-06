import ts from 'typescript';
import {z} from 'zod';
import {writeFile,unlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {ask} from './agents/cli';
import {contentKey,type SceneContentContext} from './sceneContent';
import {activity} from './activity';
import {compileScene,patchScene,scenePatchSchema} from './sceneCode';
import type {Plan} from '../../../../shared/types';

const normalize=(s:string)=>s.normalize('NFC').replace(/\s+/g,' ').trim().toLocaleLowerCase('vi');

/** Fix a literal identifier split into sibling spans with static horizontal padding/margins. */
export function fixInlineSpacing(scene:Plan['scenes'][number],findings:{kind:string;component?:string;reason:string}[]){
 const source=scene.tsx;
 if(!source||!findings.length||!findings.every(i=>i.kind==='text'&&i.component==='foreground'&&/padding|spacing|khoảng (?:đệm|trống|hở|trắng|cách)/iu.test(i.reason)))return;
 const labels=(scene.screenText||[]).filter(text=>/^[\p{L}\d]+[\p{L}\d._/%-]*[._/%-][\p{L}\d._/%-]*$/u.test(text)&&findings.every(i=>i.reason.includes(text)));
 if(!labels.length)return;
 const file=ts.createSourceFile('scene.tsx',source,ts.ScriptTarget.ESNext,true,ts.ScriptKind.TSX);
 type Edit={start:number;end:number;value:string};
 const matches:Edit[][]=[];
 function visit(node:ts.Node){
  if(ts.isJsxElement(node)){
   const parts=node.children.filter(c=>!ts.isJsxText(c)||c.text.trim());
   const spans=parts.filter((c):c is ts.JsxElement=>ts.isJsxElement(c)&&c.openingElement.tagName.getText(file)==='span'&&c.children.length===1&&ts.isJsxText(c.children[0]));
   if(spans.length>=2&&spans.length===parts.length&&labels.includes(spans.map(s=>(s.children[0] as ts.JsxText).text.trim()).join(''))){
    const edits:Edit[]=[];
    for(const span of spans)for(const attr of span.openingElement.attributes.properties){
     if(!ts.isJsxAttribute(attr)||attr.name.getText(file)!=='style'||!attr.initializer||!ts.isJsxExpression(attr.initializer))continue;
     const style=attr.initializer.expression;if(!style||!ts.isObjectLiteralExpression(style))continue;
     for(const prop of style.properties){
      if(!ts.isPropertyAssignment(prop)||!ts.isIdentifier(prop.name)||!['padding','margin','paddingLeft','paddingRight','marginLeft','marginRight'].includes(prop.name.text))continue;
      const v=prop.initializer;if(!ts.isStringLiteral(v)&&!ts.isNumericLiteral(v))continue;
      if(!/^\d+(?:px)?(?: \d+(?:px)?){0,3}$/.test(v.text))continue;
      const lengths=ts.isNumericLiteral(v)?[v.text+'px']:v.text.split(' ');
      if(lengths.some(n=>parseInt(n)>0&&!n.endsWith('px')))continue;
      const [top,right=top,bottom=top,left=right]=lengths;
      const shorthand=['padding','margin'].includes(prop.name.text);
      if(shorthand?!parseInt(right)&&!parseInt(left):!parseInt(top))continue;
      edits.push({start:v.getStart(file),end:v.end,value:shorthand?JSON.stringify(top===bottom?top+' 0':top+' 0 '+bottom):'0'});
     }
    }
    matches.push(edits);
   }
  }
  ts.forEachChild(node,visit);
 }
 visit(file);
 if(matches.length!==1||!matches[0].length)return;
 let fixed=source;
 for(const e of matches[0].reverse())fixed=fixed.slice(0,e.start)+e.value+fixed.slice(e.end);
 return fixed;
}
export function reuseInlineLabelAudit(before:Plan['scenes'][number],after:Plan['scenes'][number],audit:{key:string;pass:boolean;issues:string[]}|undefined,findings:Parameters<typeof fixInlineSpacing>[1]){
 if(!audit?.pass||audit.issues.length||audit.key!==contentKey(before)||!after.tsx||
    before.line!==after.line||JSON.stringify(before.screenText)!==JSON.stringify(after.screenText)||
    fixInlineSpacing(before,findings)!==after.tsx)return;
 return {key:contentKey(after),pass:true,issues:[],priorKey:audit.key};
}

type Literal={start:number;end:number;text:string;kind:'text'|'string'|'head'|'middle'|'tail';attribute:boolean;context:string};
function literals(source:string){
 const file=ts.createSourceFile('scene.tsx',source,ts.ScriptTarget.ESNext,true,ts.ScriptKind.TSX),result:Literal[]=[];
 const visit=(n:ts.Node)=>{
  if(ts.isImportDeclaration(n)||ts.isExportDeclaration(n))return;
  if(ts.isJsxAttribute(n)&&/^(?:style|className|id|fill|stroke|d|viewBox|fontFamily|color|transform|filter|clipPath)$/.test(n.name.getText(file)))return;
  if(ts.isPropertyAssignment(n)&&['style','fontFamily','color','background','backgroundColor','transform','filter','className','id'].includes(n.name.getText(file)))return;
  const kind=ts.isJsxText(n)?'text':ts.isTemplateHead(n)?'head':ts.isTemplateMiddle(n)?'middle':ts.isTemplateTail(n)?'tail':ts.isStringLiteral(n)||ts.isNoSubstitutionTemplateLiteral(n)?'string':undefined;
  if(kind&&!(ts.isPropertyAssignment(n.parent)&&n.parent.name===n)){
   const text=(n as ts.StringLiteral).text;
   if(text.trim()&&/[\p{L}\d]/u.test(text)&&!/^#[\da-f]{3,8}$/i.test(text))result.push({start:n.getStart(file),end:n.end,text,kind,attribute:ts.isJsxAttribute(n.parent),context:ts.SyntaxKind[n.parent.kind]});
  }
  ts.forEachChild(n,visit);
 };visit(file);return result;
}
function renderLiteral(node:Literal,text:string){
 if(node.kind==='text')return text?'{'+JSON.stringify(text)+'}':'';
 const escaped=text.replace(/\\/g,'\\\\').replace(/`/g,'\\`').replace(/\$\{/g,'\\${');
 if(node.kind==='head')return '`'+escaped+'${';
 if(node.kind==='middle')return '}'+escaped+'${';
 if(node.kind==='tail')return '}'+escaped+'`';
 return node.attribute?'{'+JSON.stringify(text)+'}':JSON.stringify(text);
}

// Read adjacent JSX labels in display order, including punctuation-only spans
// and simple literal object lookups. TypeScript decodes JSX entities during emit.
function labelRuns(source:string){
 const js=ts.transpileModule(source,{compilerOptions:{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ESNext},fileName:'scene.tsx'}).outputText;
 const file=ts.createSourceFile('scene.js',js,ts.ScriptTarget.ESNext,true,ts.ScriptKind.JS);
 const labels=new Map<string,string>(),runs:string[]=[];
 for(const statement of file.statements)if(ts.isVariableStatement(statement)&&(statement.declarationList.flags&ts.NodeFlags.Const))
  for(const d of statement.declarationList.declarations)if(ts.isIdentifier(d.name)&&d.initializer&&ts.isObjectLiteralExpression(d.initializer))
   for(const p of d.initializer.properties)if(ts.isPropertyAssignment(p)&&ts.isIdentifier(p.name)&&ts.isStringLiteralLike(p.initializer))labels.set(d.name.text+'.'+p.name.text,p.initializer.text);
 function read(n:ts.Node):string|undefined{
  if(ts.isStringLiteralLike(n))return n.text;
  if(ts.isPropertyAccessExpression(n))return labels.get(n.getText(file));
  if(!ts.isCallExpression(n)||n.expression.getText(file)!=='React.createElement'||!ts.isStringLiteral(n.arguments[0]))return;
  const parts=n.arguments.slice(2).map(read);
  if(parts.length&&parts.every((s):s is string=>s!==undefined))return parts.join(' ');
 }
 function visit(n:ts.Node){if(ts.isCallExpression(n)){const words=read(n);if(words)runs.push(normalize(words));}ts.forEachChild(n,visit);}
 visit(file);return runs;
}

export async function updateApprovedWording(previous:Plan['scenes'][number],scene:Plan['scenes'][number]){
 const source=previous.tsx!;
 const oldTexts=previous.screenText||[],newTexts=scene.screenText||[];
 const screenPairs:{before:string;after:string}[]=[];
 if(oldTexts.length===newTexts.length){
  oldTexts.forEach((before,i)=>screenPairs.push({before,after:newTexts[i]}));
 }else{
  const kept=new Set(newTexts);
  const removed=oldTexts.filter(t=>!kept.has(t)),added=newTexts.filter(t=>!oldTexts.includes(t));
  removed.forEach((before,i)=>screenPairs.push({before,after:added[i]??''}));
 }
 const basePairs=[{before:previous.line,after:scene.line},...screenPairs]
  .filter(p=>p.before&&p.before!==p.after);
 const pairs=[...basePairs,...basePairs.flatMap(p=>{
  const upper=p.before.toLocaleUpperCase('vi');
  return upper!==p.before?[{before:upper,after:p.after?p.after.toLocaleUpperCase('vi'):''}]:[];
 })].sort((a,b)=>b.before.length-a.before.length);
 let corrected=source;
 const alternatives=[...new Set(pairs.map(p=>p.before))].map(text=>text.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
 const pattern=alternatives.length?new RegExp(alternatives.join('|'),'g'):undefined;
 // Change literal contents through the TS parser, preserving geometry and animation.
 const edits=literals(source).flatMap(node=>{
  if(!pattern)return [];
  const text=node.text.replace(pattern,matched=>pairs.find(p=>p.before===matched)!.after);
  return text===node.text?[]:[{node,text}];
 });
 for(const {node,text} of edits.sort((a,b)=>b.node.start-a.node.start))
  corrected=corrected.slice(0,node.start)+renderLiteral(node,text)+corrected.slice(node.end);
 const wordsIn=(tsx:string)=>[literals(tsx).map(node=>normalize(node.text)).join(' '),...labelRuns(tsx)].join('\n');
 const approvedPool=[scene.line,...newTexts].map(normalize).filter(Boolean).join(' ');
 const staleRemoved=oldTexts.filter(old=>!newTexts.includes(old)&&normalize(old)&&!approvedPool.includes(normalize(old)));
 const currentWords=wordsIn(corrected);
 const needsSemanticPatch=newTexts.length>oldTexts.length||
  newTexts.some(text=>normalize(text)&&!currentWords.includes(normalize(text)))||
  staleRemoved.some(old=>currentWords.includes(normalize(old)));
 if(needsSemanticPatch){
  const patch=await ask(scenePatchSchema,
   'Update only the displayed wording in this existing scene. Every supplied screenText entry must be represented, and any obsolete wording removed from screenText must be replaced or removed. Preserve the existing artwork, backgrounds, animation, duration, imports and unrelated code. Return unique exact search/replace pairs, never the full component.',
   {wordingExpansion:true,tsx:corrected,previous:{line:previous.line,screenText:oldTexts},approved:{line:scene.line,screenText:newTexts}},undefined,undefined,{effort:'high'});
  corrected=patchScene(corrected,patch.replacements);
  const candidateWords=wordsIn(corrected);
  if(newTexts.some(text=>normalize(text)&&!candidateWords.includes(normalize(text))))throw Error('Bản vá chưa chứa đầy đủ các dòng chữ được yêu cầu.');
 }
 await compileScene(corrected);
 return corrected;
}

// A reviewer can point at an exact percentage width in a decorative bar.
 // Drop only a uniquely identified, childless DOM bar. Charts with labels,
 // computed widths or ambiguous matches still require a semantic edit.
function disputedBars(source:string,issues:string[]){
 const file=ts.createSourceFile('scene.tsx',source,ts.ScriptTarget.ESNext,true,ts.ScriptKind.TSX);
 const bars:{width:string;start:number;end:number}[]=[];
 const visit=(node:ts.Node)=>{
  if(ts.isJsxSelfClosingElement(node)&&node.tagName.getText(file)==='div'&&ts.isJsxElement(node.parent)){
   for(const attr of node.attributes.properties){
    if(!ts.isJsxAttribute(attr)||attr.name.getText(file)!=='style'||!attr.initializer||!ts.isJsxExpression(attr.initializer))continue;
    const style=attr.initializer.expression;if(!style||!ts.isObjectLiteralExpression(style))continue;
    for(const prop of style.properties){
     if(ts.isPropertyAssignment(prop)&&prop.name.getText(file)==='width'&&ts.isStringLiteral(prop.initializer))
      bars.push({width:prop.initializer.text,start:node.getStart(file),end:node.end});
    }
   }
  }
  ts.forEachChild(node,visit);
 };
 visit(file);
 const spans=new Map<number,number>();
 for(const issue of issues){
  if(!/biểu đồ|thanh đo|numerical chart|progress bar/iu.test(issue))return;
  const match=/\bwidth\s*:\s*['"](\d+(?:[.,]\d+)?%)['"]/i.exec(issue);
  const targets=bars.filter(b=>b.width===match?.[1]);if(targets.length!==1)return;
  spans.set(targets[0].start,targets[0].end);
 }
 if(!spans.size)return;
 let result=source;
 for(const [start,end] of [...spans].sort(([a],[b])=>b-a))result=result.slice(0,start)+result.slice(end);
 return result;
}

export async function correctSceneText(scene:Plan['scenes'][number],issues:string[],context?:SceneContentContext){
 const source=scene.tsx||'',approved={line:scene.line,screenText:scene.screenText},allowed=[scene.line,...scene.screenText||[]].map(normalize);
 const findings=normalize(issues.join(' '));
 const contextRepair=/lược bỏ|bỏ sót|thiếu (?:điều kiện|phạm vi|chủ thể|từ|đơn vị)|phủ định|qualifier|negation|missing|omitt/iu.test(findings);
 const candidates=literals(source).filter(n=>normalize(n.text).length>=2&&findings.includes(normalize(n.text))&&!allowed.some(a=>a.includes(normalize(n.text))));
 return activity('Đang sửa chữ và dữ kiện cảnh '+scene.sceneId,63,async()=>{
  if(context){
   const patch=await ask(scenePatchSchema,
    'Correct ONLY the identified factual defects using small exact unique search/replace edits. The current request authorizes additional visual explanations, tables and queue states beyond narration, provided original evidence supports them. The request is not factual evidence. Preserve requested source-backed labels and intermediate values; do not delete them merely because they are not spoken. Verify calculations and state transitions against the evidence. Preserve qualifiers, animation, timing, geometry, colors, layout and imports. Return replacements against the supplied TSX.',
    {approved,context,issues,tsx:source},undefined,undefined,{effort:'medium',role:'scene'});
   const corrected=patchScene(source,patch.replacements);
   if(corrected===source)throw Error('Bản sửa không thay đổi nội dung bị báo lỗi');
   await compileScene(corrected);return corrected;
  }
  // A separately quoted, extra static caption can be removed without asking
  // a model to rewrite the module. Keep partial claims and numeric labels
  // on the semantic correction path so their qualifiers are preserved.
  const quotedExtras=candidates.filter(n=>n.kind==='text'&&!/\d/.test(n.text)&&
   !allowed.some(a=>a&&normalize(n.text).includes(a))&&
   issues.some(issue=>normalize(issue).includes('"'+normalize(n.text)+'"')));
  if(!contextRepair&&quotedExtras.length&&issues.every(issue=>quotedExtras.some(n=>normalize(issue).includes('"'+normalize(n.text)+'"')))){
   let corrected=source;
   for(const n of quotedExtras.sort((a,b)=>b.start-a.start))corrected=corrected.slice(0,n.start)+corrected.slice(n.end);
   await compileScene(corrected);
   return corrected;
  }
  const withoutBar=disputedBars(source,issues);
  if(withoutBar){await compileScene(withoutBar);return withoutBar;}
  if(!contextRepair&&candidates.length){
   let feedback='';
   for(let attempt=0;attempt<2;attempt++){
    const patch=await ask(z.object({edits:z.array(z.object({nodeId:z.number().int().positive(),text:z.string().max(1200)})).min(1).max(12)}),
     'Correct only the independently identified wording defects. Choose literal node IDs from candidates. text must be empty (delete the label) OR a verbatim substring of approved narration/screenText, preserving factual qualifiers. Do not invent labels, prefixes, classifications or source titles. Preserve approved numeric values and units when removing an unauthorized prefix. If the node is only an unsupported prefix before a dynamic value, delete the prefix instead of copying the following numeric value into it. Do not return TSX, search blocks or style edits. The backend edits only those literal nodes, retaining layout and animation. Prefer deleting an unsupported optional heading over introducing new words.',
     {approved,issues,candidates:candidates.map((n,i)=>({id:i+1,text:n.text,kind:n.kind,context:n.context})),feedback},undefined,undefined,{effort:'medium'});
    try{
     const ids=new Set<number>(),edits=patch.edits.map(edit=>{
      const node=candidates[edit.nodeId-1];if(!node||ids.has(edit.nodeId))throw Error('ID chữ cần khớp một nút duy nhất');ids.add(edit.nodeId);
      const text=edit.text.trim()?edit.text:'';
      if(text&&!allowed.some(a=>a.includes(normalize(text))))throw Error('Chữ thay thế chưa được duyệt: '+text);
      return {...node,replacement:renderLiteral(node,text)};
     }).sort((a,b)=>b.start-a.start);
     let tsx=source;for(const edit of edits)tsx=tsx.slice(0,edit.start)+edit.replacement+tsx.slice(edit.end);
     if(tsx===source)throw Error('Bản sửa chữ không thay đổi nội dung bị báo lỗi');
     await compileScene(tsx);return tsx;
    }catch(e){if(attempt)throw e;feedback=(e as Error).message+' Chỉ dùng ID hiện có và chữ nguyên văn trong approved hoặc xóa nhãn.';}
   }
  }
  // Computed wording can need a code edit. Send readable TSX as a file instead
  // of a many-thousand-character escaped line inside JSON.
  const file=path.join(tmpdir(),'studio-scene-correction-'+crypto.randomUUID()+'.tsx');
  try{
   await writeFile(file,source,{flag:'wx'});
   const patch=await ask(z.object({replacements:z.array(z.object({search:z.string().min(1).max(800),replace:z.string().max(800)})).min(1).max(12)}),
    'Read the attached TSX file. Correct ONLY the identified factual wording with small exact unique search/replace edits. Preserve animation, timing, geometry, colors, layout and imports. Use approved wording. When a qualifier/negation is missing, restore it visibly wherever its claim appears, including independently mounted panels. An approved substring can still be misleading alone. Restore a shared qualifier in an existing persistent label, or repeat it in each applicable panel; an unused constant or comment does not count. Do not merely delete headings or empty the qualifier label while leaving the claim unconditional. Remove an optional unsupported claim only if that resolves the defect. Do not rewrite the component or invent new factual labels.',{approved,issues},undefined,[file],{effort:'high',role:'scene'});
   const tsx=patchScene(source,patch.replacements);if(tsx===source)throw Error('Bản sửa chữ không thay đổi nội dung bị báo lỗi');await compileScene(tsx);return tsx;
  }finally{await unlink(file).catch(()=>{});}
 },issues.join(' · '));
}
