import {ffmpeg,ffprobe,run} from '../src/config/media';
import {db} from '../src/config/db';
import path from 'node:path';
if(!process.argv[2])throw Error('Pass the existing MP4 file to inspect.');
const file=path.resolve(process.argv[2]);
try{const probe=await run(ffprobe,['-v','error','-show_entries','stream=codec_name,width,height,r_frame_rate:format=duration,size','-of','json',file],{windowsHide:true});console.log(probe.stdout.trim());
 const audio=await run(ffmpeg,['-hide_banner','-i',file,'-af','loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json','-f','null','-'],{windowsHide:true,maxBuffer:1000000});console.log(audio.stderr.slice(-650));
}finally{await db.end();}
