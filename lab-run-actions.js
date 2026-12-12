/* Local experiment details and bundled public replay playback. */
(() => {
  'use strict';
  const lab=window.PolyTrackLab,key='polytrack-lab.resume.v1',cache=new Map();let dialogToken=0;
  const make=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
  const time=ms=>`${Math.floor(ms/60000)}:${String(Math.floor(ms/1000)%60).padStart(2,'0')}.${String(ms%1000).padStart(3,'0')}`;
  const dialog=make('dialog','lab-run-dialog'),title=make('h2'),content=make('div','lab-run-content'),status=make('p','lab-run-status'),actions=make('div','lab-run-buttons');dialog.setAttribute('aria-label','Run details');dialog.append(title,content,status,actions);document.body.append(dialog);
  const button=(text,fn)=>{const b=make('button','button',text);b.type='button';b.addEventListener('click',async()=>{b.disabled=true;try{await fn();}catch(error){status.textContent=error.message;}finally{b.disabled=false;}});actions.append(b);return b;};
  function open(heading){dialogToken++;title.textContent=heading;content.replaceChildren();actions.replaceChildren();status.textContent='';if(!dialog.open)dialog.showModal();button('Back',()=>dialog.close());return dialogToken;}
  function details(values){if(!values){content.append(make('p','','This older run has no recoverable physics settings.'));return;}const dl=make('dl','lab-run-values');for(const f of lab.fields){if(values[f.key]!==f.default){dl.append(make('dt','',f.label),make('dd','',values[f.key]+f.unit));}}if(!dl.children.length)content.append(make('p','','Original physics. Nothing changed.'));else content.append(dl);}
  async function codeFor(trackId){if(lab.trackActions?.trackId!==trackId)throw Error('Open this track before using its run.');return lab.trackActions.exportTrack();}
  async function restart(record,type){
    const request=dialogToken,target=lab.trackActions;
    const current=()=>dialog.open&&request===dialogToken&&target===lab.trackActions;
    if(record.courseRules)return lab.restoreCourseRun(record,current);
    const code=await codeFor(record.trackId);
    if(!current())return;
    if(type==='local-watch'||type==='local-race')lab.ensureGhostsVisible?.();sessionStorage.setItem(key,JSON.stringify({type,trackId:record.trackId,runId:record.runId,code}));try{await lab.restoreRunSettings(record);}catch(error){sessionStorage.removeItem(key);throw error;}}

  // A time is comparable only within the exact course and physics key.
  lab.describeRun = record => {
    const key=String(record.physicsKey||'');
    const rule=key.match(/~course:([^~]+)/)?.[1];
    const tas=!!record.practice||key.includes('~tas');
    const original=/^(?:stock|default)(?:~|$)/.test(key)&&!rule&&!key.includes('~wheel-analog');
    const kind=tas?'TAS Practice':rule?'Course rules':original?'Original Physics':key?'Custom Physics':'Earlier setup';
    const parts=[kind];
    if(rule)parts.push('Version '+rule.slice(0,8));
    if(!original&&record.presetId!==0)parts.push(record.setupName||record.setupLabel?.split(' · Course rules')[0]?.split(' · TAS practice')[0]||record.presetName);
    if(key.includes('~wheel-'))parts.push(key.includes('~wheel-analog')?'Wheel Modified':'Wheel Original');
    if(!original&&record.saveNumber)parts.push('Save #'+record.saveNumber);
    return {kind,label:parts.filter(Boolean).join(' · '),course:!!rule,original};
  };
  lab.runDelta = (record,best) => {
    if(!record.physicsKey||record.trackId!==best?.trackId||record.physicsKey!==best?.physicsKey||
        !Number.isSafeInteger(record.timeMs)||!Number.isSafeInteger(best.timeMs))return '';
    const delta=record.timeMs-best.timeMs;
    return delta===0?'Setup PB':delta>0?'+'+(delta/1000).toFixed(3)+' s vs PB':'';
  };
  lab.showRunDetails=record=>{
    open(`${time(record.timeMs)} · ${lab.describeRun(record).label}`);
    content.append(make('p','lab-run-meta',`${record.nickname || 'Anonymous'} (you) · ${new Date(record.date).toLocaleString(undefined,{dateStyle:'short',timeStyle:'medium'})}`));
    details(record.physicsValues);
    if(record.wheel){const steering=({digital:"On/off",assisted:"Assisted",proportional:"Proportional"})[record.wheel.steering]||"Proportional",strength=Math.round((record.wheel.steeringStrength??1)*100);content.append(make("p","lab-run-meta",(record.wheel.mode==="modified"?"Wheel Modified: proportional gas and brake-only pedals. ":"Wheel Original: stock car physics, on/off gas and brake/reverse. ")+steering+" steering at "+strength+"%. Time saved locally; wheel replays are unavailable."));}
    if(record.practice)content.append(make("p","lab-run-meta","TAS practice: assisted pacing and steps. Time and settings are saved separately from normal runs; native replay export is unavailable."));
    if(record.courseRules)content.append(make("p","lab-run-meta","Saved course rules: "+record.courseRules.checkpoints.length+" physics sections and "+record.courseRules.objects.length+" Lab objects. Restoring this run restores those rules too."));
    if(record.physicsKey===lab.getPhysicsKey()&&lab.trackActions?.trackId===record.trackId)button('Play again',()=>{
      if(lab.trackActions?.trackId!==record.trackId||record.physicsKey!==lab.getPhysicsKey())throw Error('Reopen the current track and setup.');
      dialog.close();lab.markTrackStarting?.();lab.trackActions.play();
    });
    else if(record.physicsValues)button(record.practice?'Use physics & play':'Use setup & play',()=>restart(record,'play'));
    if(record.replayAvailable)button('Watch replay',async()=>{if(lab.trackActions?.trackId!==record.trackId)throw Error('Open this track before watching its replay.');const replay=lab.getLocalReplay(record);if(!replay)throw Error('This recording is unavailable.');lab.ensureGhostsVisible?.();dialog.close();lab.trackActions.watch([replay]);});
    else content.append(make('p','lab-run-meta',record.physicsValues&&['boost','handbrake','jump'].some(key=>record.physicsValues[key]>0)?'Time and setup saved. Extra control inputs cannot be replayed.':'Time and setup saved. No replay was retained for this run.'));
    if(record.replayAvailable)button('Race this ghost',async()=>{if(lab.trackActions?.trackId!==record.trackId)throw Error('Open this track before racing its ghost.');const replay=lab.getLocalReplay(record);if(!replay)throw Error('This recording is unavailable.');lab.ensureGhostsVisible?.();dialog.close();lab.markTrackStarting?.();lab.trackActions.race([replay]);});
  };
  async function replayFile(trackId,capturedAt){if(!cache.has(trackId)){const work=async()=>{const r=await fetch(`snapshots/replays/${trackId}.json`,{cache:'no-cache',signal:globalThis.AbortSignal?.timeout?.(30000)});if(!r.ok)throw Error('Saved replays could not load. Try again.');if(Number(r.headers?.get?.('content-length'))>=20000000)throw Error('Replay file exceeds the size limit.');const text=await r.text();if(text.length>=20000000)throw Error('Replay file exceeds the size limit.');const v=JSON.parse(text);if(v.trackId!==trackId||v.physics!=='stock'||!Array.isArray(v.entries))throw Error('Invalid replay capture.');return v;};cache.set(trackId,(lab.runGhostTask?lab.runGhostTask(work):work()).catch(error=>{cache.delete(trackId);throw error;}));while(cache.size>4)cache.delete(cache.keys().next().value);}const pending=cache.get(trackId),capture=await pending;
    if(capturedAt&&capture.capturedAt!==capturedAt){
      if(cache.get(trackId)===pending)cache.delete(trackId);
      throw Error('Capture changed. Reopen this track to refresh recordings.');
    }
    return capture;
  }
  lab.getPublicReplayCapture=replayFile;
  lab.playPublicSelection=async(trackId,entries,mode='watch',capturedAt,isCurrent=()=>true)=>{
    const target=lab.trackActions;
    if(target?.trackId!==trackId)throw Error('Open this track before using its ghosts.');
    if(lab.requestGhostParty&&Array.isArray(entries)&&entries.length&&!await lab.requestGhostParty(trackId,entries.length))return;
    if(!['watch','race'].includes(mode)||!Array.isArray(entries)||!entries.length||entries.length>(lab.getGhostLimit?.(trackId)||10))throw Error('Select ghosts within the enabled race limit.');
    const capture=await replayFile(trackId,capturedAt);
    if(!isCurrent())return;
    const rows=entries.map(entry=>capture?.entries.find(row=>row.rank===entry.rank&&row.nickname===entry.nickname&&row.timeMs===entry.timeMs&&row.status==='available'));
    if(rows.some(row=>!row))throw Error('One or more selected results have no saved recording. Choose another result.');
    if(lab.trackActions?.trackId!==trackId)throw Error('Open this track before using its ghosts.');
    if(new Set(rows.map(row=>row.recordingId)).size!==rows.length)throw Error('Choose distinct public recordings.');const replays=await Promise.all(rows.map(row=>lab.decodeSelectedGhost?lab.decodeSelectedGhost(trackId,row):lab.decodePublicReplay(row)));
    if(!isCurrent())return;
    if(lab.trackActions!==target||target.trackId!==trackId)throw Error('The track changed while preparing these ghosts. Select them again.');
    lab.ensureGhostsVisible?.();
    lab.setGhostLaunch?.({trackId,count:replays.length,recordingIds:rows.map(row=>row.recordingId),mode});dialog.close();
    if(mode==='race'){lab.markTrackStarting?.();lab.trackActions.race(replays);}else lab.trackActions.watch(replays);
  };
  lab.showPublicReplay=async(trackId,entry,capturedAt)=>{
    const request=open(`#${entry.rank} · ${entry.nickname} · ${time(entry.timeMs)}`);status.textContent='Loading saved replay…';
    let capture;try{capture=await replayFile(trackId,capturedAt);}catch(error){if(request===dialogToken&&dialog.open)status.textContent=error.message;return;}
    if(request!==dialogToken||!dialog.open)return;
    const current=()=>dialog.open&&dialogToken===request;
    const row=capture?.entries.find(r=>r.rank===entry.rank&&r.timeMs===entry.timeMs&&r.nickname===entry.nickname);
    if(!row||row.status!=='available'){status.textContent='No saved replay is available for this result.';return;}
    status.textContent='Ghost: Original physics. Your setup stays unchanged.';
    button('Watch replay',()=>lab.playPublicSelection(trackId,[row],'watch',capturedAt,current));
    button('Race this ghost',()=>lab.playPublicSelection(trackId,[row],'race',capturedAt,current));
  };
  let outside=false;
  const isOutside=e=>{const r=dialog.getBoundingClientRect();return e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom;};
  dialog.addEventListener('pointerdown',e=>{outside=e.target===dialog&&isOutside(e);});dialog.addEventListener('click',e=>{if(outside&&e.target===dialog&&isOutside(e))dialog.close();outside=false;});
  for(const type of ['keydown','keyup','pointerdown','pointerup','click'])dialog.addEventListener(type,e=>e.stopPropagation());
  async function resume(){
    let pending;try{pending=JSON.parse(sessionStorage.getItem(key)||'null');sessionStorage.removeItem(key);if(!pending)return;if(!/^[a-f0-9]{64}$/.test(pending.trackId)||typeof pending.code!=='string')throw Error('Invalid saved run destination.');
      if(pending.type!=='play')lab.ensureGhostsVisible?.();
      if(pending.type==='play'){lab.markTrackStarting?.();await lab.playTrackCode(pending.code,pending.trackId);}
      else if(pending.type==='local-watch'){const record=lab.getLocalRun?.(pending.runId,pending.trackId)||lab.getTrackExperiments(pending.trackId).find(r=>r.runId===pending.runId);const replay=record&&lab.getLocalReplay(record);if(!replay)throw Error('The saved recording is unavailable.');await lab.watchTrackCode(pending.code,[replay],pending.trackId);}
      else if(pending.type==='local-race'){const record=lab.getLocalRun?.(pending.runId,pending.trackId)||lab.getTrackExperiments(pending.trackId).find(r=>r.runId===pending.runId);const replay=record&&lab.getLocalReplay(record);if(!replay)throw Error('The saved recording is unavailable.');lab.markTrackStarting?.();await lab.raceTrackCode(pending.code,[replay],pending.trackId);}
      else if(pending.type==='public-watch'){const row=(await replayFile(pending.trackId))?.entries.find(r=>r.rank===pending.rank&&r.nickname===pending.nickname&&r.timeMs===pending.timeMs&&r.recordingId===pending.recordingId&&r.status==='available');if(!row)throw Error('The original-physics replay is unavailable or the public capture changed.');await lab.watchTrackCode(pending.code,[lab.decodePublicReplay(row)],pending.trackId);}
      else if(pending.type==='public-selection'){
        if(lab.requestGhostParty&&Array.isArray(pending.entries)&&pending.entries.length&&!await lab.requestGhostParty(pending.trackId,pending.entries.length))return;
        if(!['watch','race'].includes(pending.mode)||!Array.isArray(pending.entries)||!pending.entries.length||pending.entries.length>(lab.getGhostLimit?.(pending.trackId)||10))throw Error('Invalid saved ghost selection.');
        const capture=await replayFile(pending.trackId),rows=pending.entries.map(entry=>capture?.entries.find(row=>row.rank===entry.rank&&row.nickname===entry.nickname&&row.timeMs===entry.timeMs&&row.recordingId===entry.recordingId&&row.status==='available'));
        if(rows.some(row=>!row))throw Error('A selected recording is unavailable or the capture changed.');
        if(new Set(rows.map(row=>row.recordingId)).size!==rows.length)throw Error('Choose distinct public recordings.');const replays=await Promise.all(rows.map(row=>lab.decodeSelectedGhost?lab.decodeSelectedGhost(pending.trackId,row):lab.decodePublicReplay(row)));lab.setGhostLaunch?.({trackId:pending.trackId,count:replays.length,recordingIds:rows.map(row=>row.recordingId),mode:pending.mode});
        if(pending.mode==='race'){lab.markTrackStarting?.();await lab.raceTrackCode(pending.code,replays,pending.trackId);}else await lab.watchTrackCode(pending.code,replays,pending.trackId);
      }
    }catch(error){open('Could not open saved run');status.textContent=error.message;}
  }
  window.addEventListener('polytrack-lab-runtime-ready',()=>{
    if(!sessionStorage.getItem(key))return;
    let queued=false;
    const ready=()=>{queued=false;if(!document.querySelector('#ui>.menu-ui:not(.loading-screen) .main-buttons-container:not(.hidden) .lab-home-button'))return;observer.disconnect();requestAnimationFrame(resume);};
    const observer=new MutationObserver(()=>{if(!queued){queued=true;requestAnimationFrame(ready);}});observer.observe(document.getElementById('ui'),{childList:true,subtree:true,attributes:true,attributeFilter:['class']});ready();
  });
})();

/* The replay follows the saved setup back onto the same runway. */
