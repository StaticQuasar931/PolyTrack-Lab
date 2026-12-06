/* Game saves stay on this device; analytics uses a separate, narrow destination. */
(() => {
  'use strict';
  const spotifyTest = location.hostname === '127.0.0.1';
  const spotifyHost = host => host === 'spotify.com' || host.endsWith('.spotify.com') || host.endsWith('.scdn.co');
  const spotifyAllowed = url => spotifyTest && window.PolyTrackLab?.spotifyPremium?.active() && spotifyHost(url.hostname);
  const allowed = (input, method = 'GET') => {
    const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url, location.href);
    const verb = String(method).toUpperCase();
    if (spotifyTest && verb === 'POST' && url.href === 'https://accounts.spotify.com/api/token') return true;
    if (url.protocol === 'https:' && spotifyAllowed(url)) return ['GET','HEAD','POST','PUT','DELETE','PATCH'].includes(verb);
    if (url.origin === location.origin) return ['GET', 'HEAD'].includes(verb);
    if (['GET','POST'].includes(verb) && ['https://www.google-analytics.com','https://region1.google-analytics.com'].includes(url.origin) && url.pathname === '/g/collect' && url.searchParams.get('tid') === 'G-QXB7CHLEDT') return true;
    return verb === 'GET' && url.origin === 'https://vps.kodub.com' &&
      (/^\/v6\/trackOfTheWeek$/.test(url.pathname) || /^\/v6\/trackOfTheWeek\/(track|image)\/[a-f0-9]{64}$/.test(url.pathname));
  };
  const originalFetch = window.fetch.bind(window);
  window.fetch = (input, init) => allowed(input, init?.method || input?.method || 'GET')
    ? originalFetch(input, {...init, credentials: 'omit', referrerPolicy: 'no-referrer'})
    : Promise.reject(new Error('PolyTrack Lab keeps scores local. This network request is disabled.'));
  const originalOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function(method, url, ...args) {
    if (!allowed(url, method)) throw new Error('PolyTrack Lab: only public weekly-track downloads are allowed.');
    return originalOpen.call(this, method, url, ...args);
  };
  const NativeWebSocket = window.WebSocket;
  window.WebSocket = class {
    constructor(input, protocols) {
      const url = new URL(input,location.href);
      if (url.protocol !== 'wss:' || !spotifyAllowed(url)) throw new Error('Online multiplayer is disabled in PolyTrack Lab.');
      return protocols === undefined ? new NativeWebSocket(input) : new NativeWebSocket(input, protocols);
    }
  };
  if (NativeWebSocket) Object.setPrototypeOf(window.WebSocket, NativeWebSocket);
  window.EventSource = class { constructor() { throw new Error('Cloud connections are disabled in PolyTrack Lab.'); } };
  const originalBeacon=navigator.sendBeacon?.bind(navigator);
  navigator.sendBeacon = (url,data) => {
    try { const target=new URL(url,location.href); return ['https://www.google-analytics.com','https://region1.google-analytics.com'].includes(target.origin) && allowed(target,'POST') && originalBeacon ? originalBeacon(url,data) : false; }
    catch { return false; }
  };
})();

/* The local finish ledger never rides along with a page measurement. */
