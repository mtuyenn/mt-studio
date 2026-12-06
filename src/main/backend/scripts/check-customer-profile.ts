import assert from 'node:assert/strict';
import {mock} from 'node:test';
import {readFile} from 'node:fs/promises';
import {db} from '../src/config/db';
import {defaultChannelProfile,type ChannelProfile} from '../../../shared/types';
import {customerChannelProfile} from '../src/services/customerProfile';

const packets:{instructions:string;data:any}[]=[];
mock.module('../src/services/agents/cli.ts',{exports:{model:'customer-profile-fixture',ask:async(schema:any,instructions:string,data:any)=>{
 packets.push({instructions,data});
 if(data.scene)return schema.parse({tsx:'export default function Scene(){return null;}'});
 if(data.candidateUnits)return schema.parse({pass:true,checks:data.candidateUnits.map((c:any)=>({candidateId:c.id,sourceUnitIds:[],result:'nonfactual',reason:'Nonfactual fixture label'})),conditionCoverage:[],uncertainty:[],issues:[]});
 return schema.parse({
  artDirection:'Fixture',musicMood:'none',
  visualIdentity:{domain:'fixture',concept:'dossier',material:'paper',lighting:'daylight',layout:'center',environment:'desk',motif:'folder',palette:['#112233','#ffffff'],alternatives:Array.from({length:2},()=>({concept:'fixture',material:'paper',layout:'center',reason:'fixture'})),differenceFromRecent:'fixture'},
  copy:{angle:'Fixture',title:'Fixture',captions:{Facebook:'Fixture',TikTok:'Fixture',Threads:'Fixture'},price:'',cta:'',keywords:[]},
  scenes:[{sceneId:'fixture',line:'Fixture',source:data.brief.images?.[0]?.id||1,sourcePage:1,visualBrief:'Fixture',screenText:['Fixture'],backdrop:{color:'#112233',opacity:1,blur:0,panY:0}}],
 });
}}});
const {createDraft,detail,putSkill}=await import('../src/models/studio');
const {briefFor}=await import('../src/services/agents');
const {CreativeDirectorAgent,paintScene}=await import('../src/services/agents/StoryboardAgent');
const {QACriticAgent}=await import('../src/services/agents/QACriticAgent');
const {recentVisuals,validateArtAssets}=await import('../src/services/creative');
const {draftForm}=await import('../src/controllers/ingestion');
const detailed='Dành cho chuyên gia. Giải thích chuyên sâu, giữ thuật ngữ và phân tích từng bước.';
const cases:ChannelProfile[]=[
 {...defaultChannelProfile},
 {name:'Khách chuyên môn '+crypto.randomUUID(),topic:'Đào tạo chuyên sâu',preset:'custom',instructions:detailed},
 {name:defaultChannelProfile.name,topic:'Kênh khác cùng tên',preset:'custom',instructions:detailed},
 {name:'Khách mới '+crypto.randomUUID(),topic:'Ẩm thực',preset:'custom'},
 {...defaultChannelProfile,instructions:'Video này giải thích chi tiết theo từng bước.'},
];
const connection=await db.getConnection();
async function createFixture(id:string,profile:ChannelProfile,skillId?:string){
 await connection.beginTransaction();
 try{
  await createDraft(id,'video','TikTok','auto',[{kind:'text',label:'Fixture',extracted:'Fixture customer profile'}],null,undefined,skillId,profile,connection);
  await connection.query("UPDATE jobs SET status='failed' WHERE draft_id=?",[id]);
  await connection.commit();
 }catch(error){await connection.rollback();throw error;}
}
try{
 const defaultProfile=await customerChannelProfile(defaultChannelProfile);
 assert.ok(defaultProfile.instructions?.trim());
 const form=draftForm.parse({format:'video',channel:'TikTok',channelName:defaultChannelProfile.name,channelPreset:'custom',channelInstructions:detailed,text:'Fixture'});
 assert.equal(form.channelPreset,'custom');assert.equal(form.channelInstructions,detailed);
 for(const [index,profile] of cases.entries()){
  const id=crypto.randomUUID();
  try{
   await createFixture(id,profile);
   const d=await detail(id),brief=briefFor(d);
   assert.equal(brief.channelProfile?.instructions,index===0?defaultProfile.instructions:profile.instructions);
   if(profile.preset==='custom')assert.equal(d.channelProfile?.outro,undefined,'a different customer never borrows the default channel outro');
   const plan=await CreativeDirectorAgent(brief);
   assert.equal(plan.scenes[0].source,null,'text-only briefs cannot select a textual citation as an image');
   assert.equal(plan.scenes[0].sourcePage,undefined);
   validateArtAssets(d,plan.scenes);
   const packet=packets.at(-1)!;
   assert.equal(packet.data.brief.channelProfile.instructions,d.channelProfile?.instructions);
   if(index===1)assert.deepEqual(await recentVisuals(d),[],'a new customer starts without another customer history');
   if(index===2){
    const history=await recentVisuals(d);
    const [owned]=await db.query<import('mysql2').RowDataPacket[]>("SELECT id FROM drafts WHERE channel_profile->>'$.name'=? AND channel_profile->>'$.preset'='custom' AND skill_id IS NULL",[profile.name]);
    assert.ok(history.every(item=>owned.some(row=>row.id===item.id)),'same display name cannot import the default customer history');
   }
  }finally{
   await db.query('DELETE FROM sources WHERE draft_id=?',[id]);await db.query('DELETE FROM jobs WHERE draft_id=?',[id]);await db.query('DELETE FROM drafts WHERE id=?',[id]);
  }
 }
 const actualImage=await CreativeDirectorAgent({images:[{id:42}]});
 assert.equal(actualImage.scenes[0].source,42,'real visual media selections retain their IDs');
 assert.equal(actualImage.scenes[0].sourcePage,1);
 const clientA={id:crypto.randomUUID(),name:'Fixture client A',instructions:await readFile(new URL('../resources/skills/customer-profiles/science-algorithms.md',import.meta.url),'utf8'),settings:{algorithmTrace:true,tone:'calm',color:'#114477',dictionary:{Fixture:'Fik-chur'},referenceVideos:[]}};
 const clientB={...clientA,id:crypto.randomUUID(),name:'Fixture client B',instructions:await readFile(new URL('../resources/skills/customer-profiles/marketing.md',import.meta.url),'utf8'),settings:{productionSkills:'marketing' as const,tone:'formal',color:'#774411',referenceVideos:[]}};
 const ids=Array.from({length:3},()=>crypto.randomUUID());
 try{
  await putSkill(clientA);await putSkill(clientB);
  const profile:ChannelProfile={name:'Same display name '+crypto.randomUUID(),topic:'Training',preset:'custom'};
  const create=async(id:string,skillId:string)=>{
   await createFixture(id,profile,skillId);
  };
  await create(ids[0],clientA.id);await create(ids[1],clientB.id);
  for(const id of ids.slice(0,2)){
   const d=await detail(id),brief=briefFor(d);
   const subject=id===ids[0]?'science':'marketing';
   assert.equal(brief.videoSubject,subject);
   await CreativeDirectorAgent(brief);assert.equal(packets.at(-1)!.data.brief.skill,d.skill!.instructions);
   assert.ok(packets.at(-1)!.instructions.includes(subject+'-video/SKILL.md · direction'));
   await paintScene(brief,{line:'Fixture'},0,[]);assert.equal(packets.at(-1)!.data.brief.skill,d.skill!.instructions);
   assert.ok(packets.at(-1)!.instructions.includes(subject+'-video/SKILL.md · scene'));
   await QACriticAgent({...brief,sources:[]},{captions:{TikTok:'Fixture'}},{scenes:[{line:'Fixture'}]});assert.equal(packets.at(-1)!.data.brief.skill,d.skill!.instructions);
   assert.ok(packets.at(-1)!.instructions.includes(subject+'-video/SKILL.md · facts'));
  }
  const educational=await detail(ids[0]);
  const algorithm=briefFor({...educational,sources:[...educational.sources,{...educational.sources[0],analysis:{reader:'algorithm-trace-v1'}}]});
  assert.equal(algorithm.videoSubject,'algorithm');
  await paintScene(algorithm,{line:'Fixture'},0,[]);
  assert.match(packets.at(-1)!.instructions,/algorithm-video\/SKILL\.md · scene/);
  assert.doesNotMatch(packets.at(-1)!.instructions,/(science|marketing)-video\/SKILL\.md|algorithm-video\/SKILL\.md · direction/);
  await putSkill({...clientA,instructions:'Default: use a detailed case study.',settings:{...clientA.settings,tone:'energetic'}});
  // Editor saves clear job state; the project profile still belongs to the draft.
  await db.query('UPDATE jobs SET state=JSON_OBJECT() WHERE draft_id=?',[ids[0]]);
  const original=await detail(ids[0]);
  assert.equal(original.skill?.instructions,clientA.instructions);
  assert.equal(original.brand.tone,'calm');
  assert.deepEqual(original.brand.dictionary,clientA.settings.dictionary);
  await create(ids[2],clientA.id);
  const next=await detail(ids[2]);
  assert.equal(next.brand.tone,'energetic');
  assert.equal(next.skill?.instructions,'Default: use a detailed case study.');
  await CreativeDirectorAgent(briefFor(original));
  assert.equal(packets.at(-1)?.data.brief.skill,clientA.instructions);
  await CreativeDirectorAgent(briefFor(next));
  assert.equal(packets.at(-1)?.data.brief.skill,next.skill?.instructions);
  assert.deepEqual((await recentVisuals(next)).map(row=>row.id),[ids[0]],'same-name client B cannot enter client A history');
  const archived={channel:{name:profile.name,preset:profile.preset},skillId:clientA.id,artDirection:'Archived tactile paper'};
  await db.query("UPDATE drafts SET output=JSON_OBJECT('finalized',JSON_OBJECT('design',CAST(? AS JSON))),channel_profile=NULL,skill_id=NULL WHERE id=?",[JSON.stringify(archived),ids[0]]);
  await db.query('UPDATE jobs SET plan=NULL,state=JSON_OBJECT() WHERE draft_id=?',[ids[0]]);
  const retained=await recentVisuals(next);
  assert.deepEqual(retained.map(row=>row.id),[ids[0]],'cleared jobs and channel profiles still use the archived customer identity');
  assert.equal(retained[0].artDirection,'Archived tactile paper');
  console.log('PASS client profile updates guide new drafts while existing drafts retain instructions, style controls and pronunciation; same-name clients use separate history and model packets.');
 }finally{
  for(const id of ids){
   await db.query('DELETE FROM sources WHERE draft_id=?',[id]);await db.query('DELETE FROM jobs WHERE draft_id=?',[id]);await db.query('DELETE FROM drafts WHERE id=?',[id]);
  }
  await db.query('DELETE FROM skill WHERE id IN (?,?)',[clientA.id,clientB.id]);
 }
 console.log('PASS selected customer guidance reaches normal draft creation and model packets; detailed/custom/default clients stay isolated. Model responses are fixtures.');
}finally{connection.release();await db.end();}
