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
 const context=await browser.newContext({viewport:{width:1366,height:768}});
 const page=await context.newPage();
 await page.addInitScript(()=>{
   // Observe the actual output gain and time without replacing playback or speed.
   const native=AudioContext.prototype.createMediaElementSource;
   AudioContext.prototype.createMediaElementSource=function(el){
     const node=native.call(this,el);
     const connect=node.connect.bind(node);
     node.connect=function(target,...args){
       if(target.gain){
         const analyser=node.context.createAnalyser(), samples=new Float32Array(1024);
         target.connect(analyser);
         let peak=0, maxRate=0, maxGain=0;
         window.roadAudio=()=>{
           analyser.getFloatTimeDomainData(samples);
           peak=Math.max(peak,...samples.map(Math.abs));
           maxRate=Math.max(maxRate,el.playbackRate);
           maxGain=Math.max(maxGain,target.gain.value);
           return {time:el.currentTime,level:target.gain.value,rate:el.playbackRate,pitch:el.preservesPitch,playing:!el.paused,context:node.context.state,peak,maxRate,maxGain};
         };
       }
       return connect(target,...args);
     };return node;
   };
   const timing=[];let last=performance.now();
   const tick=now=>{timing.push(now-last);if(timing.length>240)timing.shift();last=now;requestAnimationFrame(tick)};requestAnimationFrame(tick);
   window.roadFrames=()=>{const a=timing.slice().sort((a,b)=>a-b);return [a[Math.floor(a.length/2)],a[Math.floor(a.length*.95)]]};
 });
 page.setDefaultTimeout(30000);
 const failures=[],writes=[],sockets=[];
 page.on('pageerror',e=>{console.log('page error',String(e).slice(0,200));failures.push(e.message)});
 page.on('websocket',s=>sockets.push(new URL(s.url()).origin));
 page.on('request',r=>{if(!['GET','HEAD','OPTIONS'].includes(r.method())){const u=new URL(r.url());if(!['www.google-analytics.com','region1.google-analytics.com'].includes(u.hostname)||u.pathname!='/g/collect')writes.push(u.origin+u.pathname)}});
 page.on('response',r=>{if(r.status()>=400)console.log(r.status(),new URL(r.url()).pathname.slice(0,110))});
 try {
 const button=(name)=>page.getByRole('button',{name,exact:true});
 if(label==='pages'){
   const files=['index.html','reference/help.md','lab-ghosts.js','lab-api.js','lab-music.js','main.bundle.js','lab-storage.js','llms.txt'];
   const {readFileSync}=await import('node:fs');
   const deadline=Date.now()+360000;
   const remaining=new Set(files);
   while(remaining.size&&Date.now()<deadline){
     for(const file of [...remaining]){
       const check=await fetch(new URL(file+'?build='+process.env.GITHUB_SHA,url),{signal:AbortSignal.timeout(15000)}).catch(()=>null);
       if(check?.ok&&(await check.text()).replaceAll('\r\n','\n')===readFileSync(file,'utf8').replaceAll('\r\n','\n'))remaining.delete(file);
     }
     if(remaining.size)await new Promise(r=>setTimeout(r,15000));
   }
   assert.equal(remaining.size,0,'Unmatched served files: '+[...remaining].join(', '));
   console.log('PASS served asset comparison',files.join(', '));
 }
 const start=Date.now();
 const res=await page.goto(label==='pages'?url+'?build='+process.env.GITHUB_SHA:url,{waitUntil:'domcontentloaded'});
 assert.equal(res.status(),200);
 await button('Play').waitFor();
 const usable=Date.now()-start;
 const assets=()=>page.evaluate(()=>{const a=performance.getEntriesByType('resource');return {requests:a.length,bytes:a.reduce((s,e)=>s+e.transferSize,0),songs:a.filter(e=>e.name.includes('/audio/lab-music/')).length}});
 console.log(label,'cold',await assets());
 console.log(label,'usable',usable, await page.evaluate(()=>document.querySelector('script[src*="lab-music.js"]').src));
 const chosen=await page.evaluate(async()=>{
  const lab=window.PolyTrackLab, custom={...lab.getDefaults(),acceleration:2.4,braking:1.6,grip:1.2};
  await lab.saveSetup('Test drive',custom);
  lab.saveSettings(custom);
  return lab.getSettings();
 });
 const reloadStart=Date.now();
 await page.reload({waitUntil:'domcontentloaded'});
 await button('Play').waitFor();
 console.log(label,'warm',Date.now()-reloadStart,await assets());
 const check=async()=>assert.deepEqual(await page.evaluate(()=>window.PolyTrackLab.getSettings()),chosen);
 await check();
 assert.equal(chosen.acceleration,2.4);
 // An isolated second tab speaks the pinned Ranked and Lab guard protocols.
 const peer=await page.context().newPage();
 await peer.goto(new URL('reference/help.html',url).href,{waitUntil:'domcontentloaded'});
 const guards=await peer.evaluate(async()=>{
   const test=name=>new Promise(resolve=>{
     const channel=new BroadcastChannel(name);
     let conflict=false;channel.onmessage=e=>{if(e.data==='conflict')conflict=true};
     channel.postMessage('new-instance');setTimeout(()=>{channel.close();resolve(conflict)},1800);
   });
   return Promise.all([test('polytrack-single-instance'),test('polytrack-lab-single-instance')]);
 });
 assert.deepEqual(guards,[false,true]);
 await peer.close();await page.bringToFront();
 console.log(label,'PASS independent tab guards');
 const labButton=page.locator('.main-buttons-container .lab-home-button');
 await labButton.click();
 const dialog=page.locator('#ptlab-dialog[open]');
 await dialog.waitFor();
 await dialog.locator('.ptlab-preset').filter({hasText:'Arcade'}).click();
 await dialog.locator('.ptlab-section-link').filter({hasText:'Advanced tuning'}).click();
 await dialog.locator('.ptlab-advanced[open] > summary:focus').waitFor();
 await dialog.locator('#ptlab-number-braking').fill('2.8');
 await page.waitForFunction(()=>document.querySelector('#ptlab-number-braking').valueAsNumber===2.8);
 await dialog.getByRole('button',{name:/^Lock Tire grip/}).click();
 console.log(label,'before intensity',await dialog.locator('#ptlab-intensity-preview').innerText(),await dialog.locator('#ptlab-number-braking').inputValue());
 await dialog.locator('#ptlab-intensity').press('End');
 const number=key=>dialog.locator('#ptlab-number-'+key).inputValue().then(Number);
 assert.equal(await number('acceleration'),2.3);assert.equal(await number('braking'),2.8);assert.equal(await number('grip'),1.5);
 await dialog.locator('.ptlab-undo').click();assert.equal(await number('acceleration'),1.5);
 await dialog.locator('.ptlab-save-copy').click();
 await page.waitForFunction(()=>window.PolyTrackLab.getSavedSetups().length===2);
 const range=dialog.locator('.ptlab-range-mode');
 await range.selectOption('advanced');
 await dialog.locator('#ptlab-number-acceleration').fill('40');await range.selectOption('normal');
 assert.equal(await range.inputValue(),'advanced');assert.equal(await number('acceleration'),40);
 await dialog.getByRole('button',{name:'Reset all',exact:true}).click();assert.equal(await number('acceleration'),1);
 await dialog.locator('.ptlab-close').click();await check();
 console.log(label,'PASS save a copy, hand edits, locks, intensity, undo, range and draft isolation');
 const music=async()=>{await page.evaluate(()=>window.PolyTrackLab.openMusicPlayer());await page.locator('.lab-music-dialog[open]').waitFor()};
 const closeMusic=()=>button('Close music player').click();
 const mp=page.locator('.lab-music-dialog');
 const sound=()=>page.evaluate(()=>window.roadAudio());
 const tracks=()=>page.evaluate(()=>performance.getEntriesByType('resource').filter(e=>e.name.includes('/audio/lab-music/')).length);
 assert.equal(await tracks(),0);
 const menuAt=Date.now();await music();
 console.log(label,'music open ms',Date.now()-menuAt);
 const songAt=Date.now();
 await mp.locator('.lab-music-library .lab-music-featured').getByRole('button',{name:'Speed Test',exact:true}).click();
 await mp.locator('[data-music-action="queue-nismo"]').click();
 const spotifyLink=mp.getByRole('link',{name:'Open in Spotify',exact:true});
 assert.equal(await spotifyLink.getAttribute('target'),'_blank');assert.equal(await spotifyLink.getAttribute('href'),'https://open.spotify.com/');
 assert.equal(await mp.locator('iframe').count(),0);
 await page.waitForFunction(()=>window.roadAudio()?.time>.15&&window.roadAudio()?.level>0);
 console.log(label,'song start ms',Date.now()-songAt,await sound());
 await mp.getByRole('switch',{name:'Volume follows speed'}).click();
 await mp.locator('.lab-music-tempo > summary').filter({hasText:/^Tempo lab$/}).click();
 await mp.getByRole('switch',{name:'Tempo follows speed'}).click();
 await mp.locator('[aria-label="Maximum playback rate"]').press('End');
 await mp.getByLabel('Speed for maximum tempo').selectOption('120');
 await closeMusic();
 const initial=await sound();

 const open=async name=>{await button('Play').click();await button('Official tracks').click();await page.getByRole('button',{name:new RegExp('^'+name+' ')}).click();await page.locator('.track-info-ui .side-panel > .button.play').waitFor();await check()};
 await open('Summer 1');
 const t=Date.now();
 await page.locator('.track-info-ui .side-panel > .button.play').click();
 await page.waitForFunction(()=>document.body.dataset.labScene==='game');
 await page.waitForFunction(()=>window.roadAudio().level<.27);
 const low=await sound();
 const tools=page.locator('.lab-tools-menu > summary');
 await tools.click();await page.keyboard.press('Escape');
 await page.waitForFunction(()=>!window.PolyTrackLab.getPracticePacket().paused);
 await page.keyboard.down('ArrowUp');
 await page.waitForFunction(()=>window.PolyTrackLab.getPracticeState().frame>550);
 const report=await page.evaluate(()=>({scene:document.body.dataset.labScene,frame:window.PolyTrackLab.getPracticeState().frame,hud:document.querySelector('#ui').innerText.slice(-270),bytes:performance.getEntriesByType('resource').reduce((s,e)=>s+e.transferSize,0)}));
 console.log(label,'input+550 ticks ms',Date.now()-t,report);
 await page.waitForFunction(()=>window.roadAudio().rate>2.1&&window.roadAudio().level>.29);

 const high=await sound();
 console.log(label,'native speed audio',JSON.stringify({initial,low,high}), 'p50 p95',await page.evaluate(()=>window.roadFrames()));
 assert.equal(high.context,'running');assert(high.peak>0);assert(low.time>initial.time&&high.time>low.time&&high.rate<=3&&high.level<=.5&&high.playing);
 await page.keyboard.up('ArrowUp');
 await check();
 await page.screenshot({path:'road-results/'+label+'-drive.png'});
 await page.keyboard.press('Alt+KeyM');
 await mp.waitFor();
 await mp.getByLabel('Search songs').pressSequentially('wasd');
 assert.equal(await mp.getByLabel('Search songs').inputValue(),'wasd');
 await page.keyboard.press('Escape');await mp.waitFor({state:'hidden'});
 await check();
 const restartAt=Date.now();await page.keyboard.press('KeyT');
 await page.waitForFunction(()=>window.PolyTrackLab.getPracticeState().frame<200);
 console.log(label,'restart ms',Date.now()-restartAt);
 // Hold without new key events to catch a panel clearing the worker's throttle.
 await page.keyboard.down('ArrowUp');
 await page.waitForFunction(()=>window.PolyTrackLab.getPracticeState().frame>120);
 await page.keyboard.press('Alt+KeyM');await mp.waitFor();
 await page.keyboard.press('Escape');await mp.waitFor({state:'hidden'});
 await page.waitForFunction(()=>window.PolyTrackLab.getPracticeState().frame>950);
 await page.keyboard.up('ArrowUp');
 await page.waitForFunction(()=>Number(document.querySelector('#ui').innerText.match(/(\d+)\s*km\/h/)?.[1])>115);
 console.log(label,'PASS held throttle across player');
 await page.keyboard.press('KeyT');await page.waitForFunction(()=>window.PolyTrackLab.getPracticeState().frame<200);
 await check();
 console.log(label,'PASS native Summer 1 play + retry');
 if(label!=='pages'){
 const exit=async()=>{await button('Exit').click();await page.locator('.track-selection-ui').waitFor();await check()};
 const nextAt=Date.now();await button('Next Track').click();
 await page.waitForFunction(()=>document.querySelector('#ui').innerText.includes('Summer 2')&&document.body.dataset.labScene==='game');
 console.log(label,'Next Track ms',Date.now()-nextAt);await check();await page.keyboard.down('ArrowUp');await page.waitForFunction(()=>window.PolyTrackLab.getPracticeState().frame>350);await page.keyboard.up('ArrowUp');await check();
 await page.keyboard.press('KeyT');await page.waitForFunction(()=>window.PolyTrackLab.getPracticeState().frame<200);await check();
 console.log(label,'PASS Next Track Summer 2 + retry');
 await exit();
 const board=async()=>{
  await page.getByRole('button',{name:/^Summer 1 /}).click();
  const t=Date.now();
  await page.getByRole('tab',{name:/Kodub top 100/i}).click();
  await page.locator('.lab-public-row').first().waitFor();
  const first=Date.now()-t;
  await page.waitForFunction(()=>document.querySelectorAll('.lab-public-row[data-replay-status=available]').length>=11);
  console.log(label,'board first, ready ms',first,Date.now()-t);
  const clear=button('Clear ghost selection');if(await clear.isEnabled())await clear.click();
  await check();
 };
 const row=i=>page.locator('.lab-public-row[data-replay-status=available]').nth(i);
 await board();
 await row(0).click();await page.locator('.track-info-ui .side-panel > .button.watch').click();
 await page.waitForFunction(()=>document.body.dataset.labScene==='replay');
 await check();console.log(label,'PASS Watch');
 await button('Back').click();await check();
 await page.waitForFunction(()=>document.body.dataset.labScene==='game');
 await check();await exit();
 for (const n of [10,11,12,20]){
  if(n===20)await page.evaluate(()=>{
   const lab=window.PolyTrackLab;
   // Only the high-performance classification is simulated on software graphics.
   lab.getGhostPartyCap=()=>lab.ghostFrameBudget(Array(30).fill(16.7));
  });
  await board();await button('Add 10 ghosts').click();
  await page.waitForFunction(()=>document.querySelectorAll('.lab-public-row[aria-pressed=true]').length===10);
  if(n===11){
   await row(10).click();await button('Keep 10 ghosts').click();assert.equal(await page.locator('.lab-public-row[aria-pressed=true]').count(),10);
   await row(10).click();await button('Continue with 11 ghosts').click();
   await page.waitForFunction(()=>document.querySelectorAll('.lab-public-row[aria-pressed=true]').length===11);
  }
  if(n===12){await row(10).click();await row(11).click();await page.waitForFunction(()=>document.querySelectorAll('.lab-public-row[aria-pressed=true]').length===12)}
  if(n===20){
    await button('Fill to 20 available ghosts').click();
    await page.waitForFunction(()=>document.querySelectorAll('.lab-public-row[aria-pressed=true]').length===20);
    await row(20).click();assert.equal(await page.locator('.lab-public-row[aria-pressed=true]').count(),20);
  }
  const t=Date.now();await page.locator('.track-info-ui .side-panel > .button.play').click();
  await page.waitForFunction(()=>document.body.dataset.labScene==='game');
  await page.keyboard.down('ArrowUp');
  const ghosts=()=>page.evaluate(()=>window.PolyTrackLab.getRaceGhostTelemetry().map(g=>[g.objectId,g.loaded,g.frames,g.simulating,g.finished]));
  await page.waitForFunction(n=>{const a=window.PolyTrackLab.getRaceGhostTelemetry();return a.length===n&&a.every(g=>g.loaded)},n);
  console.log(label,'created',n,JSON.stringify(await ghosts()));
  await page.waitForFunction(n=>{const a=window.PolyTrackLab.getRaceGhostTelemetry();return a.length===n&&a.every(g=>g.loaded&&g.frames>150&&!g.ended)},n,{timeout:60000});
  const a=await page.evaluate(()=>window.PolyTrackLab.getRaceGhostTelemetry());
  const loaded=Date.now()-t;console.log(label,'motion sample',n,JSON.stringify(await ghosts()));
  await page.waitForFunction(a=>window.PolyTrackLab.getRaceGhostTelemetry().filter(g=>g.frames>a.find(p=>p.objectId===g.objectId)?.frames+300).length===a.length,a);
  const b=await page.evaluate(()=>window.PolyTrackLab.getRaceGhostTelemetry());await page.keyboard.up('ArrowUp');
  assert.equal(new Set(b.map(g=>g.objectId)).size,n);assert.equal(new Set(b.map(g=>g.recordingId)).size,n);
  const movement=b.map(g=>{assert.equal(g.physics,'stock');assert(!g.ended);const p=a.find(p=>p.objectId===g.objectId);return Math.hypot(...['x','y','z'].map(k=>g.position[k]-p.position[k]))});
  assert(movement.every(d=>Number.isFinite(d)&&d>.01));await check();
  console.log(label,'PASS distinct moving Original ghosts',n,'load ms',loaded,'min distance',Math.min(...movement));
  writeFileSync('road-results/'+label+'-'+n+'.json',JSON.stringify({a,b,movement}));
  if(n===12){
    await page.keyboard.press('KeyT');await page.waitForFunction(()=>window.PolyTrackLab.getPracticeState().frame<200);
    await page.keyboard.down('ArrowUp');
    await page.waitForFunction(n=>window.PolyTrackLab.getRaceGhostTelemetry().filter(g=>g.loaded&&g.frames>400).length===n,n);
    await page.keyboard.up('ArrowUp');await check();
  }
  await exit();
 }
 }
 assert.deepEqual(writes,[]); assert.deepEqual(sockets,[]);assert.deepEqual(failures,[]);
 console.log(label,'PASS native Summer 1 reload, input, restart, no submissions');
 } catch(e) {
 console.log(label,'ghost diagnostics',await page.evaluate(()=>window.PolyTrackLab?.getRaceGhostTelemetry?.().map(g=>[g.objectId,g.loaded,g.frames,g.simulating,g.finished])).catch(()=>null));
 console.log(label,'FAILED',String(e).slice(0,800),await page.evaluate(()=>document.body.innerText.slice(-800)).catch(()=>''));await page.screenshot({path:'road-results/'+label+'-error.png',timeout:3000}).catch(()=>{});throw e;
 }
 }finally{await browser.close()}
}
async function profile(engine, slow, build='after',port=8087){
 const isChrome=engine===chromium, label=slow?'constrained':'standard';
 const browser=await engine.launch({channel:'chrome',headless:false,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']});
 try{
 const page=await browser.newPage({viewport:{width:1366,height:768}});
 page.setDefaultTimeout(45000);
 const cdp=await page.context().newCDPSession(page);
 await cdp.send('Network.enable');
 if(slow){
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:3});
  await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:60,downloadThroughput:2e6,uploadThroughput:512000});
 }
 let transfer=0,count=0;
 cdp.on('Network.loadingFinished',e=>{transfer+=e.encodedDataLength;count++});
 const button=name=>page.getByRole('button',{name,exact:true});
 for (const state of ['cold','warm']){
  transfer=count=0;
  const start=Date.now();
  await page.goto('http://localhost:'+port+'/',{waitUntil:'domcontentloaded'});
  await button('Play').waitFor();
  const usable=Date.now()-start;
  const startup={count,transfer,usable};
  const early=await page.evaluate(()=>performance.getEntriesByType('resource').filter(e=>/extra-tracks\/catalog\.json|snapshots\/leaderboards\/index\.json|audio\/lab-music\//.test(e.name)).map(e=>new URL(e.name).pathname));
  if(build==='after')assert.deepEqual(early,[]);
  let t=Date.now();await button('Play').click();await page.getByRole('button',{name:/^Custom tracks/i}).click();
  await page.locator('.lab-extra-entry button').waitFor();
  const menu=Date.now()-t;
  t=Date.now();await page.locator('.lab-extra-entry button').click();
  await page.locator('article.sq-extra-card').first().waitFor();
  const catalog=Date.now()-t;
  const rows=await page.locator('article.sq-extra-card').count();
  assert(rows>0&&rows<=12);
  const raf=await page.evaluate(async()=>{const a=[];let time=performance.now();for(let i=0;i<32;i++){const now=await new Promise(requestAnimationFrame);a.push(now-time);time=now}a.sort((a,b)=>a-b);return [a[16],a[30]]});
  console.log('PROFILE',build,label,state,JSON.stringify({startup,menu,catalog,rows,raf,count,transfer}));
  await page.keyboard.press('Escape');
 }
 }finally{await browser.close()}
}
try{
 if(['preset','records'].includes(process.env.LAB_ENGINE)){
   const {presetDrive}=await import('./road-preset.mjs');
   const browser=await chromium.launch({channel:'chrome',headless:false,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']});
   try{
     const page=await browser.newPage({viewport:{width:1100,height:700}});
     page.setDefaultTimeout(60000);
     const errors=[];page.on('pageerror',e=>{console.log(e.message);errors.push(e.message)});
     try{await page.goto('http://localhost:8087/');await page.locator('.main-buttons-container .lab-home-button').waitFor();if(process.env.LAB_ENGINE==='records')await (await import('./road-records.mjs')).recordDrive(page);else await presetDrive(page);assert.deepEqual(errors,[])}
     catch(e){console.error(e,await page.evaluate(()=>document.body.innerText.slice(-1200)));throw e}
   }finally{await browser.close()}
 }
 if(process.env.LAB_ENGINE==='profile'){
   if(process.env.LAB_BASELINE){
     const {createServer}=await import('../baseline/serve.cjs');
     const base=createServer();
     await new Promise(resolve=>base.listen(8088,'127.0.0.1',resolve));
     try{
       await profile(chromium,false,'before',8088);
       await profile(chromium,false);
       await profile(chromium,true);
       await profile(chromium,true,'before',8088);
     }finally{base.close()}
   }else{await profile(chromium,false);await profile(chromium,true)}
 }
 for(const [engine,url,label] of [[chromium,'https://staticquasar931.github.io/PolyTrack-Lab/','pages'],[chromium,'http://localhost:8087/','chrome'],[firefox,'http://localhost:8087/','firefox']]){
 if(process.env.LAB_ENGINE && process.env.LAB_ENGINE!==label)continue;
 try{await drive(engine,url,label)}catch(e){console.error(String(e).slice(0,600));process.exitCode=1;}
 }
}finally{server.close()}
