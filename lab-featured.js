/* A casual two-course feature screen using Ranked's familiar event card layout. */
(() => {
 'use strict';const lab=window.PolyTrackLab;
 const rolling={trackId:'fb769ac2ea77e8f19a21a9dd3071742f2342bd49c41e4748d7e8c7903d4f0778',trackPath:'lab-tracks/rolling-hills-racer.track',thumbnailUrl:'lab-tracks/rolling-hills-racer.png',name:'Rolling Hills Racer',author:'Histioth x StaticQuasar931'};
 const el=(tag,text,className)=>{const node=document.createElement(tag);if(text)node.textContent=text;if(className)node.className=className;return node;};
 lab.ensureFeaturedTracks = menu => {
   const row = menu.querySelector('[data-lab-events]')?.parentElement;
   if (!row || row.querySelector('.lab-rolling-event')) return;
   const card = el('div', '', 'track lab-rolling-event');
   const button = el('button', '', 'button');
   const title = el('div', '', 'track-title');
   title.append(el('p', rolling.name));
   const image = el('img', '', 'thumbnail');
   image.src = rolling.thumbnailUrl;
   image.alt = '';
   const status = el('div', 'Featured course', 'record');
   status.setAttribute('role', 'status');
   button.type = 'button';
   button.setAttribute('aria-label', 'Play Rolling Hills Racer');
   button.append(title, image, status);
   button.addEventListener('click', async () => {
     button.disabled = true;
     try {
       const response = await fetch(rolling.trackPath);
       if (!response.ok) throw Error('Course unavailable. Try again.');
       const code = (await response.text()).trim();
       lab.markTrackStarting?.();
       lab.playTrackCode(code, rolling.trackId);
     } catch (error) {
       status.textContent = error.message;
     } finally {
       button.disabled = false;
     }
   });
   card.append(button);
   row.append(card);
 };
})();
