import {makeCancelSignal,type RenderMediaOptions} from '@remotion/renderer';
import {jobSignal} from './activity';

/** Bridge the owned job's cancellation to Remotion's renderer protocol. */
export async function withRenderCancellation<T>(work:(cancelSignal:RenderMediaOptions['cancelSignal'])=>Promise<T>):Promise<T>{
 const signal=jobSignal();signal?.throwIfAborted();
 if(!signal)return work(undefined);
 const {cancel,cancelSignal}=makeCancelSignal();
 signal.addEventListener('abort',cancel,{once:true});
 try{const result=await work(cancelSignal);signal.throwIfAborted();return result;}
 catch(error){signal.throwIfAborted();throw error;}
 finally{signal.removeEventListener('abort',cancel);}
}
