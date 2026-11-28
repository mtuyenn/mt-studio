import type {Metadata} from 'next';
import Shell from '../components/Shell';
import './globals.css';
export const metadata:Metadata={title:'Frame Studio · Marketing Studio',description:'Tạo, chỉnh sửa và duyệt nội dung cho thương hiệu',icons:{icon:'/studio-icon.svg'}};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="vi"><body><Shell>{children}</Shell></body></html>}