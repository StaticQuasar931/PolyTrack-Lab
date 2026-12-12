import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const source=fs.readFileSync(new URL('../lab-run-actions.js',import.meta.url),'utf8');
class Node{children=[];open=false;textContent='';append(...nodes){this.children.push(...nodes);}replaceChildren(...nodes){this.children=nodes;}setAttribute(){}addEventListener(){}close(){this.open=false;}showModal(){this.open=true;}}
function fixture(){const calls=[],writes=[],trackId='a'.repeat(64),entries=[{rank:1,nickname:'Public racer',timeMs:1234,status:'available',recordingId:'recording-id'}],active={acceleration:3,carScale:.5,wheelRadius:1.7};const lab={getSettings:()=>({...active}),getPhysicsKey:()=> 'custom-mini',ensureGhostsVisible:()=>calls.push('visible'),markTrackStarting:()=>calls.push('start'),decodePublicReplay:row=>({row,recording:{labPhysicsMode:'stock'}}),trackActions:{trackId,watch:rows=>calls.push(['watch',rows]),race:rows=>calls.push(['race',rows])},applySettings(){throw Error('Replay must never change settings');}};const context={console,window:null,document:{body:new Node(),createElement:()=>new Node()},sessionStorage:{getItem:()=>null,setItem:(...args)=>writes.push(args),removeItem(){}},fetch:async()=>({ok:true,text:async()=>JSON.stringify({trackId,physics:'stock',entries})}),addEventListener(){},PolyTrackLab:lab};context.window=context;vm.createContext(context);vm.runInContext(source,context);return {lab,calls,writes,trackId,entries,active};}
test('public race/watch keep custom settings and do not queue a stale Original reload',async()=>{const f=fixture();for(const mode of ['watch','race','race'])await f.lab.playPublicSelection(f.trackId,f.entries,mode);assert.equal(f.writes.length,0);assert.equal(f.calls.filter(v=>Array.isArray(v)&&v[0]==='race').length,2);assert.equal(f.calls.filter(v=>Array.isArray(v)&&v[0]==='watch').length,1);assert.deepEqual(f.lab.getSettings(),f.active);});
test('missing public captures and wrong destination fail without applying any settings',async()=>{const f=fixture();await assert.rejects(f.lab.playPublicSelection(f.trackId,[{rank:9,nickname:'Missing',timeMs:1}]),/no saved recording/);f.lab.trackActions.trackId='b'.repeat(64);await assert.rejects(f.lab.playPublicSelection(f.trackId,f.entries),/Open this track/);assert.equal(f.writes.length,0);assert.deepEqual(f.lab.getSettings(),f.active);});

test('leaving a preview during decoding cannot start a race in the new preview',async()=>{
  const f=fixture();
  f.lab.decodeSelectedGhost=async row=>{
    f.lab.trackActions={...f.lab.trackActions,trackId:'b'.repeat(64)};
    return {row};
  };
  await assert.rejects(f.lab.playPublicSelection(f.trackId,f.entries,'race'),/track changed/);
  assert.deepEqual(f.calls,[]);
  assert.deepEqual(f.writes,[]);
});

test('an obsolete capture and a dismissed preview cannot launch a race',async()=>{
  const f=fixture();
  await assert.rejects(f.lab.playPublicSelection(f.trackId,f.entries,'race','2026-12-01'),/Capture changed/);
  f.lab.decodeSelectedGhost=async()=>{f.lab.trackActions=null;return {}};
  await assert.rejects(f.lab.playPublicSelection(f.trackId,f.entries,'race'),/track changed/);
  assert.deepEqual(f.calls,[]);
});

test('device times use only an exact PB and Original never prints a save number',()=>{
  const {lab,trackId}=fixture(),record={trackId,physicsKey:'stock',saveNumber:5,timeMs:21357};
  const best={...record,timeMs:20547};
  assert.equal(lab.describeRun(record).label,'Original Physics');
  assert.equal(lab.describeRun({...record,physicsKey:'default'}).label,'Original Physics');
  assert.equal(lab.runDelta(record,best),'+0.810 s vs PB');
  assert.equal(lab.runDelta(best,best),'Setup PB');
  for(const key of ['stock~tas','stock~course:abc','stock~wheel-analog','a:5'])assert.equal(lab.runDelta({...record,physicsKey:key},best),'');
  assert.equal(lab.runDelta({...record,trackId:'other'},best),'');
  assert.equal(lab.describeRun({...record,physicsKey:'stock~tas'}).kind,'TAS Practice');
  assert.match(lab.describeRun({...record,physicsKey:'custom~course:abcd'}).label,/Version abcd/);
});

test('clearing the board or closing details during replay preparation cancels dispatch',async()=>{
  const f=fixture();let open=true;
  f.lab.decodeSelectedGhost=async()=>{open=false;return {}};
  await f.lab.playPublicSelection(f.trackId,f.entries,'watch',undefined,()=>open);
  assert.deepEqual(f.calls,[]);
});
