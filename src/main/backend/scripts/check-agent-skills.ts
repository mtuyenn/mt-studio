import assert from 'node:assert/strict';
import {mock} from 'node:test';
import {mkdtemp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const root=await mkdtemp(path.join(tmpdir(),'moc-skills-check-'));
const repository=new URL('../../../../',import.meta.url);
const modulePath='src/main/backend/src/services/agents/agentSkills.ts';
const subjects=['algorithm','science','marketing'] as const;
const files=[modulePath,...subjects.map(s=>'src/main/backend/resources/skills/'+s+'-video/SKILL.md'),
  ...['source-reading.md','video-direction.md','remotion-scene-building.md','video-review.md','customer-direction.md']
    .map(file=>'src/main/backend/resources/skills/video-agents/'+file),
  '.agents/skills/customer-video-direction/SKILL.md',
  '.agents/skills/vietnamese-marketing-motion/SKILL.md',
  '.agents/skills/remotion-best-practices/remotion-markup/REFERENCE.md',
];
const roles=['source','direction','scene','review'] as const;
const originalCwd=process.cwd();
try{
  await Promise.all(files.map(async file=>{
    const destination=path.join(root,file);
    await mkdir(path.dirname(destination),{recursive:true});
    await writeFile(destination,await readFile(new URL(file,repository)));
  }));
  // Execute the actual loader against an isolated repo tree, from an unrelated cwd.
  process.chdir(tmpdir());
  const {agentSkill,agentSkillsKey}=await import(pathToFileURL(path.join(root,modulePath)).href);
  const packets=()=>Promise.all(roles.map(role=>agentSkill(role)));
  const before=await packets();
  const source=await readFile(path.join(root,'src/main/backend/resources/skills/video-agents/source-reading.md'),'utf8');
  assert.equal(before[0],source.replace(/\r\n/g,'\n'),'source transcription receives no creative instructions');
  assert.ok(before[1].includes('Establish the subject and purpose'),'director receives customer-neutral opening guidance');
  assert.ok(before[2].includes('Keep `useCurrentFrame()` in the smallest component'),'artist receives actual Remotion guidance');
  assert.ok(before[3].includes('Be Vietnam Pro'),'visual reviewer receives Vietnamese legibility guidance');
  for(const packet of before.slice(1))assert.ok(packet.includes('current project brief and selected client instructions take priority'));

  const change=async(file:string,from:string,to:string)=>{
    const target=path.join(root,file),text=await readFile(target,'utf8');
    assert.ok(text.includes(from));await writeFile(target,text.replace(from,to));
  };
  for(const subject of subjects){
    const scene=await agentSkill('scene',subject), review=await agentSkill('review',subject);
    assert.equal(await agentSkill('source',subject),before[0]);
    for(const [role,content] of [['scene',scene],['review',review]]){
      for(const other of subjects)assert.equal(content.includes(other+'-video/SKILL.md'),subject===other);
      assert.ok(content.includes(subject+'-video/SKILL.md · '+role));
    }
  }
  const scienceArtist=await agentSkill('scene','science'), algorithmReviewer=await agentSkill('review','algorithm');
  await change('src/main/backend/resources/skills/algorithm-video/SKILL.md','Show integer values discretely','Fixture selector change');
  assert.ok((await agentSkill('scene','algorithm')).includes('Fixture selector change'));
  assert.equal(await agentSkill('review','algorithm'),algorithmReviewer);
  assert.equal(await agentSkill('scene','science'),scienceArtist);
  const key=await agentSkillsKey();
  const motion='.agents/skills/vietnamese-marketing-motion/SKILL.md';
  await change(motion,'22–45 giây','23–46 giây');
  assert.deepEqual(await packets(),before,'editing an unselected marketing skill cannot change shared role packets');
  assert.equal(await agentSkillsKey(),key);
  await change('src/main/backend/resources/skills/video-agents/video-direction.md','Establish the subject and purpose','Fixture opening clarity: establish the subject and purpose');
  const pacing=await packets();
  assert.notEqual(pacing[1],before[1]);
  for(const i of [0,2,3])assert.equal(pacing[i],before[i],'local direction edits affect only the director');
  assert.notEqual(await agentSkillsKey(),key,'consumed neutral guidance invalidates the aggregate key');

  await change('src/main/backend/resources/skills/video-agents/video-review.md','Be Vietnam Pro','Fixture Vietnamese Font');
  const typography=await packets();
  assert.equal(typography[0],pacing[0]);assert.equal(typography[1],pacing[1]);
  assert.equal(typography[2],pacing[2]);assert.notEqual(typography[3],pacing[3],'review guidance changes reach only the reviewer');

  const markup='.agents/skills/remotion-best-practices/remotion-markup/REFERENCE.md';
  await change(markup,'Keep `useCurrentFrame()`','Fixture updated rule: keep `useCurrentFrame()`');
  const technical=await packets();
  assert.notEqual(technical[2],typography[2]);
  for(const i of [0,1,3])assert.equal(technical[i],typography[i],'technical edits affect only the artist');

  const customer='.agents/skills/customer-video-direction/SKILL.md';
  await change(customer,'Check that writing, production and QA','Fixture customer handoff: check that writing, production and QA');
  const handoff=await packets();
  assert.equal(handoff[0],technical[0]);
  for(const i of [1,2,3])assert.notEqual(handoff[i],technical[i]);
  // An unrelated router paragraph must not invalidate finished scene work.
  await change(markup,'## Assets','## Assets\n\nUnrelated asset guidance.');
  assert.deepEqual(await packets(),handoff);
  await change(markup,'## General rules','## Renamed required section');
  await assert.rejects(()=>agentSkill('scene'),/Missing skill section/,'missing required guidance must not silently pass');

  const additions=await Promise.all(roles.map(async(role,index)=>{
    let local=await readFile(new URL('src/main/backend/resources/skills/video-agents/'+({source:'source-reading.md',direction:'video-direction.md',scene:'remotion-scene-building.md',review:'video-review.md'}[role]),repository),'utf8');
    if(role==='direction')local+='\n\n'+await readFile(new URL('src/main/backend/resources/skills/video-agents/customer-direction.md',repository),'utf8');
    const bytes=Buffer.byteLength(before[index])-Buffer.byteLength(local.replace(/\r\n/g,'\n'));
    assert.ok(bytes<=6500,`${role} must stay a compact excerpt, not a technical book`);
    return {role,addedBytes:bytes};
  }));
  console.log('Role prompt additions:',JSON.stringify(additions));
}finally{
  process.chdir(originalCwd);
  assert.equal(path.dirname(path.resolve(root)),path.resolve(tmpdir()));
  assert.ok(path.basename(root).startsWith('moc-skills-check-'));
  await rm(root,{recursive:true,force:true});
}

// Verify that the existing authoring entry points actually send the loaded guidance and client packet.
const calls:{instructions:string;data:any}[]=[];
mock.module('../src/services/agents/cli.ts',{exports:{model:'skill-routing-fixture',ask:async(schema:any,instructions:string,data:any)=>{
  calls.push({instructions,data});
  return schema.parse(data.scene?{tsx:'export default function Scene(){return null;}'}:{
    artDirection:'Fixture',musicMood:'none',repeatRequested:false,repeatRequestQuote:'',
    visualIdentity:{domain:'fixture',concept:'desk',material:'paper',lighting:'daylight',layout:'center',environment:'desk',motif:'folder',palette:['#112233','#ffffff'],alternatives:Array.from({length:2},()=>({concept:'fixture',material:'paper',layout:'center',reason:'fixture'})),differenceFromRecent:'fixture'},
    copy:{angle:'Fixture',title:'Fixture',captions:{Facebook:'Fixture',TikTok:'Fixture',Threads:'Fixture'},price:'',cta:'',keywords:[]},
    scenes:[{sceneId:'fixture',line:'Fixture',source:null,visualBrief:'Fixture',screenText:['Fixture'],backdrop:{color:'#112233',opacity:1,blur:0,panY:0}}],
  });
}}});
const {CreativeDirectorAgent,paintScene}=await import('../src/services/agents/StoryboardAgent');
const brief={images:[],channelProfile:{name:'Selected customer',instructions:'Keep this customer language and branding'},skill:'Selected profile snapshot',request:['Current project request']};
await CreativeDirectorAgent(brief);
assert.ok(calls[0].instructions.includes('Establish the subject and purpose'));
assert.deepEqual(calls[0].data.brief,brief);
await paintScene(brief,{line:'Fixture'},0,[]);
assert.ok(calls[1].instructions.includes('Keep `useCurrentFrame()` in the smallest component'));
assert.deepEqual(calls[1].data.brief,brief);
console.log('PASS real root-skill excerpts, role isolation, live file invalidation, cwd independence, missing-section rejection and director/artist prompt handoff. Model calls are simulated; no database or live Gemini request.');
