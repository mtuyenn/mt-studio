import {NextRequest,NextResponse} from 'next/server';
import {readFile} from 'node:fs/promises';
import path from 'node:path';

// This is a local desktop administrator surface. LAN/public hosting requires
// a separate authenticated deployment; spoofed Host/Origin never gets the key.
export async function proxy(req:NextRequest){
 const host=req.headers.get('host')||'';
 if(!/^(127\.0\.0\.1|localhost|\[::1\]):\d+$/.test(host))return new NextResponse('Studio chỉ mở trên máy chủ',{status:403});
 const origin=req.headers.get('origin');
 if(req.nextUrl.pathname.startsWith('/api/')&&((origin&&origin!=='http://'+host)||req.headers.get('sec-fetch-site')==='cross-site'))return new NextResponse('Origin không hợp lệ',{status:403});
 const headers=new Headers(req.headers);headers.delete('x-studio-admin');
 if(req.nextUrl.pathname.startsWith('/api/')&&!req.nextUrl.pathname.startsWith('/api/internal/')){
  try{headers.set('x-studio-admin',(await readFile(path.resolve(process.env.STUDIO_STORAGE_DIR||'../../../storage','runtime','admin.key'),'utf8')).trim());}
  catch{return new NextResponse('API chưa sẵn sàng',{status:503});}
 }
 const response=NextResponse.next({request:{headers}});
 if(!/^\/(api|media|studio)(\/|$)/.test(req.nextUrl.pathname))response.headers.set('Content-Security-Policy',"frame-src http://127.0.0.1:3000/studio/player http://localhost:3000/studio/player; object-src 'none'; base-uri 'self'");
 return response;
}
export const config={matcher:['/((?!_next/static|_next/image|favicon.ico).*)']};
