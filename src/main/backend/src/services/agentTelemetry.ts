import {agentSignal,clearAgentSignal} from './activity';
export function agentTelemetry(model:string,deadline:number){
 const id='call'+crypto.randomUUID().replaceAll('-',''),started=Date.now();
 let lastWrite=0,writes=Promise.resolve(),failure:unknown,timer:ReturnType<typeof setTimeout>|undefined;
 const state={model,started,deadlineAt:started+deadline*1000,lastSignal:started,phase:'starting',filesRead:0,imagesRead:0,pid:undefined as number|undefined};
 const flush=()=>{
  clearTimeout(timer);timer=undefined;lastWrite=Date.now();const snapshot={...state};
  writes=writes.then(()=>agentSignal(id,snapshot)).catch(e=>{failure=e;});
 };
 const update=(fields:Partial<typeof state>,force=false)=>{
  Object.assign(state,fields);
  if(force||Date.now()-lastWrite>=5000)flush();
  else if(!timer){timer=setTimeout(flush,5000-(Date.now()-lastWrite));timer.unref();}
 };
 return {update,check:()=>{if(failure)throw failure;},async finish(){clearTimeout(timer);await writes;await clearAgentSignal(id);}};
}
