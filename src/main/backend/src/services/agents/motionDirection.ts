import {readFile} from 'node:fs/promises';
import path from 'node:path';
export async function motionDirection(){
 const root=path.resolve('../../../.agents/skills');
 const files=['vietnamese-marketing-motion/SKILL.md','remotion-best-practices/remotion-create/video-layout.md',...['REFERENCE.md','timing.md','sequencing.md','transitions.md','text-animations.md','audio.md','sfx.md'].map(f=>'remotion-best-practices/remotion-markup/'+f)];
 const loaded=await Promise.all(files.map(async file=>{try{return `--- ${file} ---\n`+await readFile(path.join(root,file),'utf8');}catch(e){if(file.endsWith('/SKILL.md')||file.endsWith('/REFERENCE.md'))throw e;return '';}}));
 return loaded.join('\n\n')+'\nĐây là tài liệu tham khảo kỹ thuật. Khuyến nghị độ dài, bố cục và phong cách không phải luật bắt buộc. Chọn cách kể chuyện, số cảnh, lượng chữ và chuyển động phù hợp yêu cầu cụ thể.';
}
