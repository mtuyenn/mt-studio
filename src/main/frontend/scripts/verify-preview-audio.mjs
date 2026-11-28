import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';

// Measure the live HTML audio elements to catch silent previews even when exports have sound.
const browser = await chromium.launch({channel:'chrome'});
const page = await browser.newPage();
const base = 'http://127.0.0.1:3000';
const video = process.argv[2];
try {
  for (const [route, count] of [['/',1], ['/templates',5], ...(video ? [['/drafts/'+video,1]] : [])]) {
    await page.goto(base+route);
    for(let index=0;index<count;index++) {
      const preview = page.locator('.preview').nth(index);
      const iframe = preview.locator('iframe');
      await iframe.contentFrame().locator('#stage audio').first().waitFor({state:'attached'});
      const frame = await (await iframe.elementHandle()).contentFrame();
      await frame.evaluate(() => {
        const context = new AudioContext();
        const analysers = [...document.querySelectorAll('audio')].map(el=>{
          const node=context.createMediaElementSource(el),meter=context.createAnalyser();
          node.connect(meter);meter.connect(context.destination);
          return {el,meter};
        });
        window.measure = async () => {
          await context.resume();
          const peaks = analysers.map(()=>0);
          for(let i=0;i<15;i++){
            analysers.forEach(({meter},n)=>{
              const samples=new Float32Array(meter.fftSize);
              meter.getFloatTimeDomainData(samples);
              for(const x of samples)peaks[n]=Math.max(peaks[n],Math.abs(x));
            });
            await new Promise(r=>setTimeout(r,50));
          }
          return analysers.map(({el},n)=>({url:el.src,at:el.currentTime,muted:el.muted,peak:peaks[n]}));
        };
      });
      await preview.getByRole('button',{name:'Phát bản xem trước'}).click();
      const sound=await frame.evaluate(()=>window.measure());
      for(const pattern of [/\/music\//,/(-voice\.wav|pro-news-\d+\.wav|\/voice\/)/]){
        assert.ok(sound.some(s=>pattern.test(s.url)&&s.at>0&&!s.muted&&s.peak>.001),JSON.stringify(sound));
      }
      await preview.getByRole('button',{name:'Tắt tiếng'}).click();
      const muted=await frame.locator('audio').evaluateAll(els=>els.filter(e=>!e.paused).every(e=>e.muted));
      assert.ok(muted);
      await preview.getByRole('button',{name:'Bật tiếng'}).click();
      const resumed=await frame.evaluate(()=>window.measure());
      assert.ok(resumed.some(s=>!s.muted&&s.peak>.001));
      await preview.getByRole('button',{name:'Tạm dừng'}).click();
      console.log('PASS',route,index,sound.map(s=>s.peak.toFixed(3)));
    }
  }
}finally{await browser.close();}
