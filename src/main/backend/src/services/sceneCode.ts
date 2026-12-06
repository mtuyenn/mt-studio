import {transform} from 'esbuild';
import ts from 'typescript';
import {Easing} from 'remotion';
import {z} from 'zod';
const supportedEasing=new Set(Object.getOwnPropertyNames(Easing).filter(name=>typeof Reflect.get(Easing,name)==='function'));
export const scenePatchSchema=z.object({replacements:z.array(z.object({
 search:z.string().min(1).max(1400),replace:z.string().max(2800),
})).min(1).max(12)});
const allowed=new Set(['@studio/video','react','remotion','@remotion/shapes','@remotion/paths','@remotion/layout-utils','@remotion/rough-notation','@remotion/transitions',...['fade','slide','wipe','flip','clock-wipe'].map(name=>'@remotion/transitions/'+name)]);
export function patchScene(source:string,replacements:{search:string;replace:string}[]){
 for(const {search,replace} of replacements){
  const first=source.indexOf(search);
  if(!search||first<0||source.indexOf(search,first+search.length)>=0)throw Error('Đoạn mã cần sửa phải khớp đúng một vị trí trong cảnh hiện tại.');
  source=source.slice(0,first)+replace+source.slice(first+search.length);
 }
 return source;
}
/** Anchor insertion to an existing JSX child. All bytes of the original scene are retained. */
export function insertUnderlay(source:string,before:string,jsx:string){
 const anchor=before.trimStart();
 const at=source.indexOf(anchor);
 if(!anchor||at<0||source.indexOf(anchor,at+1)>=0)throw Error('Mốc chèn nền phải khớp đúng một vị trí trong cảnh.');
 const file=ts.createSourceFile('scene.tsx',source,ts.ScriptTarget.ESNext,true,ts.ScriptKind.TSX);
 function isChild(node:ts.Node):boolean{
  if(node.parent&&(ts.isJsxElement(node.parent)||ts.isJsxFragment(node.parent))&&
     node.parent.children.some(child=>child===node)&&!ts.isJsxText(node)&&node.getStart(file)===at)return true;
  return ts.forEachChild(node,child=>isChild(child)||undefined)===true;
 }
 if(!isChild(file))throw Error('Mốc chèn nền phải bắt đầu ở một phần tử JSX hoặc chú thích JSX của cảnh.');
 const layer=ts.createSourceFile('layer.tsx',jsx.trim(),ts.ScriptTarget.ESNext,true,ts.ScriptKind.TSX);
 const statement=layer.statements[0];
 if(layer.statements.length!==1||!ts.isExpressionStatement(statement)||
    !(ts.isJsxElement(statement.expression)||ts.isJsxSelfClosingElement(statement.expression)||ts.isJsxFragment(statement.expression))||
    statement.expression.getText(layer)!==jsx.trim())throw Error('Lớp nền phải là một phần tử hoặc fragment JSX độc lập.');
 return source.slice(0,at)+jsx.trim()+'\n'+source.slice(at);
}

const compiled=new Map<string,string>();
export async function compileScene(source:string){
 const cached=compiled.get(source);if(cached)return cached;
 const file=ts.createSourceFile('scene.tsx',source,ts.ScriptTarget.ESNext,true,ts.ScriptKind.TSX);
 const revealNames=new Set<string>();
 const easingNames=new Set<string>();
 for(const statement of file.statements){
  if(!ts.isImportDeclaration(statement)||!ts.isStringLiteral(statement.moduleSpecifier))continue;
  const module=statement.moduleSpecifier.text;
  const names=module==='@studio/video'?revealNames:module==='remotion'?easingNames:undefined;
  if(!names)continue;
  const api=module==='remotion'?'Easing':'Reveal';
  const imports=statement.importClause?.namedBindings;
  if(imports&&ts.isNamespaceImport(imports))names.add(imports.name.text+'.'+api);
  if(imports&&ts.isNamedImports(imports))for(const item of imports.elements)
   if((item.propertyName||item.name).text===api)names.add(item.name.text);
 }
 const visit=(n:ts.Node)=>{
  if((ts.isPropertyAccessExpression(n)||ts.isElementAccessExpression(n))&&easingNames.has(n.expression.getText(file))){
   const name=ts.isPropertyAccessExpression(n)?n.name.text:ts.isStringLiteralLike(n.argumentExpression)?n.argumentExpression.text:undefined;
   if(name&&!supportedEasing.has(name))throw Error('Remotion Easing.'+name+' is unavailable. Use a supported easing: '+[...supportedEasing].join(', ')+'. Use Easing.poly(4) for quartic curves.');
  }
  if((ts.isJsxOpeningElement(n)||ts.isJsxSelfClosingElement(n))&&revealNames.has(n.tagName.getText(file))){
   for(const attr of n.attributes.properties){
    if(!ts.isJsxAttribute(attr)||!['from','frames','distance'].includes(attr.name.getText(file)))continue;
    const value=attr.initializer;
    let literal=value&&ts.isJsxExpression(value)?value.expression:value;
    while(literal&&(ts.isAsExpression(literal)||ts.isParenthesizedExpression(literal)||ts.isTypeAssertionExpression(literal)))literal=literal.expression;
    if(!literal||ts.isStringLiteral(literal)||[ts.SyntaxKind.TrueKeyword,ts.SyntaxKind.FalseKeyword,ts.SyntaxKind.NullKeyword].includes(literal.kind))
     throw Error('API @studio/video Reveal.'+attr.name.getText(file)+' requires a number, received '+attr.getText(file)+'. from = start frame (default 0), frames = entrance length (default 16), distance = travel pixels (default 36). Choose numeric timing according to this scene.');
   }
  }
  if(ts.isImportDeclaration(n)||ts.isExportDeclaration(n)){const module=n.moduleSpecifier;if(module&&(!ts.isStringLiteral(module)||!allowed.has(module.text)))throw Error('Thư viện cảnh chưa được hỗ trợ. Có thể dùng: '+[...allowed].join(', ')+'. Tài nguyên được truyền qua mediaUrl.');}
  if(ts.isCallExpression(n)&&(n.expression.kind===ts.SyntaxKind.ImportKeyword||(ts.isIdentifier(n.expression)&&['require','eval','Function','fetch'].includes(n.expression.text))))throw Error('Cảnh chỉ dựng hình; không chạy import động, mạng hoặc eval.');
  ts.forEachChild(n,visit);};visit(file);
 const result=await transform(source,{loader:'tsx',format:'cjs',jsx:'automatic',target:'es2022'});compiled.set(source,result.code);return result.code;
}
