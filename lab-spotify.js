(() => {
  'use strict';
  const status = document.getElementById('status');
  const send = (type, data) => window.parent.postMessage({type, data}, '*');
  const fail = () => {
    status.hidden = false;
    status.textContent = 'Spotify could not connect.';
    send('lab-spotify-error');
  };
  let url;
  try { url = decodeURIComponent(location.hash.slice(1)); } catch { fail(); return; }
  if (!/^https:\/\/open\.spotify\.com\/(track|album|playlist)\/[A-Za-z0-9]{22}\/?$/.test(url)) { fail(); return; }
  let controller;
  const timeout = setTimeout(fail, 12000);
  window.onSpotifyIframeApiReady = api => {
    api.createController(document.getElementById('player'), {url,width:'100%',height:'352'}, embed => {
      controller = embed;
      embed.addListener('ready', () => {
        clearTimeout(timeout);
        status.hidden = true;
        send('lab-spotify-ready');
      });
      embed.addListener('playback_started', () => send('lab-spotify-started'));
      embed.addListener('playback_update', ({data}) => send('lab-spotify-update', {
        isPaused: data?.isPaused,
        isBuffering: data?.isBuffering
      }));
    });
  };
  window.addEventListener('message',event => {
    if (event.source === window.parent && event.data?.type === 'lab-spotify-toggle') controller?.togglePlay();
  });
  const script = document.createElement('script');
  script.src = 'https://open.spotify.com/embed/iframe-api/v1';
  script.onerror = () => { clearTimeout(timeout); fail(); };
  document.head.append(script);
})();
