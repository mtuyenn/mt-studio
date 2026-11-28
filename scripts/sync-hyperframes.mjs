import {createRequire} from 'node:module';
import {mkdtemp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
const root=path.resolve(import.meta.dirname,'..'),vendor=path.join(root,'src/shared/vendor/hyperframes');
const {build}=createRequire(path.join(root,'src/main/backend/package.json'))('esbuild');
const sha='230e5cd5a64ef9ec250105edf1c3df27ac98b0c8';
const dir=await mkdtemp(path.join(tmpdir(),'studio-hf-build-'));
try{
 const files=JSON.parse(await readFile(path.join(vendor,'upstream-files.json'),'utf8'));
 for(const f of [...files,'LICENSE']){const res=await fetch('https://raw.githubusercontent.com/heygen-com/hyperframes/'+sha+'/'+f);if(!res.ok)throw Error(f+' HTTP '+res.status);const file=path.join(dir,f);await mkdir(path.dirname(file),{recursive:true});await writeFile(file,await res.text());}
 await build({absWorkingDir:dir,stdin:{contents:'export {TransportClock} from "./runtime/clock"; export {createWaapiAdapter} from "./runtime/adapters/waapi";',resolveDir:path.join(dir,'packages/core/src')},alias:{'@hyperframes/parsers/media-duration':path.join(dir,'packages/parsers/src/mediaDuration.ts')},bundle:true,format:'iife',globalName:'Hyperframes',outfile:path.join(vendor,'runtime.js'),banner:{js:'/* Hyperframes by HeyGen, Apache-2.0. See LICENSE. Upstream '+sha+' */'}});
 await writeFile(path.join(vendor,'LICENSE'),await readFile(path.join(dir,'LICENSE')));
}finally{await rm(dir,{recursive:true,force:true});}
