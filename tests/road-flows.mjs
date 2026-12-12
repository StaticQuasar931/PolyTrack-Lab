// Run with node tests/road-flows.mjs on a runner with Playwright and Chrome.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { chromium } from 'playwright';
import { createServer } from '../serve.cjs';

const server = createServer();
server.listen(0, '127.0.0.1');
await once(server, 'listening');
let browser, page, stage;
const errors = [];
try {
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  });
  page = await browser.newPage({
    viewport: { width: 390, height: 790 }, isMobile: true, hasTouch: true,
    deviceScaleFactor: 1, reducedMotion: 'reduce', locale: 'en-US'
  });
  page.setDefaultTimeout(25000);
  page.on('pageerror', error => errors.push(error.message));
  await page.route('https://**/*', route => route.abort());
  // Observe the detached HTMLAudioElement at its real connection to the mixer.
  // Never set speed, playback properties, game clocks or storage in the probe.
  await page.addInitScript(() => {
    let song, volume;
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (...args) {
      const result = Reflect.apply(connect, this, args);
      if (this instanceof MediaElementAudioSourceNode && args[0] instanceof GainNode &&
          this.mediaElement.src.includes('/audio/lab-music/')) {
        song = this.mediaElement;
        volume = args[0];
      }
      return result;
    };
    window.roadProbe = () => ({
      scene: document.body?.dataset.labScene,
      tick: window.PolyTrackLab?.getPracticeState?.().frame,
      frozen: window.PolyTrackLab?.getPracticePacket?.().paused,
      kmh: Number(document.querySelector('.speedometer-ui .container > span')?.textContent),
      live: document.querySelector('.lab-music-mini-title')?.dataset.live,
      track: song?.currentSrc.split('/').pop(), playing: !!song && !song.paused && song.readyState >= 2,
      duration:song?.duration, seconds: song?.currentTime, rate: song?.playbackRate, pitch: song?.preservesPitch,
      gain: volume?.gain.value, context: volume?.context.state, mediaError: song?.error?.code
    });
  });
  const wait = async (label, check) => {
    stage = label;
    await page.waitForFunction(check, null, { polling: 80, timeout: 40000 });
    console.log(label, await page.evaluate(() => window.roadProbe()));
  };
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('polytrack-lab:music-beta:v1')));
  const tap = async target => {
    stage=String(target);
    await target.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await target.tap();
  };
  const music = page.locator('dialog.lab-music-dialog');
  const button = name => music.getByRole('button', { name, exact: true });
  const slider = name => music.getByRole('slider', { name, exact: true });
  const press = key => page.keyboard.press(key);
  const openPlayer = async () => {
    await press('Alt+m');
    await music.waitFor();
  };
  stage = 'mobile home';
  await page.goto('http://localhost:' + server.address().port + '/', { waitUntil: 'domcontentloaded' });
  await page.locator('body[data-lab-scene=home] .lab-home-button').waitFor();
  assert.ok(await page.evaluate(() => navigator.maxTouchPoints > 0 &&
    matchMedia('(pointer: coarse)').matches && matchMedia('(prefers-reduced-motion: reduce)').matches));
  await openPlayer();
  assert.ok(await music.evaluate(d => d.scrollWidth <= d.clientWidth + 1 && d.scrollHeight > d.clientHeight));
  await tap(button('Play Live Action'));
  await wait('decoded local MP3', () => {
    const p = window.roadProbe();
    return p.track === 'live-action.mp3' && p.context === 'running' && p.seconds > 1 && p.gain >= .499;
  });
  const master = slider('Master volume');
  await master.press('Home');
  await wait('mute and live meter', () => window.roadProbe().gain === 0 &&
    document.querySelector('meter[aria-label="Live volume"]').value === 0);
  await master.fill('40');
  const seek = slider('Song position');
  await tap(seek);
  await seek.fill('17');
  await seek.press('ArrowRight');
  await wait('seek thumb follows playback while focused', () => {
    const { seconds, playing } = window.roadProbe();
    const thumb = document.querySelector('[aria-label="Song position"]');
    return playing && document.activeElement === thumb && seconds >= 19 &&
      seconds < 40 && Math.abs(thumb.valueAsNumber - seconds) < 1.5;
  });
  await tap(button('Pause'));
  await wait('paused cue', () => !window.roadProbe().playing && window.roadProbe().gain === 0);
  await tap(button('Add Nismo to queue'));
  await tap(button('Add Torque to queue'));
  await tap(button('Move up Torque in queue'));
  await tap(music.getByRole('switch', { name: 'Volume follows speed' }));
  const lo = slider('Speed minimum'), hi = slider('Speed maximum');
  await lo.fill('25');
  await hi.fill('80');
  await lo.press('End');
  assert.equal(await lo.inputValue(), '80');
  await lo.fill('25');
  await hi.press('Home');
  assert.equal(await hi.inputValue(), '25');
  await hi.fill('80');
  await music.getByLabel('Volume response').selectOption('early');
  await tap(music.locator('.lab-music-tempo > summary').filter({hasText:/^Tempo lab$/}));
  await tap(button('Overdrive'));
  assert.equal(await slider('Maximum playback rate').inputValue(), '300');
  await music.getByLabel('Speed for maximum tempo').selectOption('120');
  await music.getByLabel('Tempo response').selectOption('fast');
  await tap(music.getByRole('switch', { name: 'Keep original pitch' }));
  await tap(music.locator('summary').filter({ hasText: 'Playback settings' }));
  await tap(music.getByRole('checkbox', { name: 'Show in-race mini player' }));
  const settings = await saved();
  assert.deepEqual(settings.queue, ['torque', 'nismo']);
  assert.ok(settings.position >= 19 && settings.current === 'live-action');
  const expected = { volume: .4, reactive: true, speedMin: .25, speedMax: .8, volumeCurve: 'early',
    tempo: true, tempoMax: 3, tempoCeiling: 120, tempoCurve: 'fast', preservePitch: false, mini: true };
  for (const [key, value] of Object.entries(expected)) assert.equal(settings[key], value, key);
  stage = 'reload and resume';
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('body[data-lab-scene=home] .lab-home-button').waitFor();
  assert.deepEqual(await saved(), settings);
  await openPlayer();
  assert.ok(!(await page.evaluate(() => window.roadProbe().playing)));
  await press('Alt+p');
  await wait('resumed at the cue', () => {
    const p = window.roadProbe(), saved = JSON.parse(localStorage.getItem('polytrack-lab:music-beta:v1'));
    return p.playing && p.track === 'live-action.mp3' && !p.pitch && p.seconds >= saved.position;
  });
  const resumed = await page.evaluate(() => window.roadProbe());
  assert.ok(resumed.seconds >= settings.position - .5 && resumed.seconds < settings.position + 12);
  await press('Alt+n');
  await wait('queue consumed once', () => {
    const p = window.roadProbe();
    return p.playing && p.track === 'torque.mp3' && p.pitch === false && p.seconds > .1;
  });
  assert.deepEqual((await saved()).queue, ['nismo']);
  await tap(button('Close music player'));
  await music.waitFor({ state: 'hidden' });

  stage = 'native runway';
  await page.setViewportSize({ width: 520, height: 320 });
  await page.evaluate(async () => {
    const meta = await (await fetch('lab-tracks/runway.json')).json();
    const code = await (await fetch(meta.trackPath)).text();
    window.PolyTrackLab.playTrackCode(code.trim(), meta.trackId);
  });
  await wait('runway idle gain', () => {
    const p = window.roadProbe();
    return p.scene === 'game' && window.PolyTrackLab.canRestartCurrentRun() &&
      p.rate === 1 && Math.abs(p.gain - .10) < .005 && !!p.live;
  });
  const menu = page.locator('.lab-tools-menu > summary');
  await tap(menu);
  await page.locator('.lab-tools-menu[open]').waitFor();
  console.log('PASS touch Lab Tools');
  await tap(page.locator('.lab-tools-panel').getByText('Physics Lab', { exact: true }));
  const physics = page.locator('.ptlab-dialog');
  await tap(physics.getByRole('button', { name: 'Advanced tuning', exact: true }));
  await page.locator('.ptlab-advanced[open] > summary:focus').waitFor();
  await tap(physics.locator('.ptlab-music-link'));
  await music.waitFor();
  await press('Alt+ArrowDown');
  assert.equal(await master.inputValue(), '35');
  await press('Alt+ArrowUp');
  assert.equal(await master.inputValue(), '40');
  await press('Escape');
  await music.waitFor({ state: 'hidden' });
  assert.ok(await physics.isVisible());
  await tap(physics.locator('.ptlab-close'));
  await tap(menu);
  await press('Escape');
  await wait('tools dismissed', () => !window.roadProbe().frozen && !document.querySelector('dialog[open],.lab-tools-menu[open]'));

  await page.keyboard.down('ArrowUp');
  try {
    await wait('arrow throttle after menu', () => window.roadProbe().kmh >= 15);
    await openPlayer();
    await wait('music pauses the run', () => {
      const p = window.roadProbe();
      return p.frozen && p.rate === 1 && p.gain > .395;
    });
    const paused = await page.evaluate(() => window.roadProbe());
    await page.waitForFunction(before => window.roadProbe().seconds > before + .5, paused.seconds);
    assert.equal(await page.evaluate(() => window.roadProbe().tick), paused.tick);
    await press('Escape');
    await wait('held throttle reaches 3x on straight', () => {
      const p = window.roadProbe();
      return !p.frozen && p.playing && p.kmh >= 120 && p.rate >= 2.99 && p.rate <= 3 &&
        p.gain > .20 && p.gain <= .321 && /(?:2\.99|3\.00)×/.test(p.live);
    });
  } finally {
    await page.keyboard.up('ArrowUp');
  }
  await tap(page.locator('.lab-music-mini-title'));
  await wait('return to normal tempo', () => window.roadProbe().frozen && window.roadProbe().rate === 1);
  assert.deepEqual(errors, []);
  console.log('Road flows passed');
} catch (error) {
  console.error(stage, await page?.evaluate(()=>document.body.innerText.slice(-600)).catch(()=>''), errors, await page?.evaluate(() => window.roadProbe?.()).catch(() => null));
  throw error;
} finally {
  await browser?.close();
  server.close();
}
