import {z} from 'zod';
import {ask} from './cli';
import {agentSkill,briefSubject} from './agentSkills';
export const copy=z.object({
 angle:z.string().min(1),
 title:z.string().min(1),
 captions:z.object({
  Facebook:z.string().min(1),
  TikTok:z.string().min(1),
  Threads:z.string().min(1),
 }),
 cta:z.string(),
 price:z.string(),
 keywords:z.array(z.string()),
});
export async function CopywriterAgent(brief:unknown,feedback:string[]){
 return ask(
  copy,
  await agentSkill('direction',briefSubject(brief))+'\nUse supported facts, the selected channel profile and client skill to write the angle and Facebook, TikTok and Threads captions in the requested language. Match the client\'s audience, level of detail, tone and CTA. Adapt to platform conventions where compatible with the client brief. Use expressive language, analogies, questions and vivid descriptions where appropriate. Ground prices, discounts, specifications, addresses and legal or medical promises in the supplied evidence. Keep price empty when no price is supplied. Respect the client\'s avoid list and address supplied QA feedback.',
  {brief,feedback},undefined,[],{role:'direction'}
 );
}
