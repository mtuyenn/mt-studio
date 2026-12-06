import assert from 'node:assert/strict';
import {mock} from 'node:test';
import {db as actualDB,storage,origin,port,Problem} from '../src/config/db';
const prefix='production_'+crypto.randomUUID().replaceAll('-','').slice(0,10)+'_';
const tables=['draft_revisions','publication_attempts','drafts','jobs','telegram_orders','telegram_customers'];
const sql=(q:string)=>q.replace(/\b(draft_revisions|publication_attempts|drafts|jobs|telegram_orders|telegram_customers)\b/g,t=>prefix+t);
const db:any={query:(q:string,args?:unknown[])=>actualDB.query(sql(q),args)};
const rows=async<T=any>(q:string,args:unknown[]=[])=>{const cx=await actualDB.getConnection();try{await cx.query('SET SESSION sort_buffer_size=32768');const [data]=await cx.query(sql(q),args);return data as T[];}finally{cx.release();}};
mock.module('../src/config/db.ts',{exports:{db,rows,storage,origin,port,Problem}});
const {productionBoard}=await import('../src/services/productionBoard');
const {exportStatus}=await import('../src/services/exportStatus');
const {videoRenderCoordinator}=await import('../src/services/renderCoordinator');
const created:string[]=[];
let release!:()=>void;const hold=new Promise<void>(r=>release=r);
try{
 for(const table of tables){await actualDB.query('CREATE TABLE '+prefix+table+' LIKE '+table);created.push(table);}
 const customer='7654321987';await db.query("INSERT INTO telegram_customers(user_id,chat_id,name,access) VALUES (?,?,?,'allowed')",[customer,customer,'Customer fixture']);
 const ids:string[]=[];
 for(let i=0;i<35;i++){
  const id=crypto.randomUUID();ids.push(id);
  await db.query("INSERT INTO drafts(id,format,channel,template,output) VALUES (?,'video','Facebook','auto',?)",[id,JSON.stringify({id:i+1,caption:'Campaign '+i,approved:i===4||i===2,...(i===0?{largeTimeline:'x'.repeat(700000)}:{})})]);
  const status=i===0?'running':i===1?'running':i===2?'failed':i===3?'queued':'done';
  await db.query('INSERT INTO jobs(draft_id,status,progress,stage,state) VALUES (?,?,?,?,?)',[id,status,i<4?30:100,'Existing workflow stage',JSON.stringify({run:crypto.randomUUID(),stopreason:i===2?'paused':undefined,request:i===1?{instruction:'Customer edit'}:undefined,...(i===0?{largeCheckpoint:'x'.repeat(700000)}:{})})]);
 }
 await db.query("INSERT INTO telegram_orders(id,customer_id,status,brief,draft_id,number) VALUES (?,?,'approved','{}',?,104)",[crypto.randomUUID(),customer,ids[0]]);
 const a=videoRenderCoordinator.run({draftId:ids[0],revision:1,quality:'rough'},()=>hold);
 const cancelled=new AbortController();
 const b=videoRenderCoordinator.run({draftId:ids[1],revision:2,quality:'final',signal:cancelled.signal},async()=>{});const bCheck=assert.rejects(b,/removed/);
 const board=await productionBoard();
 assert.equal(board.render.limit,1);assert.equal(board.counts.rendering,1);assert.equal(board.counts['render-waiting'],1);
 assert.equal((await exportStatus(ids[0],1)).state,'rendering');assert.ok((await exportStatus(ids[0],1)).startedAt);
 assert.equal((await exportStatus(ids[1],2)).state,'queued');assert.equal((await exportStatus(ids[1],2)).position,1);
 await assert.rejects(exportStatus(ids[0],99),(e:any)=>e.status===409);
 assert.equal(board.items[0].id,ids[0]);assert.equal(board.items[0].customer,'Customer fixture');assert.equal(board.items[0].orderNumber,104);
 const pending=board.items.find(i=>i.id===ids[1])!;assert.equal(pending.renderPosition,1);assert.equal(pending.editing,true);assert.equal(pending.canStop,true);
 assert.equal(board.items.find(x=>x.id===ids[2])!.canRetry,true,'an approved editable head can resume a requested edit');assert.equal(board.counts.paused,1);assert.equal(board.counts.completed,1);assert.equal(board.total,35);assert.equal(board.items.length,30);
 const pageTwo=await productionBoard({page:2});assert.equal(pageTwo.items.length,5);assert.ok(!board.items.some(a=>pageTwo.items.some(b=>a.id===b.id)));
 assert.equal((await productionBoard({page:999})).page,2);
 assert.equal((await productionBoard({q:'Customer fixture'})).total,1);assert.equal((await productionBoard({q:'MT-00104'})).items[0].id,ids[0]);assert.equal((await productionBoard({q:'%_absent'})).total,0);
 assert.equal((await productionBoard({state:'render-waiting'})).total,1);
 cancelled.abort(Error('removed'));await bCheck;
 assert.equal((await exportStatus(ids[1],2)).state,'preparing');
 assert.equal((await productionBoard({state:'render-waiting'})).total,0);
 release();await a;
 console.log('PASS production board: real MySQL job/customer links, current render and FIFO position, edit/paused/completed states, search, filter, pagination and cancelled waiter removal. Isolated tables; no live generation.');
}finally{release();for(const table of created.reverse())await actualDB.query('DROP TABLE '+prefix+table);await actualDB.end();}
