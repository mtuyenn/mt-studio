import {ffmpeg,ffprobe,run} from '../src/config/media';
import {db} from '../src/config/db';
import path from 'node:path';
const file=path.resolve('../../../target/remotion-smoke.mp4');
try{const probe=await run(ffprobe,['-v','error','-show_entries','stream=codec_name,width,height,r_frame_rate:format=duration,size','-of','json',file],{windowsHide:true});console.log(probe.stdout.trim());
 await run(ffmpeg,['-y','-v','error','-i',file,'-vf','fps=1/5,scale=270:480,tile=5x2','-frames:v','1','../../../target/remotion-filmstrip.jpg'],{windowsHide:true});
 const audio=await run(ffmpeg,['-hide_banner','-i',file,'-af','loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json','-f','null','-'],{windowsHide:true,maxBuffer:1000000});console.log(audio.stderr.slice(-650));
}finally{await db.end();}
