import {z} from 'zod';
import {db} from '../../config/db';
import {fingerprint} from '../artifacts';
import {ask,model} from './cli';
import {agentSkill} from './agentSkills';
import type {Source} from '../../../../../shared/types';

export async function manualFacts(source:Source){
 const text=source.extracted||'',skill=await agentSkill('source');
 const instructions=skill+'\nSeparate the user-provided subject facts from creative instructions. Return only actual supplied factual assertions as continuous verbatim quotes with their conditions. A requested headline, desired conclusion or visual direction is NOT evidence. A purely creative request has facts=[]. These are user-provided assertions, not independently verified external facts.';
 const inputHash=fingerprint({reader:'manual-text-v1',text,instructions,model,fixedEffort:process.env.AGY_FIXED_EFFORT==='1'});
 if(source.analysis?.reader==='manual-text-v1'&&source.analysis.inputHash===inputHash)
  return (source.analysis.facts||[]).map(f=>({...f,source:source.id}));
 const result=await ask(z.object({facts:z.array(z.object({quote:z.string().min(1),category:z.string()}))}),instructions,{text},undefined,undefined,{effort:'medium'});
 if(result.facts.some(f=>!text.includes(f.quote)))throw Error('Trích dẫn văn bản người dùng không khớp nguyên văn');
 const facts=result.facts.map(f=>({...f,source:source.id}));
 source.analysis={...source.analysis,reader:'manual-text-v1',inputHash,facts};
 await db.query('UPDATE sources SET analysis=? WHERE id=?',[JSON.stringify(source.analysis),source.id]);
 return facts;
}
