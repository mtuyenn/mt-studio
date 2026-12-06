// The API runs in one process. Readers include cached-export reuse; cleanup
// skips busy storage and blocks new readers until its reference scan completes.
let readers=0;
let cleanup:Promise<void>|undefined;
export function exportStorageIdle(){return readers===0&&!cleanup;}
export async function useExportStorage<T>(work:()=>Promise<T>):Promise<T>{
 while(cleanup)await cleanup;
 readers++;
 try{return await work();}finally{readers--;}
}
export async function cleanExportStorage<T>(work:()=>Promise<T>):Promise<T|undefined>{
 if(readers||cleanup)return;
 let release!:()=>void;
 cleanup=new Promise<void>(resolve=>{release=resolve;});
 try{return await work();}finally{cleanup=undefined;release();}
}
