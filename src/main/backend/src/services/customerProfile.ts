import {readFile} from 'node:fs/promises';
import {defaultChannelProfile,type ChannelProfile} from '../../../../shared/types';

export async function customerChannelProfile(profile:ChannelProfile):Promise<ChannelProfile>{
 const sameName=profile.name.normalize('NFC').trim().toLocaleLowerCase('vi')===defaultChannelProfile.name.toLocaleLowerCase('vi');
 const preset=profile.preset??(sameName?'chuyen-doi-so-viet':'custom');
 if(preset==='chuyen-doi-so-viet'&&profile.instructions===undefined){
  const instructions=await readFile(new URL('../../resources/skills/customer-profiles/chuyen-doi-so-viet.md',import.meta.url),'utf8');
  return {...profile,preset,instructions};
 }
 return {...profile,preset};
}
