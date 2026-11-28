import {ffmpeg,ffprobe,run} from '../src/config/media';
import {db} from '../src/config/db';
const file='C:/Users/minht/Downloads/Download (2).mp4';
try{
 const probe=await run(ffprobe,['-v','error','-show_entries','format=duration,size:stream=codec_name,width,height,r_frame_rate','-of','json',file],{windowsHide:true});console.log(probe.stdout);
 const seconds=Number(JSON.parse(probe.stdout).format.duration);const interval=seconds/12;
 await run(ffmpeg,['-y','-v','error','-i',file,'-vf',`fps=1/${interval},scale=270:-2,tile=4x3`,'-frames:v','1','../../../target/reference-overview.jpg'],{windowsHide:true});
 await run(ffmpeg,['-y','-v','error','-ss','0','-i',file,'-t','8','-vn','-c:a','libmp3lame','../../../target/reference-audio.mp3'],{windowsHide:true}).catch(()=>{});
}finally{await db.end();}
