'use client';
import type {Detail} from '../../../../shared/types';
import {API} from '../lib/api';
export default function RoughCut({draft}:{draft:Detail|null}){
 const cut=draft?.state.currentcut;if(!cut?.url)return null;
 const url=API+cut.url+'?candidate='+encodeURIComponent(cut.key);
 const reason=draft?.state.stopreason;
 let status='Đang kiểm tra bản cắt; có thể phát để xem.';
 if(['two-round-exhaustion','review-needed'].includes(reason))status='Bản nháp đã dựng và đang chờ xem lại. Gửi yêu cầu chỉnh sửa để tiếp tục.';
 if(reason==='preserve-scenes')status='Đã xuất MP4 với các cảnh được giữ nguyên. Có nhận xét cần xem trước khi đăng.';
 if(reason==='ready')status='Đã kiểm tra các khung hình mẫu.';
 return <section aria-label="Bản cắt hiện tại"><h2>Bản cắt có giọng đọc</h2>
  <video controls preload="metadata" src={url} style={{width:'100%',maxHeight:560}}/>
  {draft?.status==='failed'&&<a href={url} download={'studio-'+draft.id.slice(0,8)+'.mp4'}>Tải MP4 bản nháp</a>}
  <p>{status}</p>{!!cut.outstanding?.length&&<details><summary>Xem {cut.outstanding.length} nhận xét của bản cắt</summary>{cut.outstanding.map((issue:{reason:string},i:number)=><p key={i}>{issue.reason}</p>)}</details>}
 </section>;
}
