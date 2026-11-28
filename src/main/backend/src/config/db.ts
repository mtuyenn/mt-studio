import dotenv from 'dotenv';
dotenv.config({override:true,quiet:true});
import mysql, {type PoolConnection, type RowDataPacket} from 'mysql2/promise';
import path from 'node:path';
export const storage = path.resolve(process.env.STORAGE_DIR||'../../../storage');
export const port = Number(process.env.PORT || 4000);
export const origin = process.env.PUBLIC_API || 'http://127.0.0.1:'+port;
export const db = mysql.createPool({host:process.env.MYSQL_HOST || '127.0.0.1', port:Number(process.env.MYSQL_PORT||3307), user:process.env.MYSQL_USER||'studio', password:process.env.MYSQL_PASSWORD||'studio_local',database:process.env.MYSQL_DATABASE||'marketing', charset:'utf8mb4', timezone:'Z', connectionLimit:10});
export async function rows<T>(sql:string,args:unknown[]=[],cx:PoolConnection|typeof db=db):Promise<T[]> {
 const [result]=await cx.query<RowDataPacket[]>(sql,args); return result as T[];
}
export async function transaction<T>(fn:(c:PoolConnection)=>Promise<T>) {
 const c=await db.getConnection();
 try {await c.beginTransaction();const result=await fn(c);await c.commit();return result;}
 catch(e){await c.rollback();throw e;} finally{c.release();}
}
export class Problem extends Error {constructor(public status:number,message:string){super(message);}}
