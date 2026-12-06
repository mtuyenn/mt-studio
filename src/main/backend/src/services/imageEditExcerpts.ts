import ts from 'typescript';

/** Exact excerpts needed to replace a raster layer without sending the rest of its animation. */
export function imageSceneExcerpts(source:string){
 const file=ts.createSourceFile('scene.tsx',source,ts.ScriptTarget.ESNext,true,ts.ScriptKind.TSX);
 const tags:{name:string;node:ts.JsxElement|ts.JsxSelfClosingElement}[]=[],variables:ts.VariableDeclaration[]=[];
 const imageNames=new Set(['img']);
 let exportStart:number|undefined;
 const visit=(node:ts.Node)=>{
  if(ts.isImportDeclaration(node)&&ts.isStringLiteral(node.moduleSpecifier)&&node.moduleSpecifier.text==='remotion'){
   const bindings=node.importClause?.namedBindings;
   if(bindings&&ts.isNamespaceImport(bindings))imageNames.add(bindings.name.text+'.Img');
   if(bindings&&ts.isNamedImports(bindings))for(const part of bindings.elements)
    if((part.propertyName||part.name).text==='Img')imageNames.add(part.name.text);
  }
  if(ts.isJsxElement(node)||ts.isJsxSelfClosingElement(node))
   tags.push({name:(ts.isJsxElement(node)?node.openingElement:node).tagName.getText(file),node});
  if(ts.isVariableDeclaration(node)&&ts.isIdentifier(node.name))variables.push(node);
  if(ts.isFunctionDeclaration(node)&&node.modifiers?.some(m=>m.kind===ts.SyntaxKind.DefaultKeyword))exportStart=node.getStart(file);
  ts.forEachChild(node,visit);
 };visit(file);
 const direct=tags.filter(tag=>imageNames.has(tag.name));
 if(!direct.length)return;
 const ranges:{start:number;end:number}[]=[{start:0,end:Math.min(source.length,1500)}];
 const add=(start:number,end:number,margin=450)=>{
  const left=Math.max(0,start-margin),right=Math.min(source.length,end+margin);
  const first=Math.max(left-160,source.lastIndexOf('\n',left)+1);
  const newline=source.indexOf('\n',right);
  const last=Math.min(source.length,right+160,newline<0?source.length:newline);
  ranges.push({start:first,end:last});
 };
 const referenced=new Set<string>();
 for(const {node} of direct){
  add(node.getStart(file),node.end);
  // Include invocations of local image/crop components in their actual scene context.
  for(let parent=node.parent;parent;parent=parent.parent){
   const name=(ts.isVariableDeclaration(parent)||ts.isFunctionDeclaration(parent))&&parent.name&&ts.isIdentifier(parent.name)?parent.name.text:undefined;
   const calls=name?tags.filter(tag=>tag.name===name):[];
   if(!calls.length)continue;
   for(const {node:call} of calls)add(call.getStart(file),call.end);
   break;
  }
 }
 if(exportStart!==undefined)add(exportStart,exportStart+100,180);
 const excerptText=ranges.map(({start,end})=>source.slice(start,end)).join('\n');
 for(const word of excerptText.matchAll(/[\p{L}_$][\p{L}\d_$]*/gu))referenced.add(word[0]);
 for(const node of variables){
  if(!referenced.has(node.name.getText(file))||node.end-node.getStart(file)>420)continue;
  const statement=node.parent.parent;
  if(ts.isVariableStatement(statement)&&statement.end-statement.getStart(file)<=480)add(statement.getStart(file),statement.end,0);
 }
 const merged:{start:number;end:number}[]=[];
 for(const range of ranges.sort((a,b)=>a.start-b.start)){
  const last=merged.at(-1);
  if(last&&range.start<=last.end+40)last.end=Math.max(last.end,range.end);
  else merged.push(range);
 }
 const excerpts=merged.map(({start,end})=>({line:source.slice(0,start).split('\n').length,code:source.slice(start,end)}));
 if(excerpts.reduce((size,part)=>size+part.code.length,0)>=source.length*.7)return;
 return excerpts;
}
