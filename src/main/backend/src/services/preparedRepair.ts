import {readFile,stat} from 'node:fs/promises';
import path from 'node:path';
import {storage,Problem} from '../config/db';
import {fingerprint} from './artifacts';
import {evidenceFileIdentity} from './reviewEvidence';
import type {Detail} from '../../../../shared/types';

/** Optional operator-prepared evidence. Never applies a plan, code or job state.
 * Current-cut observations and unapplied recommendations remain distinct. */
export async function preparedRepair(d:Detail):Promise<{status:string;key?:string;data?:any;images?:string[];reason?:string}>{
 if(!/^[a-f\d-]{36}$/i.test(d.id))throw new Problem(409,'Invalid prepared-repair draft identity');
 const file=path.join(storage,'roughcuts',d.id,'prepared-repair.json');let bytes:string,hash:string;
 try{if((await stat(file)).size>2_000_000)throw new Problem(409,'Prepared repair packet is too large');hash=await evidenceFileIdentity(file);bytes=await readFile(file,'utf8');}catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return {status:'absent'};throw e;}
 const p=JSON.parse(bytes);if(p.version!==1||p.draftId!==d.id||!p.base||!Array.isArray(p.files))throw new Problem(409,'Invalid prepared repair packet identity');
 if(p.base.timelineHash!==fingerprint(d.state.timeline)||p.base.sourcesHash!==fingerprint(d.sources))return {status:'not-applicable',reason:'Prepared evidence belongs to an earlier cut or source scope; do not execute/review it as current'};
 // Preparation describes the immutable original cut, not the mutable currentcut
 // checkpoint. A fresh encoding still needs its own exact candidate receipt.
 if(typeof p.base.encodedFile!=='string'||typeof p.base.encodedHash!=='string')throw new Problem(409,'Prepared evidence requires an immutable base artifact; reseal preparation');
 if(await evidenceFileIdentity(p.base.encodedFile)!==p.base.encodedHash)throw new Problem(409,'Stale prepared base artifact bytes changed');
 const images:string[]=[];
 for(const item of p.files){if(typeof item.file!=='string'||typeof item.hash!=='string'||await evidenceFileIdentity(item.file)!==item.hash)throw new Problem(409,'Stale prepared repair evidence bytes changed');
  if(item.kind==='observed-frame'){if(!/\.(png|jpe?g|webp)$/i.test(item.file)||!Number.isSafeInteger(item.frame)||item.frame<0)throw new Problem(409,'Invalid observed-frame evidence');images.push(item.file);}
 }
 return {status:'available',key:hash,images,data:{...p,authority:'Advisory preparation only. Observations refer to the base encoded cut. Proposed voices/art/preview are UNAPPLIED and must not be certified as current. The Director owns changes within the existing two-round budget.'}};
}
