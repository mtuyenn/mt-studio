export interface RenderSlot {id:string;draftId?:string;revision:number;quality:'rough'|'final';enqueuedAt:number;startedAt?:number;cancelRequested?:boolean}
export interface ExportStatus {revision:number;state:'ready'|'preparing'|'queued'|'rendering';position:number|null;enqueuedAt:number|null;startedAt:number|null}
export type ProductionState='queued'|'working'|'render-waiting'|'rendering'|'ready'|'attention'|'paused'|'completed';
export interface ProductionItem {
 id:string;title:string;channel:string;created:string;customer:string|null;orderNumber:number|null;
 status:'queued'|'running'|'done'|'failed';state:ProductionState;stage:string;progress:number;error:string|null;editing:boolean;
 render:RenderSlot|null;renderPosition:number|null;canStop:boolean;canRetry:boolean;
}
export interface ProductionBoard {
 items:ProductionItem[];total:number;page:number;pageSize:number;
 counts:Record<ProductionState,number>;
 render:{limit:1;active:RenderSlot|null;waiting:RenderSlot[]};updatedAt:number;
}
export const productionLabels:Record<ProductionState,string>={queued:'Chờ xử lý',working:'Đang xử lý', 'render-waiting':'Chờ render',rendering:'Đang render',ready:'Sẵn sàng xem',attention:'Cần xử lý',paused:'Đã dừng',completed:'Đã chốt MP4'};
