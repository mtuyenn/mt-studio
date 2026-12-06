import type {Readable,Writable} from 'node:stream';
import type {Server} from 'node:http';
export function ttyTransport(input:Readable,output:Writable):{input:Readable;output:Writable};
export function createLocalRelay(options:{input:Readable;output:Writable;key:string;onReady?:()=>void;onFailure?:()=>void}):{server:Server;fail:()=>void;readonly ready:boolean};
export function serveRemote(input:Readable,output:Writable):Promise<void>;
export function startLocal(options:{key:string;port?:number}):Promise<unknown>;
