/* Public captures are a reference beside device-only Lab records. No scores are uploaded. */
(() => {
  'use strict';
  const lab = window.PolyTrackLab;
  const rankedTracks = new Set(['fb769ac2ea77e8f19a21a9dd3071742f2342bd49c41e4748d7e8c7903d4f0778']);
  const boardName = id => rankedTracks.has(id) ? '(StaticQuasar931) Ranked Top 100' : 'Kodub top 100';
  const time = ms => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${String(Math.floor(ms % 1000)).padStart(3, '0')}`;
  function countStatus(snapshot) {
    if (!snapshot) return { kind: 'loading', label: 'Loading', description: 'Loading saved result count' };
    if (!snapshot.available) return { kind: 'unavailable', label: 'Unavailable', description: 'No saved public snapshot is available' };
    const count = snapshot.entries.length;
    return { kind: count >= 100 ? 'full' : count > 10 ? 'many' : count > 0 ? 'few' : 'empty',
      label: `${count} saved`, description: `${count} saved public ${count === 1 ? 'result' : 'results'} on original physics` };
  }
  function comparison(snapshot, best, stock) {
    if (!stock) return { kind: 'custom', text: 'Custom physics or TAS practice active. Your local times are not compared with this Original reference.' };
    if (!snapshot?.available) return { kind: 'unavailable', text: 'A saved public snapshot is needed to compare your local best.' };
    if (!Number.isFinite(best) || best <= 0) return { kind: 'none', text: 'Finish this track with original physics to compare your local best with the saved results.' };
    const entries = snapshot.entries, count = entries.length, prefix = `Your local best ${time(best)}`;
    if (!count) return { kind: 'empty', text: `${prefix} is saved on this device. This capture has no public results to compare.` };
    const tie = entries.findIndex(entry => entry.timeMs === best);
    if (tie >= 0) return { kind: 'tie', position: tie + 1, text: `${prefix} ties saved #${tie + 1}. This compares the saved results, not a live overall Kodub rank.` };
    const ahead = entries.filter(entry => entry.timeMs < best).length;
    if (ahead === count && (count >= 100 || snapshot.total > count)) return { kind: 'outside', text: `${prefix} is outside the saved top ${count}. Its overall Kodub position cannot be determined from this capture.` };
    return { kind: 'placed', position: ahead + 1, text: `${prefix} would fit at #${ahead + 1} among the ${count} saved results. This is a snapshot comparison, not an overall Kodub rank. Your time has not been uploaded.` };
  }
  async function loadRankedReference(trackId) {
    const response = await fetch('snapshots/ranked/'+trackId+'.json',{cache:'no-cache'});
    if (!response.ok) throw Error('Saved Ranked reference is unavailable.');
    const snapshot = await response.json();
    const entries = snapshot.entries;
    if (snapshot.trackId!==trackId || snapshot.source!=='StaticQuasar931 Ranked' ||
        !Number.isFinite(Date.parse(snapshot.capturedAt)) || !Number.isSafeInteger(snapshot.total) ||
        !Array.isArray(entries) || entries.length>100 || snapshot.total<entries.length ||
        !entries.every((row,i)=>row.rank===i+1 && row.physicsVerified===true && row.replayIntegrityVerified===true &&
          Number.isSafeInteger(row.timeMs) && row.timeMs>0 && (i===0 || row.timeMs>=entries[i-1].timeMs) &&
          typeof row.nickname==='string')) throw Error('Invalid saved Ranked reference.');
    return {...snapshot,available:true,ranked:true};
  }
  lab.leaderboardReference = { countStatus, comparison };
  const ui = document.getElementById('ui');
  if (!ui) return;
  const make = (tag, className, text) => { const node = document.createElement(tag); if (className) node.className = className; if (text !== undefined) node.textContent = text; return node; };
  const states = new WeakMap();
  const heldRanks = new Set();
  let rangeUsed = false;
  const rankFor = code => /^(Digit|Numpad)[0-9]$/.test(code) ? Number(code.at(-1)) || 10 : null;
  function activeShortcuts(event) {
    if (event.ctrlKey || event.altKey || event.metaKey || event.target?.closest?.('input,textarea,select,[contenteditable]')) return;
    if (document.querySelector('dialog[open]')) return;
    const board = ui.querySelector('.track-info-ui .leaderboard-ui');
    const state = states.get(board);
    if (state?.active === 'snapshot' && state.selectionTools?.isConnected && state.selectionTools.getClientRects().length) return state;
  }
  window.addEventListener('keydown', event => {
    const state = activeShortcuts(event);
    const rank = rankFor(event.code);
    if (!state || (rank === null && event.code !== 'Equal')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.repeat) return;
    if (event.code === 'Equal') { void state.selectGhosts('add'); return; }
    if (!heldRanks.size) rangeUsed = false;
    heldRanks.add(rank);
    if (heldRanks.size > 1) {
      rangeUsed = true;
      const lo = Math.min(...heldRanks), hi = Math.max(...heldRanks);
      void state.selectGhosts('range', Array.from({length:hi-lo+1}, (_,index) => lo+index));
    }
  },true);
  window.addEventListener('keyup', event => {
    const rank = rankFor(event.code);
    if (!heldRanks.delete(rank)) return;
    const state = activeShortcuts(event);
    if (!state) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!rangeUsed) void state.selectGhosts('toggle',[rank]);
  },true);
  window.addEventListener('blur', () => heldRanks.clear());

  const carPreviews=new Map();
  async function carPreview(input){
    const style=typeof input==='string'?input:input?.style,values=input?.values||lab.getDefaults();
    if(typeof style!=='string'||!style||typeof lab.renderCarThumbnail!=='function')return null;
    const key=style+'|'+JSON.stringify(lab.fields.filter(field=>field.group==='vehicle').map(field=>values[field.key]??field.default));
    if(!carPreviews.has(key)){
      const promise=Promise.resolve().then(()=>lab.renderCarThumbnail(style,values)).catch(error=>{carPreviews.delete(key);throw error;});
      carPreviews.set(key,promise);if(carPreviews.size>160)carPreviews.delete(carPreviews.keys().next().value);
    }
    return carPreviews.get(key);
  }
  let queued = false, nextId = 0, pendingTrack = null;
  function mount(trackId) {
    queued = false;
    const board = ui.querySelector('.track-info-ui .leaderboard-ui');
    if (!board) return;
    if (states.has(board)) { if (trackId) states.get(board).load(trackId); return; }
    board.dataset.labLeaderboard = 'true';
    const heading = board.querySelector(':scope > h2'), subheading = board.querySelector(':scope > h3');
    if (!heading || !subheading) return;
    heading.textContent = 'Local times'; subheading.textContent = 'This device · Current setup';
    const identity = 'lab-board-' + ++nextId;
    const tabs = make('div', 'lab-board-tabs'); tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', 'Leaderboard source');
    const local = make('button', 'button', 'Local Lab times'), reference = make('button', 'button');
    const badge = make('span', 'lab-board-count', 'Loading'); badge.setAttribute('aria-hidden', 'true');
    reference.append(make('span', '', 'Kodub top 100'), badge);
    const announcement = make('span', 'lab-board-announcement'); announcement.setAttribute('role', 'status');
    for (const [button, suffix] of [[local, 'local'], [reference, 'snapshot']]) {
      button.type = 'button'; button.id = identity + '-' + suffix + '-tab'; button.setAttribute('role', 'tab'); button.setAttribute('aria-controls', identity + '-' + suffix);
    }
    tabs.append(local, reference); subheading.after(tabs); tabs.after(announcement);
    const localSummary = make('p', 'lab-local-comparison', 'Local places apply to this device. Checking the saved Kodub reference…');
    localSummary.setAttribute('role', 'status'); announcement.after(localSummary);
    const panel = make('section', 'lab-snapshot-panel'); panel.id = identity + '-snapshot'; panel.hidden = true; panel.setAttribute('role', 'tabpanel'); panel.setAttribute('aria-labelledby', reference.id);
    board.insertBefore(panel, board.querySelector(':scope > .pages') || board.querySelector(':scope > .button-wrapper'));
    const experiments=make('section','lab-experiments-panel');experiments.setAttribute('aria-label','Personal bests across physics setups');panel.before(experiments);
    board.classList.add('lab-experiment-board');
    const container = board.querySelector(':scope > .container');
    experiments.id=identity+'-local';experiments.setAttribute('role','tabpanel');experiments.setAttribute('aria-labelledby',local.id);
    const selectedPublic=new Map();
    let thumbnailObserver=null;
    const stopPreviews=()=>{thumbnailObserver?.disconnect();thumbnailObserver=null;};
    function previewList(list){
      const pending=new Map();
      const load=async image=>{const getStyle=pending.get(image);if(!getStyle)return;pending.delete(image);try{const source=await carPreview(await getStyle());if(source&&image.isConnected)image.src=source;}catch{image.title='Saved car preview unavailable';}};
      if(typeof IntersectionObserver==='function'){const observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){observer.unobserve(entry.target);load(entry.target);}},{root:list,rootMargin:'100px'});thumbnailObserver=observer;}
      return (row,getStyle)=>{const image=make('img','lab-car-thumbnail');image.alt='';image.src='images/car_thumbnail_placeholder.png';image.width=50;image.height=50;image.draggable=false;pending.set(image,getStyle);row.append(image);if(thumbnailObserver)thumbnailObserver.observe(image);else requestAnimationFrame(()=>load(image));};
    }
    function updateOpponentSummary(){
      if(!board.isConnected)return;
      const note=board.closest('.track-info-ui')?.querySelector('.opponents-container');if(!note)return;
      const nativeWatch=ui.querySelector('.track-info-ui .side-panel > .button.watch');
      if(nativeWatch){nativeWatch.hidden=state.active==='snapshot'&&(rankedTracks.has(state.trackId)||!state.snapshot?.entries?.length);nativeWatch.dataset.labPublicSelection=String(state.active==='snapshot'&&selectedPublic.size>0);nativeWatch.disabled=nativeWatch.hidden||!(state.active==='snapshot'&&selectedPublic.size)&&!(lab.getPersonalBest?.(state.trackId)>0&&lab.replayEnabled?.()!==false);}
      if(state.active==='snapshot'&&selectedPublic.size){note.classList.remove('no-opponents');note.textContent=`${selectedPublic.size} Original ghost${selectedPublic.size===1?'':'s'} · You: ${lab.getSetupIdentity().label}. Play to race; Watch to spectate.`;}
      else {note.classList.add('no-opponents');note.textContent=state.active==='snapshot'?(rankedTracks.has(state.trackId)?'Saved Ranked results are reference times. Play uses your current setup.':'Select ghosts on the left, then choose Play or Watch.'):'Click a saved time for its physics and replay actions.';}
    }
    const state = { trackId: null, snapshot: null, error: null, token: 0, active: 'local', load: null, render: null, refreshComparison: null };
    function select(source) {
      state.active = source;
      const snapshot = source === 'snapshot';
      board.classList.toggle('lab-show-snapshot', snapshot); panel.hidden = !snapshot;
      experiments.hidden=snapshot;
      localSummary.hidden = snapshot;
      for (const [button, selected] of [[local, !snapshot], [reference, snapshot]]) { button.setAttribute('aria-selected', String(selected)); button.tabIndex = selected ? 0 : -1; }
      heading.textContent = snapshot ? boardName(state.trackId) : 'Lab experiments';
      subheading.textContent = snapshot ? 'Saved reference · Original physics' : 'This device · PBs use matching settings';
      updateOpponentSummary();
      if (snapshot) render();
      else {refreshComparison();renderExperiments();}
    }
    let runView='best',runGroup='all';
    function renderExperiments(restore){
      stopPreviews();
      experiments.replaceChildren();
      if(!state.trackId){experiments.append(make('p','lab-board-note','Loading saved runs…'));return;}
      const tools=make('div','lab-experiment-tools');
      function picker(name,options,current,change){
        const select=make('select');
        select.setAttribute('aria-label',name);
        for(const [value,label] of options){
          const option=make('option','',label);option.value=value;select.append(option);
        }
        select.value=current;
        select.addEventListener('change',()=>{change(select.value);renderExperiments(name);});
        tools.append(select);
        return select;
      }
      picker('Local run view',[['best','PB per setup'],['recent','Latest runs'],['fast','Fastest runs']],runView,value=>runView=value);
      picker('Filter local runs',[['all','All setups'],['current','Current setup'],['Original Physics','Original Physics'],['Custom Physics','Custom Physics'],['TAS Practice','TAS Practice'],['Course rules','Course rules']],runGroup,value=>runGroup=value);
      experiments.append(tools);
      if(restore)[...tools.children].find(control=>control.getAttribute('aria-label')===restore)?.focus();
      const bests=lab.getTrackExperiments(state.trackId);
      const pb=new Map(bests.map(record=>[record.physicsKey,record]));
      const current=lab.getPhysicsKey();
      const source=runView==='best'?bests:lab.getRunHistory({trackId:state.trackId,limit:200});
      const rows=source.filter(record=>runGroup==='all'||(runGroup==='current'?record.physicsKey===current:lab.describeRun(record).kind===runGroup));
      if(runView==='fast')rows.sort((a,b)=>a.timeMs-b.timeMs);
      if(!rows.length){experiments.append(make('p','lab-board-empty',runGroup==='all'?'Finish a run to save your first experiment. Each setup keeps its own best.':'No times for this filter. Try All setups.'));return;}
      const list=make('ol','lab-public-list');
      list.setAttribute('aria-label','Local times by setup. Select a time to try it again.');
      const addPreview=previewList(list);
      for(const record of rows){
        const li=make('li'),row=make('button','lab-public-row lab-experiment-row');row.type='button';
        const label=make('span','lab-experiment-label');
        const mode=lab.describeRun(record).label,when=new Date(record.date);
        const detail=[record.physicsKey===current?'Current':null,Number.isFinite(when.valueOf())&&runView!=='best'?when.toLocaleString(undefined,{dateStyle:'short',timeStyle:'short'}):null,record.replayAvailable?'Replay':null];
        label.append(make('strong','',(record.nickname||'Anonymous')+' (you)'),make('span','',mode));
        if(detail.some(Boolean))label.append(make('small','lab-run-age',detail.filter(Boolean).join(' · ')));
        const value=make('span','lab-public-time',time(record.timeMs));
        const delta=lab.runDelta(record,pb.get(record.physicsKey));
        if(delta)value.append(make('small','lab-setup-delta',delta));
        addPreview(row,()=>({style:lab.getLocalCarStyle?.(record),values:record.physicsValues}));
        row.append(label,value);
        row.title=lab.describeSettings?.(record.physicsValues)||'Open settings for this run';
        row.addEventListener('click',()=>lab.showRunDetails(record));
        row.addEventListener('contextmenu',event=>{event.preventDefault();lab.showRunDetails(record);});
        li.append(row);list.append(li);
      }
      experiments.append(list);
    }
    function refreshComparison() {
      if (!state.snapshot) { localSummary.textContent = 'Local places apply to this device. Checking the saved Kodub reference…'; return null; }
      if (state.snapshot.ranked) {
        const result = {kind:'reference',text:'Local places apply to this device. Ranked displays a dated verified results snapshot.'};
        localSummary.textContent = result.text;
        return result;
      }
      const best = lab.getPersonalBest?.(state.trackId), result = comparison(state.snapshot, best, lab.getPhysicsKey?.() === 'stock');
      const prefix = Number.isFinite(best) && best > 0 ? `Local best ${time(best)}` : 'Local places apply to this device';
      const messages = {
        custom: 'Local places apply to this device and setup. Original-physics results are a reference, not a comparison.',
        unavailable: 'Local places apply to this device. No saved public snapshot is available.',
        none: 'Local places apply to this device. Finish on original physics to compare with saved Kodub results.',
        empty: `${prefix}. The public capture has no results to compare.`,
        outside: `${prefix} is outside the saved top ${state.snapshot.entries?.length || 0}. Overall Kodub rank is unknown.`,
        tie: `${prefix} ties saved #${result.position}. Snapshot comparison only.`,
        placed: `${prefix} would fit at #${result.position} in the saved results. Snapshot comparison only.`
      };
      localSummary.textContent = messages[result.kind]; localSummary.dataset.comparison = result.kind;
      return result;
    }
    state.refreshComparison = refreshComparison;state.renderExperiments=renderExperiments;
    function updateStatus() {
      const status = countStatus(state.snapshot);
      reference.dataset.snapshotCount = status.kind; badge.textContent = status.label;
      reference.setAttribute('aria-label', boardName(state.trackId) + ': ' + status.description);
      reference.title = status.description; announcement.textContent = status.description;
    }
    function render() {
      stopPreviews();
      panel.replaceChildren();
      if (!state.snapshot) { panel.append(make('p', 'lab-board-note', 'Loading saved public results…')); return; }
      if (!state.snapshot.available) { panel.append(make('p', 'lab-board-empty', state.error || 'No public snapshot is saved for this track. Local Lab times still work.')); return; }
      const snapshot = state.snapshot;
      if (snapshot.ranked) {
        const date = new Date(snapshot.capturedAt).toLocaleDateString(undefined,{dateStyle:'medium'});
        const note = make('p','lab-board-note', 'Captured '+date+' · '+snapshot.entries.length+' verified Ranked results. Ranked replays are unavailable in Lab.');
        const results = make('ol','lab-public-list');
        results.setAttribute('aria-label','Verified Ranked times');
        for (const entry of snapshot.entries) {
          const row=make('li','lab-public-row lab-ranked-row');
          row.append(make('span','lab-public-rank','#'+entry.rank),make('span','lab-public-name',entry.nickname||'Anonymous'),
            make('span','lab-public-time',time(entry.timeMs)));
          results.append(row);
        }
        const summary = make('header','lab-ranked-summary');
        summary.append(make('strong','', 'Rolling Hills Racer'),note);
        const columns = make('div','lab-ranked-columns');
        columns.setAttribute('aria-hidden','true');
        columns.append(make('span','','Rank'),make('span','','Driver'),make('span','','Time'));
        results.classList.add('lab-ranked-list');
        results.tabIndex = 0;
        panel.append(summary,columns,results);
        return;
      }
      const captureId=state.trackId, cap=lab.getGhostPartyCap();
      const date = new Date(snapshot.capturedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
      const note = make('div', 'lab-snapshot-summary');
      note.append(make('p', 'lab-board-total', `${snapshot.entries.length} saved results · ${snapshot.total.toLocaleString()} public results reported`));
      note.append(make('p', 'lab-board-note', `Captured ${date}. Choose up to 10 ghosts, or opt into Ghost Party for ${cap} on this preview. Opponents use Original physics.`));
      if(['blocked','unsupported'].includes(snapshot.refreshStatus))note.append(make('p','lab-board-note','Last good capture retained. The latest refresh was '+snapshot.refreshStatus+'; the capture date above still applies.'));
      const compare = refreshComparison();
      const message = make('p', 'lab-board-comparison', compare.text); message.dataset.comparison = compare.kind; note.append(message); panel.append(note);
      if (!snapshot.entries.length) { panel.append(make('p', 'lab-board-empty', 'Kodub reported no public results for this track when this capture was made.')); return; }
      const tools=make('div','lab-ghost-tools'),selectionNote=make('span','','0 selected');selectionNote.setAttribute('role','status');
      const clear = make('button', 'button', 'Clear');
      const add = make('button', 'button', 'Add 10');
      const all = make('button', 'button', 'Fill to '+cap);
      add.setAttribute('aria-label', 'Add 10 ghosts');
      add.setAttribute('aria-keyshortcuts', '=');
      add.title = '= adds the next ten available ghosts';
      clear.setAttribute('aria-label', 'Clear ghost selection');
      all.setAttribute('aria-label','Fill to '+cap+' available ghosts');
      all.title='Add available ghosts up to the limit for this preview, based on frame times';
      let changing = false;
      const refreshSelection = () => {
        selectionNote.textContent = selectedPublic.size + ' selected' + (selectedPublic.size > 10 ? ' · Ghost Party' : '') + (selectedPublic.size===cap?' · Preview limit reached':'');
        add.disabled = all.disabled = selectedPublic.size>=cap;
        clear.disabled = !selectedPublic.size;
        updateOpponentSummary();
      };
      const selectGhosts = async (operation, ranks = []) => {
        if (changing) return;
        changing = true;
        try {
          const capture = await capturePromise;
          if (!tools.isConnected || state.trackId !== captureId) return;
          const ready = new Map((capture?.entries || []).filter(row => row.status === 'available').map(row => [row.rank,row]));
          const available = snapshot.entries.filter(entry => {
            const row = ready.get(entry.rank);
            return row?.timeMs === entry.timeMs && row.nickname === entry.nickname;
          });
          const known = new Map(available.map(entry => [entry.rank,entry]));
          const chosen = new Map(selectedPublic);
          if (operation === 'clear') chosen.clear();
          if (operation === 'add' || operation === 'all') {
            const extra = available.filter(entry => !chosen.has(entry.rank));
            for (const entry of extra.slice(0,Math.min(operation==='add'?10:cap,cap-chosen.size))) chosen.set(entry.rank,entry);
          }
          for (const rank of ranks) {
            if (operation === 'toggle' && chosen.has(rank)) chosen.delete(rank);
            else if (known.has(rank)) chosen.set(rank,known.get(rank));
          }
          if(chosen.size>cap){selectionNote.textContent='Preview limit of '+cap+' reached. Deselect a ghost to swap.';return;}
          if (chosen.size > selectedPublic.size && lab.requestGhostParty && !await lab.requestGhostParty(captureId,chosen.size)) return;
          if (!tools.isConnected || state.trackId !== captureId) return;
          selectedPublic.clear();
          for (const [rank,entry] of chosen) selectedPublic.set(rank,entry);
          for (const row of panel.querySelectorAll('.lab-public-row')) {
            const selected = chosen.has(row.value);
            row.setAttribute('aria-pressed',String(selected));
            row.querySelector('.lab-ghost-check').textContent = selected ? '☑' : '☐';
          }
          refreshSelection();
        } catch (error) {
          selectionNote.textContent = error.message;
        } finally {
          changing = false;
        }
      };
      for (const [button,operation] of [[clear,'clear'],[add,'add'],[all,'all']]) {
        button.type = 'button';
        button.addEventListener('click', () => selectGhosts(operation));
      }
      tools.append(selectionNote,clear,add,all);
      panel.append(tools,make('p','lab-board-note','1–9 select ranks 1–9, 0 selects rank 10. Hold two digits to add a range. = adds 10.'));
      refreshSelection();
      state.selectGhosts = selectGhosts;
      state.selectionTools = tools;
      const list = make('ol', 'lab-public-list'); list.tabIndex = 0; list.setAttribute('aria-label', 'Saved public results, scroll to view all ' + snapshot.entries.length);
      const addPreview=previewList(list);
      const capturePromise=Promise.resolve(lab.getPublicReplayCapture?.(captureId,snapshot.capturedAt)).then(capture=>{
        if(capture?.capturedAt!==snapshot.capturedAt)throw Error('Replay capture date differs from the board.');
        return capture;
      });
      for (const entry of snapshot.entries) {
        const row = make('li', 'lab-public-row'); row.value = entry.rank;
        const rank = make('span', 'lab-public-rank', '#' + entry.rank);
        const nickname=entry.nickname.replace(/[\u200b-\u200d\u2060\ufeff\u3164\u2800]/g,'').trim()||'Anonymous';
        const name = make('span', 'lab-public-name', nickname); name.title = entry.nickname;
        if (entry.countryCode) {
          const country = make('img', 'lab-public-flag');country.src='images/countries/'+entry.countryCode.toLowerCase()+'.svg';country.alt=entry.countryCode.toUpperCase();country.title='Public country code: '+entry.countryCode.toUpperCase();country.draggable=false;country.addEventListener('error',()=>{country.hidden=true;},{once:true});
          name.prepend(country);
        }
        const checked=make('span','lab-ghost-check',selectedPublic.has(entry.rank)?'☑':'☐');checked.setAttribute('aria-hidden','true');
        const savedEntry=capture=>capture?.entries.find(saved=>saved.rank===entry.rank&&saved.nickname===entry.nickname&&saved.timeMs===entry.timeMs&&saved.status==='available');
        const availability=make('span','lab-replay-availability','Checking replay');row.append(checked,rank);addPreview(row,async()=>savedEntry(await capturePromise)?.carStyle);row.append(name,availability, make('span', 'lab-public-time', time(entry.timeMs))); list.append(row);
        row.dataset.replayStatus='loading';row.tabIndex=0;row.setAttribute('role','button');row.setAttribute('aria-pressed',String(selectedPublic.has(entry.rank)));row.title='Select ghost; right-click for replay details';
        row.setAttribute('aria-label', 'Ghost rank ' + entry.rank + ': ' + nickname);
        const toggle = () => {
          if (row.dataset.replayStatus === 'available') void selectGhosts('toggle',[entry.rank]);
          else selectionNote.textContent = row.dataset.replayStatus === 'loading' ? 'Checking replay availability…' : 'No replay is available for this result.';
        };
        capturePromise.then(capture=>{if(!row.isConnected)return;const saved=capture?.entries.find(saved=>saved.rank===entry.rank&&saved.nickname===entry.nickname&&saved.timeMs===entry.timeMs),available=saved?.status==='available';row.dataset.replayStatus=available?'available':'unavailable';row.setAttribute('aria-label','Ghost rank '+entry.rank+': '+nickname+' · '+time(entry.timeMs)+(available?' · Replay ready':' · No replay'));availability.textContent=available?'Replay ready':/Unsupported public car style/.test(saved?.error||'')?'Unsupported car':'No replay';if(!available){row.setAttribute('aria-disabled','true');row.title='Saved score reference only. No replay was captured; right-click for details.';if(selectedPublic.delete(entry.rank)){checked.textContent='☐';row.setAttribute('aria-pressed','false');refreshSelection();}}}).catch(error=>{if(row.isConnected){if(selectedPublic.size){selectedPublic.clear();refreshSelection();}checked.textContent='☐';row.setAttribute('aria-pressed','false');row.setAttribute('aria-disabled','true');row.dataset.replayStatus='unavailable';availability.textContent='Unavailable';row.title='Replay capture could not load. Reopen this board to retry.';selectionNote.textContent=error?.message||'Replay availability could not load.';if(!tools.querySelector('.lab-retry-ghosts')){const retry=make('button','button lab-retry-ghosts','Retry replays');retry.type='button';retry.addEventListener('click',render);tools.append(retry);}}});
        row.addEventListener('click',toggle);
        row.addEventListener('contextmenu',event=>{event.preventDefault();if(row.dataset.replayStatus==='available')lab.showPublicReplay(captureId,entry,snapshot.capturedAt);else toggle();});
        row.addEventListener('keydown',event=>{if(['Enter',' '].includes(event.key)){event.preventDefault();event.stopPropagation();toggle();}});
      }
      panel.append(list);
    }
    state.render = render;
    let nativeLaunching=false;
    for(const [selector,mode] of [['.side-panel > .button.play','race'],['.side-panel > .button.watch','watch']]){
      const button=ui.querySelector('.track-info-ui '+selector);
      button?.addEventListener('click',async event=>{
        if(state.active!=='snapshot'||!selectedPublic.size)return;
        event.preventDefault();event.stopImmediatePropagation();if(nativeLaunching)return;nativeLaunching=true;button.disabled=true;let failed=false;
        const picked=[...selectedPublic.values()], token=state.token;
        const current=()=>board.isConnected&&state.active==='snapshot'&&state.token===token&&selectedPublic.size===picked.length&&picked.every(entry=>selectedPublic.get(entry.rank)===entry);
        try{await lab.playPublicSelection(state.trackId,picked,mode,state.snapshot.capturedAt,current);}catch(error){if(!current())return;failed=true;announcement.textContent=error.message;const note=board.closest('.track-info-ui')?.querySelector('.opponents-container');if(note?.isConnected)note.textContent=error.message;}
        finally{nativeLaunching=false;button.disabled=false;if(!failed)updateOpponentSummary();}
      },true);
    }
    state.load = async id => {
      if (!id || state.trackId === id) return;
      selectedPublic.clear();state.trackId = id;
      reference.firstElementChild.textContent = boardName(id);
      if (state.active === 'snapshot') heading.textContent = boardName(id);
      state.snapshot = null; state.error = null; updateOpponentSummary(); const request = ++state.token; updateStatus();renderExperiments();
      refreshComparison();
      if (state.active === 'snapshot') render();
      try {
        const snapshot = rankedTracks.has(id)
          ? await loadRankedReference(id)
          : await lab.getPublicLeaderboard(id);
        if (request !== state.token || !board.isConnected) return;
        state.snapshot = snapshot;
        if(!snapshot.available&&snapshot.refreshStatus==='blocked')state.error='No capture for this course. Kodub declined the last request. Local Lab times still work.';
      } catch (error) {
        if (request !== state.token || !board.isConnected) return;
        state.snapshot = { available: false }; state.error = 'This saved public snapshot could not load. Local Lab times are unaffected.';
      }
      updateStatus(); refreshComparison(); updateOpponentSummary(); if (state.active === 'snapshot') render();
    };
    states.set(board, state); select('local'); updateStatus();
    local.addEventListener('click', () => select('local'));
    reference.addEventListener('click', () => { select('snapshot'); if (!state.trackId && lab.currentLeaderboardTrackId) state.load(lab.currentLeaderboardTrackId); });
    tabs.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault(); const target = event.key === 'Home' ? local : event.key === 'End' ? reference : document.activeElement === local ? reference : local;
      target.focus(); select(target === local ? 'local' : 'snapshot');
    });
    const empty = make('div', 'lab-board-empty lab-local-empty', 'Your first finish starts this board. Race this track to save a local personal best, or view the saved Kodub results.');
    function refreshEmpty() {
      const zero = /^0\s/.test(board.querySelector('.total-players')?.textContent?.trim() || '');
      if (zero && container && empty.parentElement !== container) container.append(empty);
      empty.hidden = !zero;
    }
    const observer = new MutationObserver(() => { if (!board.isConnected) { observer.disconnect();stopPreviews(); return; } refreshEmpty(); });
    observer.observe(board, { subtree: true, childList: true }); refreshEmpty();
    if (trackId || lab.currentLeaderboardTrackId) state.load(trackId || lab.currentLeaderboardTrackId);
  }
  function queue(trackId) {
    if (trackId) pendingTrack = trackId;
    if (!queued) { queued = true; requestAnimationFrame(() => { const id = pendingTrack; pendingTrack = null; mount(id); }); }
  }
  new MutationObserver(() => queue()).observe(ui, { childList: true, subtree: true });
  window.addEventListener('polytrack-lab-leaderboard-changed', event => queue(event.detail?.trackId || lab.currentLeaderboardTrackId));
  window.addEventListener('polytrack-lab-records-changed', () => {
    const board = ui.querySelector('.track-info-ui .leaderboard-ui'), state = board && states.get(board);
    state?.refreshComparison();state?.renderExperiments(); if (state?.active === 'snapshot') state.render();
  });
  queue(lab.currentLeaderboardTrackId);
})();

/* Snapshot lanes and local experiment lanes keep separate clocks. */
