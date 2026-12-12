const assert=require('node:assert/strict');
const {createServer}=require('../serve.cjs');
const server=createServer();
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port;
  for(const file of ['extra-tracks/catalog-ui.js','extra-tracks/review.js','extra-tracks/reviewed-data.js','extra-tracks/featured-picks.js','extra-tracks/reviewed.js','extra-tracks/snapshot-popularity.js','tools/search-text.js']){
    const response=await fetch(base+'/'+file);
    assert.equal(response.status,200,file);
    assert.match(response.headers.get('content-type'),/javascript/,file+' must load as a browser module');
  }
  const song=base+'/audio/lab-music/live-action.mp3';
  const meta=await fetch(song,{method:'HEAD'});
  const length=Number(meta.headers.get('content-length'));assert(length>20000);
  for(const range of ['0-15','-16',(length-16)+'-']){
    const r=await fetch(song,{headers:{Range:'bytes='+range}});
    assert.equal(r.status,206);
    assert.equal((await r.arrayBuffer()).byteLength,16);
    assert.equal(r.headers.get('content-range'),'bytes '+(range==='0-15'?'0-15':(length-16)+'-'+(length-1))+'/'+length);
  }
  assert.equal((await fetch(song,{headers:{Range:'bytes='+length+'-'}})).status,416);
  const page=await fetch(base+'/');assert.match(await page.text(),/lab-tracks\.js/);
  const model=await fetch(base+'/polytrack_physics.wasm');const etag=model.headers.get('etag');assert.ok(etag);await model.arrayBuffer();
  const cached=await fetch(base+'/polytrack_physics.wasm',{headers:{'If-None-Match':etag}});assert.equal(cached.status,304);assert.equal((await cached.arrayBuffer()).byteLength,0);
  assert.equal((await fetch(base+'/missing.track')).status,404);
  assert.equal((await fetch(base+'/scores',{method:'POST',body:'test'})).status,405);
  console.log('PASS: native server serves every track-browser module with a valid JavaScript MIME type; missing files and writes handled correctly.');
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>server.close());
