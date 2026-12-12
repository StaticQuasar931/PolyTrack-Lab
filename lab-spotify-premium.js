(() => {
  'use strict';
  if (location.hostname !== '127.0.0.1') return;
  const lab = window.PolyTrackLab = window.PolyTrackLab || {};
  const flowKey = 'polytrack-lab:spotify-pkce';
  const callback = new URL(location.href);
  const redirect = new URL('.', callback).href;
  const loopback = callback.hostname === '127.0.0.1';
  let flow, client, tokens, refreshTask, sdk, player, loadTicket = 0;
  let active = false, ready = false, playing = false, volume = 0.5, applied = 0.5;
  let lastWrite = 0, writing = false, track, panel, refs, notify, prepare;
  let status = 'Connect a Spotify Premium account to test volume during a race.';
  const code = callback.searchParams.get('code');
  const returned = loopback && callback.searchParams.has('state') && (code || callback.searchParams.has('error'));
  if (returned) {
    try {
      flow = JSON.parse(sessionStorage.getItem(flowKey));
      sessionStorage.removeItem(flowKey);
    } catch {}
    if (flow?.state !== callback.searchParams.get('state') || Date.now() - flow?.started > 600000) flow = null;
    for (const key of ['code','state','error','error_description']) callback.searchParams.delete(key);
    history.replaceState(null,'',callback.pathname+callback.search+callback.hash);
  }
  function node(tag,text) {
    const el=document.createElement(tag);
    if(text)el.textContent=text;
    return el;
  }
  function button(label,action) {
    const b=node('button',label);
    b.type='button';
    b.addEventListener('click',action);
    return b;
  }
  function render() {
    if (!refs) return;
    refs.status.textContent=status;
    refs.connect.hidden=Boolean(tokens);
    refs.setup.hidden=Boolean(tokens);
    refs.controls.hidden=!active;
    refs.enable.hidden=!tokens || active;
    refs.connect.disabled=Boolean(returned && !finishedExchange);
    refs.play.disabled=!ready;
    refs.unlock.disabled=!ready;
    refs.unlock.hidden=Boolean(track);
    refs.skip.disabled=!ready;
    refs.previous.disabled=!ready;
    refs.play.textContent=playing?'Pause':'Play';
    refs.cover.hidden=!track?.album?.images?.some(image=>/^https:\/\/i\.scdn\.co\//.test(image.url));
    if (!refs.cover.hidden) refs.cover.src=track.album.images.find(image=>/^https:\/\/i\.scdn\.co\//.test(image.url)).url;
    notify?.();
  }
  function report(message) { status=message; render(); }
  const encoded = array => btoa(String.fromCharCode(...array)).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
  const random = size => encoded(crypto.getRandomValues(new Uint8Array(size)));
  async function authorize(input) {
    const id=input.trim();
    if (!/^[a-f\d]{32}$/i.test(id)) {report('Enter the public Client ID from your Spotify developer app.');return;}
    const verifier=random(48), state=random(24);
    try {
      const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier));
      sessionStorage.setItem(flowKey,JSON.stringify({id,verifier,state,started:Date.now()}));
      const url=new URL('https://accounts.spotify.com/authorize');
      url.search=new URLSearchParams({client_id:id,response_type:'code',redirect_uri:redirect,state,
        code_challenge_method:'S256',code_challenge:encoded(new Uint8Array(hash)),scope:'streaming user-read-email user-read-private'});
      location.assign(url.href);
    } catch {report('Could not prepare the Spotify connection in this browser.');}
  }
  async function requestToken(parameters) {
    const response=await fetch('https://accounts.spotify.com/api/token',{method:'POST',body:new URLSearchParams(parameters)});
    if(!response.ok)throw Error('Spotify authorization failed.');
    const result=await response.json();
    if(!result.access_token || !Number.isFinite(result.expires_in))throw Error('Invalid Spotify token response.');
    return {access:result.access_token,refresh:result.refresh_token,expires:Date.now()+result.expires_in*1000};
  }
  let finishedExchange=false;
  async function finish() {
    try {
      if (!flow || !code) throw Error('Spotify authorization was cancelled or expired.');
      client=flow.id;
      tokens=await requestToken({client_id:client,grant_type:'authorization_code',code,redirect_uri:redirect,code_verifier:flow.verifier});
      status='Connected. Choose Enable Spotify device, then select PolyTrack Lab in Spotify Connect.';
    } catch (error) {status=error.message+' Try Connect Spotify again.';}
    finally {finishedExchange=true;flow=null;render();}
  }
  async function accessToken(ticket) {
    if (!tokens || ticket!==loadTicket) return '';
    if (tokens.expires>Date.now()+60000) return tokens.access;
    if (!tokens.refresh) return '';
    const prior=tokens;
    refreshTask ||= requestToken({client_id:client,grant_type:'refresh_token',refresh_token:prior.refresh})
      .then(next=> {
        if(ticket!==loadTicket) return '';
        tokens={...next,refresh:next.refresh||prior.refresh};
        return tokens.access;
      }).catch(()=>{ if(ticket===loadTicket) disconnect('Spotify authorization expired. Reconnect to continue.'); return ''; })
      .finally(()=>{refreshTask=null;});
    return refreshTask;
  }
  function loadSDK() {
    if (window.Spotify?.Player) return Promise.resolve();
    sdk ||= new Promise((resolve,reject)=>{
      const script=node('script');
      script.src='https://sdk.scdn.co/spotify-player.js';
      const fail=()=>{
        clearTimeout(timeout);
        delete window.onSpotifyWebPlaybackSDKReady;
        script.remove();
        reject(Error('Spotify’s playback library did not load.'));
      };
      const timeout=setTimeout(fail,12000);
      script.onerror=fail;
      window.onSpotifyWebPlaybackSDKReady=()=>{
        clearTimeout(timeout);
        delete window.onSpotifyWebPlaybackSDKReady;
        resolve();
      };
      document.head.append(script);
    }).catch(error=>{sdk=null;throw error;});
    return sdk;
  }
  function disconnect(message='Spotify disconnected.') {
    if(!active && !tokens) return;
    loadTicket++;
    player?.disconnect();
    player=undefined;
    tokens=undefined;
    active=ready=playing=false;
    track=undefined;
    report(message);
  }
  async function enable() {
    if (active || !tokens) return;
    const ticket=++loadTicket;
    active=true;
    prepare?.();
    report('Starting the Spotify device…');
    try {
      await loadSDK();
      if(ticket!==loadTicket)return;
      volume=applied=0.5;
      player=new window.Spotify.Player({name:'PolyTrack Lab',volume,
        getOAuthToken:callback=>{void accessToken(ticket).then(token=>{if(token)callback(token);});}});
      player.addListener('ready',()=>{
        if(ticket!==loadTicket)return;
        ready=true;
        report('Device ready. Choose Allow playback, then select PolyTrack Lab in Spotify and start a song.');
      });
      player.addListener('not_ready',()=>{if(ticket===loadTicket){ready=false;report('Spotify device is offline.');}});
      player.addListener('player_state_changed',state=>{
        if(ticket!==loadTicket)return;
        track=state?.track_window?.current_track;
        playing=Boolean(track && !state.paused);
        report(track?(playing?'Playing in Lab':'Paused'):'Select PolyTrack Lab in Spotify and start a song.');
      });
      for(const type of ['initialization_error','authentication_error','account_error','playback_error']) {
        player.addListener(type,()=>{if(ticket===loadTicket) disconnect('Spotify could not start this device. Check Premium and your app permissions.');});
      }
      if (!await player.connect() && ticket===loadTicket) disconnect('Spotify could not connect this device.');
    } catch(error) {if(ticket===loadTicket)disconnect(error.message);}
  }
  async function command(name) {
    if(!ready || !['togglePlay','nextTrack','previousTrack'].includes(name))return;
    try {
      if(name==='togglePlay') await player.activateElement();
      await player[name]();
    } catch {report('Open Spotify and select the PolyTrack Lab device first.');}
  }
  function setTargetVolume(target,dt) {
    volume+= (target-volume)*(1-Math.exp(-dt/0.5));
    const now=performance.now();
    if(!ready || !playing || writing || now-lastWrite<120 || Math.abs(volume-applied)<.004)return;
    const level=Math.round(volume*200)/200;
    const ticket=loadTicket;
    lastWrite=now;
    writing=true;
    player.setVolume(level).then(()=>{if(ticket===loadTicket)applied=level;}).catch(()=>{})
      .finally(()=>{writing=false;});
  }
  lab.spotifyPremium={
    active:()=>active,
    playing:()=>playing,
    returning:()=>Boolean(returned),
    title:()=>track?.name ? track.name+' · '+(track.artists?.map(artist=>artist.name).join(', ')||'Spotify') : 'Spotify Premium test',
    status:()=>status,
    setTargetVolume,command,disconnect,
    panel(onPrepare,onChange) {
      if(!loopback)return null;
      if(panel)return panel;
      prepare=onPrepare;
      notify=onChange;
      panel=node('details');
      panel.className='lab-music-tempo lab-spotify-premium';
      const setup=node('label','Spotify Developer Client ID');
      const input=node('input');
      input.type='text';
      input.autocomplete='off';
      setup.append(input);
      const connect=button('Connect Spotify',()=>void authorize(input.value));
      const enableButton=button('Enable Spotify device',()=>void enable());
      const controls=node('div');
      const cover=node('img');cover.alt='';
      const play=button('Play',()=>void command('togglePlay'));
      const previous=button('Previous',()=>void command('previousTrack'));
      const skip=button('Next',()=>void command('nextTrack'));
      const unlock=button('Allow playback',async()=>{
        try {
          await player.activateElement();
          report('In Spotify, select PolyTrack Lab from the device list and start a song.');
        } catch { report('This browser could not enable Spotify playback.'); }
      });
      controls.append(cover,unlock,previous,play,skip,button('Disconnect Spotify',()=>disconnect()));
      const text=node('p');text.setAttribute('role','status');
      panel.append(node('summary','Spotify Premium developer test'),node('p','Register '+redirect+' as the redirect URI in your Spotify developer app. Use the public Client ID only. Playback uses Spotify Connect. Lab volume can follow speed; Spotify tempo stays unchanged.'),setup,connect,enableButton,controls,text);
      refs={setup,connect,enable:enableButton,controls,cover,play,previous,skip,unlock,status:text};
      panel.open=Boolean(returned);
      render();
      if(returned)void finish();
      return panel;
    }
  };
})();
