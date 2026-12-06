import type {Brand} from '../../../../shared/types';
import {defaultVoice} from '../../../../shared/voices';
export const API='';
export async function request<T>(route:string,options?:RequestInit):Promise<T>{
 const reading=['GET','HEAD'].includes((options?.method||'GET').toUpperCase());
 const signal=reading?AbortSignal.any([AbortSignal.timeout(10000),...(options?.signal?[options.signal]:[])]):options?.signal;
 const res=await fetch(API+'/api'+route,{cache:'no-store',...options,signal});if(!res.ok){const body=await res.json().catch(()=>({}));throw Error(body.error||'HTTP '+res.status);}return res.json();
}
export const send=<T,>(route:string,data:unknown,method='POST')=>request<T>(route,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
export const defaults:Brand={name:'Thương hiệu của tôi',tone:'Tự nhiên, rõ ràng',color:'#f97316',voice:defaultVoice,template:'auto',contact:'',preferred:'',avoid:'',logo:'',dictionary:{}};
export function errorText(e:unknown){return e instanceof Error?e.message:'Thao tác chưa thành công';}
