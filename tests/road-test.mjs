import { chromium, firefox } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from '../serve.cjs';
import assert from 'node:assert/strict';
mkdirSync('road-results',{recursive:true});
const server=createServer();
await new Promise(resolve=>server.listen(8087,'127.0.0.1',resolve));
async function drive(engine, url, label) {
 const isChrome=engine===chromium;
 const browser=await engine.launch(isChrome?{channel:'chrome',headless:false,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']}:{headless:false,firefoxUserPrefs:{'webgl.force-enabled':true,'webgl.disabled':false}});
 try {
 const page=await browser.newPage({viewport:{width:1366,height:768}});
 page.setDefaultTimeout(30000);
 const failures=[],writes=[],sockets=[];
 page.on('pageerror',e=>{console.log('page error',String(e).slice(0,200));failures.push(e.message)});
 page.on('websocket',s=>sockets.push(new URL(s.url()).origin));
 page.on('request',r=>{if(!['GET','HEAD','OPTIONS'].includes(r.method())){const u=new URL(r.url());if(!['www.google-analytics.com','region1.google-analytics.com'].includes(u.hostname)||u.pathname!='/g/collect')writes.push(u.origin+u.pathname)}});
 page.on('response',r=>{if(r.status()>=400)console.log(r.status(),new URL(r.url()).pathname.slice(0,110))});
 try {
 const button=(name)=>page.getByRole('button',{name,exact:true});
 const start=Date.now();
 const res=await page.goto(url,{waitUntil:'domcontentloaded'});
 assert.equal(res.status(),200);
 await button('Play').waitFor();
 const usable=Date.now()-start;
 console.log(label,'usable',usable, await page.evaluate(()=>document.querySelector('script[src*="lab-music.js"]').src));
 const chosen=await page.evaluate(async()=>{
  const lab=window.PolyTrackLab, custom={...lab.getDefaults(),acceleration:2.35,braking:1.55,grip:1.2};
  await lab.saveSetup('Test drive',custom);
  await lab.applySettings(custom);
  return lab.getSettings();
 });
 await page.reload({waitUntil:'domcontentloaded'});
 await button('Play').waitFor();
 const check=async()=>assert.deepEqual(await page.evaluate(()=>window.PolyTrackLab.getSettings()),chosen);
 await check();
 assert.equal(chosen.acceleration,2.35);
 const open=async name=>{await button('Play').click();await button('Official tracks').click();await page.getByRole('button',{name:new RegExp('^'+name+' ')}).click();await page.locator('.track-info-ui .side-panel > .button.play').waitFor();await check()};
 await open('Summer 1');
 const t=Date.now();
 await page.locator('.track-info-ui .side-panel > .button.play').click();
 await page.waitForFunction(()=>document.body.dataset.labScene==='game');
 await page.keyboard.down('ArrowUp');
 await page.waitForFunction(()=>window.PolyTrackLab.getPracticeState().frame>550);
 const report=await page.evaluate(()=>({scene:document.body.dataset.labScene,frame:window.PolyTrackLab.getPracticeState().frame,hud:document.querySelector('#ui').innerText.slice(-270),bytes:performance.getEntriesByType('resource').reduce((s,e)=>s+e.transferSize,0)}));
 console.log(label,'input+550 ticks ms',Date.now()-t,report);
 await page.keyboard.up('ArrowUp');
 await check();
 await page.screenshot({path:'road-results/'+label+'-drive.png'});
 await page.keyboard.press('KeyT');
 await page.waitForFunction(()=>window.PolyTrackLab.getPracticeState().frame<200);
 await check();
 assert.deepEqual(writes,[]); assert.deepEqual(sockets,[]);assert.deepEqual(failures,[]);
 console.log(label,'PASS native Summer 1 reload, input, restart, no submissions');
 } catch(e) {
 console.log(label,'FAILED',String(e).slice(0,800),await page.evaluate(()=>document.body.innerText.slice(-800)).catch(()=>''));await page.screenshot({path:'road-results/'+label+'-error.png',timeout:3000}).catch(()=>{});throw e;
 }
 }finally{await browser.close()}
}
try{
 for(const [engine,url,label] of [[chromium,'https://staticquasar931.github.io/PolyTrack-Lab/','pages'],[chromium,'http://localhost:8087/','chrome'],[firefox,'http://localhost:8087/','firefox']]){
 try{await drive(engine,url,label)}catch(e){console.error(String(e).slice(0,600));process.exitCode=1;}
 }
}finally{server.close()}
