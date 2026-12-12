import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = file => fs.readFileSync(path.join(root,file),'utf8');
const version = JSON.parse(read('package.json')).version;
const base = 'https://staticquasar931.github.io/PolyTrack-Lab/';
const store = { getItem: () => null };
const context = { window:{}, document:{addEventListener(){}}, addEventListener(){},
  localStorage:store, sessionStorage:store, Worker:class {}, URL, location:{href:base} };
context.window = context;
vm.runInNewContext(read('lab-physics.js'),context);
const { fields, presets, getBindings } = context.window.PolyTrackLab;
const value = (field, number) => field.options?.[number] ?? String(number);
const advancedMaxima = JSON.parse(read('lab-ui.js').match(/const advancedMaxima = (.*);/)[1]);
const rows = fields.map(field => [
  field.label, value(field,field.default), String(field.min), String(field.normalMax),
  String(field.extendedMax), String(advancedMaxima[field.key] ?? field.extendedMax), String(field.max), String(field.step), field.unit || 'setting',
  (field.options ? field.options.map((v,i)=>i+' = '+v).join(', ')+'. ' : '')+field.description
]);
const table = (header, data) => [header, header.map(()=> '---'), ...data].map(row=>'| '+row.map(cell=>String(cell).replaceAll('|','\\|')).join(' | ')+' |').join('\n');
const bindings = getBindings();
const native = read('main.bundle.js');
const settingsDefaults = native.match(/defaultSettings\(\)\{return new Map\(\[(.*?)\]\)\}/)?.[1];
const keyDefaults = native.match(/defaultKeyBindings\(\)\{return new Map\(\[(.*?)\]\)\}/)?.[1];
if (!settingsDefaults || !keyDefaults) throw Error('Native settings schema changed. Update the public reference extractor.');
const nativeNames = {
  ImperialUnitsEnabled:'Units', ResetHintEnabled:'Reset hints', GhostCarEnabled:'Ghost cars',
  DefaultCameraMode:'Default camera', CockpitCameraToggle:'Cockpit camera toggle', Checkpoints:'Checkpoints',
  Timer:'Timer', Speedometer:'Speedometer', Language:'Language', ShadowQuality:'Shadow quality',
  CloudsEnabled:'Clouds', ParticlesEnabled:'Particles', SkidmarksEnabled:'Skidmarks', FogEnabled:'Fog',
  RenderScale:'Render scale', ScreenPixelDensity:'Screen Pixel Density', Antialiasing:'Anti-aliasing (requires restart)',
  MasterVolume:'Master volume', SoundEffectVolume:'Sound effect volume', MusicVolume:'Music volume',
  CheckpointVolume:'Checkpoint volume', GhostCarSoundsEnabled:'Ghost car sounds', VibrationEnabled:'Vibration',
  TouchSteeringSide:'Steering control side'
};
const nativeOptions = {
  ImperialUnitsEnabled:['Metric','Metric / Imperial'],
  DefaultCameraMode:['Third-person','Third-person / Cockpit'],
  CockpitCameraToggle:['On','On / Off'],
  Checkpoints:['Bottom','Bottom / Top / Off'], Timer:['Bottom','Bottom / Top / Off'], Speedometer:['Bottom','Bottom / Top / Off'],
  Language:['English (US) baseline','Available languages, with browser language detection'],
  ShadowQuality:['Low','Hardware dependent, Off to Ultra'],
  RenderScale:['100%','10%, 25%, 50%, 75%, 100%'],
  ScreenPixelDensity:['Auto','Fixed / Auto'], TouchSteeringSide:['Right','Left / Right'],
};
const nativeSettings = [...settingsDefaults.matchAll(/\[P\.A\.(\w+),"([^"]+)"\]/g)].map(([,key,def]) => {
  if (!nativeNames[key]) throw Error('Document new native setting: '+key);
  const volume = key.endsWith('Volume');
  const [display,options] = nativeOptions[key] ?? (volume ? [Number(def)*100+'%', '0–100%'] : [def==='true'?'On':'Off','On / Off']);
  const ui = [...native.matchAll(new RegExp('getFromLanguage\\(.{0,40},"([^"]+)"\\),(?:(?!\\.call\\(this,Ks\\.getFromLanguage)[\\s\\S]){0,2900}?P\\.A\\.'+key+'\\b','g'))].at(-1);
  const choices = ui ? [...ui[0].matchAll(/(?:getFromLanguage\(.{0,40},"([^"]+)"\)|title:"([^"]+)"),value:"([^"]+)"/g)] : [];
  const current = choices.find(v => v[3]===def);
  return [key === 'Language' ? nativeNames[key] : ui?.[1] ?? nativeNames[key], current ? current[1] || current[2] : display, choices.length ? choices.map(v=>v[1]||v[2]).join(' / ') : options];
});
const nativeKeys = [...keyDefaults.matchAll(/\[ge\.A\.(\w+),\[(.*?)\]\]/g)].map(([,action,values]) => {
  const label = native.match(new RegExp('getFromLanguage\\(.{0,40},"([^"]+)"\\),ge\\.A\\.'+action+'\\b'))?.[1];
  const readable = action.replace(/([a-z])([A-Z])/g,'$1 $2');
  const zone = action.startsWith('Editor')?'Editor':action.startsWith('Spectator')||action==='ToggleSpectatorCamera'?'Replay':action.startsWith('Preview')?'Track preview':action==='ToggleFpsCounter'?'Game and menus':'Driving';
  return [label ?? readable, [...values.matchAll(/"([^"]+)"/g)].map(([,key])=>key.replace(/^Key/,'').replace(/^Arrow/,'Arrow ')).join(' / '),zone];
});
const audit = JSON.parse(read('snapshots/refresh-audit.json'));
const catalog = JSON.parse(read('extra-tracks/catalog.json'));
const music = read('audio/lab-music/MUSIC-CREDITS.md').split('\n').filter(line=>line.startsWith('| ')).slice(2).join('\n');
const pages = {
  index: ['Overview', `PolyTrack Lab is a browser racing and physics playground based on Kodub’s PolyTrack 0.6.3. Tune a car, share Lab course codes, practice with TAS, race saved ghosts and listen to local music. Runs, setups and likes are stored on your device.

- [Physics and presets](physics.md)
- [Controls, shortcuts and wheel](controls.md)
- [Quick start](help.md)
- [Tracks, records and replay features](features.md)
- [Music player](music.md)
- [Versioned changelog](changelog.md)
- [Play PolyTrack Lab](../index.html)`],
  help: ['Quick start', `## Your first drive

- Open Physics Lab. Choose Arcade for stronger brakes and grip, Gentle for a calmer ride, or Low gravity for bigger jumps. Choose Apply physics, then Play. Reset all clears locks and puts the original values in the draft. Apply to use them.
- In a normal race open the physics label at the top right for Lab Tools. Choose Physics Lab to edit, then Apply & restart run to try the new setup. Undo reverses a draft change. Save a copy keeps the previous setup. [All values and limits](physics.md)
- Open Music player with Alt+M and try Speed Test. Alt+P pauses or plays. Alt+N skips. Turn on Volume follows speed or try Overdrive in Tempo lab. Master volume is the ceiling. [Music and shortcuts](music.md)
- To practice alone, leave ghosts unselected. For a challenge, choose a recording in Kodub top 100 and press Play. Watch lets you study a line. Select a local time to rematch or see what you changed. [Records and tracks](features.md)
- Runs stay on this device. Keep the same browser profile and site address to find your saves. [Controls](controls.md)`],
  physics: ['Physics and presets', `Open Physics Lab from home or Lab Tools during a normal race. Draft changes take effect after Apply physics or Apply & restart run. Advanced tuning offers Normal, Extended, Advanced and Sandbox. The table reports slider minimum, maximum for each range, and step size. Vehicle studio uses the same fields marked by body, wheel, car and suspension labels.

${table(['In-game label','Original default','Minimum','Normal max','Extended max','Advanced max','Sandbox max','Step','Unit','Effect'],rows)}

Linked intensity (50 to 150%, 10% steps) scales Acceleration, Braking and Tire grip from the loaded setup. Locked and manually edited values stay fixed. The preview shows the actual draft and flags field ceilings. Use draft as 100% establishes a new baseline. Undo restores a single edit. Discard draft returns to active physics. Save a copy creates a separate name without applying the draft. Reset all restores Original and clears locks. Apply to drive the changes.

Zero Speed limit means no added cap. Original uses finite physics parameters. The ranges change slider ceilings. Choosing a lower range requires bringing larger draft values within that range first. Wheel width is visual only. Body size, wheel contact radius, spacing, wheelbase and suspension geometry affect the physical car. Mass and damping remain native.

## Driving styles

${table(['Preset','Save ID','Changes from Original'],presets.map(p=>[p.name,p.presetId ?? 'none',p.random?'Randomizes a subset of unlocked fields on each use.':fields.filter(f=>p.values[f.key]!==f.default).map(f=>f.label+' = '+value(f,p.values[f.key])+(f.unit?' '+f.unit:'')).join(', ')||'All Original defaults']))}

Enable all extras turns on boost, slide, jump and an extra air jump in the draft. Reset all restores Original and clears locks. Individual reset and lock controls are available. My saved setups supports 30 named setups. Recent experiments retains 20 applied setups. Use as draft keeps active physics until you apply. Apply & restart run returns you to the same normal track.
`],
  controls: ['Controls and shortcuts', `## Driving and menus

- Arrow Up or W accelerates. Arrow Down or S brakes or reverses. Arrow Left/Right or A/D steer with the native keyboard defaults.
- R or Enter resets to checkpoint. T or Backspace restarts. Escape backs out or closes Lab dialogs.
- Enter or Space starts from a track preview when focus is outside input controls. Enter or Space on a focused ghost row toggles it instead.
- Open Settings to inspect or change native bindings for your device. Lab settings appears first and contains Music player and Lab controls.
- Boost = ${bindings.boost.slice(3)}, Slide = ${bindings.handbrake.slice(3)}, Jump = ${bindings.jump.slice(3)} by default. Rebind these in Lab controls. Each ability requires its own physics setting enabled. Holding boost applies extra acceleration. Air Jump needs a fresh jump press and can recharge on stable landing.

## Kodub Top 100 track preview

- Release 1–9 to toggle the matching rank. 0 toggles rank 10. Number pad digits work too.
- Hold two digits together, such as 5 and 8, to add every available ghost from rank 5 through rank 8 inclusive.
- = runs Add 10. It adds up to ten more playable ghosts within this preview's limit. Fill to 12 or Fill to 20 selects available recordings up to that limit. Clear empties the selection.
- Use the native Play button to race selected ghosts or Watch to view them. Right-click an individual row for replay actions.

## TAS practice

Lab Tools > TAS practice works on a normal run. Enable and restart. Simulation speed choices are 0.25×, 0.5×, 1× (default), 2×, 4×. Pause and step +1, +10 or +100 native ticks. Each tick stays 1 ms. Held throttle, brake, left and right can be set in the panel and released together. TAS times save separately. Rewind and native TAS replay export are unavailable.

## Racing wheel

Racing wheel is available on home, Lab settings and Lab Tools. With a Logitech PRO in PC mode, calibrate steering and pedals, then release both pedals to arm. Original uses stock physics and digital pedals. Modified uses proportional throttle and brake with Lab tuning. Steering modes are On/off, Assisted and Proportional. Steering strength is 25–100%, and travel controls analog response. The setup and bindings save locally per device.

Default Logitech PRO mapping: A selects or plays, B goes back, X resets to checkpoint, Y restarts, Menu pauses, D-pad navigates, RT boosts, LT slides, and the right shift paddle jumps. In menus, X and Y move to previous and next choices. Automatic buttons can be rebound. Read-only Logitech USB detection can help if the browser gamepad source is unavailable. Clutch, gears and force feedback are outside this integration.

## Native Settings

These settings govern the native game. The Music player’s Master volume is separate from the native Music volume slider.

${table(['Setting','Default','Choices or range'],nativeSettings)}

## Native keyboard bindings

${table(['Action','Default keys','Context'],nativeKeys)}

See [Music player](music.md) for audio hotkeys.
`],
  features: ['Tracks, records and features', `## Tracks and course tools

- Play > Community tracks > Events contains the Kodub weekly track and Rolling Hills Racer. Availability of the weekly course follows the live or saved feed. The saved selection is dated. The two banners stack on narrow screens. Select either card to open its native preview. Events are playable with your own settings.
- Play > Custom tracks > Extra Tracks is the community library. The current catalog contains ${catalog.length} entries. Use search, filters, sorting, Surprise me, local likes or ratings, and import before playing. Public source metadata is synced from Ranked. No competitive account or event scoring is required.
- Lab Runway: Desert Skyway is a 3,020 m circuit around 60 m above the desert. Try boosts & rings opens a separate demo and restores your prior setup afterward.
- Lab track tools can create PolyTrackLab1 course packages from native tracks with physics, checkpoint sections, boost pads, gravity fields and bonus ring gates. Use editor view center places the field or object at the native editor target. Lab Import recognizes these packages. Native exports retain geometry and omit Lab rules. Dynamic course runs have separate records and cannot produce native replays.
- Submit a track prepares a local package for your own message or upload.

## Records and ghosts

- Local Lab times are stored on this device. PB per setup shows one best time for each ruleset. Latest runs and Fastest runs show up to 200 recent finishes with a 1 MiB budget for compatible replays. Filter by Current setup, Original Physics, Custom Physics, TAS Practice or Course rules. A +0.250 s vs PB label means a quarter second slower than your best with that exact setup and course. Click a time for details. Play again uses the matching active setup. Use setup & play restores another setup explicitly. Watch and Race keep your active settings. Each ghost follows its own recorded physics.
- Rolling Hills Racer shows (StaticQuasar931) Ranked Top 100 as a separate dated, verified reference. Its Ranked best is 18.611 s, ahead of the saved Kodub best of 18.616 s. Ranked replay files are unavailable for this board. Other tracks use Kodub Top 100, a dated public reference. The last inventory checked ${audit.inventoryCount} IDs. It includes ${audit.counts.refreshed} saved populated captures, ${audit.counts.empty} empty, ${audit.counts.unsupported} unsupported and ${audit.counts.blocked} blocked. The capture dates beside each board determine its age. An inventory check does not refresh saved times. Compare stock times against a saved snapshot. A listed position applies only within that snapshot. Unsupported or missing recordings are marked unavailable.
- The normal limit is 10. Selecting ghost 11 asks for Ghost Party consent per track in this tab. The limit stays fixed for that preview. Lab samples 30 foreground frame intervals after home opens. It allows 20 if the 90th percentile is at most 34 ms, otherwise 12. With no sample the limit is 12. This estimate cannot guarantee a smooth race. Loaded counts require native playback frames. Unavailable recordings cannot be selected.
- Native replays cannot capture proportional wheel input or Lab extra mechanic inputs. TAS and track-rule runs have separate record contexts. Times and setup metadata can still be saved.
- Browser data is isolated per origin. Switching between localhost and Pages does not carry your saves. No Lab result upload, Firebase, Ranked account or online multiplayer is required.

## Other routes

Garage and Editor retain the original tools. Terms & Privacy describes the site’s privacy settings. Lab Tools is the in-race menu and shows Original Physics, your custom setup or TAS Practice on the opener.
`],
  music: ['Music player', `Open Music player from home, Settings > Lab settings, Lab Tools, the optional mini player or Alt+M. Inside Physics Lab, choose Open music player near the section links to keep your draft open. Tap Play, a song’s Play button, or Play playlist to start. Original music switches back to the native soundtrack. Audio starts with a user action.

${table(['Control','Default and behavior'],[
['Playlist','Race Mix by default. All songs, Race Mix, Vocal hits, Night Drive, Neon Circuit, Scenic Drives, Cruise, Grind, High Speed, Speed Test, Drum & Bass, After Hours, Guitar Drive, and Liked songs are available. Search matches titles and artists in the selected playlist and offers Search all songs when matches exist elsewhere.'],
['Featured playlists','Speed Test, Cruise, Grind and High Speed start with one click and use the selected playlist after the existing queue.'],
['Tempo follows speed','Off by default, in Tempo lab. Lab songs play at 1.00× at 0 km/h and ease to Maximum playback rate by the selected Speed for maximum tempo in a run or replay. Between tracks they return to 1.00×.'],
['Maximum playback rate','1.25× by default, adjustable from 1.00× to 3.00× in 0.05× steps.'],
['Tempo response','Linear by default. Early boost raises the tempo earlier. Late boost raises it later.'],
['Speed for maximum tempo','240 km/h by default. Choose 120, 240, 360, or 480 km/h.'],
['Tempo presets','Cruise starts at a 1.25× cap, Turbo at 2.00×, and Overdrive at 3.00×.'],
['Keep original pitch','On by default. Turn off in Tempo lab to let pitch rise with tempo.'],
['Master volume','Visible in Volume. Defaults to 50%, 0–100%. Caps Lab music at all times.'],
['Volume follows speed','Off by default. When on, gain rises smoothly from Speed minimum at 0 km/h to Speed maximum at 240 km/h in a track or replay. Between tracks, Master volume and the chosen transition mode apply.'],
['Speed minimum / Speed maximum','Defaults are 45% and 100% of Master volume. Each has a 0–100% range, subject to minimum staying at or below maximum. Equal values keep level constant in a race.'],
['Live volume / Speed effect depth','Live volume is the current smoothed level as a percentage of full output after stopped or transition behavior. Speed effect depth is the difference between the two limits in percentage points.'],
['Volume response','Linear by default. Louder sooner uses the square root of speed fraction. Louder later squares it. This changes volume only.'],
['Reset volume defaults','Restores Master volume, the toggle, the response curve and both speed limits.'],
['Show in-race mini player','Off by default. In-race top-right controls open the player, play/pause and skip.'],
['When stopped','Keep playing by default. Play quietly reduces volume to 35% of its calculated level after a brief stop. Pause and resume fades out and pauses.'],
['Between tracks','Keep playing by default. After a brief transition, choose normal volume, quiet playback or pause until returning to a race.'],
['Song position','Seek in seconds after the current recording loads.'],
['Up next','Add to queue, Move up, Move down, Remove, or Clear queue. The queue plays before playlist continuation and holds up to 50 items.'],
['Like','Toggles whether a track appears in Liked songs.'],
['Play, Pause, Skip','Alt+P plays or pauses. Alt+N skips. Alt+Up and Alt+Down change master volume by five percentage points. Shortcuts do not intercept typing or another open dialog.']
])}

The same song plays through a usual crash or restart, subject to your stopped and between-track policies. Press Play to resume after reload. The last song, position, settings, likes and queue stay on this device. Speed Test, Cruise, Grind and High Speed start a mix in one click. Between tracks also applies on pause and while using the music panel. Lab hosts 45 tracks, including 13 vocal tracks, under CC BY 4.0. Open in Spotify opens a separate tab, using your previously saved Spotify link if available. The public game does not control Spotify. Lab's volume, tempo and pitch settings apply to Lab songs. The separate loopback developer experiment has only mock evidence for speed-based gain.

| File | Track and artist | Source |
| --- | --- | --- |
${music}

[CC BY 4.0 license](https://creativecommons.org/licenses/by/4.0/)
`],
  changelog: ['Versioned changelog', `## 1.20.0

- Added a measured 12 or 20 ghost limit after opt-in, a buffering fix and capture matching. Ten remains the normal limit.
- Local times can filter by ruleset and show exact setup PB differences. Play again starts a matching run.
- Extra Tracks loads the visible results first and keeps keyboard focus when marking a favorite.

- Added Linked intensity, single-edit Undo, Save a copy and the Advanced range between Extended and Sandbox.
- Added independent volume curves, one-click mixes and playback position recovery. Public Spotify opens in a separate tab.

## 1.19.0

- Expanded Tempo Lab with a 3.00× ceiling, response curves, and three presets.
- Added an opt-in Spotify Premium developer test with a local browser device.

## 1.18.0

- Added Tempo lab, one-click featured playlists, a Spotify sample playlist, and 12 licensed tracks.

## 1.17.0

- Simplified Spotify setup and made the direct Spotify player the default.
- Separated Spotify playback from Lab soundtrack settings.

## 1.16.0

- Integrated Spotify’s official iFrame controls into Now Playing and the in-race music bar.
- Increased space for event art and removed the raw Ranked source download link.

## 1.15.0

- Simplified Community Event cards and improved the Rolling Hills Racer reference table.
- Updated the music player and in-race controls, added cross-playlist search and an opt-in Spotify player with a saved playlist, album or song link.

## 1.14.0

- Community Events shows horizontal cards with distinct Open Track actions and stacks them at narrow widths.
- Music player puts Now playing and Volume up front and keeps the Library and Up next separate.
- Added independent speed volume limits, a live volume meter and a text and fill depth indicator.

## 1.13.0

- Added the verified Ranked Top 100 for Rolling Hills Racer.
- Wider music player with Library, Up next, search and accessible icon controls.
- Added Open music player inside Physics Lab.
- Expanded the licensed soundtrack and added Neon Circuit and Scenic Drives.
- Community Events uses equal-width cards for Kodub and Rolling Hills Racer.

## 1.12.0

- Community tracks now includes the Events row for the Kodub weekly and Rolling Hills Racer.
- Native Play and Watch launch ghost selections. Added rank and range hotkeys.
- Music beta with eight songs, seek, playlists, queue reordering, adjustable speed response and mini player.
- Combined run status with Lab Tools. Moved Lab settings to the top of Settings.
- Added this reference and generated physics and preset tables.

## 1.11.0

- Ghost Party milestone warnings replaced the old cap of 12.
- Added the casual featured screen, the public Ranked track sync and coverage of 357 dated board IDs at that release.

## 1.10.0

- Initial tested Ghost Party limit of 12. Superseded in 1.11.0.
- Added exact Rolling Hills Racer, same-browser coexistence checks and dated board refreshes.

## Planned or out of scope

Track-specific scaling from first-place runs, local audio imports and Spotify tempo control are unavailable.
`]
};

const escape = value => value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function inline(value) {
  return escape(value).replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_,label,href)=>'<a href="'+href.replace(/\.md$/,'.html')+'">'+label+'</a>');
}
function html(markdown) {
  const lines = markdown.split('\n');
  const out = [];
  for (let i=0;i<lines.length;i++) {
    const line = lines[i];
    if (line.startsWith('| ') && lines[i+1]?.startsWith('| ---')) {
      const cell = (row,tag) => '<tr>'+row.trim().slice(1,-1).split(/(?<!\\)\|/).map(text=>'<'+tag+'>'+inline(text.trim().replaceAll('\\|','|'))+'</'+tag+'>').join('')+'</tr>';
      out.push('<div class="table"><table><thead>'+cell(line,'th')+'</thead><tbody>');
      i+=2;
      for (;lines[i]?.startsWith('| ');i++) out.push(cell(lines[i],'td'));
      i--;
      out.push('</tbody></table></div>');
    } else if (/^#{1,2} /.test(line)) {
      const level=line.startsWith('##')?2:1;
      out.push('<h'+level+'>'+inline(line.slice(level+1))+'</h'+level+'>');
    } else if (line.startsWith('- ')) {
      out.push('<ul>');
      for (;lines[i]?.startsWith('- ');i++) out.push('<li>'+inline(lines[i].slice(2))+'</li>');
      i--;
      out.push('</ul>');
    } else if (line.trim()) out.push('<p>'+inline(line)+'</p>');
  }
  return out.join('\n');
}
const check = process.argv.includes('--check');
function output(file, text) {
  if (check) {
    if (read(file).replace(/\r\n/g,'\n') !== text) throw Error(file+' has changed. Run npm run docs:build.');
  } else {
    const absolute = path.join(root,file);
    fs.mkdirSync(path.dirname(absolute),{recursive:true});
    fs.writeFileSync(absolute,text);
  }
}
for (const [slug,[title,body]] of Object.entries(pages)) {
  const markdown = '# '+title+'\n\nBuild '+version+'\n\n'+body.trim()+'\n';
  output('reference/'+slug+'.md',markdown);
  output('reference/'+slug+'.html','<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>'+escape(title)+' | PolyTrack Lab</title><style>body{font:17px/1.6 system-ui;background:#141f3f;color:#f3f6ff;max-width:75rem;margin:auto;padding:1.5rem}a{color:#a9defe}.table{overflow:auto}table{border-collapse:collapse}td,th{padding:.45rem;border:1px solid #64769b;text-align:left}th{background:#223465}</style><nav><a href="index.html">Lab reference</a> · <a href="'+slug+'.md">Markdown</a></nav><main>'+html(markdown)+'</main></html>\n');
}
output('llms.txt','# PolyTrack Lab\n\n> Static reference for build '+version+'. Local physics, racing, ghosts, courses and music. No game startup is required.\n\n## Reference\n\n'+Object.entries(pages).map(([slug,[title]])=>'- ['+title+']('+base+'reference/'+slug+'.md)').join('\n')+'\n\n- [Readable HTML]('+base+'reference/index.html)\n');
console.log('Validated public reference for Lab '+version+' with '+fields.length+' physics settings.');
