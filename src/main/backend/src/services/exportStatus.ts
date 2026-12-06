import {rows,Problem} from '../config/db';
import {videoRenderCoordinator} from './renderCoordinator';
import type {ExportStatus} from '../../../../shared/production';

export async function exportStatus(id:string,expectedRevision?:number):Promise<ExportStatus>{
 const [d]=await rows<{revision:number|null;file:string|null}>("SELECT CAST(output->>'$.id' AS UNSIGNED) revision,export_path file FROM drafts WHERE id=?",[id]);
 if(!d||d.revision===null)throw new Problem(404,'Chưa có bản dựng để xuất');
 const revision=Number(d.revision);
 if(expectedRevision!==undefined&&expectedRevision!==revision)throw new Problem(409,'Bản dựng đã thay đổi. Hãy tải phiên bản hiện tại.');
 const render=videoRenderCoordinator.snapshot(),matches=(r:{draftId?:string;revision:number})=>r.draftId===id&&r.revision===revision;
 const active=render.active&&matches(render.active)?render.active:null;
 const position=render.waiting.findIndex(matches),ticket=active||(position>=0?render.waiting[position]:null);
 return {revision,state:d.file?'ready':active?'rendering':ticket?'queued':'preparing',position:position>=0?position+1:null,enqueuedAt:ticket?.enqueuedAt??null,startedAt:active?.startedAt??null};
}
