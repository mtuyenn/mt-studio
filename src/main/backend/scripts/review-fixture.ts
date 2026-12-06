import {realpath,rm} from 'node:fs/promises';
import path from 'node:path';

// Only remove the workspace of the UUID owned by the calling test.
export async function removeFixtureWorkspace(storage:string,id:string){
 if(!/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(id))throw Error('Invalid fixture UUID');
 const root=path.resolve(storage,'roughcuts'),directory=path.join(root,id);
 const actual=await realpath(directory).catch((error:NodeJS.ErrnoException)=>{if(error.code!=='ENOENT')throw error;});
 if(!actual)return;
 if(path.relative(await realpath(root),actual)!==id)throw Error('Unsafe fixture workspace');
 await rm(directory,{recursive:true,force:true});
}

// Standalone render checks use the same per-draft storage as production, with
// a failed (unscheduled) UUID owned exclusively by this test process.
export async function renderTestFixture(){
 const {db,storage}=await import('../src/config/db');
 const id=crypto.randomUUID();
 const close=async()=>{
  try{await db.query('DELETE FROM jobs WHERE draft_id=?',[id]);await db.query('DELETE FROM drafts WHERE id=?',[id]);}
  finally{await removeFixtureWorkspace(storage,id);}
 };
 try{
  await db.query("INSERT INTO drafts(id,format,channel,template) VALUES (?,'video','TikTok','auto')",[id]);
  await db.query("INSERT INTO jobs(draft_id,status,state,events) VALUES (?,'failed',JSON_OBJECT(),JSON_ARRAY())",[id]);
 }catch(error){await close();throw error;}
 return {owner:{id,review:true},directory:path.join(storage,'roughcuts',id,'render'),close};
}

// Fixture semantic verdicts. Pixel/OCR measurements still execute on real media.
export function fixtureResponse(schema:any,data:any,value:any){
 if(value?.craftReview&&!value.hookReview)value={...value,hookReview:{pass:true,frame:data.hookEvidence?.[0]?.frame??0,component:'wording',reason:'Fixture semantic hook verdict; not a live creative-quality assessment'}};
 return schema.parse(value);
}
