import { sound, music } from './sound.js';

const escape = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const MOTION = 'kom-motion';
const read = k => { try { return localStorage.getItem(k); } catch { return null; } };
export const FOOTER = '<footer class="legal">Not affiliated with IELLO. Made using AI assistance. Please support the original creators and buy the game here: <a href="https://boardgamegeek.com/boardgame/70323/king-of-tokyo" target="_blank" rel="noopener">King of Tokyo</a></footer>';
export const motionOn = () => read(MOTION) !== 'off';
export const setMotion = on => { try { localStorage.setItem(MOTION, on ? 'on' : 'off'); } catch {} document.body.classList.toggle('quiet-motion', !on); };
document.body.classList.toggle('quiet-motion', !motionOn());

// Attract screen: the city canvas fills the page and the entry form sits on top.
export function mountLanding(o) {
  o.root.innerHTML = `<div class="landing">
  <div class="stagewrap attract"><div class="stage-inner"><canvas></canvas><div class="overlay"></div></div></div>
  <section class="entry box">
    <h1 class="logo big">KING OF<b>MIDNIGHT</b></h1>
    <p class="sub">KING OF TOKYO + WICKEDNESS</p>
    <label for="name">PLAYER NAME</label>
    <input id="name" class="field" autocomplete="nickname" maxlength="20" value="${escape(o.name)}" placeholder="YOUR NAME">
    <div class="tabs" role="tablist"><button type="button" role="tab" class="tab" data-tab="create">NEW ROOM</button><button type="button" role="tab" class="tab" data-tab="join">JOIN ROOM</button></div>
    <div class="pane" data-pane="create" role="tabpanel"><button id="create" class="btn">CREATE ROOM</button></div>
    <div class="pane join" data-pane="join" role="tabpanel"><input id="code" class="field" maxlength="4" aria-label="Room code" placeholder="CODE" value="${escape(o.room)}"><button id="join" class="btn alt">JOIN</button></div>
    ${o.resume ? `<button id="resume" class="btn alt">RESUME ${escape(o.resume)}</button>` : ''}
    <p class="blinker">PRESS START</p>
    <div class="links"><button id="l-rules" class="mini">RULES</button><button id="l-settings" class="mini">SETTINGS</button><button id="l-legal" class="mini">LEGAL</button></div>
  </section>
  ${FOOTER}
</div>
<dialog id="settings-dialog" class="box"><h2>SETTINGS</h2>
  <label class="check"><input id="set-motion" type="checkbox" ${motionOn() ? 'checked' : ''}> ANIMATIONS</label>
  <label class="check"><input id="set-sfx" type="checkbox" ${sound.on ? 'checked' : ''}> CHIPTUNE SOUND</label>
  <label class="check"><input id="set-music" type="checkbox" ${music.on ? 'checked' : ''}> SOUNDTRACK</label>
  <button class="btn" data-close>DONE</button></dialog>
<dialog id="legal-dialog" class="box"><h2>LEGAL NOTICE</h2>
  <p>Unofficial fan implementation for private play. King of Tokyo and Wickedness belong to their creators and publisher. No affiliation or endorsement. The monster sprites and card art here are original pixel art.</p>
  <button class="btn" data-close>CLOSE</button></dialog>`;
  const q = s => o.root.querySelector(s);
  q('#create').onclick = o.onCreate; q('#join').onclick = o.onJoin;
  if (o.resume) q('#resume').onclick = o.onResume;
  q('#l-rules').onclick = o.onHelp;
  q('#l-settings').onclick = () => q('#settings-dialog').showModal();
  q('#l-legal').onclick = () => q('#legal-dialog').showModal();
  q('#set-motion').onchange = e => setMotion(e.target.checked);
  q('#set-sfx').onchange = e => sound.set(e.target.checked);
  q('#set-music').onchange = e => music.set(e.target.checked);
  q('#code').oninput = e => { e.target.value = e.target.value.toUpperCase(); };
  let tab;
  const show = t => {
    tab = t;
    o.root.querySelectorAll('.tab').forEach(b => { const on = b.dataset.tab === t; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    o.root.querySelectorAll('.pane').forEach(p => { p.hidden = p.dataset.pane !== t; });
  };
  o.root.querySelectorAll('.tab').forEach(b => b.onclick = () => show(b.dataset.tab));
  show(o.room ? 'join' : 'create');
  if (o.room) q('#name').focus();
  q('#name').onkeydown = e => { if (e.key === 'Enter') (tab === 'join' ? o.onJoin : o.onCreate)(); };
  q('#code').onkeydown = e => { if (e.key === 'Enter') o.onJoin(); };
  o.root.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());
  return q('.stagewrap');
}
