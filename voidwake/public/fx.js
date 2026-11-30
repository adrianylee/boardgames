// Voidwake HUD motion: banners and the small pieces that fly between panels. The server only sends whole views,
// so each animation is worked out by comparing the new view with the one before it.
import { AMBITIONS } from './data.js';
import { ico } from './art.js';
import { $, esc, app, ME, colorOf, who, ambName, COUNCIL } from './core.js';

const W = 1440;
// A client rect in the frame's own 1440x900 coordinates, whatever scale the frame is shown at.
export function rel(r) { const fr = $('#frame').getBoundingClientRect(), s = fr.width / W; return { x: (r.left - fr.left) / s, y: (r.top - fr.top) / s, w: r.width / s, h: r.height / s }; }
const rectOf = (el) => (el ? rel(el.getBoundingClientRect()) : null);
const afterPaint = (fn) => requestAnimationFrame(() => requestAnimationFrame(fn));

export function flyEl(el, from, to, { dur = 700, arc = -50, rot = 0, scale = 1, fade = false, delay = 0 } = {}) {
  el.classList.add('flyer'); $('#fx').appendChild(el);
  const mx = (from.x + to.x) / 2, my = Math.min(from.y, to.y) + arc;
  return el.animate([
    { transform: `translate(${from.x}px,${from.y}px) scale(1) rotate(0deg)`, opacity: 1 },
    { transform: `translate(${mx}px,${my}px) scale(${(1 + scale) / 2 + 0.1}) rotate(${rot / 2}deg)`, opacity: 1, offset: 0.5 },
    { transform: `translate(${to.x}px,${to.y}px) scale(${scale}) rotate(${rot}deg)`, opacity: fade ? 0 : 1 },
  ], { duration: dur, delay, easing: 'cubic-bezier(.4,.1,.2,1)', fill: 'both' }).finished.then(() => el.remove());
}
const token = (html) => { const t = document.createElement('div'); t.innerHTML = html; return t; };

// Banners queue so a declared ambition, a seized initiative and a new round each get their moment.
const queue = [];
let showing = false;
export function showBanner(html, ms = 1800) {
  queue.push({ html, ms });
  if (!showing) nextBanner();
}
function nextBanner() {
  const b = $('#banner'), item = queue.shift();
  showing = !!item;
  b.innerHTML = item ? `<div class="bn">${item.html}</div>` : '';
  if (item) setTimeout(nextBanner, Math.min(item.ms, queue.length ? 1100 : item.ms));
}

// Where a player's things come from and go to: your own board at the bottom, a rival's panel on the right.
const panelRect = (p) => rectOf(p === ME() ? $('#me') : $(`.pp[data-pid="${p}"]`)) ?? { x: 1290, y: 300, w: 10, h: 10 };
let handRect = null;
export function rememberHandCard(el) { handRect = rectOf(el); }

const plays = (g) => (g.round ? [g.round.lead, ...g.round.plays].filter(Boolean) : []);
const cityIds = (g, p) => Object.entries(g.board).flatMap(([sys, b]) => b.buildings.filter((x) => x.p === p && x.kind === 'city').map((x) => [x.id, sys]));

export function animateChange(prev, g) {
  if (!prev || prev.phase !== g.phase) return;
  const me = ME();

  const before = plays(prev), now = plays(g);
  if (now.length === before.length + 1) {
    const idx = now.length - 1, e = now[idx], mine = e.p === me && handRect;
    const src = mine ? handRect : (() => { const r = panelRect(e.p); return { x: r.x + r.w - 60, y: r.y + 4, w: 48, h: 68 }; })();
    handRect = null;
    afterPaint(() => {
      const dst = $(`#trick .mc[data-k="${idx}"]`); if (!dst) return;
      const d = rectOf(dst), card = dst.cloneNode(true);
      dst.style.visibility = 'hidden';
      card.style.cssText += ';position:absolute;margin:0;transform-origin:0 0';
      card.animate([{ transform: `scale(${src.w / d.w})` }, { transform: 'scale(1)' }], { duration: 650, easing: 'cubic-bezier(.4,.1,.2,1)', fill: 'both' });
      const wrap = document.createElement('div'); wrap.appendChild(card);
      flyEl(wrap, src, d, { dur: 650, arc: 60 }).then(() => { dst.style.visibility = ''; dst.animate([{ transform: 'scale(1.15)', filter: 'brightness(1.8)' }, { transform: 'none', filter: 'none' }], { duration: 350 }); });
    });
  }

  for (const a of Object.keys(AMBITIONS)) {
    const had = prev.markers.filter((m) => m.at === a).length, m = g.markers.filter((x) => x.at === a);
    if (m.length <= had) continue;
    const mk = m.at(-1);
    showBanner(`<div class="t">AMBITION DECLARED</div>${ambName(a)} · ${mk.value[0]} / ${mk.value[1]} renown`);
    afterPaint(() => {
      const from = rectOf($('#avail')), row = $(`.ar[data-amb="${a}"] .mk`), tgt = row?.lastElementChild; if (!from || !tgt) return;
      const to = rectOf(tgt); tgt.style.visibility = 'hidden';
      flyEl(token(`<div class="mkr ${mk.flipped ? 'fl' : ''}">${mk.value[0]}<small>${mk.value[1]}</small></div>`), { x: from.x + 80, y: from.y }, to, { dur: 800, arc: -30, rot: 360 }).then(() => { tgt.style.visibility = ''; tgt.classList.add('pop'); });
    });
  }

  const seized = g.round?.seized;
  if (seized != null && prev.round && prev.round.seized == null) showBanner(`<div class="t">INITIATIVE SEIZED</div>${who(seized)} will lead next round`, 1600);
  if (g.chapter !== prev.chapter) showBanner(`<div class="t">CHAPTER ${g.chapter}</div>New hands dealt · ${who(g.initiative)} holds the initiative`, 2000);
  else if (g.initiative !== prev.initiative) {
    showBanner(`<div class="t">ROUND OVER</div>Initiative passes to ${who(g.initiative)}`);
    afterPaint(() => { const to = rectOf($('#inichip')); if (to) flyEl(token(`<div class="inifly">${ico('ini')}</div>`), { x: 692, y: 190 }, { x: to.x + 6, y: to.y + 8 }, { dur: 900, arc: 40, rot: 360 }); });
  }

  for (const slot of g.council) {
    const old = prev.council.find((s) => s.card === slot.card); if (!old) continue;
    for (const [p, n] of Object.entries(slot.envoys)) {
      if (n <= (old.envoys[p] ?? 0)) continue;
      const card = $(`.cc[data-council="${g.council.indexOf(slot)}"]`), r = panelRect(+p); if (!card) continue;
      const d = rectOf(card);
      flyEl(token(`<div class="envtok" style="--c:${colorOf(+p)}"></div>`), { x: r.x + r.w / 2, y: r.y + 30 }, { x: d.x + 8, y: d.y + d.h - 34 }, { dur: 800, arc: -60 }).then(() => $(`.cc[data-council="${g.council.indexOf(slot)}"]`)?.animate([{ boxShadow: `0 0 30px ${colorOf(+p)}` }, { boxShadow: 'none' }], { duration: 600 }));
    }
  }
  for (const old of prev.council) {
    if (g.council.some((s) => s.card === old.card)) continue;
    const taker = g.players.findIndex((P, p) => P.cards.includes(old.card) && !prev.players[p].cards.includes(old.card));
    if (taker >= 0) showBanner(`<div class="t">SECURED</div>${who(taker)} takes ${esc(COUNCIL[old.card].name)}`, 1700);
  }

  if (me >= 0) {
    const P = g.players[me], Q = prev.players[me];
    if (P.res.filter(Boolean).length > Q.res.filter(Boolean).length) afterPaint(() => P.res.forEach((r, i) => { if (r && !Q.res[i]) $(`#myslots .bs[data-slot="${i}"]`)?.classList.add('pop'); }));
    const had = new Set(cityIds(prev, me).map(([id]) => id)), built = cityIds(g, me).find(([id]) => !had.has(id));
    const lifted = Q.cityBoard.findIndex((c, i) => c && !P.cityBoard[i]);
    if (built && lifted >= 0 && app.board) {
      const from = rectOf($(`#me [data-city="${lifted}"]`)), to = app.board.sysScreen(built[1]);
      if (from) flyEl(token(`<div class="bs city" style="--c:${colorOf(me)};border:0">${ico('cityTri')}</div>`), from, { x: to.x - 19, y: to.y - 19 }, { dur: 900, arc: -120, scale: 0.6 });
    }
  }
}

// A nudge from the player waiting on you.
let nudgeSeen = 0;
export function nudgeToast(S, toast) {
  const n = S.nudge;
  if (!n || n.id === nudgeSeen) return;
  const firstView = nudgeSeen === 0 && !app.prev?.game;
  nudgeSeen = n.id;
  if (firstView) return;
  if (n.to.includes(S.you)) toast(`${who(n.from)} nudged you${n.count > 1 ? ` ×${n.count}` : ''}<small>It is your move. The table is waiting.</small>`);
  else if (n.from === S.you) toast(`You nudged ${n.to.map((p) => who(p)).join(', ')}<small>They get a ping to take their turn.</small>`, '', 2400);
}
