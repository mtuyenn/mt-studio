import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
export const chromePath=()=>process.env.CHROME_PATH||(process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':'/usr/bin/chromium');
const bin=process.env.FFMPEG_DIR||(process.platform==='win32'?path.join(process.env.LOCALAPPDATA||'','MocStudio/tools/ffmpeg-8.1-lgpl/ffmpeg-n8.1-latest-win64-lgpl-8.1/bin'):'');
export const ffmpeg=path.join(bin,process.platform==='win32'?'ffmpeg.exe':'ffmpeg'),ffprobe=path.join(bin,process.platform==='win32'?'ffprobe.exe':'ffprobe');
export const run=promisify(execFile);
let check:Promise<void>|undefined;
export function checkFFmpeg(){return check??=(async()=>{for(const exe of [ffmpeg,ffprobe]){const r=await run(exe,['-L'],{windowsHide:true});const license=r.stdout+' '+r.stderr;if(!/Lesser General Public License/i.test(license)||/--enable-(gpl|nonfree)(?:\s|$)/i.test(license))throw Error('Cần bản FFmpeg LGPL độc lập trong FFMPEG_DIR');}})().catch(e=>{check=undefined;throw e;});}

let pythonCheck:Promise<void>|undefined,checkedPython='';
/** Check the same interpreter used by PDF, motion-strip and phone-frame tasks. */
export function checkMediaPython(){
 const python=process.env.PYTHON||'python';
 if(checkedPython!==python){checkedPython=python;pythonCheck=undefined;}
 return pythonCheck??=(async()=>{
  try{
   await run(python,['-c','import sys; print(sys.executable, flush=True); from PIL import Image, ImageOps, ImageDraw; import pypdf, pypdfium2; Image.new("RGB", (2, 2)).resize((1, 1), Image.Resampling.LANCZOS)'],{windowsHide:true,timeout:15000});
  }catch(error){
   const e=error as Error&{stdout?:string;stderr?:string};
   const executable=e.stdout?.trim()||python;
   const missing=/ModuleNotFoundError: No module named '([^']+)'/.exec(e.stderr||'')?.[1];
   throw Error(`Python xử lý media chưa sẵn sàng (${executable})${missing?': thiếu '+(missing==='PIL'?'Pillow':missing):''}. Đặt PYTHON tới đúng môi trường và chạy "${executable}" -m pip install -r requirements.txt trước khi tạo video.`);
  }
 })().catch(error=>{pythonCheck=undefined;throw error;});
}
