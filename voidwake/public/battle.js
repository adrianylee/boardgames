// Voidwake battles on screen: the dice overlay, the five resolution steps, then the volley and wreckage on the map.
import { DICE } from './data.js';
import { IC, ico, DICE_COL } from './art.js';
import { $, $$, app, ui, G, colorOf, nameOf, esc, sysName, sfx } from './core.js';

// Each die is a six-faced CSS cube carrying its type's real faces. It tumbles and lands on the rolled face.
const FACE_TF = ['translateZ(25px)', 'rotateY(180deg) translateZ(25px)', 'rotateY(90deg) translateZ(25px)', 'rotateY(-90deg) translateZ(25px)', 'rotateX(90deg) translateZ(25px)', 'rotateX(-90deg) translateZ(25px)'];
const FACE_SHOW = [[0, 0], [0, -180], [0, -90], [0, 90], [-90, 0], [90, 0]];
const faceSyms = (face) => face.map((f) => `<svg class="i ${face.length > 2 ? 'sm' : ''}" viewBox="0 0 24 24">${IC[f]}</svg>`).join('');
const cubeHTML = (type, i) => `<div class="dwrap"><div class="cube" data-i="${i}" style="--d:${DICE_COL[type]}">${DICE[type].map((f, k) => `<div class="f" style="transform:${FACE_TF[k]}">${faceSyms(f)}</div>`).join('')}</div></div>`;
const fleetIcons = (n, dmg, cities) => `<span>${ico('ship')}</span>`.repeat(n) + `<span class="dmg">${ico('ship')}</span>`.repeat(dmg) + `<span class="city">${ico('city')}</span>`.repeat(cities);
// The order the rulebook resolves a roll in.
const STEPS = [['self', 'hit your ships'], ['intercept', 'intercept'], ['hit', 'ships, then buildings'], ['bhit', 'hit buildings'], ['key', 'raid']];

let pending = null; // the battle whose damage the map has not shown yet: { seq, sys, att, def, intercept, shown }
let run = 0;        // bumped to cut a running overlay short
const pause = (ms, id) => new Promise((done) => { const t0 = performance.now(); (function wait() { if (id !== run || performance.now() - t0 >= ms) done(); else setTimeout(wait, 40); })(); });

async function overlay(roll, faces, before) {
  const id = ++run, el = $('#battle'), A = roll.att, D = roll.def;
  const [af, ad] = before.ships[A] ?? [0, 0], [df, dd] = before.ships[D] ?? [0, 0];
  const side = (p, role, icons) => `<div class="bt-side" style="--c:${colorOf(p)}"><span style="color:${colorOf(p)}">${esc(nameOf(p))} · ${role}</span><div class="fl">${icons}</div></div>`;
  el.innerHTML = `<div class="bt-h">${side(A, 'attacker', fleetIcons(af, ad, 0))}<div class="vs">VS</div>${side(D, 'defender', fleetIcons(df, dd, before.buildings.filter((b) => b.p === D).length))}</div>
    <div class="bt-dice">${roll.rolls.map((r, i) => cubeHTML(r.type, i)).join('')}</div>
    <div class="steps">${STEPS.map(([k, label], i) => `<div class="stp ${faces[k] ? '' : 'zero'}" data-s="${i}"><div class="ic2"><svg class="i" viewBox="0 0 24 24">${IC[k]}</svg></div><b>${faces[k]}</b><small>${i + 1}. ${label}</small></div>`).join('')}</div>
    <div class="bt-out">${roll.volley ? 'Volley' : 'Rolling'} ${roll.rolls.length} ${roll.rolls.length === 1 ? 'die' : 'dice'} at ${sysName(roll.sys)}…</div>`;
  el.classList.add('open');
  const spin = () => (Math.random() < 0.5 ? -1 : 1) * 360 * (2 + Math.floor(Math.random() * 2));
  const tumbles = $$('#battle .cube').map((c) => {
    const [fx, fy] = FACE_SHOW[roll.rolls[+c.dataset.i].face], sx = spin(), sy = spin(), dur = 1100 + Math.random() * 400;
    // The fade sits on the wrapper: opacity on the cube itself would flatten its preserve-3d faces.
    c.parentElement.animate([{ transform: `translate(${(Math.random() - 0.5) * 80}px,-80px)`, opacity: 0 }, { opacity: 1, offset: 0.2 }, { transform: 'translate(0,10px)', offset: 0.75 }, { transform: 'none', opacity: 1 }], { duration: dur, easing: 'cubic-bezier(.3,.6,.4,1)', fill: 'both' });
    return c.animate([{ transform: `rotateX(${fx + sx}deg) rotateY(${fy + sy}deg)` }, { transform: `rotateX(${fx + sx * 0.08}deg) rotateY(${fy + sy * 0.08}deg)`, offset: 0.8 }, { transform: `rotateX(${fx}deg) rotateY(${fy}deg)` }], { duration: dur, easing: 'cubic-bezier(.2,.65,.3,1)', fill: 'both' });
  });
  await pause(1550, id);
  if (id !== run) tumbles.forEach((a) => a.finish());
  for (let i = 0; i < STEPS.length && id === run; i++) { $(`#battle .stp[data-s="${i}"]`)?.classList.add('on'); await pause(faces[STEPS[i][0]] ? 420 : 140, id); }
  if (id !== run) return;
  $('#battle .bt-out').innerHTML = faces.key && !roll.volley ? `<b>${faces.key} key${faces.key === 1 ? '' : 's'}</b> to raid with if an attacking ship survives.` : 'Damage is applied on the map.';
  await pause(1300, id);
  if (id === run) el.classList.remove('open');
}
$('#battle').addEventListener('click', () => { run++; $('#battle').classList.remove('open'); });

const tally = (rolls) => { const t = { hit: 0, self: 0, intercept: 0, bhit: 0, key: 0 }; for (const r of rolls) for (const f of DICE[r.type][r.face]) t[f]++; return t; };
// Hits land once the attacker has chosen how to take them, which may be several views after the roll.
const resolved = (g) => !(g.battle && g.decision?.kind === 'b-assign' && g.lastRoll?.seq === pending.seq);
function finish() {
  if (!pending?.shown || !resolved(G())) return;
  app.board?.battleFx(pending);
  pending = null;
}

// Called with every new view, after the map has been handed that view.
export function battleStep(prev, g) {
  const roll = g.lastRoll;
  if (roll && roll.seq !== ui.rollSeq) {
    ui.rollSeq = roll.seq;
    if (prev) {
      if (pending) { run++; pending.shown = true; app.board?.battleFx(pending); }
      const faces = tally(roll.rolls), mine = (pending = { seq: roll.seq, sys: roll.sys, att: roll.att, def: roll.def, intercept: faces.intercept > 0, shown: false });
      app.board?.freeze();
      sfx('dice');
      overlay(roll, faces, prev.board[roll.sys] ?? g.board[roll.sys]).then(() => { mine.shown = true; if (pending === mine) finish(); });
    }
  }
  finish();
}
