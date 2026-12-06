import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {chromium} from 'playwright-core';
import {renderNetworkOptions,closeRenderNetwork} from '../src/services/renderNetwork';
import {exportVersion} from '../src/services/render';
import {compileScene} from '../src/services/sceneCode';
import {renderTestFixture} from './review-fixture';
import {db,origin} from '../src/config/db';
let escaped=0;const trap=createServer((req,res)=>{escaped++;res.end('unexpected');});
await new Promise<void>(r=>trap.listen(0,'127.0.0.1',r));
let browser:Awaited<ReturnType<typeof chromium.launch>>|undefined,fixture:Awaited<ReturnType<typeof renderTestFixture>>|undefined;
try{
 const options=await renderNetworkOptions(),args=Object.entries(options.flags!).map(([k,v])=>'--'+k+(v===true?'':'='+v));
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',args});const page=await browser.newPage();
 assert.equal((await page.goto(origin+'/media/templates/pro-fonts/fonts.css'))!.status(),200);
 assert.equal((await page.goto('http://127.0.0.1:'+(trap.address() as any).port+'/navigate-away'))!.status(),403);
 assert.equal((await page.goto(origin+'/api/drafts'))!.status(),403);assert.equal(escaped,0);
 await browser.close();browser=undefined;
 // This fixture is failed/unscheduled from its first INSERT. The production
 // scheduler can never claim it or call an AI provider for this media check.
 fixture=await renderTestFixture();
 const tsx='import {OffthreadVideo} from "remotion";export default function Scene({mediaUrl}){return <OffthreadVideo src={mediaUrl} muted style={{width:"100%",height:"100%"}}/>}';
 const timeline:any={format:'video',channel:'TikTok',template:'auto',width:1080,height:1920,fps:30,color:'#112233',tracks:{visual:[{id:'v',scene:'s',label:'Fixture',start:0,duration:2,offset:0,media:'/media/templates/follow-chuyen-doi-so-viet-06295a98f763389a9a60.mp4',tsx,code:await compileScene(tsx)}],text:[],voice:[],music:[]}};
 await exportVersion({id:0,number:0,caption:'network isolation fixture',approved:0,created:'',timeline},'rough',undefined,fixture.owner);
 console.log('PASS renderer proxy blocks navigation and administrative requests before reaching another server; assigned MP4 still renders. Unscheduled fixture; no model calls.');
}finally{if(browser)await browser.close();if(fixture)await fixture.close();closeRenderNetwork();await new Promise<void>(r=>trap.close(()=>r()));await db.end();}
