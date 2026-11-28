import Link from 'next/link';
import VoiceSamples from '../../components/VoiceSamples';

export default function VoicesPage(){
 return <section className="panel">
  <Link href="/">← Tạo nội dung</Link>
  <h1>Nghe thử 25 giọng VieNeu</h1>
  <p>Cùng một câu đọc để so sánh từng giọng. Bấm phát để nghe.</p>
  <VoiceSamples/>
 </section>;
}
