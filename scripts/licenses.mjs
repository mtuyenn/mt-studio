import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
const root=path.resolve(import.meta.dirname,'..');
const read=p=>fs.readFileSync(p,'utf8'),json=p=>JSON.parse(read(p));
const modules=new Map(),notices=new Map(),embedded=new Map(),exceptions=new Set(),failures=[];
function record(text,label){
 if(!text.trim())return;
 const hash=createHash('sha256').update(text).digest('hex');
 if(!notices.has(hash))notices.set(hash,{text,labels:new Set()});notices.get(hash).labels.add(label);
}
function evidence(dir,label){
 if(!fs.existsSync(dir))return '';
 let all='';
 for(const file of fs.readdirSync(dir,{withFileTypes:true})){
 if(file.isFile()&&/^(LICENSE|LICENCE|COPYING|NOTICE|ThirdPartyNotices)(?:$|[.-])/i.test(file.name)){
 const s=read(path.join(dir,file.name));record(s,label+'/'+file.name);all+=s+'\n';
 }}return all;
}
function detect(s){
 if(/Mozilla Public License/i.test(s))return 'MPL-2.0';
 if(/Apache License/i.test(s))return 'Apache-2.0';
 if(/Blue Oak Model License/i.test(s))return 'BlueOak-1.0.0';
 if(/Redistribution and use in source and binary forms/i.test(s))return /neither the name/i.test(s)?'BSD-3-Clause':'BSD-2-Clause';
 if(/declared licenses: MIT\)/i.test(s))return 'MIT';
 if(/Permission is hereby granted, free of charge/i.test(s)||/\bMIT License\b/i.test(s))return 'MIT';
 if(/permission to use, copy, modify, and\/or distribute/i.test(s))return 'ISC';
 return '';
}
const allowed=/^(MIT|ISC|Apache-2.0|(?:0BSD|BSD-[234]-Clause)|MPL-2.0)$/;
const nextExceptions=new Set(['caniuse-lite','graceful-fs','@isaacs/nonrecursive-glob-match','minimatch','argparse','language-subtag-registry']);
for(const [project,sub] of [['Backend','src/main/backend'],['Frontend','src/main/frontend'],['Shared','src/shared']]){
 const dir=path.join(root,sub),locked=json(path.join(dir,'package-lock.json')).packages;
 for(const [folder,p] of Object.entries(locked)){
 if(!folder)continue;
 const name=folder.split('node_modules/').at(-1),version=p.version,id=name+'@'+version,disk=path.join(dir,folder),installed=fs.existsSync(path.join(disk,'package.json'));
 const legal=evidence(disk,id);let license=p.license||detect(legal);
 if(name==='lucide-react')license='ISC + MIT (Feather icons)';
 if(!license)failures.push(id+' missing license');
 if(/(?:^|\/)remotion(?:$|\/)|^@remotion\//i.test(name)||/AGPL|SSPL|Sustainable Use|Remotion License|(?:^|\s)GPL-/i.test(license))failures.push(id+' prohibited');
 if(!allowed.test(license)&&name!=='lucide-react'){
 const optionalSharp=project==='Frontend'&&p.optional&&!installed&&name.startsWith('@img/sharp-');
 if(!(project==='Frontend'&&nextExceptions.has(name))&&!optionalSharp)failures.push(id+' outside policy: '+license);
 if(installed)exceptions.add(name+' — '+license);
 }
 const status=project+(p.dev?' (dev)':'')+(installed?'':' (lock only)');if(!modules.has(id))modules.set(id,{name,version,license,scope:new Set()});modules.get(id).scope.add(status);
 }}
const next=path.join(root,'src/main/frontend/node_modules/next/dist/compiled');
function visit(dir){
 for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
 const file=path.join(dir,entry.name);if(entry.isDirectory()){visit(file);continue;}
 if(entry.name!=='package.json')continue;const pkg=json(file);if(!pkg.name)continue;
 const notice=evidence(dir,'next/dist/compiled/'+pkg.name);
 const label=pkg.license||detect(notice)||({ 'babel-packages':'MIT (Babel upstream)','constants-browserify':'MIT (npm upstream)'})[pkg.name];
 if(!label)failures.push('next embedded: '+pkg.name);embedded.set('Next · '+pkg.name,label||'review required');
 }}
visit(next);
const playwright=path.join(root,'src/main/backend/node_modules/playwright-core/lib');
for(const f of fs.readdirSync(playwright).filter(n=>n.endsWith('.LICENSE'))){
 const s=read(path.join(playwright,f));record(s,'playwright-core/lib/'+f);
 const sections=s.split(/^%% (.+?) NOTICES AND INFORMATION BEGIN HERE\r?$/gm);
 for(let i=1;i<sections.length;i+=2){const identified=detect(sections[i+1]);if(!identified)failures.push('Review embedded '+sections[i]);embedded.set('Playwright · '+sections[i],identified||'review required');}
}
embedded.set('Playwright · libwebp','BSD-3-Clause');embedded.set('Playwright · Emscripten/WebP codec','MIT / University of Illinois (BSD-style), see webp_codec.LICENSE');
record(read(path.join(root,'src/shared/vendor/hyperframes/LICENSE')),'Hyperframes, pinned source');
for(const f of fs.readdirSync(path.join(root,'docs/licenses')))record(read(path.join(root,'docs/licenses',f)),f);
const fontDir=path.join(root,'src/main/frontend/public/studio-fonts');
for(const f of fs.readdirSync(fontDir).filter(f=>f.endsWith('-OFL.txt')))record(read(path.join(fontDir,f)),f);
const table=[...modules.values()].sort((a,b)=>a.name.localeCompare(b.name)||a.version.localeCompare(b.version)).map(p=>'| ['+p.name+'](https://www.npmjs.com/package/'+p.name+'/v/'+p.version+') | '+p.version+' | '+p.license+' | '+[...p.scope].join(', ')+' |').join('\n');
const header=read(path.join(root,'scripts/licenses-intro.md'));
const md=header+'\n\n## Ngoại lệ Next.js có mặt trên Windows\n\n'+[...exceptions].sort().map(x=>'- '+x).join('\n')+'\n\n## Gói npm trong ba lockfile\n\nCó '+modules.size+' cặp tên và phiên bản. “lock only” là gói dành cho hệ điều hành khác hoặc phụ thuộc tùy chọn đã loại khỏi bản cài.\n\n| Thư viện | Phiên bản | Giấy phép | Phạm vi |\n|---|---|---|---|\n'+table+'\n\n## Thành phần đóng sẵn trong Next.js và Playwright\n\n| Thành phần | Giấy phép |\n|---|---|\n'+[...embedded.entries()].sort().map(([k,v])=>'| '+k+' | '+v+' |').join('\n')+'\n';
fs.writeFileSync(path.join(root,'THIRD_PARTY_LICENSES.md'),md);
fs.writeFileSync(path.join(root,'THIRD_PARTY_NOTICES.txt'),[...notices.values()].map(n=>'==== '+[...n.labels].join(', ')+' ====\n'+n.text.trim()+'\n').join('\n'));
if(failures.length){console.error([...new Set(failures)].join('\n'));process.exitCode=1;}else console.log(modules.size+' npm versions, '+embedded.size+' bundled entries, '+notices.size+' distinct notice files.');
