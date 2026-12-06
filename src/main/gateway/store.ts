import {DatabaseSync} from 'node:sqlite';
import {mkdirSync} from 'node:fs';
import path from 'node:path';
import type {RemoteEvent} from '../../shared/telegramRemote';
export class GatewayStore {
 readonly db:DatabaseSync;
 constructor(readonly root:string){
  mkdirSync(root,{recursive:true,mode:0o700});
  this.db=new DatabaseSync(path.join(root,'gateway.sqlite'));
  this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
   CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS customers(id TEXT PRIMARY KEY,data TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY,number INTEGER UNIQUE NOT NULL,customer_id TEXT NOT NULL,data TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS seen(id INTEGER PRIMARY KEY);
   CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY AUTOINCREMENT,kind TEXT NOT NULL,payload TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS outbox(id INTEGER PRIMARY KEY AUTOINCREMENT,chat TEXT NOT NULL,payload TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending',error TEXT);
   CREATE TABLE IF NOT EXISTS files(hash TEXT PRIMARY KEY,file TEXT NOT NULL,bytes INTEGER NOT NULL);
   CREATE TABLE IF NOT EXISTS commands(id TEXT PRIMARY KEY,hash TEXT NOT NULL,status TEXT NOT NULL,result TEXT,error TEXT);
   CREATE INDEX IF NOT EXISTS order_customer ON orders(customer_id,number);
  `);
  this.db.exec(`UPDATE customers SET data=json_set(data,'$.access','allowed') WHERE json_extract(data,'$.access')='pending';
   UPDATE events SET payload=json_set(payload,'$.access','allowed') WHERE kind='customer' AND json_extract(payload,'$.access')='pending';`);
  if(!this.get('id'))this.set('id',crypto.randomUUID());
  this.db.prepare("UPDATE outbox SET status='uncertain',error='Khởi động lại trong lúc gửi' WHERE status='sending'").run();
  this.db.prepare("UPDATE commands SET status='uncertain',error='Khởi động lại trong lúc gửi' WHERE status='sending'").run();
 }
 get(key:string){const row=this.db.prepare('SELECT value FROM settings WHERE key=?').get(key);return row?JSON.parse(String(row.value)):undefined;}
 set(key:string,value:unknown){this.db.prepare('INSERT INTO settings VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key,JSON.stringify(value));}
 tx<T>(work:()=>T):T{this.db.exec('BEGIN IMMEDIATE');try{const result=work();this.db.exec('COMMIT');return result;}catch(e){this.db.exec('ROLLBACK');throw e;}}
 customer(id:string):any{const v=this.db.prepare('SELECT data FROM customers WHERE id=?').get(id);return v?JSON.parse(String(v.data)):null;}
 saveCustomer(c:any){this.db.prepare('INSERT INTO customers VALUES (?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data').run(c.user_id,JSON.stringify(c));}
 order(id:string):any{const v=this.db.prepare('SELECT data FROM orders WHERE id=?').get(id);return v?JSON.parse(String(v.data)):null;}
 saveOrder(o:any){this.db.prepare('INSERT INTO orders VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data').run(o.id,o.number,o.customer_id,JSON.stringify(o));}
 orders(customer:string){return this.db.prepare('SELECT data FROM orders WHERE customer_id=? ORDER BY number DESC LIMIT 10').all(customer).map(v=>JSON.parse(String(v.data)));}
 nextNumber(){const next=Number(this.get('maxNumber')||0)+1;this.set('maxNumber',next);return next;}
 event(kind:RemoteEvent['kind'],payload:unknown){this.db.prepare('INSERT INTO events(kind,payload) VALUES (?,?)').run(kind,JSON.stringify(payload));}
 events():RemoteEvent[]{return this.db.prepare('SELECT id,kind,payload FROM events ORDER BY id LIMIT 100').all().map(v=>({id:Number(v.id),kind:v.kind as RemoteEvent['kind'],payload:JSON.parse(String(v.payload))}));}
 reply(chat:string,text:string,reply_markup?:unknown){this.db.prepare('INSERT INTO outbox(chat,payload) VALUES (?,?)').run(chat,JSON.stringify({text,...(reply_markup?{reply_markup}:{})}));}
 close(){this.db.close();}
}
