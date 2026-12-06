'use client';
import BackupStatus from '../../components/BackupStatus';
import {useEffect,useState} from 'react';
import {Workflow,RefreshCw,Save,Share2,CheckCircle2,AlertCircle} from 'lucide-react';
import {request,send,errorText} from '../../lib/api';
type Connection={postizKeyConfigured:boolean;config:{postizUrl:string;postizApiKey:string;postizIntegrationId:string};services:{n8n:{online:boolean};postiz:{online:boolean}}};
export default function IntegrationsPage(){
 const [state,setState]=useState<Connection|null>(null),[form,setForm]=useState({postizApiKey:'',postizIntegrationId:''}),[busy,setBusy]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState('');
 useEffect(()=>{let active=true;request<Connection>('/integrations').then(data=>{if(active){setState(data);setForm({postizApiKey:data.config.postizApiKey,postizIntegrationId:data.config.postizIntegrationId});}}).catch(e=>{if(active)setError(errorText(e));}).finally(()=>{if(active)setBusy(false);});return()=>{active=false;};},[]);
 async function refresh(){setBusy(true);setError('');try{setState(await request<Connection>('/integrations'));}catch(e){setError(errorText(e));}finally{setBusy(false);}}
 async function save(){setBusy(true);setError('');setNotice('');try{setState(await send<Connection>('/integrations',form,'PUT'));setNotice('Đã lưu kết nối kênh đăng.');}catch(e){setError(errorText(e));}finally{setBusy(false);}}
 const connected=!!state?.postizKeyConfigured&&!!state?.config.postizIntegrationId;
 return <><header className="heading"><div className="eyebrow"><i/>KẾT NỐI</div><h1>Tạo video & kênh đăng</h1><p>Tạo, xem, sửa và tải video ngay trong Studio. Kết nối kênh đăng khi cần xuất bản.</p></header>
 {error&&<p role="alert" className="error">{error}</p>}{notice&&<p role="status" className="feedback">{notice}</p>}
 <div className="studio-grid"><div className="stack"><section className="panel"><div className="sect-title"><Workflow/><h2>Bộ xử lý video</h2><button className="subtle ml-auto" disabled={busy} onClick={refresh}><RefreshCw size={14}/>Kiểm tra lại</button></div>
 <p role="status">{!state?'Đang kiểm tra…':state.services.n8n.online?<><CheckCircle2 size={16}/> Sẵn sàng tạo và chỉnh sửa video</>:<><AlertCircle size={16}/> Bộ xử lý chưa sẵn sàng</>}</p><p>Hệ thống tự đọc tư liệu, lên ý tưởng, dựng hình, phối âm và kiểm tra kết quả. Anh theo dõi tiến độ trong bản nháp.</p><small>Không cần mở một công cụ khác hoặc tạo thêm tài khoản để làm video.</small></section>
 <section className="panel"><div className="sect-title"><Share2/><h2>Kênh đăng video</h2></div><p>{connected?'Đã lưu thông tin kênh đăng.':'Chưa kết nối kênh đăng. Anh vẫn có thể tạo, sửa và tải MP4 bình thường.'}</p>
 <details><summary>Cấu hình kết nối đăng bài</summary><p>Phần này dành cho người quản lý kết nối. Chỉ cần cấu hình khi muốn lên lịch đăng từ Studio.</p><div className="form-grid"><label>Postiz API Key<input type="password" autoComplete="off" placeholder={state?.postizKeyConfigured?'Đã lưu khóa; để trống để giữ nguyên':'Nhập khóa kết nối'} value={form.postizApiKey} onChange={e=>setForm({...form,postizApiKey:e.target.value})}/></label><label>Mã kênh đăng<input value={form.postizIntegrationId} onChange={e=>setForm({...form,postizIntegrationId:e.target.value})}/></label></div><button className="primary fit" disabled={busy} onClick={save}><Save size={15}/>Lưu kết nối</button></details></section></div>
 <aside className="right"><BackupStatus/><section className="panel"><h2>Một nơi làm việc</h2><p>Nhập tư liệu ở màn Tạo nội dung. Mở bản nháp để xem video và yêu cầu AI chỉnh sửa. Tải MP4 hoặc duyệt để lên lịch đăng khi đã kết nối kênh.</p></section></aside></div></>;
}
