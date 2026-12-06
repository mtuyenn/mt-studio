import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {transform} from 'esbuild';

// Only this synthetic draft is intercepted; no project, customer or model write.
const id=crypto.randomUUID(),revision=42;
const tsx='import {AbsoluteFill} from "remotion";export default function Scene(){return <AbsoluteFill style={{background:"#336699"}}/>}';
const code=(await transform(tsx,{loader:'tsx',format:'cjs',jsx:'automatic'})).code;
const timeline={format:'video',channel:'TikTok',template:'auto',width:1080,height:1920,fps:30,color:'#336699',tracks:{visual:[{id:'v',scene:'one',label:'Fixture',start:0,duration:30,offset:0,tsx,code}],text:[],voice:[],music:[]}};
let approved=false,details=0;
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{
 const page=await browser.newPage();page.setDefaultTimeout(20000);
 await page.route('**/api/drafts/'+id+'**',route=>{
  assert.equal(route.request().method(),'GET');
  if(/\/(revisions|publication)$/.test(new URL(route.request().url()).pathname))return route.fulfill({json:[]});
  if(new URL(route.request().url()).pathname.endsWith('/status'))return route.fulfill({json:{revision,approved,status:'done',published:null,publishing:null,layerEdit:null,jobRun:':'}});
  details++;
  return route.fulfill({json:{id,format:'video',channel:'TikTok',template:'auto',created:new Date().toISOString(),status:'done',progress:100,stage:'Fixture ready',sources:[],events:[],state:{},plan:null,skill:null,channelProfile:null,brand:{name:'Fixture',color:'#336699',voice:'windows-vi-VN',dictionary:{}},output:{id:revision,number:1,approved,caption:'Approval fixture',timeline,created:new Date().toISOString()}}});
 });
 await page.goto('http://127.0.0.1:3000/drafts/'+id);
 const button=page.getByRole('button',{name:'Duyệt',exact:true});await button.waitFor();assert.equal(await button.isEnabled(),true);
 approved=true;
 await page.locator('.nle-title .approved').waitFor();assert.equal(await button.isDisabled(),true);
 const caption=page.getByRole('textbox',{name:'Caption',exact:true});await caption.fill('Still editable after customer approval');
 const before=details;
 await page.waitForResponse(response=>new URL(response.url()).pathname==='/api/drafts/'+id+'/status');
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 assert.equal(await caption.inputValue(),'Still editable after customer approval');assert.equal(details,before,'stable approval heartbeats must not reload project/source data');
 assert.equal(await page.locator('.nle-head').count(),1,'approval must retain the editor');
 console.log('PASS rendered Studio editor receives external approval without reload, keeps unsaved editing, and uses lightweight status polling instead of repeatedly fetching project data. No live draft/customer/model mutation.');
}finally{await browser.close();}
