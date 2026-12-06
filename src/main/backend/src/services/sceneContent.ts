import ts from 'typescript';
import {transform} from 'esbuild';
import {z} from 'zod';
import {ask,model} from './agents/cli';
import {fingerprint} from './artifacts';
import {activity} from './activity';
import type {Plan,Detail} from '../../../../shared/types';
import {sourcePassages,relevantPassages,type SourcePassage} from './repairSources';
export interface SceneContentContext {request:string;evidence:SourcePassage[]}
export function sceneContentContext(d:Detail,scene:Plan['scenes'][number]):SceneContentContext|undefined{
 const request=d.state.request?.instruction||d.state.postrepair?.request?.instruction;
 if(!request)return;
 const evidence=relevantPassages(sourcePassages(d.sources),[scene.line,...scene.screenText||[],request,...sceneWords(scene.tsx||'')]);
 return {request,evidence};
}
const sceneContentInstructions='Inspect candidate scene strings BEFORE full-video rendering. Approved narration and screenText are the only authorized factual wording. Flag any additional factual claim, quantitative value, rate, date, performance claim, legal scope/condition or misleading numerical chart introduced in candidate strings/code. Source facts explain meaning but do not authorize new labels that were not in the approved wording. Harmless labels, neutral illustration, typography, styling and code strings are allowed. Do not report aesthetics. Return exact problematic wording and why. Computed/template strings may combine into factual labels: inspect their context. Judge actual rendered JSX text and props in display order. Unused variables, unused helper components, comments and styling never supply a missing qualifier to the visible claim. Dropping a negation, if/unless clause, eligibility condition or numeric unit changes meaning even when the remaining words are an approved substring. Treat a number and percent sign split across adjacent JSX nodes as one percentage when their value is unchanged.';
const ignoredProps=new Set(['style','fontFamily','color','background','backgroundColor','transform','transformOrigin','filter','backdropFilter','className','id','key','extrapolateLeft','extrapolateRight','display','position','flexDirection','flexWrap','alignItems','justifyContent','alignSelf','textAlign','textTransform','textDecoration','whiteSpace','wordBreak','overflow','overflowWrap','objectFit','objectPosition','pointerEvents','boxSizing','border','borderTop','borderBottom','borderLeft','borderRight','borderRadius','boxShadow','textShadow','mixBlendMode','isolation','willChange','strokeLinecap','strokeLinejoin','strokeDasharray','fillRule','clipRule','preserveAspectRatio','textAnchor','dominantBaseline','vectorEffect','fontWeight','fontStyle','fontVariantNumeric','gridTemplateColumns','gridTemplateRows','WebkitLineClamp','WebkitBoxOrient','fill','stroke','d','points','viewBox','xmlns']);
const pureStyleToken=/^(?:Be Vietnam Pro|Montserrat|Playfair Display|sans-serif|serif|monospace|clamp|extend|identity|nowrap|pre-wrap|break-word|anywhere|uppercase|lowercase|capitalize|none|solid|dashed|dotted|center|flex-start|flex-end|space-between|space-around|space-evenly|stretch|baseline|row|column|row-reverse|column-reverse|absolute|relative|fixed|hidden|visible|cover|contain|round|butt|square|miter|bevel|evenodd|nonzero|bold|normal|italic|tabular-nums|linearGradient|radialGradient|-?\d+(?:\.\d+)?(?:px|rem|em|vh|vw|deg|rad|turn|s|ms))$/i;
const technicalString=/^(?:string|number|boolean|function|object|undefined|symbol|bigint)$|^(?:['"][\w\s-]+['"]\s*,\s*)+(?:[\w-]+\s*,\s*)*(?:sans-serif|serif|monospace|system-ui)$/i;
function localComponentNames(file:ts.SourceFile){
 const names=new Set<string>();
 const collect=(node:ts.Node)=>{
  if(ts.isFunctionDeclaration(node)&&node.name&&/^[A-Z]/.test(node.name.text))names.add(node.name.text);
  if(ts.isVariableStatement(node))for(const d of node.declarationList.declarations)
   if(ts.isIdentifier(d.name)&&/^[A-Z]/.test(d.name.text))names.add(d.name.text);
  ts.forEachChild(node,collect);
 };
 collect(file);
 return names;
}
function isVisibleJsxAttr(attr:ts.JsxAttribute,file:ts.SourceFile,localComponents:ReadonlySet<string>){
 const name=attr.name.getText(file);
 if(ignoredProps.has(name)||/^data-|^aria-hidden$/i.test(name))return false;
 if(['value','defaultValue','placeholder'].includes(name))return true;
 const open=attr.parent?.parent;
 const tag=open&&(ts.isJsxOpeningElement(open)||ts.isJsxSelfClosingElement(open))?open.tagName.getText(file):'';
 return localComponents.has(tag);
}
export function sceneWords(source:string){
 const file=ts.createSourceFile('scene.tsx',source,ts.ScriptTarget.ESNext,true,ts.ScriptKind.TSX),words=new Set<string>();
 const localComponents=localComponentNames(file);
 const visit=(n:ts.Node)=>{
  if(ts.isImportDeclaration(n)||ts.isExportDeclaration(n))return;
  if(ts.isJsxAttribute(n)&&!isVisibleJsxAttr(n,file,localComponents))return;
  if(ts.isPropertyAssignment(n)&&ignoredProps.has(n.name.getText(file).replace(/^['"]|['"]$/g,'')))return;
  if(ts.isVariableDeclaration(n)&&n.type&&/CSSProperties/.test(n.type.getText(file)))return;
  if(ts.isCallExpression(n)){
   const callee=ts.isIdentifier(n.expression)?n.expression.text:ts.isPropertyAccessExpression(n.expression)?n.expression.name.text:'';
   if(callee==='cueFrame'||callee==='resolveCue'){for(const arg of n.arguments.slice(1))visit(arg);return;}
  }
  if(ts.isJsxText(n)||ts.isStringLiteral(n)||ts.isNoSubstitutionTemplateLiteral(n)||ts.isTemplateHead(n)||ts.isTemplateMiddle(n)||ts.isTemplateTail(n)){
   const value=(ts.isJsxText(n)?n.getText(file):n.text).replace(/\s+/g,' ').trim();
   const inJsxChild=ts.isJsxText(n)||ts.isJsxExpression(n.parent)||ts.isJsxAttribute(n.parent);
   if(value&&!/^#[\da-f]{3,8}$/i.test(value)&&(/[\p{L}\d]/u.test(value))&&!/^(?:https?:|\/media\/|rgba?\(|hsla?\(|linear-gradient\(|radial-gradient\(|translate|scale\(|rotate\(|cubic-bezier\(|[Mm]\s*-?\d)/.test(value)&&(inJsxChild||(!pureStyleToken.test(value)&&!technicalString.test(value))))words.add(value);
  }
  if(ts.isJsxExpression(n)&&n.expression&&ts.isNumericLiteral(n.expression))words.add(n.expression.text);
  ts.forEachChild(n,visit);
 };visit(file);return [...words];
}
const requestedContentInstructions='The current request may authorize new explanatory tables, diagrams, formulas and labels beyond the existing narration. Verify each additional factual value and relationship against the supplied original evidence and executed code. A creative request establishes scope, not factual truth. Source-backed requested details may appear visually without being spoken. Flag incorrect, unsupported or out-of-scope claims, including incorrect intermediate states. Preserve factual qualifiers. Judge the candidate against the actual request and evidence instead of requiring every visible value to repeat the narration.';
export function contentKey(scene:Plan['scenes'][number],context?:SceneContentContext){return fingerprint({version:'scene-claims-v11',model,effort:'high',fixedEffort:process.env.AGY_FIXED_EFFORT==='1',instructions:context?requestedContentInstructions:sceneContentInstructions,context,tsx:scene.tsx,line:scene.line,screenText:scene.screenText});}

// Only for reading by the critic. Exact search/replace patches always use the original source.
export async function reviewSceneCode(source:string){
 const compact=await transform(source,{loader:'tsx',jsx:'preserve',charset:'utf8',target:'esnext',treeShaking:false,minifyWhitespace:true,lineLimit:180,legalComments:'none'});
 return compact.code.length<source.length?compact.code:source;
}

const unknownValue=Symbol('unresolved scene value');
type StaticValue=string|number|boolean|null|undefined|StaticValue[]|{[key:string]:StaticValue}|typeof unknownValue;

// Only prove values whose origins are visible in this module. Unresolved values
// go to the semantic reviewer, including computed numbers and component props.
function visibleExpressions(source:string){
 const file=ts.createSourceFile('scene.tsx',source,ts.ScriptTarget.ESNext,true,ts.ScriptKind.TSX);
 const words:string[]=[];
 let collecting=false;
 const mutated=new Set<string>(),aliases=new Map<string,string>();
 const root=(node:ts.Node):string|undefined=>{
  while(ts.isPropertyAccessExpression(node)||ts.isElementAccessExpression(node))node=node.expression;
  return ts.isIdentifier(node)?node.text:undefined;
 };
 const mark=(node:ts.Node)=>{const name=root(node);if(name)mutated.add(name);};
 const readonlyMethods=new Set(['map','flatMap','filter','slice','split','join','includes','indexOf','toUpperCase','toLowerCase']);
 const inspect=(node:ts.Node)=>{
  if(ts.isVariableDeclaration(node)&&ts.isIdentifier(node.name)&&node.initializer){const name=root(node.initializer);if(name)aliases.set(node.name.text,name);}
  if(ts.isBinaryExpression(node)&&node.operatorToken.kind>=ts.SyntaxKind.FirstAssignment&&node.operatorToken.kind<=ts.SyntaxKind.LastAssignment)mark(node.left);
  if((ts.isPrefixUnaryExpression(node)||ts.isPostfixUnaryExpression(node))&&[ts.SyntaxKind.PlusPlusToken,ts.SyntaxKind.MinusMinusToken].includes(node.operator))mark(node.operand);
  if(ts.isCallExpression(node)){
   const method=ts.isPropertyAccessExpression(node.expression)?node.expression.name.text:undefined;
   if(!method||!readonlyMethods.has(method)){
    if(ts.isPropertyAccessExpression(node.expression))mark(node.expression.expression);
    node.arguments.forEach(mark);
   }
  }
  ts.forEachChild(node,inspect);
 };
 inspect(file);
 for(const name of mutated){const target=aliases.get(name);if(target)mutated.add(target);}
 type Scope=Map<string,StaticValue>;
 function value(expr:ts.Expression,scope:Scope,seen=new Set<ts.Node>()):StaticValue{
  if(seen.has(expr))return unknownValue;
  seen=new Set(seen).add(expr);
  if(ts.isParenthesizedExpression(expr)||ts.isAsExpression(expr)||ts.isSatisfiesExpression(expr)||ts.isNonNullExpression(expr))return value(expr.expression,scope,seen);
  if(ts.isStringLiteralLike(expr))return expr.text;
  if(ts.isNumericLiteral(expr))return Number(expr.text);
  if(expr.kind===ts.SyntaxKind.NullKeyword)return null;
  if(expr.kind===ts.SyntaxKind.TrueKeyword)return true;
  if(expr.kind===ts.SyntaxKind.FalseKeyword)return false;
  if(ts.isIdentifier(expr)){
   if(mutated.has(expr.text))return unknownValue;
   if(scope.has(expr.text))return scope.get(expr.text);
   for(let owner:ts.Node|undefined=expr.parent;owner;owner=owner.parent){
    if(ts.isFunctionLike(owner)&&owner.parameters.some(p=>p.name.getText(file).match(/[\p{L}\p{N}_$]+/gu)?.includes(expr.text)))return unknownValue;
    if(!ts.isBlock(owner)&&!ts.isSourceFile(owner))continue;
    for(const statement of owner.statements){
     if(!ts.isVariableStatement(statement)||!(statement.declarationList.flags&ts.NodeFlags.Const))continue;
     const declaration=statement.declarationList.declarations.find(d=>ts.isIdentifier(d.name)&&d.name.text===expr.text);
     if(declaration)return declaration.initializer?value(declaration.initializer,scope,seen):unknownValue;
    }
   }
   return unknownValue;
  }
  if(ts.isArrayLiteralExpression(expr)){
   const values=expr.elements.map(e=>ts.isSpreadElement(e)?unknownValue:value(e,scope,seen));
   return values.includes(unknownValue)?unknownValue:values;
  }
  if(ts.isObjectLiteralExpression(expr)){
   const values:Record<string,StaticValue>={};
   for(const item of expr.properties){
    if(!ts.isPropertyAssignment(item)||ts.isComputedPropertyName(item.name))return unknownValue;
    const key=ts.isIdentifier(item.name)||ts.isStringLiteralLike(item.name)||ts.isNumericLiteral(item.name)?item.name.text:undefined;
    if(key===undefined)return unknownValue;
    values[key]=value(item.initializer,scope,seen);
   }
   return values;
  }
  if(ts.isPropertyAccessExpression(expr)||ts.isElementAccessExpression(expr)){
   const object=value(expr.expression,scope,seen);
   const key=ts.isPropertyAccessExpression(expr)?expr.name.text:expr.argumentExpression?value(expr.argumentExpression,scope,seen):unknownValue;
   if((typeof key==='string'||typeof key==='number')&&object!==null&&typeof object==='object'&&Object.hasOwn(object,key))return Reflect.get(object,key) as StaticValue;
   return unknownValue;
  }
  if(ts.isCallExpression(expr)&&ts.isPropertyAccessExpression(expr.expression)){
   const object=value(expr.expression.expression,scope,seen),method=expr.expression.name.text;
   if(typeof object!=='string')return unknownValue;
   if(!expr.arguments.length&&method==='toUpperCase')return object.toUpperCase();
   if(!expr.arguments.length&&method==='toLowerCase')return object.toLowerCase();
   if(expr.arguments.length===1&&method==='split'){
    const separator=value(expr.arguments[0],scope,seen);
    if(typeof separator==='string')return object.split(separator);
   }
  }
  return unknownValue;
 }
 function rendered(expr:ts.Expression,scope:Scope):boolean{
  if(ts.isParenthesizedExpression(expr)||ts.isAsExpression(expr)||ts.isSatisfiesExpression(expr)||ts.isNonNullExpression(expr))return rendered(expr.expression,scope);
  if(ts.isJsxElement(expr)||ts.isJsxSelfClosingElement(expr)||ts.isJsxFragment(expr))return visit(expr,scope);
  if(ts.isConditionalExpression(expr)){
   const condition=value(expr.condition,scope);
   if(typeof condition==='boolean')return rendered(condition?expr.whenTrue:expr.whenFalse,scope);
   const start=words.length;
   const leftSafe=rendered(expr.whenTrue,scope),left=words.splice(start);
   const rightSafe=rendered(expr.whenFalse,scope),right=words.splice(start);
   if(!leftSafe||!rightSafe||JSON.stringify(left)!==JSON.stringify(right))return false;
   words.push(...left);return true;
  }
  if(ts.isBinaryExpression(expr)&&[ts.SyntaxKind.AmpersandAmpersandToken,ts.SyntaxKind.BarBarToken,ts.SyntaxKind.QuestionQuestionToken].includes(expr.operatorToken.kind)){
   const booleanCondition=ts.isBinaryExpression(expr.left)&&[ts.SyntaxKind.LessThanToken,ts.SyntaxKind.LessThanEqualsToken,ts.SyntaxKind.GreaterThanToken,ts.SyntaxKind.GreaterThanEqualsToken,ts.SyntaxKind.EqualsEqualsEqualsToken,ts.SyntaxKind.ExclamationEqualsEqualsToken,ts.SyntaxKind.EqualsEqualsToken,ts.SyntaxKind.ExclamationEqualsToken].includes(expr.left.operatorToken.kind);
   const start=words.length;
   const safe=(booleanCondition||rendered(expr.left,scope))&&rendered(expr.right,scope);
   if(collecting&&value(expr.left,scope)===unknownValue&&words.length>start){words.splice(start);return false;}
   return safe;
  }
  if(ts.isCallExpression(expr)&&ts.isPropertyAccessExpression(expr.expression)&&['map','flatMap'].includes(expr.expression.name.text)){
   const items=value(expr.expression.expression,scope),fn=expr.arguments[0];
   if(!Array.isArray(items)||!fn||!ts.isArrowFunction(fn)||ts.isBlock(fn.body)||fn.parameters.some(p=>!ts.isIdentifier(p.name)))return false;
   return items.every((item,index)=>{
    const local=new Map(scope);
    if(fn.parameters[0])local.set(fn.parameters[0].name.getText(file),item);
    if(fn.parameters[1])local.set(fn.parameters[1].name.getText(file),index);
    return rendered(fn.body as ts.Expression,local);
   });
  }
  const result=value(expr,scope);
  if(typeof result==='string'||typeof result==='number'){if(String(result).trim())words.push(String(result));return true;}
  if(result===null||typeof result==='boolean')return true;
  return false;
 }
 function visit(node:ts.Node,scope:Scope):boolean{
  if(collecting&&(ts.isFunctionLike(node)||ts.isVariableDeclaration(node)))return true;
  if(collecting&&ts.isBlock(node)){
   for(const statement of node.statements){
    if(ts.isReturnStatement(statement))return !statement.expression||rendered(statement.expression,scope);
    if(!ts.isVariableStatement(statement)&&!ts.isFunctionDeclaration(statement)&&!ts.isEmptyStatement(statement))return false;
   }
   return false;
  }
  if(ts.isJsxText(node)){const text=node.text.trim();if(text)words.push(text);return true;}
  if(ts.isJsxSpreadAttribute(node))return false;
  if(ts.isJsxAttribute(node)){
   const name=node.name.getText(file);
   if(name==='dangerouslySetInnerHTML')return false;
   if(isVisibleJsxAttr(node,file,localComponents)&&node.initializer)
    return ts.isJsxExpression(node.initializer)?!node.initializer.expression||rendered(node.initializer.expression,scope):rendered(node.initializer,scope);
   return true;
  }
  if(ts.isJsxExpression(node))return !node.expression||rendered(node.expression,scope);
  if(collecting&&(ts.isJsxElement(node)||ts.isJsxSelfClosingElement(node))){
   const open=ts.isJsxElement(node)?node.openingElement:node;
   const tag=open.tagName.getText(file);
   if(localComponents.has(tag)){
    const declaration=file.statements.find(s=>ts.isFunctionDeclaration(s)&&s.name?.text===tag);
    const variable=file.statements.filter(ts.isVariableStatement).flatMap(s=>s.declarationList.declarations).find(d=>ts.isIdentifier(d.name)&&d.name.text===tag);
    const fn=declaration&&ts.isFunctionDeclaration(declaration)?declaration:variable?.initializer;
    if(!fn||!(ts.isFunctionDeclaration(fn)||ts.isArrowFunction(fn)||ts.isFunctionExpression(fn))||!fn.body||fn.parameters.length>1||scope.has('@component:'+tag))return false;
    const props:Record<string,StaticValue>={};
    for(const attr of open.attributes.properties){
     if(!ts.isJsxAttribute(attr))return false;
     props[attr.name.getText(file)]=!attr.initializer?true:ts.isStringLiteral(attr.initializer)?attr.initializer.text:ts.isJsxExpression(attr.initializer)&&attr.initializer.expression?value(attr.initializer.expression,scope):unknownValue;
    }
    const local=new Map(scope);local.set('@component:'+tag,true);
    const parameter=fn.parameters[0]?.name;
    if(parameter){
     if(ts.isIdentifier(parameter))local.set(parameter.text,props);
     else if(ts.isObjectBindingPattern(parameter)){
      for(const binding of parameter.elements){
       if(!ts.isIdentifier(binding.name)||binding.dotDotDotToken)return false;
       const key=binding.propertyName?.getText(file)||binding.name.text;
       local.set(binding.name.text,props[key]??(binding.initializer?value(binding.initializer,scope):undefined));
      }
     }else return false;
    }
    return ts.isBlock(fn.body)?visit(fn.body,local):rendered(fn.body,local);
   }
  }
  let safe=true;
  ts.forEachChild(node,child=>{if(!visit(child,scope))safe=false;});
  return safe;
 }
 const localComponents=localComponentNames(file);
 words.length=0;collecting=true;
 const exported=file.statements.find(statement=>ts.isFunctionDeclaration(statement)&&statement.modifiers?.some(m=>m.kind===ts.SyntaxKind.DefaultKeyword));
 const assignment=file.statements.find(ts.isExportAssignment);
 let entry:ts.Node|undefined=exported&&ts.isFunctionDeclaration(exported)?exported.body:assignment?.expression;
 if(entry&&ts.isIdentifier(entry)){
  const name=entry.text;
  const declaration=file.statements.find(statement=>ts.isFunctionDeclaration(statement)&&statement.name?.text===name);
  const variable=file.statements.filter(ts.isVariableStatement).flatMap(statement=>statement.declarationList.declarations).find(d=>ts.isIdentifier(d.name)&&d.name.text===name);
  entry=declaration&&ts.isFunctionDeclaration(declaration)?declaration.body:variable?.initializer;
 }
 if(entry&&(ts.isArrowFunction(entry)||ts.isFunctionExpression(entry)))entry=entry.body;
 const visibleSafe=!!entry&&visit(entry,new Map());
 return {words,safe:visibleSafe};
}
const numericTokens=(s:string)=>s.match(/[\p{L}]*\d+(?:[.,/-]\d+)*[\p{L}]*(?:\s*%)?/gu)?.map(t=>t.replace(/\s+/g,''))||[];
const qualifierWords=/(?<![\p{L}\d])(?:không|chưa|chẳng|trừ|ngoại trừ|chỉ khi|chỉ áp dụng|nếu|khi|với điều kiện|trong trường hợp|miễn là|phải có|bắt buộc|tối đa|tối thiểu|ít nhất|nhiều nhất)(?![\p{L}\d])/iu;
function isLocallyApproved(clean:string,allowed:string[],renderedClean:string[]){
 if(!clean)return true;
 const nums=numericTokens(clean);
 return allowed.some(a=>{
  if(!a.includes(clean))return false;
  if(nums.length){
   const allowedNums=numericTokens(a);
   const renderedNums=numericTokens(renderedClean.join(' '));
   if(nums.some(n=>!allowedNums.includes(n)&&!(allowedNums.includes(n+'%')&&renderedNums.includes(n+'%'))))return false;
  }
  if(clean===a)return true;
  if(!qualifierWords.test(a))return true;
  let remainder=a;
  for(const part of renderedClean.filter(p=>p.length>=2&&a.includes(p)).sort((x,y)=>y.length-x.length))
   remainder=remainder.replace(part,' ');
  return !qualifierWords.test(remainder);
 });
}
export async function checkSceneContent(scene:Plan['scenes'][number],context?:SceneContentContext){
 const norm=(s:string)=>s.normalize('NFC').replace(/\s+/g,' ').trim().toLocaleLowerCase('vi');
 const allowed=[scene.line,...scene.screenText||[]].map(norm).filter(Boolean);
 const visible=visibleExpressions(scene.tsx||'');
 const candidates=[...new Set(visible.safe?visible.words:[...sceneWords(scene.tsx||''),...visible.words])];
 const renderedClean=visible.words.map(norm).filter(Boolean);
 const extra=candidates.filter(s=>!isLocallyApproved(norm(s),allowed,renderedClean));
 if(!extra.length&&visible.safe)return {key:contentKey(scene,context),pass:true,issues:[]};
 // A fully resolved literal claim that loses its negation or entire condition
 // needs no probabilistic judgement. Split qualifiers in other visible nodes
 // have already been accounted for by isLocallyApproved.
 if(visible.safe){
  const issues=visible.words.filter(word=>extra.includes(word)).flatMap(word=>{
   const clean=norm(word);
   const original=allowed.find(a=>{
    if(!a.includes(clean)||clean.length<12)return false;
    if(a.replace(/(?<![\p{L}\d])(?:không|chưa|chẳng)\s+/iu,'').trim()===clean)return true;
    const condition=/(?<![\p{L}\d])(?:nếu|chỉ khi|với điều kiện|trừ|ngoại trừ|miễn là)(?![\p{L}\d])/iu.exec(a);
    return !!condition&&a.slice(0,condition.index).trim()===clean;
   });
   return original?[`Chữ hiển thị "${word}" làm mất từ phủ định hoặc điều kiện của câu đã duyệt "${original}".`]:[];
  });
  if(issues.length)return {key:contentKey(scene,context),pass:false,issues};
 }
 const tsx=!visible.safe&&scene.tsx?await reviewSceneCode(scene.tsx):undefined;
 const result=await activity('Đang kiểm tra chữ và dữ kiện trong cảnh '+scene.sceneId,63,()=>ask(z.object({issues:z.array(z.string())}),
 context?requestedContentInstructions:sceneContentInstructions,
 {approved:{line:scene.line,screenText:scene.screenText},context,candidateStrings:extra,renderedText:visible.words,tsx},undefined,[],{effort:'high'}));
 return {key:contentKey(scene,context),pass:!result.issues.length,issues:result.issues};
}
