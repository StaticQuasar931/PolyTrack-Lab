/* A casual two-course feature screen using Ranked's familiar event card layout. */
(() => {
 'use strict';const lab=window.PolyTrackLab;
 const rolling={trackId:'fb769ac2ea77e8f19a21a9dd3071742f2342bd49c41e4748d7e8c7903d4f0778',trackPath:'lab-tracks/rolling-hills-racer.track',thumbnailUrl:'lab-tracks/rolling-hills-racer.png',name:'Rolling Hills Racer',author:'Histioth x StaticQuasar931'};
 const el=(tag,text,className)=>{const node=document.createElement(tag);if(text)node.textContent=text;if(className)node.className=className;return node;};
 function formatEvent(button, image, label) {
   if (!button || button.querySelector('.lab-event-art')) return;
   const info = button.querySelector('.track-of-the-week-info');
   if (!info) return;
   const art = el('span', '', 'lab-event-art');
   const fallback = el('span', 'Preview unavailable');
   fallback.hidden = Boolean(image?.getAttribute('src'));
   art.append(fallback);
   if (image) {
     image.alt = '';
     const update = () => {
       image.hidden = !image.getAttribute('src') || (image.complete && image.naturalWidth === 0);
       fallback.hidden = !image.hidden;
     };
     image.addEventListener('load', update);
     image.addEventListener('error', update);
     art.append(image);
     update();
   }
   button.prepend(art);
   info.prepend(el('span', label, 'lab-event-kicker'));
   const title = info.querySelector('.title')?.textContent;
   if (title) button.setAttribute('aria-label', title);
 }
 lab.ensureFeaturedTracks = menu => {
   const row = menu.querySelector('[data-lab-events]')?.parentElement;
   if (!row) return;
   row.classList.add('lab-events-row');
   const weekly = row.querySelector('.track-of-the-week > button');
   formatEvent(weekly, weekly?.querySelector('img.cover, img.thumbnail'), 'Kodub Track of the Week');
   if (row.querySelector('.lab-rolling-event')) return;
   const card = el('div', '', 'track lab-rolling-event');
   const button = el('button', '', 'button');
   const info = el('div', '', 'track-of-the-week-info');
   info.append(el('div', 'Rolling Hills Racer', 'title'), el('div', 'By '+rolling.author, 'author'));
   const image = el('img', '', 'lab-event-preview');
   image.src = rolling.thumbnailUrl;
   image.alt = '';
   const status = el('div', 'Featured course', 'record');
   status.setAttribute('role', 'status');
   button.type = 'button';
   info.append(status);
   button.append(info);
   formatEvent(button, image, 'Featured Lab event');
   button.addEventListener('click', async () => {
     button.disabled = true;
     try {
       const response = await fetch(rolling.trackPath);
       if (!response.ok) throw Error('Course unavailable. Try again.');
       const code = (await response.text()).trim();
       if(!button.isConnected||!button.closest('.tracks-container.open')||button.closest('.track-selection-ui.hidden')||document.querySelector('.track-info-ui'))return;
       lab.previewTrackCode(code, rolling.trackId, rolling.thumbnailUrl);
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
