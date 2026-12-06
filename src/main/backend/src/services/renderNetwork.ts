import {createServer,request as httpRequest,type Server} from 'node:http';
import type {ChromiumOptions} from '@remotion/renderer';
import {origin} from '../config/db';
let server:Server|undefined,ready:Promise<ChromiumOptions>|undefined;
export function renderNetworkOptions(){
 return ready??=(async()=>{
  const allowed=new URL(origin);
  server=createServer((req,res)=>{
   let target:URL;try{target=new URL(req.url||'');}catch{res.writeHead(403).end();return;}
   const asset=target.origin===allowed.origin&&/^\/(media\/|studio\/render\/)/.test(target.pathname);
   // OffthreadVideo fetches decoded frames from Remotion's loopback /proxy.
   // Validate its source and every query field; it must never become a way
   // for guest code to make the compositor download an arbitrary URL.
   let videoProxy=false;
   if(target.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(target.hostname)&&Number(target.port)>=1024&&target.pathname==='/proxy'){
    try{const src=new URL(target.searchParams.get('src')||''),keys=[...target.searchParams.keys()],time=Number(target.searchParams.get('time'));
     videoProxy=src.origin===allowed.origin&&src.pathname.startsWith('/media/')&&!src.username&&!src.password&&Number.isFinite(time)&&time>=0&&time<=3600&&keys.length===new Set(keys).size&&keys.every(k=>['src','time','transparent','toneMapped'].includes(k))&&['transparent','toneMapped'].every(k=>['true','false'].includes(target.searchParams.get(k)||''));
    }catch{}
   }
   if(target.username||target.password||!['GET','HEAD','OPTIONS'].includes(req.method||'')||!asset&&!videoProxy){res.writeHead(403).end('Renderer network blocked');return;}
   const headers:Record<string,string|string[]|undefined>={...req.headers,host:target.host};delete headers.authorization;delete headers.cookie;delete headers['x-studio-admin'];delete headers['x-studio-token'];
   const upstream=httpRequest(target,{method:req.method,headers,agent:false,timeout:30000},response=>{res.writeHead(response.statusCode||502,{...response.headers,connection:'close'});response.pipe(res);});
   upstream.on('timeout',()=>upstream.destroy(Error('Renderer resource timeout')));upstream.on('error',()=>{if(!res.headersSent)res.writeHead(502);res.end();});req.on('aborted',()=>upstream.destroy());req.pipe(upstream);
  });
  server.on('connect',(_req,socket)=>socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'));
  server.on('upgrade',(_req,socket)=>socket.destroy());
  await new Promise<void>((resolve,reject)=>{server!.once('error',reject);server!.listen(0,'127.0.0.1',resolve);});server.unref();
  const port=(server.address() as {port:number}).port;
  return {flags:{'proxy-server':'http://127.0.0.1:'+port,'proxy-bypass-list':'<-loopback>','force-webrtc-ip-handling-policy':'disable_non_proxied_udp','dns-prefetch-disable':true,'disable-quic':true}};
 })().catch(error=>{ready=undefined;server?.close();throw error;});
}
export function closeRenderNetwork(){server?.closeAllConnections();server?.close();ready=undefined;server=undefined;}
