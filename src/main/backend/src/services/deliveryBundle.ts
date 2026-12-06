import path from 'node:path';
import {readFile,stat} from 'node:fs/promises';
import {storage,rows,db,Problem} from '../config/db';
import {fileIdentity} from './artifacts';
import {telegramArtifact} from './telegramDelivery';
import {telegramDraft} from '../models/telegram';
import {createHash} from 'node:crypto';

const crcTable=Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=(c&1)?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
function crc32(b:Buffer){let c=0xffffffff;for(const x of b)c=crcTable[(c^x)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
// Stored ZIP: MP4 is already compressed. UTF-8 names/content, no shell or re-render.
export function deliveryZip(files:{name:string;bytes:Buffer}[]){
 const parts:Buffer[]=[],directory:Buffer[]=[];let offset=0;
 for(const file of files){
  const name=Buffer.from(file.name),crc=crc32(file.bytes),local=Buffer.alloc(30),central=Buffer.alloc(46);
  local.writeUInt32LE(0x04034b50);local.writeUInt16LE(20,4);local.writeUInt16LE(0x800,6);local.writeUInt16LE(0x21,12);local.writeUInt32LE(crc,14);local.writeUInt32LE(file.bytes.length,18);local.writeUInt32LE(file.bytes.length,22);local.writeUInt16LE(name.length,26);
  central.writeUInt32LE(0x02014b50);central.writeUInt16LE(20,4);central.writeUInt16LE(20,6);central.writeUInt16LE(0x800,8);central.writeUInt16LE(0x21,14);central.writeUInt32LE(crc,16);central.writeUInt32LE(file.bytes.length,20);central.writeUInt32LE(file.bytes.length,24);central.writeUInt16LE(name.length,28);central.writeUInt32LE(offset,42);
  parts.push(local,name,file.bytes);directory.push(central,name);offset+=local.length+name.length+file.bytes.length;
 }
 const index=Buffer.concat(directory),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(files.length,8);end.writeUInt16LE(files.length,10);end.writeUInt32LE(index.length,12);end.writeUInt32LE(offset,16);
 return Buffer.concat([...parts,index,end]);
}
export async function verifiedDeliveryFile(id:string,revision:number){
 const artifact=await telegramArtifact(id,revision);
 const root=path.resolve(storage,'exports')+path.sep;
 if(!path.resolve(artifact.file).toLowerCase().startsWith(root.toLowerCase())||await fileIdentity(artifact.file)!==artifact.hash)throw new Problem(409,'MP4 lưu trữ bị thiếu hoặc thay đổi');
 return artifact;
}
export async function customerDeliveryBundle(id:string,revision:number){
 const artifact=await verifiedDeliveryFile(id,revision);
 const [saved]=await rows<{caption:string|null}>('SELECT caption FROM telegram_deliveries WHERE order_id=? AND revision=?',[id,revision]);
 let caption=saved.caption;
 if(caption===null){
  const {draft}=await telegramDraft(id);
  if(draft.output?.id!==revision)throw new Problem(409,'Bản cũ chưa lưu caption. Có thể tải riêng MP4; hệ thống không ghép caption của bản mới vào bản cũ.');
  caption=draft.output.caption;
  await db.query('UPDATE telegram_deliveries SET caption=? WHERE order_id=? AND revision=? AND caption IS NULL',[caption,id,revision]);
 }
 if((await stat(artifact.file)).size>128*1024*1024)throw new Problem(413,'File quá lớn để đóng gói trực tiếp. Hãy tải MP4 riêng.');
 const bytes=await readFile(artifact.file);
 if(createHash('sha256').update(bytes).digest('hex')!==artifact.hash)throw new Problem(409,'MP4 thay đổi khi chuẩn bị gói giao');
 return deliveryZip([{name:'video-1080p.mp4',bytes},{name:'caption.txt',bytes:Buffer.from('\ufeff'+caption,'utf8')}]);
}
