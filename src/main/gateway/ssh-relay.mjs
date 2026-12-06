// HTTP over a PTY shell session. Nodaroo's shared SSH has no TCP forwarding.
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {timingSafeEqual} from 'node:crypto';
import {PassThrough,Writable} from 'node:stream';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

// PTYs may translate CR/LF or interpret control bytes. Only short ASCII lines
// cross the PTY; the decoded HTTP/MP4 bytes remain unchanged.
export function ttyTransport(input,output){
 const decoded=new PassThrough();let text='',started=false;
 input.on('data',chunk=>{
  text+=chunk.toString('ascii');
  let end;while((end=text.indexOf('\n'))>=0){
   const line=text.slice(0,end).replace(/\r$/,'');text=text.slice(end+1);
   if(line.startsWith('MT64:')){
    const value=line.slice(5);if(value.length>1024||value.length%4||!/^([A-Za-z0-9+/]{4})*([A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)){decoded.destroy(Error('Dữ liệu PTY không hợp lệ.'));return;}
    started=true;decoded.write(Buffer.from(value,'base64'));
   }else if(started&&line.trim()){decoded.destroy(Error('PTY chèn dữ liệu ngoài cầu nối.'));return;}
  }
  if(text.length>8192)decoded.destroy(Error('PTY chưa khởi động đúng cầu nối.'));
 });
 input.once('end',()=>decoded.end());input.once('error',e=>decoded.destroy(e));
 const encoded=new Writable({write(chunk,_encoding,callback){
  void(async()=>{
   for(let offset=0;offset<chunk.length;offset+=24*1024){
    const base64=chunk.subarray(offset,offset+24*1024).toString('base64'),lines=[];
    for(let start=0;start<base64.length;start+=1024)lines.push('MT64:'+base64.slice(start,start+1024)+'\n');
    await new Promise((resolve,reject)=>output.write(lines.join(''),error=>error?reject(error):resolve()));
   }
  })().then(()=>callback(),callback);
 }});
 output.on('error',e=>encoded.destroy(e));
 return {input:decoded,output:encoded};
}

const magic=Buffer.from('MT-STUDIO-SSH/1\n'),maxBody=50*1024*1024,maxHeader=4096;
function allowed(method,url){return method==='GET'&&['/health','/events','/backups'].includes(url)||method==='POST'&&['/activate','/sync','/ack','/command','/backups'].includes(url)||['GET','PUT'].includes(method)&&/^\/(?:files|backup-chunks)\/[a-f0-9]{64}$/.test(url)||method==='GET'&&/^\/backups\/backup-\d{13}-[a-f0-9]{8}$/.test(url);}
async function collect(stream,max=maxBody){const parts=[];let size=0;for await(const part of stream){size+=part.length;if(size>max)throw Error('Dữ liệu vượt giới hạn cầu nối.');parts.push(Buffer.from(part));}return Buffer.concat(parts,size);}
function framing(input,output,onFrame,onError,initiator=true){
 let queue=[],available=0,offset=0,phase='magic',length=0,meta=null,serial=Promise.resolve(),failed=false,banner=Buffer.alloc(0);
 const take=n=>{const result=Buffer.allocUnsafe(n);let at=0;while(at<n){const first=queue[0],size=Math.min(n-at,first.length-offset);first.copy(result,at,offset,offset+size);at+=size;offset+=size;available-=size;if(offset===first.length){queue.shift();offset=0;}}return result;};
 const fail=()=>{if(!failed){failed=true;onError(Error('Phiên SSH bị ngắt hoặc trả dữ liệu không đúng định dạng cầu nối.'));}};
 input.on('error',fail);output.on('error',fail);
 input.on('data',chunk=>{
  if(failed)return;
  try{
   if(phase==='magic'){
    banner=Buffer.concat([banner,chunk]);const index=banner.indexOf(magic);
    if(index<0){if(banner.length>8192)throw Error('Missing handshake');return;}
    chunk=banner.subarray(index+magic.length);banner=Buffer.alloc(0);phase='length';if(!initiator)output.write(magic);
   }
   if(chunk.length){queue.push(chunk);available+=chunk.length;}
   for(;;){
    if(phase==='length'){if(available<4)break;length=take(4).readUInt32BE();if(!length||length>maxHeader)throw Error('Bad header');phase='header';}
    if(phase==='header'){if(available<length)break;meta=JSON.parse(take(length).toString());if(!Number.isSafeInteger(meta.bytes)||meta.bytes<0||meta.bytes>maxBody)throw Error('Bad body');phase='body';}
    if(phase==='body'){if(available<meta.bytes)break;const body=take(meta.bytes),header=meta;meta=null;phase='length';onFrame(header,body);}
   }
  }catch{fail();}
 });
 if(initiator)output.write(magic);
 return (header,body=Buffer.alloc(0))=>{
  if(body.length>maxBody)return Promise.reject(Error('Tệp vượt giới hạn 50 MB.'));
  const json=Buffer.from(JSON.stringify({...header,bytes:body.length}));if(json.length>maxHeader)return Promise.reject(Error('Header quá lớn.'));
  const prefix=Buffer.allocUnsafe(4);prefix.writeUInt32BE(json.length);
  const write=bytes=>new Promise((resolve,reject)=>output.write(bytes,error=>error?reject(error):resolve()));
  serial=serial.then(async()=>{if(failed)throw Error('SSH disconnected');await write(prefix);await write(json);if(body.length)await write(body);});return serial;
 };
}
const errorBody=(message,ambiguous=true)=>Buffer.from(JSON.stringify({error:message,ambiguous}));
export async function serveRemote(input,output){
 const requests=new Set();let ended=false;
 const stop=()=>{ended=true;for(const c of requests)c.abort();};
 input.once('end',stop);input.once('close',stop);
 const send=framing(input,output,(head,body)=>{
  if(ended)return;
  if(!Number.isSafeInteger(head.id)||head.id<1||!allowed(head.method,head.url)||typeof head.authorization!=='string'||head.authorization.length>256){void send({id:head.id,status:400,contentType:'application/json'},errorBody('Yêu cầu cầu nối không hợp lệ.',false)).catch(stop);return;}
  if(requests.size>=4){void send({id:head.id,status:503,contentType:'application/json'},errorBody('Cầu nối đang bận. Thử lại sau.',false)).catch(stop);return;}
  const controller=new AbortController();requests.add(controller);
  void(async()=>{
   try{
    const result=await fetch('http://127.0.0.1:4411'+head.url,{method:head.method,headers:{Authorization:head.authorization,'Content-Type':head.contentType||'application/json'},...(head.method==='GET'?{}:{body}),redirect:'error',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(210000)])});
    const bytes=result.body?await collect(result.body):Buffer.alloc(0);
    await send({id:head.id,status:result.status,contentType:result.headers.get('content-type')||'application/octet-stream'},bytes);
   }catch{if(!ended)await send({id:head.id,status:502,contentType:'application/json'},errorBody('Kết nối tới bộ nhận đơn bị gián đoạn. Kiểm tra kết quả trước khi gửi lại.')).catch(stop);}
   finally{requests.delete(controller);}
  })();
 },stop);
 await send({type:'ready',version:1});
 await new Promise(resolve=>{input.once('end',resolve);input.once('close',resolve);input.once('error',resolve);output.once('error',resolve);});stop();
}

export function createLocalRelay({input,output,key,onReady=()=>{},onFailure=()=>{}}){
 const auth=Buffer.from('Bearer '+key),pending=new Map();let sequence=0,ready=false,failed=false,reading=0;
 const fail=()=>{
  if(failed)return;failed=true;ready=false;
  for(const item of pending.values()){clearTimeout(item.timer);if(!item.res.destroyed){item.res.writeHead(503,{'Content-Type':'application/json'});item.res.end(errorBody('Phiên SSH đã ngắt; đơn trên VPS vẫn được giữ.'));}}
  pending.clear();onFailure();
 };
 const send=framing(input,output,(head,body)=>{
  if(head.type==='ready'&&head.version===1){ready=true;onReady();return;}
  const item=pending.get(head.id);if(!item)return;
  if(!Number.isInteger(head.status)||head.status<100||head.status>599||typeof head.contentType!=='string'||/[\r\n]/.test(head.contentType)){fail();return;}
  clearTimeout(item.timer);pending.delete(head.id);if(item.res.destroyed)return;
  item.res.writeHead(head.status,{'Content-Type':head.contentType,'Content-Length':body.length,'Cache-Control':'no-store'});item.res.end(body);
 },fail,false);
 input.once('end',fail);input.once('close',fail);
 const server=createServer(async(req,res)=>{
  const supplied=Buffer.from(req.headers.authorization||'');
  if(supplied.length!==auth.length||!timingSafeEqual(supplied,auth)){res.writeHead(401);res.end();return;}
  if(!allowed(req.method,req.url)){res.writeHead(404);res.end();return;}
  if(!ready||failed||pending.size+reading>=4){res.writeHead(503,{'Content-Type':'application/json'});res.end(errorBody('Cầu nối SSH chưa sẵn sàng hoặc đang bận.',false));return;}
  reading++;let body;try{body=await collect(req);}catch{res.writeHead(413);res.end();return;}finally{reading--;}
  if(res.destroyed)return;
  const id=++sequence,timer=setTimeout(()=>{pending.delete(id);if(!res.destroyed){res.writeHead(504,{'Content-Type':'application/json'});res.end(errorBody('Cầu nối hết thời gian chờ. Kiểm tra kết quả trước khi gửi lại.'));}},220000);
  pending.set(id,{res,timer});
  res.once('close',()=>{clearTimeout(timer);pending.delete(id);});
  try{await send({id,method:req.method,url:req.url,authorization:req.headers.authorization,contentType:req.headers['content-type']||'application/json'},body);}catch{fail();}
 });
 server.requestTimeout=230000;
 return {server,fail,get ready(){return ready&&!failed;}};
}

export async function startLocal({key,port=4411}){
 if(key.length<40)throw Error('Thiếu khóa ghép nối.');
 // Nodaroo requires a PTY and starts a shell even for exec requests. Bootstrap
 // a short command inside that shell. The installed worker uses TTY-safe lines.
 const child=spawn('ssh',['-tt','-e','none','-p','26902','-o','ServerAliveInterval=30','-o','ServerAliveCountMax=3','root@us4.nodaroo.fun'],{stdio:['pipe','pipe','inherit'],windowsHide:true});
 let prelude=Buffer.alloc(0),prepared=false;
 child.stdout.on('data',chunk=>{
  if(prepared)return;prelude=Buffer.concat([prelude,chunk]);
  if(!prepared&&/root@[^\r\n]{1,180}#\s*$/.test(prelude.toString().replace(/\x1b\[[0-?]*[ -/]*[@-~]/g,''))){
   prepared=true;console.log('Đã đăng nhập VPS; đang khởi tạo cầu nối.');
   child.stdin.write('stty -echo; exec node /root/mt-studio-bot/ssh-relay.mjs --remote\r');
  }
  if(prelude.length>8192)stop();
 });
 let timer,reapTimer,stopping=false,wasReady=false;
 const closeLocal=()=>{clearTimeout(timer);relay.server.closeAllConnections();relay.server.close();};
 const stop=()=>{if(stopping)return;stopping=true;clearTimeout(reapTimer);closeLocal();relay.fail();if(child.exitCode===null)child.kill();};
 const transport=ttyTransport(child.stdout,child.stdin);
 const relay=createLocalRelay({...transport,key,onReady:()=>{wasReady=true;clearTimeout(timer);console.log('MT Studio: cầu nối SSH đã sẵn sàng tại 127.0.0.1:'+port+'. Giữ cửa sổ này mở khi sử dụng Studio.');},onFailure:()=>{
  if(stopping)return;
  console.error(wasReady?'Cầu nối SSH đã ngắt.':'SSH chưa trả tín hiệu khởi động cầu nối.');
  closeLocal();process.exitCode=1;
  // stdout may close before SSH flushes stderr and reports the remote exit code.
  // Do not kill it immediately and hide the error that explains the failure.
  reapTimer=setTimeout(()=>{if(child.exitCode===null)child.kill();},2000);
 }});
 child.once('error',()=>{console.error('Không khởi động được SSH. Kiểm tra OpenSSH trên máy.');stop();process.exitCode=1;});
 child.once('close',(code,signal)=>{console.error('SSH đã đóng: mã '+String(code)+(signal?' · '+signal:'')+'. '+(wasReady?'Bot VPS vẫn giữ đơn.':'Chưa ghép nối; cần kiểm tra quyền chạy lệnh SSH.'));stop();process.exitCode=1;});
 relay.server.once('error',error=>{console.error(error.code==='EADDRINUSE'?'Cổng 4411 đang được dùng. Bấm Ctrl+C trong cửa sổ ssh -NT cũ trước rồi chạy lại.':'Không mở được cầu nối tại máy Studio.');stop();process.exitCode=1;});
 relay.server.listen(port,'127.0.0.1');
 console.log('Đang mở phiên SSH có PTY. Nhập mật khẩu VPS khi được hỏi.');
 timer=setTimeout(()=>{console.error('Chưa nhận được xác nhận từ VPS. Kiểm tra đăng nhập và quyền chạy lệnh SSH.');stop();process.exitCode=1;},120000);
 for(const signal of ['SIGINT','SIGTERM'])process.once(signal,stop);
 return {child,relay,stop};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)&&process.argv.includes('--remote')){
 process.stdout.write('\n');
 const transport=ttyTransport(process.stdin,process.stdout);
 await serveRemote(transport.input,transport.output);
}
