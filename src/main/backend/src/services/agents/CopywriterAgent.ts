import {z} from 'zod';
import {ask} from './cli';
import {agentSkill} from './agentSkills';
export const copy=z.object({
 angle:z.string().min(1),
 title:z.string().min(1),
 captions:z.object({
  Facebook:z.string().min(1),
  TikTok:z.string().min(1),
  Threads:z.string().min(1),
 }),
 cta:z.string(),
 price:z.string(),
 keywords:z.array(z.string()),
});
export async function CopywriterAgent(brief:unknown,feedback:string[]){
 return ask(
  copy,
  await agentSkill('direction')+'\nTừ dữ kiện có căn cứ (facts) và hồ sơ thương hiệu, hãy tự do sáng tạo góc đánh quảng cáo hấp dẫn nhất và viết 3 caption mang phong cách thật sự khác biệt cho từng nền tảng: Facebook (kể chuyện có chiều sâu, thuyết phục + CTA rõ), TikTok (mở đầu đánh thẳng tâm lý, súc tích, bắt nhịp nhanh + hashtag), Threads (tự nhiên, sắc sảo, gợi thảo luận). Bạn ĐƯỢC TỰ DO dùng ngôn từ giàu cảm xúc, phép so sánh, câu hỏi ngược, tính từ sinh động để thu hút người xem. CHỈ ràng buộc tính trung thực thương mại: mọi con số về giá, mức giảm giá, thông số kỹ thuật, địa chỉ hay cam kết pháp lý/y khoa phải bám đúng facts hoặc hồ sơ (không bịa giá hoặc ưu đãi ảo), giữ nguyên price rỗng nếu nguồn không nêu giá. Tôn trọng danh sách từ cần tránh (avoid) và xử lý các góp ý từ QA nếu có.',
  {brief,feedback}
 );
}
