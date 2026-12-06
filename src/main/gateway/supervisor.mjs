import {spawn} from 'node:child_process';
import {openSync,closeSync,mkdirSync,statSync,renameSync} from 'node:fs';
mkdirSync('logs',{recursive:true,mode:0o700});
let child,stopping=false;
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>{stopping=true;child?.kill('SIGTERM');});
while(!stopping){
 try{if(statSync('logs/gateway.log').size>10*1024*1024)renameSync('logs/gateway.log','logs/gateway.previous.log');}catch{}
 const output=openSync('logs/gateway.log','a',0o600);
 // fd 9 is the flock inherited from run.sh. Keep it in the gateway too, so an
 // unexpected supervisor exit cannot start a second gateway beside its child.
 child=spawn(process.execPath,['--env-file=.env','gateway.mjs'],{stdio:['ignore',output,output,9]});closeSync(output);
 const result=await new Promise(resolve=>{child.once('error',()=>resolve('spawn error'));child.once('exit',(code,signal)=>resolve(signal||code));});
 if(!stopping){console.log(new Date().toISOString(),'Gateway stopped:',result,'; restarting in 5s');await new Promise(r=>setTimeout(r,5000));}
}
