import assert from 'node:assert/strict';
export async function recordDrive(page){
  const lab=()=>page.evaluate(()=>window.PolyTrackLab.trackActions?.trackId);
  const button=name=>page.getByRole('button',{name,exact:true});
  const side=page.locator('.track-info-ui .side-panel');
  const writes=[];
  page.on('request',r=>{if(!['GET','HEAD','OPTIONS'].includes(r.method())&&!new URL(r.url()).host.endsWith('.google-analytics.com'))writes.push(new URL(r.url()).pathname)});
  // Only in the fresh runner profile. Simulate a file the native list could not parse.
  assert.ok(await page.evaluate(async()=>{
    const lab=window.PolyTrackLab, prefix='polytrack_v5_prod_track_',name=prefix+'Rolling Hills Racer';
    lab.storage.setItem(name,'spare test copy');
    try{
      await lab.saveTrainingTrack({trackId:'fb769ac2ea77e8f19a21a9dd3071742f2342bd49c41e4748d7e8c7903d4f0778',trackPath:'lab-tracks/rolling-hills-racer.track'});
      if(lab.storage.getItem(name)!=='spare test copy')return false;
    }finally{lab.storage.removeItem(name)}
    const meta=await (await fetch('lab-tracks/runway.json')).json();
    const parsed=await lab.saveTrainingTrack(meta);
    return lab.storage.getAllKeys().includes(prefix+parsed.trackMetadata.name);
  }));
  await page.reload({waitUntil:'domcontentloaded'});
  await button('Play').click();
  await page.getByRole('button',{name:/^Custom tracks/i}).click();
  await page.waitForFunction(()=>window.PolyTrackLab.isExtraTrackSaved({trackId:'dfcdc5ee1d27ece87ee65a36075439b3a7148d06b67fbcf6c352897e98d884b7'}));
  console.log('PASS saved colon title reload and same-title collision protection');
  await page.locator('.lab-extra-entry button').click();
  const favorite=page.locator('.sq-extra-card .sq-extra-favorite').first();
  await favorite.focus();await favorite.press('Enter');
  await page.waitForFunction(()=>document.activeElement.matches('.sq-extra-favorite'));
  const first=page.locator('.sq-extra-card').first();
  const entryId=await first.getAttribute('data-entry');
  const expected=await page.evaluate(async id=>(await window.PolyTrackLab.getExtraTracks()).find(e=>String(e.id)===id).trackId,entryId);
  await first.locator('.sq-extra-play').click();
  await side.waitFor();
  assert.equal(await lab(),expected);
  await button('Back').click();
  await page.locator('.lab-rolling-entry button').waitFor();
  console.log('PASS Extra Tracks native preview after marking favorite');
  const id='fb769ac2ea77e8f19a21a9dd3071742f2342bd49c41e4748d7e8c7903d4f0778';
  await page.locator('.lab-rolling-entry button').click();
  await side.waitFor();assert.equal(await lab(),id);
  const t=Date.now();
  // Synthetic finishes in this disposable profile only. Playback below uses the real engine.
  await page.evaluate(trackId=>{
    const lab=window.PolyTrackLab;
    for(const frames of [21357,20547,22361])lab.captureFinish({trackId,nickname:'Anonymous',frames});
  },id);
  const rows=page.locator('.lab-experiment-row');
  await rows.first().waitFor();
  console.log('Local storage through visible board ms',Date.now()-t);
  assert.equal(await rows.count(),1);assert.match(await rows.first().innerText(),/0:20\.547/);
  assert.doesNotMatch(await rows.first().innerText(),/Save #/);
  const view=page.getByLabel('Local run view');
  await view.selectOption('recent');
  assert.equal(await rows.count(),3);
  assert.match(await rows.first().innerText(),/\+1\.814 s vs PB/);
  await view.selectOption('fast');
  assert.match(await rows.first().innerText(),/Setup PB/);
  await page.getByLabel('Filter local runs').selectOption('TAS Practice');
  assert.equal(await rows.count(),0);
  await page.getByLabel('Filter local runs').selectOption('current');
  assert.equal(await rows.count(),3);
  await page.getByRole('tab',{name:/Ranked Top 100/i}).click();
  await page.locator('.lab-ranked-row').first().waitFor();
  assert.equal(await page.locator('.lab-ranked-row').count(),100);
  assert.match(await page.locator('.lab-ranked-row').first().innerText(),/18\.611/);
  assert.equal(await side.locator('button.watch').isVisible(),false);
  assert.equal(await page.locator('.lab-ghost-tools:visible').count(),0);
  await page.getByRole('tab',{name:/Local Lab times/i}).click();
  await rows.first().click();await button('Play again').click();
  await page.waitForFunction(()=>document.body.dataset.labScene==='game');
  await page.keyboard.down('ArrowUp');
  await page.waitForFunction(()=>window.PolyTrackLab.getPracticeState().frame>500);await page.keyboard.up('ArrowUp');
  assert.match(await page.locator('#ui').innerText(),/Rolling Hills Racer/);
  await button('Exit').click();
  await page.locator('.track-selection-ui').waitFor();
  assert.equal(await page.locator('.track-selection-ui .track-title p').filter({hasText:'Rolling Hills Racer'}).count(),1);
  await page.getByRole('button',{name:/^Community tracks/i}).click();
  await page.locator('.lab-rolling-event > button').click();
  await side.waitFor();assert.equal(await lab(),id);
  assert.deepEqual(writes,[]);
  console.log('PASS catalog focus, matching PB delta, filters, times-only Ranked, real rematch, single exact RHR, event');
}
