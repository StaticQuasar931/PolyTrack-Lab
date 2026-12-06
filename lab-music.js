(() => {
  'use strict';
  const lab = window.PolyTrackLab;
  const songs = [
    ['live-action', 'Live Action', '1000 Handz', '1000-handz/cc-by-free-to-use-gran-turismo-ep/live-action'],
    ['nismo', 'Nismo', '1000 Handz', '1000-handz/cc-by-free-to-use-gran-turismo-ep/nismo'],
    ['shine', 'Shine', 'Amarent', 'amarent/free-soft-pop/shine-2'],
    ['dance-away', 'Dance Away', 'Amarent', 'amarent/free-soft-pop/dance-away-1'],
    ['silent-grey', 'Silent Grey', 'Amarent', 'amarent/free-soft-pop/silent-grey'],
    ['torque', 'Torque', '1000 Handz', '1000-handz/cc-by-free-to-use-gran-turismo-ep/torque'],
    ['together', 'Together We Stand', '1000 Handz', '1000-handz/cc-by-free-to-use-gran-turismo-ep/together-we-stand-1'],
    ['time', "Don't You Think It's Time?", 'Andy G. Cohen', 'Andy_G_Cohen/Through_The_Lens/Andy_G_Cohen_-_Dont_You_Think_Its_Time']
  ].map(([id, title, artist, source]) => ({ id, title, artist, source: 'https://freemusicarchive.org/music/' + source + '/' }));
  const bundledTracks = window.PolyTrackLabMusicPack?.songs || [];
  songs.push(...bundledTracks);
  const library = new Map(songs.map(song => [song.id, song]));
  const playlists = {
    'All songs': songs.map(song => song.id),
    'Race Mix': ['live-action', 'nismo', 'torque', 'together'],
    'Vocal hits': ['shine', 'dance-away', 'silent-grey', 'time'],
    'Night Drive': ['dance-away', 'shine', 'time'],
    ...window.PolyTrackLabMusicPack?.playlists,
    'Speed Test': ['live-action', 'midnight-circuit', 'nismo', 'never-let-go', 'torque'],
    'Liked songs': []
  };
  const modes = { keep: 'Keep playing', quiet: 'Play quietly', pause: 'Pause and resume' };
  const key = 'polytrack-lab:music-beta:v1';
  let saved;
  try { saved = JSON.parse(localStorage.getItem(key)); } catch {}
  const volumeDefaults = { volume: 0.5, reactive: false, speedMin: 0.45, speedMax: 1 };
  const tempoLimit = value => Number.isFinite(value) ? Math.min(3, Math.max(1, value)) : 1.25;
  const max = value => Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0.5;
  const mode = (value, fallback) => Object.hasOwn(modes, value) ? value : fallback;
  const ids = value => Array.isArray(value) ? value.filter(id => library.has(id)).slice(0, 50) : [];
  const speedMax = Number.isFinite(saved?.speedMax) ? max(saved.speedMax) : volumeDefaults.speedMax;
  const speedMin = Number.isFinite(saved?.speedMin) ? max(saved.speedMin)
    : Number.isFinite(saved?.intensity) ? 1 - max(saved.intensity) : volumeDefaults.speedMin;
  function spotifyDestination(value) {
    try {
      const url = new URL(value);
      if (url.origin === 'https://open.spotify.com' && !url.username && !url.password &&
          /^\/(?:playlist|album|track)\/[a-zA-Z0-9]{22}\/?$/.test(url.pathname)) return url.origin + url.pathname;
    } catch {}
    return '';
  }
  const settings = {
    spotify: spotifyDestination(saved?.spotify),
    volume: max(saved?.volume),
    reactive: saved?.reactive === true,
    tempo: saved?.tempo === true,
    tempoMax: tempoLimit(saved?.tempoMax),
    tempoCeiling: [120,240,360,480].includes(saved?.tempoCeiling) ? saved.tempoCeiling : 240,
    tempoCurve: ['linear','fast','late'].includes(saved?.tempoCurve) ? saved.tempoCurve : 'linear',
    preservePitch: saved?.preservePitch !== false,
    speedMin: Math.min(speedMin, speedMax),
    speedMax,
    mini: saved?.mini === true,
    idle: mode(saved?.idle, 'keep'),
    between: mode(saved?.between, 'keep'),
    playlist: Object.hasOwn(playlists, saved?.playlist) ? saved.playlist : 'Race Mix',
    liked: [...new Set(ids(saved?.liked))],
    queue: ids(saved?.queue)
  };
  function save() {
    try { localStorage.setItem(key, JSON.stringify(settings)); } catch {}
  }

  // One audio element survives native UI replacement, crashes and race resets.
  const audio = new Audio();
  audio.preload = 'none';
  audio.preservesPitch = settings.preservePitch;
  let spotifyOpen = false, spotifyStatus = '', spotifyPlaying = false;
  let spotifyController;
  let context, gain, current, requested = false, ownsMusic = false, pending = false;
  let speed = 0, speedAt = 0, stationarySince = performance.now(), betweenSince = null, policy = 'keep';
  let level = 0, lastTick = performance.now(), error = '', generation = 0;
  function setLevel(value) {
    level = value;
    if (gain) gain.gain.value = value;
    else audio.volume = value;
  }
  setLevel(0);
  lab.ownsMusic = () => ownsMusic || spotifyOpen || lab.spotifyPremium?.active() === true;
  lab.setMusicSpeed = kmh => {
    speed = Number.isFinite(kmh) ? Math.abs(kmh) : 0;
    speedAt = performance.now();
  };

  const ref = {};
  const list = () => settings.playlist === 'Liked songs' ? settings.liked
    : settings.playlist === 'All songs' ? [...library.keys()] : playlists[settings.playlist];
  const paths = {
    play: 'M8 5v14l11-7z', pause: 'M8 5h2v14H8z M14 5h2v14h-2z',
    skip: 'M5 5v14l11-7z M18 5v14', like: 'M12 20S3 15 3 8a4.5 4.5 0 0 1 9-1 4.5 4.5 0 0 1 9 1c0 7-9 12-9 12z',
    queue: 'M4 5h15 M4 10h15 M4 15h8 M17 13v8 M13 17h8',
    up: 'M6 14l6-6 6 6', down: 'M6 10l6 6 6-6', close: 'M6 6l12 12 M18 6L6 18',
    music: 'M9 18V5l11-2v13 M9 7l11-2 M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0 M20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0'
  };
  paths.liked = paths.like;
  function drawIcon(control, icon, label) {
    if (control.dataset.musicIcon === icon && control.getAttribute('aria-label') === label) return;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns,'svg');
    const shape = document.createElementNS(ns,'path');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    shape.setAttribute('d',paths[icon]);
    shape.setAttribute('fill',['play','pause','liked'].includes(icon)?'currentColor':'none');
    shape.setAttribute('stroke','currentColor');
    shape.setAttribute('stroke-width','1.8');
    shape.setAttribute('stroke-linecap','round');
    shape.setAttribute('stroke-linejoin','round');
    svg.append(shape);
    control.classList.add('lab-music-icon');
    control.dataset.musicIcon = icon;
    control.setAttribute('aria-label',label);
    control.title = label;
    const caption = control.dataset.musicCaption;
    control.replaceChildren(svg);
    if (caption !== undefined) control.append(element('span', caption || label));
  }
  function iconButton(icon,label,action,caption) {
    const control = button(label,action);
    if (caption !== undefined) control.dataset.musicCaption = caption;
    drawIcon(control,icon,label);
    return control;
  }
  async function play() {
    if (pending || !requested) return;
    const attempt = generation;
    pending = true;
    try {
      if (!context && window.AudioContext) {
        context = new AudioContext();
        const source = context.createMediaElementSource(audio);
        gain = context.createGain();
        gain.gain.value = level;
        source.connect(gain).connect(context.destination);
        audio.volume = 1;
      }
      const resume = context?.state === 'suspended' ? context.resume() : null;
      await Promise.all([audio.play(), resume]);
      if (attempt === generation) error = '';
    } catch (cause) {
      if (attempt === generation && requested) {
        error = cause.name === 'NotAllowedError' ? 'Press Play to allow music.' : 'This song could not play. Try Skip.';
        requested = false;
      }
    } finally {
      pending = false;
      if (attempt !== generation && requested && policy !== 'pause') void play();
      refreshTransport();
    }
  }
  function start(id) {
    if (!library.has(id)) return;
    ref.stopSpotify?.();
    lab.spotifyPremium?.disconnect();
    generation++;
    current = id;
    requested = ownsMusic = true;
    error = '';
    audio.src = library.get(id).url || 'audio/lab-music/' + id + '.mp3';
    setLevel(0);
    audio.playbackRate = 1;
    if (policy !== 'pause') void play();
    render();
  }
  function next() {
    if (lab.spotifyPremium?.active()) { void lab.spotifyPremium.command('nextTrack'); return; }
    if (spotifyOpen) return;
    const order = list();
    const id = settings.queue.shift() ?? order[(order.indexOf(current) + 1) % order.length];
    save();
    if (id) start(id);
    else {
      requested = false;
      audio.pause();
      error = 'Choose a playlist or add a song to the queue.';
      refreshTransport();
    }
  }
  audio.addEventListener('ended', () => { if (requested) next(); });
  audio.addEventListener('error', () => {
    if (!ownsMusic) return;
    requested = false;
    error = 'This song could not load. Try Skip.';
    refreshTransport();
  });

  function tick() {
    const now = performance.now();
    const dt = Math.min(0.25, (now - lastTick) / 1000);
    lastTick = now;
    if (!ownsMusic && !lab.spotifyPremium?.active()) return;
    const scene = document.body?.dataset.labScene;
    const inRace = scene === 'game' || scene === 'replay';
    const kmh = inRace && now - speedAt < 600 ? speed : 0;
    if (lab.spotifyPremium?.active()) {
      const fraction = Math.min(1, kmh / 240);
      const mix = inRace && settings.reactive ? settings.speedMin + (settings.speedMax - settings.speedMin) * fraction : 1;
      lab.spotifyPremium.setTargetVolume(settings.volume * mix, dt);
      return;
    }
    if (inRace) betweenSince = null;
    else betweenSince ??= now;
    if (!inRace || kmh >= 4) stationarySince = now;
    // Quick retries get a grace period. A longer stop follows the selected mode.
    const nextPolicy = inRace
      ? (now - stationarySince > 2200 ? settings.idle : 'keep')
      : (now - betweenSince > 1200 ? settings.between : 'keep');
    if (nextPolicy !== policy) {
      policy = nextPolicy;
      refreshTransport();
    }
    const speedMix = settings.reactive && inRace
      ? settings.speedMin + (settings.speedMax - settings.speedMin) * Math.min(1, kmh / 240)
      : 1;
    const target = settings.volume * speedMix * (policy === 'quiet' ? 0.35 : policy === 'pause' ? 0 : 1);
    setLevel(Math.min(settings.volume, level + (target - level) * (1 - Math.exp(-dt / 0.5))));
    const progress = Math.min(1, kmh / settings.tempoCeiling);
    const curve = settings.tempoCurve === 'fast' ? Math.sqrt(progress) : settings.tempoCurve === 'late' ? progress ** 2 : progress;
    const targetRate = settings.tempo && inRace ? 1 + (settings.tempoMax - 1) * curve : 1;
    const difference = targetRate - audio.playbackRate;
    if (Math.abs(difference) > 0.001) audio.playbackRate += difference * (1 - Math.exp(-dt / 0.6));
    else if (difference) audio.playbackRate = targetRate;
    updateVolumeReadout(inRace, kmh);
    updateTempoReadout();
    if (policy === 'pause' && level < 0.004 && !audio.paused && !pending) audio.pause();
    else if (policy !== 'pause' && requested && audio.paused && !audio.ended) void play();
  }
  setInterval(tick, 60);

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function button(label, action) {
    const node = element('button', label, 'button');
    node.type = 'button';
    node.addEventListener('click', action);
    return node;
  }
  function select(label, options, selected, change) {
    const field = element('label', label);
    const control = element('select');
    for (const [value, text] of Object.entries(options)) {
      const option = element('option', text);
      option.value = value;
      control.append(option);
    }
    control.value = selected;
    control.addEventListener('change', () => { change(control.value); save(); });
    field.append(control);
    return field;
  }
  const percent = value => Math.round(value * 100) + '%';
  function updateVolumeReadout(inRace, kmh) {
    if (!ref.dialog?.open) return;
    const effective = ownsMusic && requested && !audio.paused ? level : 0;
    const measured = percent(effective);
    const reading = !ownsMusic || !requested || audio.paused ? measured + ' · ' + (ownsMusic ? 'Paused' : 'Lab music idle')
      : measured + ' · ' + (inRace ? Math.round(kmh) + ' km/h' : 'Between tracks');
    if (ref.liveText.textContent !== reading) {
      ref.liveText.textContent = reading;
      ref.liveMeter.value = Math.round(effective * 100);
    }
  }
  function refreshVolumeControls() {
    if (!ref.volume) return;
    ref.volume.value = String(Math.round(settings.volume * 100));
    ref.speedMin.max = String(Math.round(settings.speedMax * 100));
    ref.speedMax.min = String(Math.round(settings.speedMin * 100));
    ref.speedMin.value = String(Math.round(settings.speedMin * 100));
    ref.speedMax.value = String(Math.round(settings.speedMax * 100));
    for (const key of ['volume', 'speedMin', 'speedMax']) {
      const value = percent(settings[key]);
      ref[key + 'Text'].textContent = value;
      ref[key].setAttribute('aria-valuetext', value);
    }
    ref.reactive.setAttribute('aria-checked', String(settings.reactive));
    ref.reactiveState.textContent = settings.reactive ? 'On' : 'Off';
    const depth = Math.round((settings.speedMax - settings.speedMin) * 100);
    ref.depth.value = depth;
    ref.depthText.textContent = depth + ' percentage points';
  }
  function refreshTransport() {
    if (ref.mini) {
      ref.mini.hidden = !settings.mini && !spotifyOpen && !lab.spotifyPremium?.active();
      const name = lab.spotifyPremium?.active() ? lab.spotifyPremium.title() : spotifyOpen ? 'Spotify' : (ownsMusic && library.get(current)?.title) || 'Music player';
      if (ref.miniTitle.textContent !== name) ref.miniTitle.textContent = name;
      ref.miniTitle.setAttribute('aria-label', 'Open music player');
      const playing = lab.spotifyPremium?.active() ? lab.spotifyPremium.playing() : spotifyOpen ? spotifyPlaying : requested;
      const action = playing ? 'Pause' : 'Play';
      drawIcon(ref.miniPlay, playing?'pause':'play',spotifyOpen ? action + ' Spotify' : action);
      ref.miniPlay.disabled = spotifyOpen && ref.spotifyPlay?.disabled;
      ref.miniPlay.hidden = spotifyOpen && !spotifyController?.togglePlay;
      ref.miniSkip.hidden = spotifyOpen;
      ref.mini.classList.toggle('lab-music-mini-spotify', spotifyOpen && !spotifyController?.togglePlay);
    }
    if (!ref.dialog) return;
    refreshVolumeControls();
    updateTempoReadout();
    const inRace = ['game','replay'].includes(document.body.dataset.labScene);
    updateVolumeReadout(inRace, inRace && performance.now() - speedAt < 600 ? speed : 0);
    const song = library.get(current);
    const premium = lab.spotifyPremium?.active();
    const nowPlaying = premium ? lab.spotifyPremium.title() : spotifyOpen ? 'Spotify' : song && ownsMusic ? song.title + ' · ' + song.artist : 'Choose a song or press Play.';
    const action = requested ? 'Pause' : 'Play';
    const status = premium ? lab.spotifyPremium.status() : spotifyOpen ? spotifyStatus : error || (requested && policy === 'pause' ? 'Auto-paused' : requested ? 'Playing' : ownsMusic ? 'Paused' : 'Original soundtrack');
    if (ref.now.textContent !== nowPlaying) ref.now.textContent = nowPlaying;
    drawIcon(ref.play,requested?'pause':'play',action);
    ref.syncSpotifyLayout?.();
    ref.labTransport.hidden = spotifyOpen || premium;
    ref.position.hidden = spotifyOpen || premium;
    ref.dialog.classList.toggle('lab-spotify-premium-active',Boolean(premium));
    ref.original.setAttribute('aria-pressed', String(!lab.ownsMusic()));
    if (ref.status.textContent !== status) ref.status.textContent = status;
  }
  function render() {
    refreshTransport();
    if (!ref.dialog?.open) return;
    const focused = document.activeElement?.dataset.musicAction;
    ref.list.replaceChildren();
    const filter = ref.search.value.trim().toLowerCase();
    const matchesSearch = id => {
      const song = library.get(id);
      return (song.title+' '+song.artist).toLowerCase().includes(filter);
    };
    const matches = list().filter(matchesSearch);
    ref.count.textContent = matches.length+' '+(matches.length===1?'song':'songs');
    for (const id of matches) {
      const song = library.get(id);
      const row = element('li', '', 'lab-music-row');
      const label = element('span', '', 'lab-music-track-name');
      label.append(element('strong',song.title),element('small',song.artist));
      if (id === current && ownsMusic) {
        row.setAttribute('aria-current', 'true');
        label.append(element('small','Current song','lab-music-selected'));
      }
      const play = iconButton('play','Play '+song.title, () => start(id));
      play.setAttribute('aria-label', 'Play ' + song.title);
      const liked = settings.liked.includes(id);
      const like = button(liked ? 'Liked' : 'Like', () => {
        settings.liked = liked ? settings.liked.filter(value => value !== id) : [...settings.liked, id];
        save();
        render();
      });
      like.dataset.musicCaption = liked ? 'Liked' : 'Like';
      drawIcon(like,liked?'liked':'like',(liked?'Unlike ':'Like ')+song.title);
      like.setAttribute('aria-pressed', String(liked));
      like.setAttribute('aria-label', (liked ? 'Unlike ' : 'Like ') + song.title);
      const queue = button('Add to queue', () => {
        if (settings.queue.length < 50) settings.queue.push(id);
        save();
        render();
      });
      queue.dataset.musicCaption = 'Queue';
      drawIcon(queue,'queue','Add '+song.title+' to queue');
      queue.disabled = settings.queue.length >= 50;
      for (const [name, control] of Object.entries({ play, like, queue })) control.dataset.musicAction = name + '-' + id;
      row.append(label, play, like, queue);
      ref.list.append(row);
    }
    if (!matches.length) {
      const elsewhere = filter && settings.playlist !== 'All songs' && playlists['All songs'].some(matchesSearch);
      const empty = element('li', elsewhere ? 'No matches in ' + settings.playlist + '.'
        : filter ? 'No matches in the Lab library.' : 'Like songs to see them here.', 'lab-music-empty');
      if (elsewhere) {
        const browse = button('Search all songs', () => {
          ref.playlist.value = settings.playlist = 'All songs';
          save();
          render();
          ref.search.focus();
        });
        empty.append(' ', browse);
      }
      ref.list.append(empty);
    }
    ref.queue.replaceChildren();
    for (const [index, id] of settings.queue.entries()) {
      const row = element('li', '', 'lab-music-row');
      const remove = button('Remove', () => { settings.queue.splice(index, 1); save(); render(); });
      remove.dataset.musicAction = 'remove-' + index;
      remove.setAttribute('aria-label', 'Remove ' + library.get(id).title + ' from queue');
      const move = (shift, label) => {
        const target = index + shift;
        const control = button(label, () => {
          [settings.queue[index],settings.queue[target]] = [settings.queue[target],settings.queue[index]];
          save();
          render();
          ref.queue.children[target]?.querySelector(shift < 0 ? '.lab-queue-up' : '.lab-queue-down')?.focus();
        });
        control.classList.add(shift < 0 ? 'lab-queue-up' : 'lab-queue-down');
        control.disabled = target < 0 || target >= settings.queue.length;
        control.setAttribute('aria-label', label + ' ' + library.get(id).title + ' in queue');
        return control;
      };
      const up=move(-1,'Move up'), down=move(1,'Move down');
      drawIcon(up,'up',up.getAttribute('aria-label'));
      drawIcon(down,'down',down.getAttribute('aria-label'));
      drawIcon(remove,'close',remove.getAttribute('aria-label'));
      row.append(element('span', library.get(id).title), up, down, remove);
      ref.queue.append(row);
    }
    if (!ref.queue.children.length) ref.queue.append(element('li', 'Queue is empty.'));
    ref.clear.disabled = !settings.queue.length;
    if (focused) {
      const replacement = [...ref.dialog.querySelectorAll('[data-music-action]')].find(node => node.dataset.musicAction === focused);
      (replacement && !replacement.disabled ? replacement : ref.play).focus();
    }
  }
  function togglePlayback() {
    if (lab.spotifyPremium?.active()) { void lab.spotifyPremium.command('togglePlay'); return; }
    if (spotifyOpen) { spotifyController?.togglePlay?.(); return; }
    if (requested) {
      requested = false;
      audio.pause();
    } else if (!current || audio.error || audio.ended) next();
    else {
      requested = ownsMusic = true;
      if (policy !== 'pause') void play();
    }
    refreshTransport();
  }
  function adjustVolume(delta) {
    settings.volume = max(Math.round((settings.volume + delta) * 100) / 100);
    setLevel(Math.min(level, settings.volume));
    save();
    refreshTransport();
  }
  function mountMini() {
    if (ref.mini) return;
    const mini = element('aside', '', 'lab-music-mini');
    mini.setAttribute('aria-label', 'Music mini player');
    ref.mini = mini;
    ref.miniTitle = button('Music player', () => lab.openMusicPlayer());
    ref.miniTitle.classList.add('lab-music-mini-title');
    ref.miniPlay = button('Play', togglePlayback);
    ref.miniSkip = iconButton('skip','Skip',next);
    mini.append(ref.miniPlay, ref.miniTitle, ref.miniSkip);
    document.querySelector('.lab-track-tools')?.append(mini);
  }
  function updateTempoReadout() {
    if (!ref.dialog?.open || !ref.tempoRate) return;
    const rate = audio.playbackRate.toFixed(2) + '×';
    if (ref.tempoRate.textContent !== rate) ref.tempoRate.textContent = rate;
  }
  function buildTempoControls() {
    const panel = element('details','','lab-music-tempo');
    const settingsSwitch = (label,key) => {
      const state = element('strong', settings[key] ? 'On' : 'Off');
      const control = button('', () => {
        settings[key] = !settings[key];
        state.textContent = settings[key] ? 'On' : 'Off';
        control.setAttribute('aria-checked', String(settings[key]));
        audio.preservesPitch = settings.preservePitch;
        save();
      });
      control.classList.add('lab-music-reactive');
      control.setAttribute('role','switch');
      control.setAttribute('aria-label',label);
      control.setAttribute('aria-checked',String(settings[key]));
      control.append(element('span',label),state);
      return control;
    };
    const limit = element('input');
    limit.type = 'range';
    limit.min = '100';
    limit.max = '300';
    limit.step = '5';
    limit.value = String(Math.round(settings.tempoMax * 100));
    limit.setAttribute('aria-label','Maximum playback rate');
    const value = element('span','','lab-music-value');
    const showLimit = () => {
      value.textContent = settings.tempoMax.toFixed(2) + '×';
      limit.setAttribute('aria-valuetext',value.textContent);
    };
    showLimit();
    limit.addEventListener('input',() => { settings.tempoMax = tempoLimit(Number(limit.value) / 100); showLimit(); save(); });
    const field = element('label','','lab-music-volume-field');
    field.append(element('span','Maximum playback rate'),value,limit);
    const readout = element('div','','lab-music-tempo-readout');
    ref.tempoRate = element('span', audio.playbackRate.toFixed(2) + '×');
    readout.append(element('strong','Live playback rate'),ref.tempoRate);
    const curve = select('Tempo response', {linear:'Linear',fast:'Early boost',late:'Late boost'}, settings.tempoCurve, value=>settings.tempoCurve=value);
    const ceiling = select('Speed for maximum tempo', {120:'120 km/h',240:'240 km/h',360:'360 km/h',480:'480 km/h'}, settings.tempoCeiling, value=>settings.tempoCeiling=Number(value));
    const applyPreset = (rate,response,speed) => {
      if (!settings.tempo) tempoSwitch.click();
      Object.assign(settings,{tempoMax:rate,tempoCurve:response,tempoCeiling:speed});
      limit.value=String(rate*100);
      curve.querySelector('select').value=response;
      ceiling.querySelector('select').value=String(speed);
      showLimit();
      save();
    };
    const presets=element('div','','lab-music-featured');
    presets.append(button('Cruise',()=>applyPreset(1.25,'linear',240)),button('Turbo',()=>applyPreset(2,'fast',240)),
      button('Overdrive',()=>applyPreset(3,'late',360)));
    const tempoSwitch=settingsSwitch('Tempo follows speed','tempo');
    panel.append(element('summary','Tempo lab'), element('p','Lab songs only. Tempo rises from 1.00× to your limit while driving and eases back between tracks.'),
      presets,tempoSwitch,field,curve,ceiling,settingsSwitch('Keep original pitch','preservePitch'),readout);
    return panel;
  }
  function buildVolumeSection() {
    const volume = element('section', '', 'lab-music-volume');
    volume.setAttribute('aria-labelledby', 'lab-music-volume-title');
    const heading = element('h3', 'Volume');
    heading.id = 'lab-music-volume-title';
    function slider(key, label, description) {
      const field = element('label', '', 'lab-music-volume-field');
      const title = element('span', label);
      const input = element('input');
      input.type = 'range';
      input.min = '0';
      input.max = '100';
      const help = element('small', description);
      help.id = 'lab-music-help-' + key;
      input.setAttribute('aria-label', label);
      input.setAttribute('aria-describedby', help.id);
      const value = element('span', '', 'lab-music-value');
      value.setAttribute('aria-hidden', 'true');
      ref[key] = input;
      ref[key + 'Text'] = value;
      input.addEventListener('input', () => {
        settings[key] = Number(input.value) / 100;
        if (key === 'volume') setLevel(Math.min(level, settings.volume));
        save();
        refreshVolumeControls();
      });
      field.append(title, value, input, help);
      return field;
    }
    ref.reactive = button('', () => {
      settings.reactive = !settings.reactive;
      save();
      refreshVolumeControls();
    });
    ref.reactive.classList.add('lab-music-reactive');
    ref.reactive.setAttribute('role', 'switch');
    ref.reactive.setAttribute('aria-label', 'Volume follows speed');
    ref.reactiveState = element('strong');
    ref.reactive.append(element('span', 'Volume follows speed'), ref.reactiveState);
    const meters = element('div', '', 'lab-music-meters');
    function meter(key, label) {
      const field = element('div', '', 'lab-music-meter');
      const track = element('meter');
      track.setAttribute('aria-label', label);
      track.min = 0;
      track.max = 100;
      track.value = 0;
      ref[key] = track;
      const value = element('span');
      field.append(element('strong', label), value, track);
      return { field, value };
    }
    const live = meter('liveMeter', 'Live volume');
    const depth = meter('depth', 'Speed effect depth');
    ref.liveText = live.value;
    ref.depthText = depth.value;
    meters.append(live.field, depth.field);
    const limits = element('div', '', 'lab-music-limits');
    limits.append(
      slider('speedMin', 'Speed minimum', 'At 0 km/h, as a share of master.'),
      slider('speedMax', 'Speed maximum', 'At 240 km/h or above, as a share of master.')
    );
    volume.append(heading, button('Reset volume defaults', () => {
      Object.assign(settings, volumeDefaults);
      setLevel(Math.min(level, settings.volume));
      save();
      refreshTransport();
    }), slider('volume', 'Master volume', 'Caps the Lab soundtrack at all times.'), ref.reactive, limits, meters);
    return volume;
  }
  function mount() {
    const dialog = element('dialog', '', 'lab-music-dialog');
    dialog.setAttribute('aria-label', 'Music player');
    const header = element('header');
    header.append(element('h2', 'Music player'), iconButton('close','Close music player', () => dialog.close()));
    ref.dialog = dialog;
    ref.now = element('p');
    ref.now.setAttribute('aria-live', 'polite');
    ref.status = element('p', '', 'lab-music-status');
    ref.status.setAttribute('role', 'status');
    ref.play = button('Play', togglePlayback);
    ref.play.dataset.musicCaption = '';
    const skip = iconButton('skip','Skip',next,'Skip');
    const close = header.querySelector('button');
    close.title = 'Close music player (Esc)';
    const transport = element('div', '', 'lab-music-actions');
    ref.original = button('Original music', () => {
      lab.spotifyPremium?.disconnect();
      ref.stopSpotify?.();
      requested = ownsMusic = false;
      generation++;
      audio.pause();
      error = '';
      render();
    });
    transport.append(ref.play, skip, ref.original);
    const position = element('label', 'Song position ');
    const seek = element('input');
    seek.type = 'range';
    seek.min = '0';
    seek.max = '0';
    seek.disabled = true;
    seek.setAttribute('aria-label', 'Song position');
    const elapsed = element('output', '0:00');
    const format = seconds => Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2,'0');
    function updatePosition() {
      seek.disabled = !Number.isFinite(audio.duration);
      seek.max = seek.disabled ? '0' : String(Math.floor(audio.duration));
      if (document.activeElement !== seek) seek.value = String(Math.floor(audio.currentTime));
      elapsed.textContent = format(audio.currentTime) + (seek.disabled ? '' : ' / ' + format(audio.duration));
    }
    for (const event of ['timeupdate','durationchange','emptied']) audio.addEventListener(event, updatePosition);
    seek.addEventListener('input', () => { if (!seek.disabled) audio.currentTime = Number(seek.value); });
    position.replaceChildren(element('span', 'Song position'), seek, elapsed);
    const mini = element('label', 'Show in-race mini player ');
    const miniCheck = element('input');
    miniCheck.type = 'checkbox';
    miniCheck.checked = settings.mini;
    miniCheck.addEventListener('change', () => { settings.mini = miniCheck.checked; save(); refreshTransport(); });
    const miniState = element('strong', settings.mini ? 'On' : 'Off');
    miniCheck.setAttribute('aria-label', 'Show in-race mini player');
    miniCheck.addEventListener('change', () => { miniState.textContent = miniCheck.checked ? 'On' : 'Off'; });
    mini.prepend(miniCheck);
    mini.append(miniState);
    const behavior = element('fieldset');
    behavior.append(element('legend', 'Playback behavior'),
      select('When stopped', modes, settings.idle, value => { settings.idle = value; }),
      select('Between tracks', modes, settings.between, value => { settings.between = value; }));
    const display = element('fieldset');
    display.append(element('legend', 'In-race display'), mini);
    ref.list = element('ul', '', 'lab-music-list');
    const picker = select('Playlist', Object.fromEntries(Object.keys(playlists).map(name => [name, name])), settings.playlist, value => {
      settings.playlist = value;
      render();
    });
    ref.queue = element('ol', '', 'lab-music-list');
    ref.clear = button('Clear queue', () => { settings.queue = []; save(); render(); });
    const queue = element('section', '', 'lab-music-queue');
    queue.append(element('h3', 'Up next'), ref.queue, ref.clear);
    const credits = element('details');
    credits.append(element('summary', 'Music credits'));
    for (const song of songs) {
      const line = element('p');
      const source = element('a', song.title + ' · ' + song.artist);
      source.href = song.source;
      const license = element('a', 'CC BY 4.0');
      license.href = 'https://creativecommons.org/licenses/by/4.0/';
      for (const link of [source, license]) { link.target = '_blank'; link.rel = 'noopener noreferrer'; }
      line.append(source, ' · ', license);
      credits.append(line);
    }
    const libraryPanel = element('section', '', 'lab-music-library');
    libraryPanel.append(element('h3','Library'));
    ref.count = element('span','','lab-music-count');
    ref.search = element('input');
    ref.search.type='search';
    ref.search.placeholder='Search title or artist';
    ref.search.setAttribute('aria-label','Search songs');
    ref.search.addEventListener('input',render);
    ref.playlist = picker.querySelector('select');
    const selector = element('div','','lab-music-selector');
    selector.append(picker, button('Play playlist', () => {
      if (list().length) start(list()[0]);
      else { error = 'Like a song to start this playlist.'; refreshTransport(); }
    }));
    const toolbar = element('div','','lab-music-library-toolbar');
    const search = element('div','','lab-music-search');
    ref.count.setAttribute('role', 'status');
    search.append(ref.search,ref.count);
    toolbar.append(search,selector);
    const featured = element('div','','lab-music-featured');
    const featuredPlaylist = name => button(name, () => {
      ref.playlist.value = settings.playlist = name;
      ref.search.value = '';
      save();
      start(list()[0]);
    });
    featured.append(element('strong','Featured playlists'),featuredPlaylist('Speed Test'),
      featuredPlaylist('Race Mix'),featuredPlaylist('Vocal hits'));
    libraryPanel.append(featured,toolbar,ref.list);
    const preferences = element('details');
    const shortcuts = element('fieldset');
    shortcuts.append(element('legend', 'Keyboard shortcuts'),
      element('p', 'Alt+M opens the player. Alt+P plays or pauses. Alt+N skips. Alt+↑ / Alt+↓ changes master volume.'));
    const options = element('div', '', 'lab-music-settings');
    options.append(behavior, display, shortcuts);
    preferences.append(element('summary', 'Playback settings'), options);
    const now = element('section','','lab-music-now');
    ref.labTransport = transport;
    ref.position = position;
    now.append(element('h3', 'Now Playing'), ref.now, ref.status, transport, position);
    const dashboard = element('div', '', 'lab-music-dashboard');
    const sound = element('div','','lab-music-sound');
    sound.append(buildVolumeSection(),buildTempoControls());
    dashboard.append(now,sound);
    const sidebar = element('aside','','lab-music-sidebar');
    sidebar.append(queue,preferences,credits);
    const external = element('a','Open Spotify (new tab)');
    external.href=settings.spotify || 'https://open.spotify.com/';
    external.target='_blank';
    external.rel='noopener noreferrer';
    const spotify = element('section','','lab-music-external');
    spotify.setAttribute('aria-label','Spotify');
    const destination = element('input');
    destination.type = 'url';
    destination.placeholder = 'https://open.spotify.com/playlist/…';
    destination.value = settings.spotify;
    const inputLabel = element('label','Spotify link');
    inputLabel.append(destination);
    const directions = element('p','Copy a song, album, or playlist link from Spotify. Paste it below, then press Play in the Spotify player.');
    const feedback = element('p');
    feedback.setAttribute('role','status');
    const player = element('div', '', 'lab-spotify-embed');
    const actions = element('div','','lab-spotify-actions');
    const play = button('Play Spotify', () => {
      spotifyController?.togglePlay?.();
      if (spotifyPlaying) return;
      const currentPlayer = spotifyFrame;
      setTimeout(() => {
        if (spotifyFrame === currentPlayer && !spotifyPlaying)
          feedback.textContent = 'If audio does not start, choose Load Spotify, then press Play inside Spotify.';
      }, 3500);
    });
    ref.spotifyPlay = play;
    function updateStatus(label, playing = false) {
      spotifyStatus = label;
      spotifyPlaying = playing;
      play.textContent = playing ? 'Pause Spotify' : 'Play Spotify';
      refreshTransport();
    }
    const switchToLab = button('Switch to Lab', () => ref.stopSpotify());
    function openDirect(url) {
      const frame = element('iframe');
      frame.title = 'Spotify player';
      frame.allow = 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture';
      frame.src = 'https://open.spotify.com/embed' + new URL(url).pathname;
      player.append(frame);
      spotifyFrame = frame;
      spotifyController = {destroy: () => { frame.remove(); spotifyFrame = undefined; }};
      actions.hidden = false;
      play.disabled = true;
      play.hidden = true;
      updateStatus('Press Play in Spotify. Close this menu to drive.');
    }
    actions.append(play, switchToLab);
    actions.hidden = true;
    ref.stopSpotify = () => {
      if (!spotifyOpen) return;
      spotifyOpen = false;
      spotifyPlaying = false;
      spotifyController?.destroy();
      spotifyController = undefined;
      player.replaceChildren();
      actions.hidden = true;
      feedback.textContent = '';
      refreshTransport();
    };
    let spotifyFrame;
    window.addEventListener('message', event => {
      if (!spotifyFrame || event.source !== spotifyFrame.contentWindow || event.origin !== 'null') return;
      const {type, data} = event.data || {};
      if (type === 'lab-spotify-ready') {
        play.disabled = false;
        updateStatus('Ready · press Play to start');
      } else if (type === 'lab-spotify-started') {
        updateStatus('Playing', true);
      } else if (type === 'lab-spotify-update' && typeof data?.isPaused === 'boolean') {
        updateStatus(data.isBuffering ? 'Buffering…' : data.isPaused ? 'Paused · press Play to resume' : 'Playing', !data.isPaused);
      } else if (type === 'lab-spotify-error') {
        updateStatus('Could not load Spotify');
        feedback.textContent = 'Try Load in Spotify again, or use Open Spotify (new tab).';
      }
    });
    function connect(useRemoteControls = false, demoUrl = '') {
      const valid = spotifyDestination(demoUrl || destination.value.trim());
      if (!valid) {
        feedback.textContent = 'Paste a Spotify song, album, or playlist link from open.spotify.com.';
        destination.focus();
        return;
      }
      ref.stopSpotify();
      lab.spotifyPremium?.disconnect();
      if (!demoUrl) {
        destination.value = settings.spotify = valid;
        save();
      }
      external.href = valid;
      requested = ownsMusic = false;
      generation++;
      audio.pause();
      error = '';
      spotifyOpen = true;
      actions.hidden = false;
      play.disabled = true;
      play.hidden = !useRemoteControls;
      connection.open = false;
      if (!useRemoteControls) { openDirect(valid); return; }
      updateStatus('Connecting…');
      const frame = element('iframe');
      frame.title = 'Spotify player';
      frame.setAttribute('sandbox','allow-scripts allow-popups allow-popups-to-escape-sandbox');
      frame.allow = "autoplay *; encrypted-media *";
      frame.src = 'lab-spotify.html#' + encodeURIComponent(valid);
      spotifyFrame = frame;
      spotifyController = {
        togglePlay: () => frame.contentWindow?.postMessage({type:'lab-spotify-toggle'}, '*'),
        destroy: () => { frame.remove(); spotifyFrame = undefined; }
      };
      player.replaceChildren(frame);
    }
    const load = button('Load Spotify', () => connect());
    destination.addEventListener('keydown', event => {
      if(event.key !== 'Enter') return;
      event.preventDefault();
      void connect();
    });
    const connection = element('details','','lab-spotify-source');
    const summary = element('summary','Spotify');
    const remoteOptions = element('details','','lab-spotify-options');
    remoteOptions.append(element('summary','Experimental remote controls'),
      element('p','Adds Lab play and pause where supported. If playback fails, use Load Spotify above.'),
      button('Try remote controls', () => connect(true)));
    const form = element('div','','lab-spotify-form');
    const demo = button('Try a Spotify playlist', () => {
      connect(false, 'https://open.spotify.com/playlist/37i9dQZF1DX4JAvHpjipBk');
    });
    form.append(directions, inputLabel, load, demo, external, remoteOptions);
    connection.append(summary, form);
    spotify.append(connection, feedback, actions, player);
    const spotifyNote = element('p','Spotify uses its own volume and playback speed. Lab’s speed effects apply to Lab songs.', 'lab-spotify-note');
    spotifyNote.hidden = true;
    spotify.append(spotifyNote);
    const syncSpotifyLayout = () => {
      dialog.classList.toggle('lab-spotify-active', spotifyOpen);
      spotifyNote.hidden = !spotifyOpen;
      summary.textContent = spotifyOpen ? 'Change Spotify link' : 'Spotify';
      switchToLab.textContent = 'Close Spotify player';
    };
    ref.syncSpotifyLayout = syncSpotifyLayout;
    now.append(spotify);
    const premium = lab.spotifyPremium?.panel(() => {
      ref.stopSpotify();
      requested = ownsMusic = false;
      generation++;
      audio.pause();
    }, refreshTransport);
    if (premium) now.append(premium);
    const columns=element('div','','lab-music-columns');
    columns.append(libraryPanel,sidebar);
    dialog.append(header,dashboard,columns);
    document.body.append(dialog);
    window.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || !dialog.open) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      dialog.close();
    }, true);
  }
  lab.openMusicPlayer = () => {
    if (!ref.dialog) mount();
    if (!ref.dialog.open) { ref.dialog.showModal(); ref.dialog.querySelector('header button').focus(); }
    render();
  };
  document.addEventListener('DOMContentLoaded', () => {
    mountMini();
    refreshTransport();
    if (lab.spotifyPremium?.returning()) lab.openMusicPlayer();
  });
  window.addEventListener('keydown', event => {
    if (!event.altKey || event.ctrlKey || event.metaKey || event.target?.closest?.('input,textarea,select,[contenteditable]')) return;
    const open = document.querySelector('dialog[open]');
    if (open && open !== ref.dialog) return;
    const actions = { KeyM: () => lab.openMusicPlayer(), KeyP: togglePlayback, KeyN: next,
      ArrowUp: () => adjustVolume(0.05), ArrowDown: () => adjustVolume(-0.05) };
    const action = actions[event.code];
    if (!action) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!event.repeat || event.code.startsWith('Arrow')) action();
  }, true);
  lab.mountMusicButton = menu => {
    const original = menu.querySelector('button img[src$="music_on.svg"],button img[src$="music_off.svg"]')?.closest('button');
    if (!original || original.parentElement.querySelector('.lab-music-open')) return;
    const entry = button('Music player', lab.openMusicPlayer);
    entry.classList.add('lab-music-open');
    original.after(entry);
  };
})();
