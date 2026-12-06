import {z} from 'zod';
import {rows} from '../config/db';
import {videoRenderCoordinator} from './renderCoordinator';
import type {ProductionBoard,ProductionItem,ProductionState} from '../../../../shared/production';

const states=['queued','working','render-waiting','rendering','ready','attention','paused','completed'] as const;
const query=z.object({q:z.string().trim().max(200).default(''),state:z.enum(['all',...states]).default('all'),page:z.coerce.number().int().min(1).max(100000).default(1)});
export async function productionBoard(input:unknown={}):Promise<ProductionBoard>{
 const q=query.parse(input),render=videoRenderCoordinator.snapshot();
 // Materialize compact scalar fields before the joined ORDER BY. Otherwise
 // MySQL can carry full timeline/checkpoint JSON in filesort and exhaust even
 // its normal sort buffer. The LIMIT prevents derived-table merging.
 const data=await rows<any>(`SELECT d.*,j.status,j.stage,j.progress,j.error,j.stopreason,j.editing,j.deleting,
 latest.orderNumber,c.name customer
 FROM (SELECT id,channel,created,LEFT(COALESCE(output->>'$.caption',topic,''),180) title,
 published IS NOT NULL published,output->>'$.approved' approved,output->'$.finalized' IS NOT NULL finalized
 FROM drafts WHERE format='video' LIMIT 18446744073709551615) d
 JOIN (SELECT draft_id,status,stage,progress,error,state->>'$.stopreason' stopreason,
 JSON_CONTAINS_PATH(state,'one','$.request') editing,JSON_CONTAINS_PATH(state,'one','$.deleteCleanup') deleting
 FROM jobs LIMIT 18446744073709551615) j ON j.draft_id=d.id
 LEFT JOIN (SELECT draft_id,MAX(number) orderNumber FROM telegram_orders WHERE draft_id IS NOT NULL GROUP BY draft_id) latest ON latest.draft_id=d.id
 LEFT JOIN telegram_orders o ON o.number=latest.orderNumber LEFT JOIN telegram_customers c ON c.user_id=o.customer_id
 ORDER BY d.created DESC,d.id DESC`);
 const counts=Object.fromEntries(states.map(s=>[s,0])) as Record<ProductionState,number>;
 const items:ProductionItem[]=data.map(d=>{
  const active=render.active?.draftId===d.id?render.active:null,index=render.waiting.findIndex(v=>v.draftId===d.id),ticket=active||(index>=0?render.waiting[index]:null);
  const state:ProductionState=active?'rendering':ticket?'render-waiting':d.status==='queued'?'queued':d.status==='running'?'working':d.status==='failed'?(d.stopreason==='paused'?'paused':'attention'):d.published||['true','1'].includes(d.approved)?'completed':'ready';
  return {id:d.id,title:d.title.split('\n')[0]||'Video chưa có tiêu đề',channel:d.channel,created:d.created,customer:d.customer,orderNumber:d.orderNumber,
   status:d.status,state,stage:active?(active.cancelRequested?'Đang kết thúc lượt render đã dừng':'Đang dựng video trên máy'):ticket?'Đợi lượt render; các đơn khác vẫn xử lý nội dung':d.stage,
   progress:d.progress,error:d.error,editing:!!d.editing,render:ticket,renderPosition:index>=0?index+1:null,
   canStop:!d.deleting&&['queued','running'].includes(d.status),canRetry:!d.deleting&&!d.published&&!d.finalized&&d.status==='failed'&&!['maintenance','quota','review-needed','two-round-exhaustion','preserve-scenes','runtime-repair-exhaustion'].includes(d.stopreason)};
 }).filter(d=>!q.q||[d.title,d.customer,d.id,d.orderNumber?'MT-'+String(d.orderNumber).padStart(5,'0'):'',d.channel].some(v=>v?.toLocaleLowerCase().includes(q.q.toLocaleLowerCase())));
 for(const item of items)counts[item.state]++;
 const matches=items.filter(d=>q.state==='all'||d.state===q.state),priority:Record<ProductionState,number>={rendering:0,'render-waiting':1,working:2,queued:3,attention:4,paused:5,ready:6,completed:7};
 matches.sort((a,b)=>priority[a.state]-priority[b.state]||(a.renderPosition??0)-(b.renderPosition??0));
 const page=Math.min(q.page,Math.max(1,Math.ceil(matches.length/30)));
 return {items:matches.slice((page-1)*30,page*30),total:matches.length,page,pageSize:30,counts,render,updatedAt:Date.now()};
}
