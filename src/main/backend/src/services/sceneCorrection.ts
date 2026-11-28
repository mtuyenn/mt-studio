import ts from 'typescript';
import {z} from 'zod';
import {writeFile,unlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {ask} from './agents/cli';
import {activity} from './activity';
import {compileScene,patchScene} from './sceneCode';
import type {Plan} from '../../../../shared/types';

const normalize=(s:string)=>s.normalize('NFC').replace(/\s+/g,' ').trim().toLocaleLowerCase('vi');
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

export async function correctSceneText(scene:Plan['scenes'][number],issues:string[]){
 const source=scene.tsx||'',approved={line:scene.line,screenText:scene.screenText},allowed=[scene.line,...scene.screenText||[]].map(normalize);
 const findings=normalize(issues.join(' '));
 const candidates=literals(source).filter(n=>normalize(n.text).length>=2&&findings.includes(normalize(n.text))&&!allowed.some(a=>a.includes(normalize(n.text))));
 return activity('Đang sửa chữ và dữ kiện cảnh '+scene.sceneId,63,async()=>{
  // A separately quoted, extra static caption can be removed without asking
  // a model to rewrite the module. Keep partial claims and numeric labels
  // on the semantic correction path so their qualifiers are preserved.
  const quotedExtras=candidates.filter(n=>n.kind==='text'&&!/\d/.test(n.text)&&
   !allowed.some(a=>a&&normalize(n.text).includes(a))&&
   issues.some(issue=>normalize(issue).includes('"'+normalize(n.text)+'"')));
  if(quotedExtras.length&&issues.every(issue=>quotedExtras.some(n=>normalize(issue).includes('"'+normalize(n.text)+'"')))){
   let corrected=source;
   for(const n of quotedExtras.sort((a,b)=>b.start-a.start))corrected=corrected.slice(0,n.start)+corrected.slice(n.end);
   await compileScene(corrected);
   return corrected;
  }
  const withoutBar=disputedBars(source,issues);
  if(withoutBar){await compileScene(withoutBar);return withoutBar;}
  if(candidates.length){
   let feedback='';
   for(let attempt=0;attempt<2;attempt++){
    const patch=await ask(z.object({edits:z.array(z.object({nodeId:z.number().int().positive(),text:z.string().max(1200)})).min(1).max(12)}),
     'Correct only the independently identified wording defects. Choose literal node IDs from candidates. text must be empty (delete the label) OR a verbatim substring of approved narration/screenText, preserving factual qualifiers. Do not invent labels, prefixes, classifications or source titles. Preserve approved numeric values and units when removing an unauthorized prefix. If the node is only an unsupported prefix before a dynamic value, delete the prefix instead of copying the following numeric value into it. Do not return TSX, search blocks or style edits. The backend edits only those literal nodes, retaining layout and animation. Prefer deleting an unsupported optional heading over introducing new words.',
     {approved,issues,candidates:candidates.map((n,i)=>({id:i+1,text:n.text,kind:n.kind,context:n.context})),feedback});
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
    'Read the attached TSX file. Correct ONLY the identified factual wording with small exact unique search/replace edits. Preserve animation, timing, geometry, colors, layout and imports. Remove unsupported labels or use only approved wording. Do not rewrite the component or invent new factual labels.',{approved,issues},undefined,[file]);
   const tsx=patchScene(source,patch.replacements);if(tsx===source)throw Error('Bản sửa chữ không thay đổi nội dung bị báo lỗi');await compileScene(tsx);return tsx;
  }finally{await unlink(file).catch(()=>{});}
 },issues.join(' · '));
}
