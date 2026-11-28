import {z} from 'zod';
import {ask} from './cli';
export async function QACriticAgent(brief:unknown,copy:unknown,story:unknown){
 return ask(
  z.object({
   pass:z.boolean(),
   issues:z.array(z.object({
    agent:z.enum(['CopywriterAgent','StoryboardAgent']),
    reason:z.string().min(1),
   })),
  }),
  'Kiểm tra dữ kiện thương mại và yêu cầu rõ ràng của người dùng/skill: không bịa giá, ưu đãi, thông số, cam kết hay lời chứng thực. Cảm xúc, tính từ, ẩn dụ, số thứ tự và minh họa được tự do. Không áp hạn ngạch từ, số cảnh, thời lượng kênh, hook/CTA, ảnh thật, màu hay kiểu bố cục. Không suy đoán lỗi nhìn hình từ mã: bước visual review sẽ xem khung hình thật. Chỉ trả vấn đề có căn cứ và chỉ rõ agent cần sửa. Lỗi caption thuộc CopywriterAgent, lỗi cảnh thuộc StoryboardAgent. Đạt thì pass=true, issues=[].',
  {brief,copy,story}
 );
}
