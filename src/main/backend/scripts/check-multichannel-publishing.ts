import assert from 'node:assert/strict';
import {mock} from 'node:test';
import {createServer} from 'node:http';
import {readFile,writeFile,mkdir,stat,open} from 'node:fs/promises';
import path from 'node:path';
import * as actual from '../src/config/db';
import {createAgentWorkspace,finishAgentWorkspace} from '../src/services/agentWorkspaces';
import {createHash} from 'node:crypto';
import express from 'express';
const root=await createAgentWorkspace(),prefix='safety_'+crypto.randomUUID().replaceAll('-','').slice(0,12)+'_';
const originals=['drafts','jobs','sources','skill','draft_revisions','publication_attempts','telegram_orders','telegram_deliveries','customer_assets'];
const names=[...originals,'publishing_accounts'],created:string[]=[];
const rewrite=(sql:string)=>sql.replace(new RegExp('\\b('+names.join('|')+')\\b','g'),name=>prefix+name);
const db:any={query:(q:string,a?:unknown[])=>actual.db.query(rewrite(q),a),getConnection:async()=>{const c=await actual.db.getConnection();return {query:(q:string,a?:unknown[])=>c.query(rewrite(q),a),beginTransaction:()=>c.beginTransaction(),commit:()=>c.commit(),rollback:()=>c.rollback(),release:()=>c.release()};}};
const rows=async<T=any>(q:string,a:unknown[]=[],cx:any=db):Promise<T[]>=>{const [value]=await cx.query(q,a);return value;};
const transaction=async<T>(work:(cx:any)=>Promise<T>)=>{const cx=await db.getConnection();try{await cx.beginTransaction();const result=await work(cx);await cx.commit();return result;}catch(e){await cx.rollback();throw e;}finally{cx.release();}};
const channel=(id:string,service:string,organizationId='org-a',type=service==='facebook'?'page':'profile')=>({id,name:id,displayName:'Kênh '+id,service,type,organizationId,isDisconnected:false,isLocked:false,isQueuePaused:false,allowedActions:['scheduleUpdates']});
const channels=[channel('tik-a','tiktok'),channel('fb-a','facebook'),channel('tik-b','tiktok','org-b'),channel('ig-personal','instagram'),channel('fb-group','facebook','org-a','group'),{...channel('paused','tiktok'),isQueuePaused:true},channel('yt-a','youtube','org-a','channel'),channel('ig-creator','instagram','org-a','business'),channel('tik-cross','tiktok','org-b')];
const posts:any[]=[],payloads:any[]=[],fakeErrors:unknown[]=[];let uploads=0,postCalls=0,listCalls=0,failUpload=false,dropChannel='',wrongReceipt=false,notificationReceipt=false,rejectPost=false,failReads=false,hostileLocation=false,fixtureBytes=Buffer.from('owned MP4 fixture');
const largeChunks:number[]=[];
const fake=createServer(async(req,res)=>{
 try{
 const url=new URL(req.url!,'http://fixture');const chunks:Buffer[]=[];for await(const part of req)chunks.push(part);const body=Buffer.concat(chunks);
 assert.equal(req.headers.authorization,'Bearer fixture-only-key');res.setHeader('Content-Type','application/json');
 if(url.pathname.startsWith('/uploads')){
  if(req.method==='DELETE'){res.statusCode=204;return void res.end();}
  assert.equal(req.headers['tus-resumable'],'1.0.0');
  if(req.method==='POST'){uploads++;if(failUpload){res.statusCode=500;return void res.end('{}');}
   assert.ok(String(req.headers['upload-metadata']).includes('organizationId '));
   if(!body.length){res.statusCode=201;res.setHeader('Location',hostileLocation?'https://evil.example/uploads/key-leak':'https://uploads.buffer.com/uploads/large');return void res.end();}
   assert.ok(body.equals(fixtureBytes),'exact MP4 bytes arrive through native Buffer upload');assert.equal(Number(req.headers['upload-length']),fixtureBytes.length);res.statusCode=201;
   return void res.end(JSON.stringify({id:'media-'+uploads,source:'https://buffer-media-uploads.s3.amazonaws.com/video.mp4',status:'ready',type:'video'}));
  }
  assert.equal(req.method,'PATCH');assert.equal(Number(req.headers['upload-offset']),largeChunks.reduce((a,b)=>a+b,0));largeChunks.push(body.length);res.setHeader('Upload-Offset',String(largeChunks.reduce((a,b)=>a+b,0)));
  if(largeChunks.reduce((a,b)=>a+b,0)<97*1024**2){res.statusCode=204;return void res.end();}
  return void res.end(JSON.stringify({id:'large-media',source:'https://buffer-media-uploads.s3.amazonaws.com/large.mp4',status:'ready',type:'video'}));
 }
 assert.equal(url.pathname,'/graphql');assert.equal(req.method,'POST');const {query,variables}=JSON.parse(body.toString());const reply=(data:any)=>res.end(JSON.stringify({data}));
 if(query.includes('StudioOrganizations'))return void reply({account:{organizations:[{id:'org-a',name:'Science'},{id:'org-b',name:'Marketing'}]}});
 if(query.includes('StudioChannels'))return void reply({channels:channels.filter(c=>c.organizationId===variables.organizationId)});
 if(query.includes('StudioSchedule')){
  postCalls++;const value=variables.input;payloads.push(value);assert.equal(value.mode,'customScheduled');assert.equal(value.schedulingType,'automatic');assert.equal(value.saveToDraft,false);assert.match(value.assets[0].video.id,/^media-/);
  if(rejectPost)return void reply({createPost:{__typename:'InvalidInputError',message:'Queue is full'}});
  const p={id:'post-'+postCalls,channelId:value.channelId,text:value.text,dueAt:value.dueAt,status:'scheduled',externalLink:null,schedulingType:'automatic',shareMode:'customScheduled',assets:[{id:value.assets[0].video.id}],error:null};posts.push(p);
  if(value.channelId===dropChannel)return void req.socket.destroy();return void reply({createPost:{__typename:'PostActionSuccess',post:{...p,...(wrongReceipt?{channelId:'wrong-target'}:{}),...(notificationReceipt?{schedulingType:'notification'}:{})}}});
 }
 if(query.includes('StudioPostStates')){listCalls++;if(failReads)return void res.end(JSON.stringify({errors:[{message:'rate limited'}]}));return void reply(Object.fromEntries(Object.entries(variables).map(([key,value])=>['p'+key.slice(2),posts.find(p=>p.id===value)||null])));}
 if(query.includes('StudioFindPosts')){listCalls++;const matched=posts.filter(p=>variables.input.filter.channelIds.includes(p.channelId));const offset=Number(variables.after||0);const page=matched.slice(offset,offset+2);return void reply({posts:{edges:page.map(node=>({node})),pageInfo:{hasNextPage:offset+2<matched.length,endCursor:String(offset+page.length)}}});}
 throw Error('Unexpected GraphQL operation');
 }catch(error){fakeErrors.push(error);res.statusCode=500;res.end('{}');}
});
await new Promise<void>(resolve=>fake.listen(0,'127.0.0.1',resolve));
const endpoint='http://127.0.0.1:'+(fake.address() as any).port,nativeFetch=globalThis.fetch;let http:ReturnType<typeof createServer>|undefined,apiOrigin='';
globalThis.fetch=((input:any,init:any)=>{const value=String(input);if(value==='https://api.buffer.com')return nativeFetch(endpoint+'/graphql',init);if(value.startsWith('https://uploads.buffer.com/uploads'))return nativeFetch(endpoint+new URL(value).pathname,init);if(apiOrigin&&value.startsWith(apiOrigin+'/'))return nativeFetch(input,init);throw Error('Test refuses external network: '+value);}) as typeof fetch;
try{
 for(const name of originals){if(name==='publication_attempts'){const legacy=(await readFile('migrations/016_project_safety.sql','utf8')).split(';').find(s=>s.includes('CREATE TABLE IF NOT EXISTS publication_attempts'))!;await actual.db.query(rewrite(legacy));}else await actual.db.query('CREATE TABLE '+prefix+name+' LIKE '+name);created.push(name);}
 // Exercise the actual upgrade, including removal of the old per-revision unique key.
 const migration=await readFile('migrations/019_multichannel_publishing.sql','utf8');
 created.push('publishing_accounts');for(const sql of migration.split(';').filter(s=>s.trim()))await actual.db.query(rewrite(sql));
 for(const sql of (await readFile('migrations/020_buffer_publishing.sql','utf8')).split(';').filter(s=>s.trim()))await actual.db.query(rewrite(sql));
 mock.module('../src/config/db.ts',{exports:{...actual,db,rows,transaction,storage:root}});
 const {putSkill,createDraft,saveVersion,detail,approve}=await import('../src/models/studio');
 const {bindPublishingAccount,publishingAccounts,disablePublishingAccount}=await import('../src/services/publishingAccounts');
 const {dispatchApprovedVersion,publicationStatus,previewPublication,resolvePublication,recoverPublicationAttempts,syncPublications,recordPublished}=await import('../src/services/integrations');
 const {remoteChannels,uploadBuffer,checkEcosystemStatus,saveEcosystemConfig}=await import('../src/services/buffer');
 const {removeUnused,referencedAssets}=await import('../src/services/retention');
 await writeFile(path.join(root,'ecosystem.json'),JSON.stringify({bufferApiKey:'fixture-only-key'}));
 const profileA=crypto.randomUUID(),profileB=crypto.randomUUID();for(const id of [profileA,profileB])await putSkill({id,name:'Same display name',instructions:'',settings:{}});
 const a=(await bindPublishingAccount({skillId:profileA,integrationId:'tik-a'})).id,b=(await bindPublishingAccount({skillId:profileA,integrationId:'fb-a'})).id,other=(await bindPublishingAccount({skillId:profileB,integrationId:'tik-b'})).id;
 await assert.rejects(bindPublishingAccount({skillId:profileB,integrationId:'tik-a'}),/hồ sơ khác/);assert.equal((await publishingAccounts(profileA)).length,2);
 await mkdir(path.join(root,'exports'));await mkdir(path.join(root,'uploads'));await mkdir(path.join(root,'voice'));
 const sourceFile=path.join(root,'uploads','source.png'),voiceFile=path.join(root,'voice','narration.wav');await writeFile(sourceFile,'owned source bytes');await writeFile(voiceFile,'owned narration bytes');
 const file=path.join(root,'exports','remotion-'+ 'a'.repeat(24)+'.mp4');
 const {ffmpeg,ffprobe,run}=await import('../src/config/media');
 await run(ffmpeg,['-y','-loglevel','error','-f','lavfi','-i','color=c=0x101820:s=1080x1920:r=30','-frames:v','1','-an','-c:v','libopenh264','-pix_fmt','yuv420p','-movflags','+faststart',file],{windowsHide:true});
 const probe=JSON.parse((await run(ffprobe,['-v','error','-show_entries','stream=codec_name,width,height','-of','json',file],{windowsHide:true})).stdout);assert.equal(probe.streams[0].codec_name,'h264');assert.equal(probe.streams[0].width,1080);assert.equal(probe.streams[0].height,1920);
 fixtureBytes=await readFile(file);const hash=createHash('sha256').update(fixtureBytes).digest('hex');await writeFile(file+'.json',JSON.stringify({quality:'final',frames:1,hash}));
 const timeline:any={format:'video',channel:'TikTok',template:'auto',width:1080,height:1920,fps:30,color:'#101820',tracks:{visual:[{id:'v',scene:'s',label:'fixture',start:0,duration:1,offset:0,tsx:'export default function Scene(){return null}',code:'module.exports.default=function(){return null}'}],text:[],voice:[],music:[]}};
 async function draft(){const id=crypto.randomUUID();await createDraft(id,'video','TikTok','auto',[{kind:'text',label:'original source',extracted:'keep original'},{kind:'image',label:'original image',media:'/media/uploads/source.png'}],null,undefined,profileA,{name:'Fixture',topic:'',preset:'custom'});const v=await saveVersion(id,null,'Original caption',timeline,true);await db.query('UPDATE drafts SET export_path=? WHERE id=?',[file,id]);await approve(id,v.id);return detail(id);}
 function input(d:any,ids=[a,b]){const now=Date.now();return {expectedRevision:d.output.id,confirmed:true,targets:ids.map((id,index)=>({accountId:id,scheduledAt:new Date(now+(15+index)*60000).toISOString(),caption:(id===a?'Science TikTok ':'Science Facebook ')+d.id,isAiGenerated:true}))};}
 const one=await draft(),request=input(one);
 process.env.STUDIO_PUBLISHING_ENABLED='0';assert.equal((await previewPublication(one,request)).enabled,false);await assert.rejects(dispatchApprovedVersion(one,one.output!,request),/Đăng thật đang tắt/);assert.equal(uploads+postCalls,0);assert.equal((await rows('SELECT * FROM publication_attempts')).length,0);
 const {api}=await import('../src/routes/api');const app=express();app.use(express.json());app.use('/api',api);app.use(((e:any,_req:any,res:any,_next:any)=>res.status(e.status||400).json({error:e.message})) as any);http=app.listen(0,'127.0.0.1');await new Promise<void>(r=>http!.once('listening',r));apiOrigin='http://127.0.0.1:'+(http.address() as any).port;
 const httpPreview=await fetch(apiOrigin+'/api/drafts/'+one.id+'/publication/preview',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request)});assert.equal(httpPreview.status,200);assert.equal((await httpPreview.json()).targets.length,2);const httpStatus=await (await fetch(apiOrigin+'/api/drafts/'+one.id+'/publication')).json();assert.equal(httpStatus.accounts.length,2);assert.equal(httpStatus.enabled,false);
 process.env.STUDIO_PUBLISHING_ENABLED='1';
 await assert.rejects(dispatchApprovedVersion(one,one.output!,{...request,targets:[{...request.targets[0],accountId:other}]}),/không thuộc/);
 await assert.rejects(dispatchApprovedVersion(one,one.output!,{...request,expectedRevision:request.expectedRevision+1}),/thay đổi/);
 await assert.rejects(previewPublication(one,{...request,targets:[request.targets[0],request.targets[0]]}),/một lần/);
 await assert.rejects(previewPublication(one,{...request,targets:[{...request.targets[0],scheduledAt:new Date(0).toISOString()}]}),/ít nhất/);
 await assert.rejects(previewPublication(one,{...request,targets:[{...request.targets[0],isAiGenerated:undefined}]}));
 await assert.rejects(previewPublication(one,{...request,targets:[{...request.targets[0],tiktok:{content_posting_method:'UPLOAD'}}]}));
 const concurrent=await Promise.all([dispatchApprovedVersion(one,one.output!,request),dispatchApprovedVersion(one,one.output!,request)]);assert.equal(concurrent.length,2);assert.equal(postCalls,2,'one external create per target under concurrent clicks');assert.equal(uploads,1,'one upload is shared across channels in the same batch');
 await dispatchApprovedVersion(one,one.output!,request);assert.equal(postCalls,2,'repeated request reuses existing target records');
 for(const target of request.targets){const integration=target.accountId===a?'tik-a':'fb-a';assert.equal(payloads.find(p=>p.channelId===integration).dueAt,target.scheduledAt,'each destination retains its own scheduled time');}const tiktokPayload=payloads.find(p=>p.channelId==='tik-a');assert.equal(tiktokPayload.metadata.tiktok.isAiGenerated,true);
 await assert.rejects(disablePublishingAccount(a),/lịch đăng/);
 let view=await publicationStatus(one.id);assert.equal(view.attempts.length,2);assert.equal((await detail(one.id)).publishing!.length,2);
 console.log('PASS real MySQL migration, profile isolation, gate-off zero uploads/posts, native Buffer metadata, per-channel captions/times, concurrent and repeated request idempotency, shared native upload, and pending-account protection.');
 const two=await draft();failUpload=true;const before=postCalls;await dispatchApprovedVersion(two,two.output!,input(two));view=await publicationStatus(two.id);assert.equal(view.attempts.filter(a=>a.canRetry).length,2);assert.equal(postCalls,before);failUpload=false;
 await dispatchApprovedVersion(await detail(two.id),two.output!,input(two,[a]));view=await publicationStatus(two.id);assert.equal(view.attempts.find(p=>p.accountId===a)!.status,'scheduled');assert.equal(view.attempts.find(p=>p.accountId===b)!.status,'failed');assert.equal(postCalls,before+1,'retry sends only selected failed target');
 const three=await draft();dropChannel='tik-a';const lost=input(three);await dispatchApprovedVersion(three,three.output!,lost);dropChannel='';view=await publicationStatus(three.id);const uncertain=view.attempts.find(p=>p.accountId===a)!;assert.equal(uncertain.status,'uncertain');assert.equal(view.attempts.find(p=>p.accountId===b)!.status,'scheduled');const afterDrop=postCalls;
 await dispatchApprovedVersion(await detail(three.id),three.output!,lost);assert.equal(postCalls,afterDrop,'uncertain delivery is never sent again');
 await assert.rejects(resolvePublication(three.id,uncertain.id,'not-created',undefined,true),/vẫn có/);await assert.rejects(resolvePublication(three.id,uncertain.id,'scheduled','wrong-post',true),/không khớp/);
 const realLost=posts.find(p=>p.channelId==='tik-a'&&p.dueAt===lost.targets[0].scheduledAt);assert.ok(realLost);realLost.status='sent';realLost.externalLink='https://www.tiktok.com/@fixture/video/reconciled';await resolvePublication(three.id,uncertain.id,'scheduled',realLost.id,true);assert.equal((await publicationStatus(three.id)).attempts.find(p=>p.accountId===a)!.status,'published','reconciliation distinguishes an already published post from a queued schedule');
 const scheduled=view.attempts.find(p=>p.accountId===b)!;await assert.rejects(recordPublished(three.id,{attemptId:scheduled.id,revision:three.output!.id,platform:'tiktok',postId:realLost.id,url:'https://www.tiktok.com/@fixture/video/1',publishedAt:new Date().toISOString(),status:'published'}),/không khớp/);
 const firstView=await publicationStatus(one.id);const aPost=posts.find(p=>p.id===firstView.attempts.find(p=>p.accountId===a)!.postId)!;
 aPost.status='sent';aPost.externalLink='https://www.tiktok.com/@fixture/video/1';const bPost=posts.find(p=>p.id===view.attempts.find(p=>p.accountId===b)!.postId);if(bPost)bPost.status='error';
 const draftPost=posts.find(p=>p.text.includes(two.id))!;draftPost.status='draft';
 const futureReads=listCalls;await syncPublications();assert.equal(listCalls,futureReads,'future schedules do not consume API polling quota');
 const checked=listCalls;await syncPublications(true);const once=listCalls;await syncPublications(true);assert.equal(once,checked+1);assert.equal(listCalls,once,'one batched poll with cooldown, not one poll per account');assert.equal((await publicationStatus(two.id)).attempts.find(p=>p.accountId===a)!.status,'uncertain','a Buffer draft is not presented as scheduled');
 view=await publicationStatus(one.id);assert.equal(view.attempts.find(p=>p.accountId===a)!.status,'published');assert.ok((await detail(one.id)).published);assert.ok((await detail(one.id)).output,'published video remains editable source data');
 assert.equal(createHash('sha256').update(await readFile(file)).digest('hex'),hash);assert.equal((await detail(one.id)).sources[0].extracted,'keep original');
 await removeUnused([file]);await stat(file);assert.ok((await referencedAssets()).has(file.toLowerCase()));
 console.log('PASS lost reply is isolated per channel, no blind retries, checked reconciliation rejects wrong channel/post and false absence, batched status polling, confirmed social URL, and retained MP4/source/timeline.');
 const four=await draft();await dispatchApprovedVersion(four,four.output!,input(four,[a]));const [saved]=await rows('SELECT * FROM publication_attempts WHERE draft_id=?',[four.id]);await db.query("UPDATE publication_attempts SET status='sending',remote_post_id=NULL WHERE id=?",[saved.id]);await recoverPublicationAttempts();assert.equal((await publicationStatus(four.id)).attempts[0].status,'uncertain');
 const five=await draft();wrongReceipt=true;await dispatchApprovedVersion(five,five.output!,input(five,[a]));wrongReceipt=false;assert.equal((await publicationStatus(five.id)).attempts[0].status,'uncertain','wrong integration receipt never marks scheduled');
 const badReceipt=(await publicationStatus(five.id)).attempts[0];const remoteFive=posts.find(p=>p.text.includes(five.id));assert.ok(remoteFive);posts.splice(posts.indexOf(remoteFive),1);
 await resolvePublication(five.id,badReceipt.id,'not-created',undefined,true);await dispatchApprovedVersion(await detail(five.id),five.output!,input(five,[a]));const retried=(await publicationStatus(five.id)).attempts[0];assert.notEqual(retried.id,badReceipt.id,'an explicit retry uses a fresh transport/idempotency key');assert.equal(retried.status,'scheduled');
 process.env.STUDIO_PUBLISHING_ENABLED='0';const attemptsBefore=postCalls;await assert.rejects(dispatchApprovedVersion(five,five.output!,input(five,[a])),/tắt/);assert.equal(postCalls,attemptsBefore);
 process.env.STUDIO_PUBLISHING_ENABLED='1';const lateDraft=await draft();await dispatchApprovedVersion(lateDraft,lateDraft.output!,input(lateDraft,[a]));const lateAttempt=(await publicationStatus(lateDraft.id)).attempts[0];
 // Reproduce a restored legacy head that no longer carries the pending projection.
 await db.query('UPDATE drafts SET publishing=NULL WHERE id=?',[lateDraft.id]);const newer=await saveVersion(lateDraft.id,lateDraft.output!.id,'New local revision',timeline,false,lateDraft.output!.id);
 const lateReceipt={attemptId:lateAttempt.id,revision:lateDraft.output!.id,platform:'tiktok',postId:lateAttempt.postId!,url:'https://www.tiktok.com/@fixture/video/late',publishedAt:new Date().toISOString(),status:'published' as const};
 await recordPublished(lateDraft.id,lateReceipt);assert.equal((await detail(lateDraft.id)).output!.id,newer.id);assert.equal((await detail(lateDraft.id)).published,null,'late receipt does not publish a newer head');assert.equal((await recordPublished(lateDraft.id,lateReceipt)).alreadyPublished,true);
 assert.equal(await readFile(sourceFile,'utf8'),'owned source bytes');assert.equal(await readFile(voiceFile,'utf8'),'owned narration bytes');await stat(file);process.env.STUDIO_PUBLISHING_ENABLED='0';
 process.env.STUDIO_PUBLISHING_ENABLED='1';const listed=await remoteChannels();for(const id of ['ig-personal','fb-group','paused']){assert.equal(listed.find(c=>c.id===id)!.disabled,true);await assert.rejects(bindPublishingAccount({skillId:profileA,integrationId:id}));}
 await assert.rejects(uploadBuffer({n8nUrl:'http://127.0.0.1',bufferApiKey:'bad\nkey'},file,'org-a'),/không hợp lệ/);
 const info=await checkEcosystemStatus();assert.equal(info.bufferKeyConfigured,true);assert.ok(!JSON.stringify(info).includes('fixture-only-key'),'API key is never returned to the UI');
 await saveEcosystemConfig({bufferApiKey:''});assert.equal(JSON.parse(await readFile(path.join(root,'ecosystem.json'),'utf8')).bufferApiKey,'fixture-only-key','blank input keeps saved key');
 const yt=(await bindPublishingAccount({skillId:profileA,integrationId:'yt-a'})).id,ig=(await bindPublishingAccount({skillId:profileA,integrationId:'ig-creator'})).id,cross=(await bindPublishingAccount({skillId:profileA,integrationId:'tik-cross'})).id;
 const ytDraft=await draft(),ytRequest=input(ytDraft,[yt]);await assert.rejects(previewPublication(ytDraft,ytRequest),/YouTube/);
 await dispatchApprovedVersion(ytDraft,ytDraft.output!,{...ytRequest,targets:[{...ytRequest.targets[0],youtube:{title:'A star algorithm',privacy:'unlisted',madeForKids:false,categoryId:'27'}}]});assert.equal(payloads.at(-1).metadata.youtube.type,'short');assert.equal(payloads.at(-1).metadata.youtube.privacy,'unlisted');
 const igDraft=await draft();await dispatchApprovedVersion(igDraft,igDraft.output!,input(igDraft,[ig]));assert.equal(payloads.at(-1).metadata.instagram.type,'reel');assert.equal(payloads.at(-1).metadata.instagram.shouldShareToFeed,true);
 const crossDraft=await draft(),beforeCross=uploads;await dispatchApprovedVersion(crossDraft,crossDraft.output!,input(crossDraft,[a,cross]));assert.equal(uploads,beforeCross+2,'asset uploads are shared within an organization only');
 const rejectDraft=await draft();rejectPost=true;await dispatchApprovedVersion(rejectDraft,rejectDraft.output!,input(rejectDraft,[a]));rejectPost=false;assert.equal((await publicationStatus(rejectDraft.id)).attempts[0].canRetry,true,'explicit Buffer MutationError proves no post was created');
 const notifyDraft=await draft();notificationReceipt=true;await dispatchApprovedVersion(notifyDraft,notifyDraft.output!,input(notifyDraft,[a]));notificationReceipt=false;assert.equal((await publicationStatus(notifyDraft.id)).attempts[0].status,'uncertain','a notification receipt never becomes a confirmed automatic schedule');
 const large=path.join(root,'large.mp4'),largeHandle=await open(large,'w');await largeHandle.truncate(97*1024**2);await largeHandle.close();const cfg={n8nUrl:'http://127.0.0.1:5678',bufferApiKey:'fixture-only-key'};
 const asset=await uploadBuffer(cfg,large,'org-a');assert.equal(asset.id,'large-media');assert.deepEqual(largeChunks,[48*1024**2,48*1024**2,1024**2]);
 hostileLocation=true;await assert.rejects(uploadBuffer(cfg,large,'org-a'),/Địa chỉ upload/);hostileLocation=false;
 const nativeNow=Date.now,postsBeforeReadError=postCalls;try{Date.now=()=>nativeNow()+600001;failReads=true;await assert.rejects(syncPublications(true),/rate limited/);assert.equal(postCalls,postsBeforeReadError,'read errors never resend posts');}finally{Date.now=nativeNow;failReads=false;}
 process.env.STUDIO_PUBLISHING_ENABLED='0';const beforeGate=uploads;await assert.rejects(uploadBuffer(cfg,file,'org-a'),/Đăng thật đang tắt/);assert.equal(uploads,beforeGate);
 console.log('PASS notification-only/paused channel blocking, secret redaction, YouTube/Instagram metadata, cross-organization asset isolation, explicit rejection handling, 97 MiB tus chunking, hostile upload location rejection, and final gate-off.');
 assert.deepEqual(fakeErrors,[]);console.log('PASS restart recovery, wrong-recipient and duplicate/late receipts, physical source/narration retention, and final live-publishing gate. Network is restricted to one local fake Buffer; no social post was made.');
}finally{
 globalThis.fetch=nativeFetch;if(http)await new Promise<void>(r=>http!.close(()=>r()));await new Promise<void>(r=>fake.close(()=>r()));mock.restoreAll();
 const cx=await actual.db.getConnection();try{await cx.query('SET FOREIGN_KEY_CHECKS=0');for(const name of created.reverse()){assert.match(prefix,/^safety_[a-f0-9]{12}_$/);await cx.query('DROP TABLE IF EXISTS '+prefix+name);}}finally{await cx.query('SET FOREIGN_KEY_CHECKS=1');cx.release();await actual.db.end();await finishAgentWorkspace(root);}
}
