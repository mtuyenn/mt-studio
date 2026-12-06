import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../../..');
// Local operator scripts share the desktop user's private credential. Never
// forward it to another host, an internal n8n route, or an arbitrary download.
export async function studioFetch(input,options={}){
 const url=new URL(typeof input==='string'||input instanceof URL?input:input.url);
 const expected=new URL(process.env.PUBLIC_API||'http://127.0.0.1:4000');
 if(url.origin!==expected.origin||!['127.0.0.1','localhost','[::1]'].includes(url.hostname)||!url.pathname.startsWith('/api/')||url.pathname.startsWith('/api/internal/'))return globalThis.fetch(input,options);
 const headers=new Headers(options.headers);headers.set('X-Studio-Admin',(await readFile(path.resolve(process.env.STORAGE_DIR||path.join(root,'storage'),'runtime','admin.key'),'utf8')).trim());
 return globalThis.fetch(input,{...options,headers});
}
