/* A short, foreground-only sample. Keep the budget fixed throughout a preview. */
(() => {
 'use strict';
 const lab=window.PolyTrackLab,partyKey='polytrack-lab.ghost-party.v2',approvals=new Map(),queue=[],decoded=new Map(),objects=new WeakMap();let active=0,nextObject=0,launch=null,prompt=null;
 const validId=id=>typeof id==='string'&&/^[a-f0-9]{64}$/.test(id);
 try{for(const [id,boundary]of JSON.parse(window.sessionStorage?.getItem(partyKey)||'[]'))if(validId(id)&&Number.isSafeInteger(boundary)&&boundary>=10)approvals.set(id,boundary);}catch{}
 const persist=()=>{try{window.sessionStorage?.setItem(partyKey,JSON.stringify([...approvals]));}catch{}};
 lab.getGhostObjectId=car=>{if(!car)return null;if(!objects.has(car))objects.set(car,++nextObject);return objects.get(car);};
 lab.disableGhostParty=id=>{approvals.delete(id);persist();};
 let measuredCap=12;
 const budgets=new WeakMap();
 lab.ghostFrameBudget=times=>{
   if(times.length<24)return 12;
   const sorted=[...times].sort((a,b)=>a-b);
   return sorted[Math.floor(sorted.length*.9)]<=34?20:12;
 };
 lab.getGhostPartyCap=()=>{
   const preview=lab.trackActions;
   if(!preview)return measuredCap;
   if(!budgets.has(preview))budgets.set(preview,measuredCap);
   return budgets.get(preview);
 };
 function sampleFrames(){
   if(typeof requestAnimationFrame!=='function')return;
   const times=[];let last=0;
   function tick(now){
     if(document.hidden)return;
     if(last&&now>last)times.push(now-last);
     last=now;
     if(times.length<30)requestAnimationFrame(tick);
     else measuredCap=lab.ghostFrameBudget(times);
   }
   requestAnimationFrame(tick);
 }
 document.addEventListener('DOMContentLoaded',()=>{
   const start=()=>{if(document.body.dataset.labScene==='home'){observer.disconnect();sampleFrames();}};
   const observer=new MutationObserver(start);
   observer.observe(document.body,{attributes:true,attributeFilter:['data-lab-scene']});start();
 },{once:true});
 lab.getGhostLimit=id=>approvals.has(id||lab.trackActions?.trackId)?lab.getGhostPartyCap():10;
 lab.ghostWarningBoundary=count=>{if(!Number.isSafeInteger(count)||count<1)throw Error('Invalid ghost count');let boundary=0;for(const n of [10,20,40,50,100])if(count>n)boundary=n;return count>100?Math.max(100,Math.floor((count-1)/50)*50):boundary;};
 lab.runGhostTask=fn=>new Promise((resolve,reject)=>{queue.push({fn,resolve,reject});pump();});
 function pump(){while(active<2&&queue.length){const task=queue.shift();active++;Promise.resolve().then(task.fn).then(task.resolve,task.reject).finally(()=>{active--;pump();});}}
 lab.decodeSelectedGhost=async(trackId,row)=>{const key=trackId+'|'+row.recordingId+'|'+row.timeMs+'|'+row.recording+'|'+row.carStyle;if(!decoded.has(key)){const pending=lab.runGhostTask(async()=>{await new Promise(resolve=>setTimeout(resolve,0));return lab.decodePublicReplay(row);});decoded.set(key,pending);pending.catch(()=>decoded.delete(key));while(decoded.size>32)decoded.delete(decoded.keys().next().value);}const template=await decoded.get(key);return lab.clonePublicReplay?lab.runGhostTask(()=>lab.clonePublicReplay(template)):template;};
 lab.requestGhostParty=async(id,count=11)=>{
  if(count>lab.getGhostPartyCap())return false;
  const boundary=lab.ghostWarningBoundary(count);if(!boundary||(approvals.get(id)||0)>=boundary)return true;
  if(prompt){await prompt;return lab.requestGhostParty(id,count);}
  prompt=new Promise(resolve=>{const opener=document.activeElement,dialog=document.createElement('dialog');dialog.className='lab-run-dialog lab-party-dialog';dialog.setAttribute('aria-label',boundary===10?'Enable Ghost Party':'More ghosts?');const title=document.createElement('h2');title.textContent=boundary===10?'Ghost Party?':'Whoa, '+count+' ghosts!';const text=document.createElement('p');text.textContent='Race up to '+lab.getGhostPartyCap()+' ghosts on this preview? More cars can slow the game or cause a crash. Your setup stays the same. This choice lasts for this track in this tab.';let accepted=false;const cancel=document.createElement('button'),enable=document.createElement('button');for(const button of [cancel,enable]){button.type='button';button.className='button';}cancel.textContent=boundary===10?'Keep 10 ghosts':'Keep current selection';enable.textContent='Continue with '+count+' ghosts';cancel.addEventListener('click',()=>dialog.close());enable.addEventListener('click',()=>{accepted=true;approvals.set(id,boundary);persist();dialog.close();});dialog.append(title,text,cancel,enable);dialog.addEventListener('close',()=>{dialog.remove();opener?.focus?.();resolve(accepted);},{once:true});document.body.append(dialog);dialog.showModal();});
  try{return await prompt;}finally{prompt=null;}
 };
 lab.setGhostLaunch=info=>{launch={...info};};lab.getGhostLaunch=()=>launch?{...launch}:null;
 document.addEventListener('DOMContentLoaded',()=>{const hud=document.createElement('div');hud.className='lab-ghost-loaded';hud.setAttribute('role','status');document.body.append(hud);setInterval(()=>{const race=document.body.dataset.labScene==='game',cars=(lab.getRaceGhostTelemetry?.()||[]).filter(c=>Number.isSafeInteger(c.recordingId));hud.hidden=!race||!cars.length;if(hud.hidden)return;const failed=cars.filter(c=>c.failed).length,ready=cars.filter(c=>c.loaded&&c.bufferedFrames>0).length;
    if(!failed&&ready===cars.length){const error=document.querySelector('.lab-replay-error');if(error&&!error.hidden)error.hidden=true;}
    const message=(cars.length>10?'Ghost Party · ':'')+cars.length+' selected · '+ready+' loaded'+(failed?' · '+failed+' unavailable · Retry the run':'');
    if(hud.textContent!==message)hud.textContent=message;},200);},{once:true});
})();
