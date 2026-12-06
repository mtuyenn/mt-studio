import {z} from 'zod';
import {rows,Problem} from '../config/db';
import type {TelegramOrder} from '../../../../shared/telegram';

const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional();
const query=z.object({q:z.string().trim().max(200).default(''),customer:z.string().regex(/^\d{1,24}$/).optional(),from:day,to:day,state:z.enum(['all','pending','production','ready','sent']).default('all'),page:z.coerce.number().int().min(1).max(100000).default(1),pageSize:z.coerce.number().int().min(1).max(100).default(30)});
function boundary(day:string,end=false){
 const date=new Date(day+'T00:00:00+07:00');
 if(!Number.isFinite(date.getTime())||new Date(date.getTime()+7*3600000).toISOString().slice(0,10)!==day)throw new Problem(400,'Ngày lọc không hợp lệ');
 return new Date(date.getTime()+(end?86400000:0));
}
export async function searchTelegramOrders(select:string,input:unknown){
 const q=query.parse(input),where=["o.status<>'draft'"],args:unknown[]=[];
 if(q.q){const match='%'+q.q.replace(/[!%_]/g,c=>'!'+c)+'%';where.push("(c.name LIKE ? ESCAPE '!' OR c.username LIKE ? ESCAPE '!' OR o.customer_id LIKE ? ESCAPE '!' OR CONCAT('MT-',LPAD(o.number,5,'0')) LIKE ? ESCAPE '!' OR o.brief->>'$.text' LIKE ? ESCAPE '!')");args.push(match,match,match,match,match);}
 if(q.customer){where.push('o.customer_id=?');args.push(q.customer);}
 if(q.from){where.push('o.created>=?');args.push(boundary(q.from));}
 if(q.to){where.push('o.created<?');args.push(boundary(q.to,true));}
 if(q.from&&q.to&&q.from>q.to)throw new Problem(400,'Ngày kết thúc phải từ ngày bắt đầu trở đi');
 const classified=`SELECT f.*,CASE WHEN status='pending' THEN 'pending' WHEN status<>'approved' THEN 'other'
  WHEN job_status IN ('queued','running','failed') OR last_edit->>'$.status' IN ('queued','ready','delivering') OR (last_edit->>'$.status'='failed' AND NOT (customer_approved_revision<=>revision)) THEN 'production'
  WHEN job_status='done' AND delivery_state='sent' AND revision=delivery_revision THEN 'sent'
  WHEN job_status='done' THEN 'ready' ELSE 'production' END bucket FROM (${select} WHERE ${where.join(' AND ')}) f`;
 const counts={all:0,pending:0,production:0,ready:0,sent:0};
 for(const row of await rows<{bucket:string;n:number}>(`SELECT bucket,COUNT(*) n FROM (${classified}) g GROUP BY bucket`,args)){counts.all+=Number(row.n);if(row.bucket in counts)counts[row.bucket as keyof typeof counts]=Number(row.n);}
 const total=q.state==='all'?counts.all:counts[q.state];
 const orders=await rows<TelegramOrder>(`SELECT * FROM (${classified}) g ${q.state==='all'?'':'WHERE bucket=?'} ORDER BY created DESC,number DESC LIMIT ? OFFSET ?`,[...args,...(q.state==='all'?[]:[q.state]),q.pageSize,(q.page-1)*q.pageSize]);
 return {orders,counts,total,page:q.page,pageSize:q.pageSize};
}
