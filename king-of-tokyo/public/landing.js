import { sound } from './sound.js';

const escape = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const MOTION = 'kom-motion';
const read = k => { try { return localStorage.getItem(k); } catch { return null; } };
export const FOOTER = '<footer class="legal">Not affiliated with IELLO. Made using AI assistance. Please support the original creators and buy the game here: <a href="https://boardgamegeek.com/boardgame/70323/king-of-tokyo" target="_blank" rel="noopener">King of Tokyo</a></footer>';
document.body.classList.toggle('quiet-motion', read(MOTION) === 'off');

// Attract screen: the city canvas fills the page and the entry form sits on top.
export function mountLanding(o) {
  o.root.innerHTML = `<div class="landing">
  <div class="stagewrap attract"><div class="stage-inner"><canvas></canvas><div class="overlay"></div></div></div>
  <section class="entry box">
    <h1 class="logo big">KING OF<b>MIDNIGHT</b></h1>
    <p class="sub">KING OF TOKYO + WICKEDNESS</p>
    <label for="name">PLAYER NAME</label>
    <input id="name" class="field" autocomplete="nickname" maxlength="20" value="${escape(o.name)}" placeholder="YOUR NAME">
    <button id="create" class="btn">CREATE ROOM</button>
    <div class="join"><input id="code" class="field" maxlength="4" aria-label="Room code" placeholder="CODE" value="${escape(o.room)}"><button id="join" class="btn alt">JOIN</button></div>
    ${o.resume ? `<button id="resume" class="btn alt">RESUME ${escape(o.resume)}</button>` : ''}
    <p class="blinker">PRESS START</p>
    <div class="links"><button id="l-rules" class="mini">RULES</button><button id="l-settings" class="mini">SETTINGS</button><button id="l-legal" class="mini">LEGAL</button></div>
  </section>
  ${FOOTER}
</div>
<dialog id="settings-dialog" class="box"><h2>SETTINGS</h2>
  <label class="check"><input id="set-motion" type="checkbox" ${read(MOTION) === 'off' ? '' : 'checked'}> ANIMATIONS</label>
  <label class="check"><input id="set-sfx" type="checkbox" ${sound.on ? 'checked' : ''}> CHIPTUNE SOUND</label>
  <button class="btn" data-close>DONE</button></dialog>
<dialog id="legal-dialog" class="box"><h2>LEGAL NOTICE</h2>
  <p>Unofficial fan implementation for private play. King of Tokyo and Wickedness belong to their creators and publisher. No affiliation or endorsement. The monster art, power cards and wickedness tiles here are original prototype content.</p>
  <button class="btn" data-close>CLOSE</button></dialog>`;
  const q = s => o.root.querySelector(s);
  q('#create').onclick = o.onCreate; q('#join').onclick = o.onJoin;
  if (o.resume) q('#resume').onclick = o.onResume;
  q('#l-rules').onclick = o.onHelp;
  q('#l-settings').onclick = () => q('#settings-dialog').showModal();
  q('#l-legal').onclick = () => q('#legal-dialog').showModal();
  q('#set-motion').onchange = e => { try { localStorage.setItem(MOTION, e.target.checked ? 'on' : 'off'); } catch {} document.body.classList.toggle('quiet-motion', !e.target.checked); };
  q('#set-sfx').onchange = e => sound.set(e.target.checked);
  q('#code').oninput = e => { e.target.value = e.target.value.toUpperCase(); };
  q('#name').onkeydown = e => { if (e.key === 'Enter') o.onCreate(); };
  q('#code').onkeydown = e => { if (e.key === 'Enter') o.onJoin(); };
  o.root.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());
  return q('.stagewrap');
}
