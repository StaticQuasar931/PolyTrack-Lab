/* Familiar Extra Tracks browser, integrated into the native Custom Tracks screen. */
(() => {
  'use strict';
  const lab=window.PolyTrackLab;
  const feedbackKey='polytrack-lab:track-picks:v1';
  const revision=document.currentScript?.src ? new URL(document.currentScript.src).search : '';
  let browser=null,pending=null,feedback=null,countRows,countRequest;
  function storedFeedback(){
    const value=JSON.parse(localStorage.getItem(feedbackKey)??'{}');
    if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Unreadable saved picks.');
    return value;
  }
  function read(){
    if(!feedback)try{feedback=storedFeedback();}catch{feedback={};}
    return feedback;
  }
  function loadCounts(){
    if(countRequest)return countRequest;
    countRequest=lab.loadTrackIndex().catch(()=>null).then(rows=>{
      countRows=rows;
      browser?.setPublicResultCounts(rows);
    }).finally(()=>{countRequest=null;});
    return countRequest;
  }
  function mountCatalog(){
    if(pending)return pending;
    pending=(async()=>{
      void loadCounts();
      const [entries,module]=await Promise.all([lab.getExtraTracks(),import('./extra-tracks/catalog-ui.js'+revision)]);
      browser=module.mountExtraTracks({document,root:document.body,entries,
        onPlay:async (entry,options)=>{
          const parsed=await lab.saveExtraTrack(entry,options);
          if(!options.isCurrent())return;
          await new Promise(requestAnimationFrame);
          if(!options.isCurrent())return;
          const cards=[...document.querySelectorAll('.track-selection-ui .tracks-container.no-group-containers .track-title p')].filter(title=>title.textContent.trim()===parsed.trackMetadata.name.trim());
          if(cards.length===1)cards[0].closest('button').click();
          else await lab.playExtraTrack(entry,options);
        },
        onSave:(entry,options)=>lab.saveExtraTrack(entry,options),
        getPersonalBests:lab.getCatalogBests,onRetryCounts:loadCounts,
        isLoaded:entry=>lab.isExtraTrackSaved(entry),
        getLocalRating:entry=>read()[entry.trackId]?.rating||0,
        getFeedback:entry=>read()[entry.trackId]||{},
        onFeedback:(entry,change)=>{
          const all=storedFeedback();
          all[entry.trackId]={...all[entry.trackId],...change};
          localStorage.setItem(feedbackKey,JSON.stringify(all));
          feedback=all;
        },
        onExportFeedback:()=>{
          const blob=new Blob([JSON.stringify({version:1,exportedAt:new Date().toISOString(),tracks:storedFeedback()},null,2)],{type:'application/json'});
          const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='polytrack-lab-track-picks.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
        }
      });
      if(countRows!==undefined)browser.setPublicResultCounts(countRows);
    })().finally(()=>{pending=null;});
    return pending;
  }
  lab.openExtraTracks=async trigger=>{
    feedback=null;
    if(!browser)await mountCatalog();
    // A slow first import can finish after the player leaves Custom tracks.
    if(trigger?.isConnected===false||trigger?.closest?.('[hidden],.hidden,[inert]')||trigger?.getClientRects?.().length===0)return;
    browser.open(trigger);
  };
  for(const name of ['polytrack-lab-records-changed','polytrack-lab-physics-applied'])window.addEventListener(name,()=>browser?.refresh());
  window.addEventListener('storage',event=>{
    if(event.key===null||event.key===feedbackKey)feedback=null;
    if(event.key===null||event.key===feedbackKey||event.key?.startsWith('polytrack-lab:scores:'))browser?.refresh();
  });
})();

/* The practice runway keeps its own identity beside imported courses. */
