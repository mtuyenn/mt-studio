import {transform} from 'esbuild';
import ts from 'typescript';
const allowed=new Set(['react','remotion','@remotion/shapes']);
export async function compileScene(source:string){
 const file=ts.createSourceFile('scene.tsx',source,ts.ScriptTarget.ESNext,true,ts.ScriptKind.TSX);
 const visit=(n:ts.Node)=>{if(ts.isImportDeclaration(n)||ts.isExportDeclaration(n)){const module=n.moduleSpecifier;if(module&&(!ts.isStringLiteral(module)||!allowed.has(module.text)))throw Error('Cảnh chỉ nhập thư viện React, remotion và @remotion/shapes; tài nguyên được truyền qua mediaUrl.');}
  if(ts.isCallExpression(n)&&(n.expression.kind===ts.SyntaxKind.ImportKeyword||(ts.isIdentifier(n.expression)&&['require','eval','Function','fetch'].includes(n.expression.text))))throw Error('Cảnh chỉ dựng hình; không chạy import động, mạng hoặc eval.');
  ts.forEachChild(n,visit);};visit(file);
 const result=await transform(source,{loader:'tsx',format:'cjs',jsx:'automatic',target:'es2022'});return result.code;
}
