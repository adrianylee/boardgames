import { ARENA, RULES, inStartRow, moveWorker, pointerAction, readFrame } from '../game/arena.mjs';
import { BASE_VALUE, chipLayers, compareCash, moneyValue, subCash } from '../game/money.mjs';
import { answerValue, cash, chipStyles, esc, getPlayer, paint, pile } from './views.mjs';
import { reduced, shake } from './feedback.mjs';
import { sound } from './motion.mjs';

const R = ARENA.workerRadius;
const W = ARENA.width;
const H = ARENA.height;
const INTERP_MS = 100;
const SNAP = 44;
const RANK_Y = 480;
const ANSWER_MS = 2_100;
const HOLD_MS = 2_500;
const MUSTER_MS = 1_300;
const MARCH_MS = 1_500;
const GO_MS = 800;
const COUNTDOWN = Math.ceil(RULES.loadMs / 1_000);
const NO_CLICK = '.arena-dock, .arena-keys, .arena-go, .pvp-reveal, button, a';
const FONT = '"DM Sans Variable", system-ui, sans-serif';
const TAU = Math.PI * 2;

const pct = (value, total) => (value / total * 100).toFixed(3) + '%';
const clamp01 = (value) => Math.min(1, Math.max(0, value));
const ease = (k) => k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
const easeOut = (k) => 1 - (1 - k) ** 3;
const lerp = (a, b, k) => a + (b - a) * k;

function tint(hex, amount) {
  const target = amount < 0 ? 0 : 255;
  const k = Math.abs(amount);
  const channel = (i) => Math.round(lerp(parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16), target, k));
  return `rgb(${channel(0)},${channel(1)},${channel(2)})`;
}

/** One chip per worker, shared by the key strip and the countdown overlay so the two never disagree. */
const CONTROLS = `<span class="ctl" data-worker="1"><b class="who">Worker 1</b>
    <span class="how"><span class="keycaps"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></span> move</span>
    <span class="how"><kbd>Space</kbd> punch</span></span>
  <span class="ctl" data-worker="2"><b class="who">Worker 2</b>
    <span class="how pointer-mouse"><kbd>Right click</kbd> move</span>
    <span class="how pointer-mouse"><kbd>Left click</kbd> punch</span>
    <span class="how pointer-touch"><kbd>Tap</kbd> move</span></span>`;

export function arenaMarkup(s) {
  const { arena } = s;
  const me = getPlayer(s, s.me);
  const bayWidth = (W - 2 * R) / arena.bays;
  const myBay = arena.players.find(({ id }) => id === s.me)?.bay;
  const mats = arena.mats.map((mat) => {
    const card = s.board.find((slot) => slot.id === mat.id);
    const special = card.value === null;
    const label = special ? 'All too high' : answerValue(card.value, s.question?.unit);
    const authors = card.authors.map((id) => getPlayer(s, id)).filter(Boolean);
    return `<article class="pvp-mat${special ? ' special' : ''}" data-slot="${esc(mat.id)}" aria-label="${esc(label)}, pays ${card.odds} to 1"
      style="left:${pct(mat.x0, W)};width:${pct(mat.x1 - mat.x0, W)}"><span class="pvp-odds">Pays ${card.odds}:1</span>
      <strong class="card-value">${esc(label)}</strong>
      <span class="pvp-authors">${authors.map((p) => `<i style="--player:${paint(p.color)}">${esc(p.name)}</i>`).join('')}</span></article>`;
  }).join('');
  const bays = arena.players.map(({ id, bay }) => {
    const player = getPlayer(s, id);
    return `<div class="arena-bay${id === s.me ? ' mine' : ''}" style="left:${pct(R + bay * bayWidth, W)};width:${pct(bayWidth, W)};--player:${paint(player?.color)}">
      <span>${esc(player?.name ?? '')}</span></div>`;
  }).join('');
  const dock = myBay === undefined ? '' : `<div class="arena-dock" id="arena-dock" style="--at:${pct(R + (myBay + .5) * bayWidth, W)}">
    ${[1, 2].map((slot) => `<label class="load" data-slot="${slot}"><b>${slot}</b><input type="range" min="0" max="0" step="1" value="0"
      aria-label="Chips loaded on worker ${slot}"><output>$0</output></label>`).join('')}</div>`;
  return `<section class="pvp game phase-${s.phase}" style="--player:${paint(me.color)}" aria-label="PVP betting arena">
    <header class="pvp-hud panel">
      <div class="bank" id="bank"><img src="/table-bank.webp" width="100" height="72" alt=""><span>Bank</span></div>
      <div class="pvp-question"><p class="eyebrow">Round ${s.round} of ${s.settings.rounds} · ${esc(s.question.category)}</p>
        <h1>${esc(s.question.prompt)}</h1></div>
      <ol class="pvp-scores" id="pvp-scores" aria-label="Scores"></ol>
      <div class="pvp-cash" id="my-cash"><span class="eyebrow">Your cash</span><strong id="pvp-cash"></strong><div id="pvp-piles" class="cash-piles"></div></div>
      <div class="round-clock pvp-clock"><div id="timer" role="timer" aria-label="Time remaining"></div></div>
    </header>
    <div class="pvp-stage"><div class="arena" id="arena">
      <div class="arena-keys" role="group" aria-label="Controls">${myBay === undefined ? 'Guess next round to send your workers in' : CONTROLS}</div>
      <div class="arena-mats">${mats}</div>
      <div class="arena-start"><span class="arena-start-label">Start · load chips here</span>${bays}</div>
      <canvas class="arena-canvas" aria-hidden="true"></canvas>
      <div class="arena-go" id="arena-go" data-step="" aria-hidden="true"><strong class="go-number" id="go-number"></strong>${myBay === undefined ? '' :
        `<div class="go-controls"><h2>Controls</h2><div class="go-chips">${CONTROLS}</div>
        <p>Drag a slider to load chips onto its worker. Each slider shows only while its worker is in the start row.</p></div>`}</div>${dock}
      <div class="pvp-reveal" id="pvp-reveal" hidden></div>
      <p id="arena-status" class="sr-only" role="status"></p>
    </div></div></section>`;
}

/**
 * Draws and drives the arena. `send` posts an arena input, `notify` shows a notice, `isMuted` reads the sound switch.
 * The server owns the arena: other workers are drawn slightly in the past between its frames, and the
 * player's own two are moved at once with the shared step and pulled back toward what the server reports.
 */
export function mountArena({ root, state: initial, send, notify, isMuted }) {
  const arenaEl = root.querySelector('#arena');
  const canvas = arenaEl.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const dock = arenaEl.querySelector('#arena-dock');
  const statusEl = arenaEl.querySelector('#arena-status');
  const goEl = arenaEl.querySelector('#arena-go');
  const numberEl = goEl.querySelector('#go-number');
  const me = initial.me;
  const mountedAt = performance.now();
  let state = initial;
  let view = initial.arena;
  let scene = readFrame(view, view.frame);
  let skew = Date.now() - initial.serverNow;
  let live = initial.phase === 'bet';
  let outro = null;
  let raf = 0;
  let lastPerf = mountedAt;
  let unit = 1;
  let held = [0, 0];
  let steeredAt = 0;
  let counted = null;
  let wasPlaying = false;
  const keys = new Set();
  const effects = [];
  const pending = [null, null];
  const promised = [null, null];
  const piles = new Map(scene.ground.map((pile) => [pile.id, mountedAt - 1_000]));
  const actors = new Map(scene.workers.map((worker) => [worker.id, {
    x: worker.x, y: worker.y, samples: [{ t: scene.t, x: worker.x, y: worker.y }], face: -Math.PI / 2, stride: 0, moving: 0,
    punch: null, hurtAt: -1e9, hopAt: -1e9, dizzyUntil: 0, trail: [], nudge: { x: 0, y: 0 }, cleared: false,
  }]));
  const mine = scene.workers.map((worker, index) => ({ worker, index })).filter(({ worker }) => worker.owner === me)
    .map(({ worker, index }) => ({ id: worker.id, index, slot: worker.slot, x: worker.x, y: worker.y, dir: null, target: null,
      stunUntil: worker.stunUntil, boostUntil: worker.boostUntil }));
  const local = new Map(mine.map((worker) => [worker.id, worker]));
  const serverNow = () => Date.now() - skew;
  const colorOf = (id) => paint(getPlayer(state, id)?.color);
  const play = (name) => sound(name, isMuted());
  const still = () => reduced();
  // The brawl is on only once the server's loading stage is over: until then nothing moves or punches.
  const playing = () => live && serverNow() >= scene.liveAt;

  function resize() {
    const rect = arenaEl.getBoundingClientRect();
    const density = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(rect.width * density));
    canvas.height = Math.max(1, Math.round(rect.height * density));
    unit = canvas.width / W;
  }
  const observer = new ResizeObserver(resize);
  observer.observe(arenaEl);
  resize();

  function effect(life, draw) {
    if (!still()) effects.push({ born: performance.now(), life, draw });
  }

  function floater(x, y, text, color) {
    effect(1_050, (k) => {
      ctx.globalAlpha = 1 - k ** 3;
      ctx.font = `800 17px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#0b1512';
      ctx.fillStyle = color;
      ctx.strokeText(text, x, y - 34 * easeOut(k));
      ctx.fillText(text, x, y - 34 * easeOut(k));
    });
  }

  function burst(x, y, color, size = 26) {
    effect(340, (k) => {
      ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = color;
      ctx.lineWidth = 3.2 * (1 - k) + .6;
      ctx.lineCap = 'round';
      for (let i = 0; i < 8; i += 1) {
        const angle = i * TAU / 8 + .3;
        const from = size * (.35 + .5 * easeOut(k));
        const to = size * (.6 + .85 * easeOut(k));
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(angle) * from, y + Math.sin(angle) * from);
        ctx.lineTo(x + Math.cos(angle) * to, y + Math.sin(angle) * to);
        ctx.stroke();
      }
    });
  }

  function ring(x, y, color, size = 34, life = 520) {
    effect(life, (k) => {
      ctx.globalAlpha = (1 - k) * .9;
      ctx.strokeStyle = color;
      ctx.lineWidth = 3 * (1 - k) + .5;
      ctx.beginPath();
      ctx.ellipse(x, y, size * easeOut(k), size * easeOut(k) * .62, 0, 0, TAU);
      ctx.stroke();
    });
  }

  // A stack of chips tossed along an arc: the landing spot is where the server already put them.
  function toss(from, to, chips, life = 460) {
    const layers = chipLayers(chips, 4);
    effect(life, (k) => {
      const x = lerp(from.x, to.x, k);
      const y = lerp(from.y, to.y, k) - Math.sin(k * Math.PI) * 46;
      ctx.globalAlpha = k > .85 ? (1 - k) / .15 : 1;
      layers.forEach((value, i) => drawChip(x, y - i * 4.2, value, 1 + Math.sin(k * Math.PI) * .25));
    });
  }

  function ellipse(x, y, rx, ry) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  }

  function drawChip(x, y, value, size = 1) {
    const { color } = chipStyles[value];
    ctx.fillStyle = tint(color, -.42);
    ellipse(x, y + 2.8 * size, 11 * size, 5 * size);
    ctx.fill();
    ctx.fillStyle = color;
    ellipse(x, y, 11 * size, 5 * size);
    ctx.fill();
    ctx.lineWidth = .9;
    ctx.strokeStyle = '#0a0f0dbb';
    ctx.stroke();
    ctx.setLineDash([3.2, 3.2]);
    ctx.lineWidth = 1.5 * size;
    ctx.strokeStyle = value === 100 ? '#c9a24a' : '#fff4d6';
    ellipse(x, y, 7.6 * size, 3.2 * size);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  /** Largest chips at the bottom. Returns the height drawn. */
  function drawStack(x, baseY, chips, size = 1) {
    const layers = chipLayers(chips, 9);
    layers.forEach((value, i) => drawChip(x, baseY - i * 4.2 * size, value, size));
    return layers.length * 4.2 * size;
  }

  function label(x, y, text, ink = '#fff6dc', paper = '#0b1512d9', size = 11) {
    ctx.font = `800 ${size}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const width = ctx.measureText(text).width + size * .9;
    const height = size * 1.4;
    ctx.fillStyle = paper;
    ctx.beginPath();
    ctx.roundRect(x - width / 2, y - height / 2, width, height, height / 2);
    ctx.fill();
    ctx.fillStyle = ink;
    ctx.fillText(text, x, y + .5);
    ctx.textBaseline = 'alphabetic';
  }

  function star(x, y, size, turn) {
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const reach = i % 2 ? size * .45 : size;
      const angle = turn + i * Math.PI / 5;
      ctx.lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach);
    }
    ctx.closePath();
  }

  function drawBoost(boost, perf) {
    const pulse = still() ? 0 : Math.sin(perf / 260 + boost.id);
    const glow = ctx.createRadialGradient(boost.x, boost.y, 2, boost.x, boost.y, 34 + pulse * 4);
    glow.addColorStop(0, '#fff3a6ee');
    glow.addColorStop(.35, '#ffd23f77');
    glow.addColorStop(1, '#ffd23f00');
    ctx.fillStyle = glow;
    ellipse(boost.x, boost.y, 38, 38);
    ctx.fill();
    ctx.save();
    ctx.translate(boost.x, boost.y);
    ctx.rotate(still() ? 0 : perf / 900);
    ctx.setLineDash([7, 6]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#fff6c9';
    ellipse(0, 0, RULES.boostRadius + 3, RULES.boostRadius + 3);
    ctx.stroke();
    ctx.restore();
    ctx.setLineDash([]);
    const size = 1 + pulse * .08;
    ctx.save();
    ctx.translate(boost.x, boost.y);
    ctx.scale(size, size);
    ctx.beginPath();
    for (const [x, y] of [[3, -13], [-8, 2], [-1, 2], [-4, 13], [8, -3], [1, -3]]) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fillStyle = '#ffdf3a';
    ctx.strokeStyle = '#5a3b00';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  }

  function drawPile(pile, perf) {
    const seen = piles.get(pile.id) ?? perf;
    const pop = still() ? 1 : easeOut(clamp01((perf - seen) / 260));
    if (pop <= 0) return;
    ctx.fillStyle = '#00000044';
    ellipse(pile.x, pile.y + 5, 15 * pop, 6 * pop);
    ctx.fill();
    const height = drawStack(pile.x, pile.y, pile.chips, pop);
    if (!still()) {
      const twinkle = (Math.sin(perf / 300 + pile.id * 1.7) + 1) / 2;
      ctx.globalAlpha = twinkle * .9;
      ctx.fillStyle = '#fff8cf';
      star(pile.x + 11, pile.y - height - 3, 3.6, perf / 500);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    label(pile.x, pile.y + 17, cash(pile.chips));
  }

  function drawWorker(worker, actor, now, perf) {
    const color = colorOf(worker.owner);
    const own = worker.owner === me;
    const dizzy = now < actor.dizzyUntil;
    const stunned = now < worker.stunUntil;
    const sprint = now < worker.boostUntil;
    const hurt = clamp01(1 - (perf - actor.hurtAt) / 280);
    const hop = clamp01((perf - actor.hopAt) / 900);
    const lift = Math.sin(actor.stride) ** 2 * 3 * actor.moving + (hop < 1 ? Math.abs(Math.sin(hop * TAU)) * 16 * (1 - hop) : 0);
    const x = actor.x + (hurt ? Math.sin(perf / 16) * 4.5 * hurt : 0);
    const y = actor.y - lift;
    const convoy = outro && convoyProgress(perf) > 0 && convoyProgress(perf) < 1;

    for (const [i, point] of actor.trail.entries()) {
      const age = (perf - point.at) / 340;
      ctx.globalAlpha = (1 - age) * .3;
      ctx.fillStyle = i % 2 ? '#fff1a8' : color;
      ellipse(point.x, point.y, R * (1 - age * .55), R * (1 - age * .55));
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.fillStyle = '#00000052';
    ellipse(actor.x, actor.y + R * .82, R * (.98 - lift * .012), R * .36);
    ctx.fill();
    if (sprint) {
      ctx.strokeStyle = '#ffe36a';
      ctx.lineWidth = 2.5;
      ctx.globalAlpha = .55 + (still() ? 0 : Math.sin(perf / 90) * .25);
      ellipse(actor.x, actor.y + R * .82, R * 1.25, R * .5);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (own) {
      ctx.strokeStyle = '#ffd95a';
      ctx.lineWidth = 2.2;
      ellipse(actor.x, actor.y + R * .82, R * 1.08, R * .42);
      ctx.globalAlpha = .4;
      ctx.stroke();
      const ready = live ? clamp01(1 - (worker.punchReadyAt - now) / RULES.punchCooldownMs) : 1;
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.ellipse(actor.x, actor.y + R * .82, R * 1.08, R * .42, 0, -Math.PI / 2, -Math.PI / 2 + TAU * ready);
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(x, y);
    if (dizzy && !still()) ctx.rotate(Math.sin(perf / 95) * .2);
    else if (actor.moving > .05) ctx.rotate(Math.sin(actor.stride) * .07 * actor.moving);
    const squash = 1 + Math.sin(actor.stride * 2) * .035 * actor.moving - hurt * .1;
    ctx.scale(2 - squash, squash);

    const step = Math.sin(actor.stride) * 5 * actor.moving;
    ctx.fillStyle = tint(color, -.55);
    for (const side of [-1, 1]) {
      ellipse(side * 8 + Math.cos(actor.face) * step * side, R * .78 + Math.sin(actor.face) * step * side * .4, 6, 3.6);
      ctx.fill();
    }

    const swing = actor.punch ? (perf - actor.punch.at) / 300 : 1;
    for (const side of [-1, 1]) {
      let angle = actor.face + side * 1.2;
      let reach = R + 2;
      if (side === 1 && swing < 1) {
        const out = swing < .35 ? easeOut(swing / .35) : 1 - ease((swing - .35) / .65);
        angle = lerp(angle, actor.punch.angle, clamp01(out * 1.6));
        reach += 26 * out;
        if (out > .2) {
          ctx.strokeStyle = '#ffffffaa';
          ctx.lineWidth = 3 * out;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(0, 0, reach - 4, actor.punch.angle - .55, actor.punch.angle + .1);
          ctx.stroke();
        }
      }
      ctx.fillStyle = tint(color, .3);
      ctx.strokeStyle = tint(color, -.6);
      ctx.lineWidth = 2;
      ellipse(Math.cos(angle) * reach, Math.sin(angle) * reach * .9, 6.4, 6.4);
      ctx.fill();
      ctx.stroke();
    }

    const body = ctx.createRadialGradient(-6, -8, 2, 0, 0, R);
    body.addColorStop(0, tint(color, .42));
    body.addColorStop(.6, color);
    body.addColorStop(1, tint(color, -.28));
    ctx.fillStyle = body;
    ellipse(0, 0, R, R);
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = tint(color, -.62);
    ctx.stroke();

    ctx.fillStyle = '#fffdf4';
    ellipse(0, 1.5, R * .58, R * .58);
    ctx.fill();
    ctx.font = `900 19px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#14201b';
    ctx.fillText(String(worker.slot), 0, 2.5);
    ctx.textBaseline = 'alphabetic';

    for (const side of [-1, 1]) {
      const angle = actor.face + side * .42;
      const ex = Math.cos(angle) * R * .78;
      const ey = Math.sin(angle) * R * .78;
      if (dizzy || stunned) {
        ctx.strokeStyle = '#14201b';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(ex - 2.6, ey - 2.6);
        ctx.lineTo(ex + 2.6, ey + 2.6);
        ctx.moveTo(ex + 2.6, ey - 2.6);
        ctx.lineTo(ex - 2.6, ey + 2.6);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#ffffff';
        ellipse(ex, ey, 3.7, 3.7);
        ctx.fill();
        ctx.fillStyle = '#14201b';
        ellipse(ex + Math.cos(actor.face) * 1.2, ey + Math.sin(actor.face) * 1.2, 1.8, 1.8);
        ctx.fill();
      }
    }
    if (hurt) {
      ctx.globalAlpha = hurt * .75;
      ctx.fillStyle = '#ffffff';
      ellipse(0, 0, R, R);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    if (now < worker.immuneUntil) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(still() ? 0 : perf / 140);
      ctx.setLineDash([6, 5]);
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = '#e8fbff';
      ellipse(0, 0, R + 6, R + 6);
      ctx.stroke();
      ctx.restore();
      ctx.setLineDash([]);
    }
    if (convoy) {
      const shimmer = still() ? 0 : perf / 420 + actor.x / 90;
      ctx.fillStyle = '#ffe58a1f';
      ctx.strokeStyle = '#ffe58acc';
      ctx.lineWidth = 2;
      ellipse(x, y, R + 9, R + 9);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#fffbe6';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(x, y, R + 9, shimmer, shimmer + .9);
      ctx.stroke();
    }

    const carried = actor.cleared ? 0 : worker.chips;
    let top = y - R - 6;
    if (compareCash(carried, 0) > 0) {
      top -= drawStack(x, top, carried);
      label(x, top - 9, cash(carried));
      top -= 18;
    }
    if (dizzy) {
      for (let i = 0; i < 3; i += 1) {
        const turn = (still() ? 0 : perf / 230) + i * TAU / 3;
        ctx.fillStyle = '#ffe14d';
        ctx.strokeStyle = '#6b4a00';
        ctx.lineWidth = 1.2;
        star(x + Math.cos(turn) * 16, top - 4 + Math.sin(turn) * 5, 5.2, turn);
        ctx.fill();
        ctx.stroke();
      }
    }
    if (own && live && (!playing() || perf - mountedAt < 6_000)) label(x, actor.y + R + 15, worker.slot === 1 ? 'YOU · WASD' : 'YOU · RIGHT CLICK', '#14201b', '#ffd95af2');
  }

  function drawTarget(perf) {
    const second = mine.find((worker) => worker.target);
    if (!second || !live) return;
    const { target } = second;
    const actor = actors.get(second.id);
    const pulse = still() ? 0 : (perf % 900) / 900;
    ctx.strokeStyle = colorOf(me);
    ctx.setLineDash([5, 7]);
    ctx.lineWidth = 1.6;
    ctx.globalAlpha = .55;
    ctx.beginPath();
    ctx.moveTo(actor.x, actor.y);
    ctx.lineTo(target.x, target.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1 - pulse * .6;
    ctx.lineWidth = 2.4;
    ellipse(target.x, target.y, 9 + pulse * 9, (9 + pulse * 9) * .62);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#fffdf4';
    ellipse(target.x, target.y, 3, 2);
    ctx.fill();
  }

  const convoyProgress = (perf) => outro ? (perf - outro.t0 - outro.hold) / (MUSTER_MS + MARCH_MS) : 0;

  // The march home: everyone forms one rank across the arena, then walks down to their bays in step.
  function convoyPosition(worker, perf) {
    const from = outro.from.get(worker.id);
    const t = perf - outro.t0 - outro.hold;
    if (t <= 0) return from;
    if (inStartRow(from)) {
      const k = ease(clamp01(t / MUSTER_MS));
      return { x: lerp(from.x, worker.home.x, k), y: lerp(from.y, worker.home.y, k) };
    }
    if (t < MUSTER_MS) {
      const k = ease(t / MUSTER_MS);
      return { x: lerp(from.x, worker.home.x, k), y: lerp(from.y, RANK_Y, k) };
    }
    return { x: worker.home.x, y: lerp(RANK_Y, worker.home.y, ease(clamp01((t - MUSTER_MS) / MARCH_MS))) };
  }

  function sample(samples, at) {
    if (at <= samples[0].t) return samples[0];
    for (let i = 1; i < samples.length; i += 1) {
      const next = samples[i];
      if (at > next.t) continue;
      const prev = samples[i - 1];
      const k = (at - prev.t) / (next.t - prev.t);
      return { x: lerp(prev.x, next.x, k), y: lerp(prev.y, next.y, k) };
    }
    return samples.at(-1);
  }

  function settleBets(perf) {
    outro.settled = true;
    const winner = state.result?.winningSlotId;
    const odds = state.board.find((slot) => slot.id === winner)?.odds ?? 0;
    for (const worker of scene.workers) {
      if (!worker.mat) continue;
      const actor = actors.get(worker.id);
      if (worker.mat === winner) {
        actor.hopAt = perf;
        floater(actor.x, actor.y - R - 26, '+' + cash(moneyValue((BigInt(BASE_VALUE) + BigInt(worker.chips)) * BigInt(odds))), '#ffe36a');
        ring(actor.x, actor.y + R * .8, '#ffe36a', 46);
      } else if (compareCash(worker.chips, 0) > 0) {
        actor.cleared = true;
        toss({ x: actor.x, y: actor.y - R - 8 }, { x: actor.x, y: actor.y - 130 }, worker.chips, 620);
        floater(actor.x, actor.y - R - 26, '−' + cash(worker.chips), '#ff9d9d');
      }
    }
  }

  function syncCountdown(now) {
    const left = scene.liveAt - now;
    const step = !live ? null : left > 0 ? Math.min(COUNTDOWN, Math.ceil(left / 1_000)) : left > -GO_MS ? 0 : null;
    if (step === counted) return;
    counted = step;
    goEl.dataset.step = step ?? '';
    if (step === null) return;
    numberEl.textContent = step === 0 ? 'GO!' : String(step);
    play(step === 0 ? 'go' : 'count');
    if (still()) return;
    numberEl.animate([
      { transform: 'scale(1.9)', opacity: 0 },
      { transform: 'scale(1)', opacity: 1, offset: .22 },
      { transform: 'scale(.92)', opacity: 1, offset: .75 },
      { transform: step === 0 ? 'scale(1.5)' : 'scale(.7)', opacity: 0 },
    ], { duration: step === 0 ? GO_MS : 1_000, easing: 'ease-out', fill: 'both' });
  }

  function frameLoop(perf) {
    raf = requestAnimationFrame(frameLoop);
    const dt = Math.min(80, perf - lastPerf);
    lastPerf = perf;
    const now = serverNow();
    const go = playing();
    if (go !== wasPlaying) {
      wasPlaying = go;
      if (go) steer();
    }
    syncCountdown(now);
    // Repeats a held direction so a reconnect cannot leave the server walking a different way.
    if (go && (held[0] || held[1]) && perf - steeredAt > 1_000) {
      steeredAt = perf;
      send({ d: held });
    }
    if (outro && !outro.settled && perf - outro.t0 >= Math.min(ANSWER_MS, outro.hold)) settleBets(perf);

    for (const worker of scene.workers) {
      const actor = actors.get(worker.id);
      const own = local.get(worker.id);
      let spot;
      if (outro) spot = convoyPosition(worker, perf);
      else if (own) {
        if (go) moveWorker(own, dt, now);
        const fade = Math.exp(-dt / 80);
        actor.nudge.x *= fade;
        actor.nudge.y *= fade;
        spot = { x: own.x + actor.nudge.x, y: own.y + actor.nudge.y };
      } else spot = sample(actor.samples, now - INTERP_MS);
      const dx = spot.x - actor.x;
      const dy = spot.y - actor.y;
      const moved = Math.hypot(dx, dy);
      const walking = dt > 0 && moved / dt * 1_000 > 8;
      if (walking && now >= worker.stunUntil) {
        let turn = Math.atan2(dy, dx) - actor.face;
        turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        actor.face += turn * Math.min(1, dt / 90);
        actor.stride += moved * .19;
      }
      actor.moving += ((walking ? 1 : 0) - actor.moving) * Math.min(1, dt / 110);
      actor.x = spot.x;
      actor.y = spot.y;
      actor.trail = actor.trail.filter((point) => perf - point.at < 340);
      if (live && walking && now < worker.boostUntil && !still() && perf - (actor.trail.at(-1)?.at ?? 0) > 34) {
        actor.trail.push({ x: actor.x, y: actor.y, at: perf });
      }
    }

    ctx.setTransform(unit, 0, 0, unit, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (live) for (const boost of scene.boosts) drawBoost(boost, perf);
    for (const pile of scene.ground) drawPile(pile, perf);
    drawTarget(perf);
    for (const worker of [...scene.workers].sort((a, b) => actors.get(a.id).y - actors.get(b.id).y)) {
      drawWorker(worker, actors.get(worker.id), now, perf);
    }
    for (let i = effects.length - 1; i >= 0; i -= 1) {
      const item = effects[i];
      const k = (perf - item.born) / item.life;
      if (k >= 1) effects.splice(i, 1);
      else if (k >= 0) {
        ctx.save();
        item.draw(k);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
    if (outro && !still()) {
      const k = convoyProgress(perf);
      if (k > 0 && k < 1) {
        ctx.globalAlpha = Math.min(1, k * 6, (1 - k) * 6);
        label(W / 2, ARENA.startTop - 22, 'PROTECTED CONVOY · NO HITS', '#14201b', '#ffe58aee', 17);
        ctx.globalAlpha = 1;
      }
    }
  }

  function showEvent(event, next) {
    const worker = next.workers[event.by];
    const actor = actors.get(worker.id);
    const own = worker.owner === me;
    if (event.type === 'punch') {
      const target = next.workers[event.on];
      const victim = target && actors.get(target.id);
      const angle = victim ? Math.atan2(victim.y - actor.y, victim.x - actor.x) : actor.face;
      if (!actor.punch || performance.now() - actor.punch.at > 320) actor.punch = { at: performance.now(), angle };
      else actor.punch.angle = angle;
      if (own || target?.owner === me) play(event.outcome === 'whiff' ? 'punch' : event.outcome === 'stun' ? 'stun' : 'hit');
      if (!victim) return;
      if (event.outcome === 'immune') {
        ring(victim.x, victim.y, '#e8fbff', 30, 300);
        return;
      }
      victim.hurtAt = performance.now();
      burst(lerp(actor.x, victim.x, .7), lerp(actor.y, victim.y, .7), event.outcome === 'stun' ? '#ffe14d' : '#ffffff', event.outcome === 'stun' ? 34 : 24);
      if (event.outcome === 'stun') victim.dizzyUntil = target.stunUntil;
      if (target.owner !== me) return;
      shake(root);
      const offMat = event.outcome === 'shove' && scene.workers[event.on].mat && !target.mat;
      notify(event.outcome === 'stun' ? `Worker ${target.slot} is stunned!` : offMat ? `Worker ${target.slot} was knocked off the mat!` :
        event.outcome === 'shove' ? `Worker ${target.slot} was shoved` : `Worker ${target.slot} was hit!`);
    } else if (event.type === 'drop') {
      toss({ x: actor.x, y: actor.y - R - 8 }, event, event.chips);
      floater(actor.x, actor.y - R - 22, '−' + cash(event.chips), '#ff9d9d');
      if (own) {
        notify(`Worker ${worker.slot} was stunned and dropped ${cash(event.chips)}`);
        play('drop');
      }
    } else if (event.type === 'pickup') {
      toss(event, { x: actor.x, y: actor.y - R - 8 }, event.chips, 320);
      floater(actor.x, actor.y - R - 22, '+' + cash(event.chips), '#a6f5c2');
      if (own) play('pickup');
    } else if (event.type === 'boost') {
      ring(event.x, event.y, '#ffe36a', 44);
      burst(event.x, event.y, '#fff1a8', 30);
      floater(actor.x, actor.y - R - 22, 'SPRINT!', '#ffe36a');
      if (own) play('boost');
    }
  }

  function reconcile(next) {
    for (const own of mine) {
      const server = next.workers[own.index];
      own.stunUntil = server.stunUntil;
      own.boostUntil = server.boostUntil;
      const dx = server.x - own.x;
      const dy = server.y - own.y;
      if (Math.hypot(dx, dy) > SNAP) {
        const actor = actors.get(own.id);
        actor.nudge.x += own.x - server.x;
        actor.nudge.y += own.y - server.y;
        own.x = server.x;
        own.y = server.y;
      } else {
        own.x += dx * .18;
        own.y += dy * .18;
      }
    }
  }

  function syncHud() {
    const player = getPlayer(state, me);
    const spare = live ? subCash(player.bank, scene.loaded[me] ?? 0) : player.bank;
    const value = root.querySelector('#pvp-cash');
    if (value.dataset.amount !== String(spare)) {
      value.dataset.amount = spare;
      value.textContent = cash(spare);
      root.querySelector('#pvp-piles').innerHTML = pile(spare, 3);
    }
    const standing = new Map(mine.map((own) => [scene.workers[own.index].mat, own.slot]));
    for (const mat of arenaEl.querySelectorAll('.pvp-mat')) mat.classList.toggle('held', live && standing.has(mat.dataset.slot));
    const summary = mine.map((own) => {
      const worker = scene.workers[own.index];
      const card = state.board.find((slot) => slot.id === worker.mat);
      const place = !card ? (inStartRow(worker) ? 'in the start row' : 'on the floor') :
        'on ' + (card.value === null ? 'all too high' : answerValue(card.value, state.question?.unit));
      return `Worker ${own.slot} ${place} with ${cash(worker.chips)}.`;
    }).join(' ');
    if (statusEl.textContent !== summary) statusEl.textContent = summary;
  }

  // What a slider treats as already on the worker: the server's count, or a load just sent that no frame has confirmed yet.
  function carried(own) {
    const chips = BigInt(scene.workers[own.index].chips);
    const promise = promised[own.slot - 1];
    if (promise && (promise.chips <= chips || performance.now() - promise.at > 800)) promised[own.slot - 1] = null;
    return promised[own.slot - 1]?.chips ?? chips;
  }

  // A slider exists only while its worker stands in the start row, so there is no locked state to show.
  function syncDock() {
    if (!dock) return;
    const bank = BigInt(getPlayer(state, me).bank);
    dock.classList.toggle('closed', !live);
    let shown = 0;
    for (const own of mine) {
      const worker = scene.workers[own.index];
      const control = dock.querySelector(`[data-slot="${own.slot}"]`);
      const input = control.querySelector('input');
      const chips = carried(own);
      const spare = bank - BigInt(scene.loaded[me] ?? 0) - (chips - BigInt(worker.chips));
      const units = (amount) => Number(amount / BigInt(BASE_VALUE));
      const open = inStartRow(own);
      const waiting = pending[own.slot - 1];
      input.max = Math.max(1, units(chips + spare));
      if (waiting === null) input.value = units(chips);
      const shut = spare <= 0n;
      // A hidden or disabled control that keeps focus would swallow the movement keys.
      if ((shut || !open) && document.activeElement === input) input.blur();
      input.disabled = shut;
      control.inert = !open;
      control.classList.toggle('away', !open);
      if (open) shown += 1;
      control.style.setProperty('--loaded', units(chips) / Number(input.max));
      control.querySelector('output').textContent = waiting !== null && waiting > chips ? cash(String(chips)) + ' → ' + cash(String(waiting)) :
        cash(String(chips));
    }
    dock.classList.toggle('empty', shown === 0);
  }

  function renderScores() {
    const changes = new Map(state.result?.results.map((result) => [result.id, BigInt(result.change)]));
    const html = [...state.players].sort((a, b) => compareCash(b.bank, a.bank)).map((p) => {
      const change = changes.get(p.id);
      return `<li data-player="${esc(p.id)}" style="--player:${paint(p.color)}" class="${p.id === me ? 'me' : ''}${p.online ? '' : ' away'}">
        <b>${esc(p.name)}</b><span>${cash(p.bank)}</span>${change === undefined ? '' :
          `<small class="round-change ${change > 0n ? 'profit' : change < 0n ? 'loss' : 'even'}">${change < 0n ? '−' : '+'}${cash(String(change < 0n ? -change : change))}</small>`}</li>`;
    }).join('');
    const list = root.querySelector('#pvp-scores');
    if (list.dataset.rendered !== html) {
      list.dataset.rendered = html;
      list.innerHTML = html;
    }
  }

  function steer() {
    const first = mine.find((own) => own.slot === 1);
    const x = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
    const y = (keys.has('KeyS') ? 1 : 0) - (keys.has('KeyW') ? 1 : 0);
    if (!first || !playing() || (x === held[0] && y === held[1])) return;
    held = [x, y];
    steeredAt = performance.now();
    const length = Math.hypot(x, y);
    first.dir = length ? { x: x / length, y: y / length } : null;
    send({ d: held });
  }

  function punch(slot) {
    const own = mine.find((candidate) => candidate.slot === slot);
    if (!own || !playing()) return;
    const now = serverNow();
    const worker = scene.workers[own.index];
    if (now < worker.stunUntil || now < worker.punchReadyAt - INTERP_MS) return;
    send({ p: 1 << (slot - 1) });
    const actor = actors.get(own.id);
    let angle = actor.face;
    let nearest = RULES.punchRadius * 1.3;
    for (const rival of scene.workers) {
      const other = actors.get(rival.id);
      const distance = Math.hypot(other.x - actor.x, other.y - actor.y);
      if (rival.owner !== me && distance < nearest) [nearest, angle] = [distance, Math.atan2(other.y - actor.y, other.x - actor.x)];
    }
    actor.punch = { at: performance.now(), angle };
  }

  function onKey(event) {
    if (!live || !mine.length || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target.closest?.('input:not([type="range"]), textarea, select, dialog')) return;
    if (event.code === 'Space') {
      event.preventDefault();
      if (event.type === 'keydown' && !event.repeat) punch(1);
    } else if (['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(event.code)) {
      event.preventDefault();
      if (event.type === 'keydown') keys.add(event.code);
      else keys.delete(event.code);
      steer();
    }
  }

  function release() {
    keys.clear();
    steer();
  }

  function onPointer(event) {
    if (!live || !mine.length || event.target.closest(NO_CLICK)) return;
    const action = pointerAction(event);
    if (!action || !playing()) return;
    if (action === 'punch') {
      punch(2);
      return;
    }
    const second = mine.find((own) => own.slot === 2);
    const rect = arenaEl.getBoundingClientRect();
    const target = {
      x: Math.min(W - R, Math.max(R, (event.clientX - rect.left) / rect.width * W)),
      y: Math.min(H - R, Math.max(R, (event.clientY - rect.top) / rect.height * H)),
    };
    second.target = target;
    send({ t: [Math.round(target.x), Math.round(target.y)] });
    ring(target.x, target.y, colorOf(me), 22, 380);
  }

  function onLoad(event) {
    const control = event.target.closest('.load');
    if (!control || !live) return;
    const index = Number(control.dataset.slot) - 1;
    const own = mine.find((candidate) => candidate.slot === index + 1);
    if (!inStartRow(own)) return;
    const chips = carried(own);
    const wanted = BigInt(event.target.value) * BigInt(BASE_VALUE);
    pending[index] = wanted > chips ? wanted : chips;
    if (event.type === 'change') {
      if (pending[index] > chips) {
        const loads = [null, null];
        loads[index] = moneyValue(pending[index]);
        send({ l: loads });
        promised[index] = { chips: pending[index], at: performance.now() };
        play('chip');
      }
      pending[index] = null;
    }
    syncDock();
  }

  const noMenu = (event) => event.preventDefault();
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKey);
  window.addEventListener('blur', release);
  arenaEl.addEventListener('pointerdown', onPointer);
  arenaEl.addEventListener('contextmenu', noMenu);
  dock?.addEventListener('input', onLoad);
  dock?.addEventListener('change', onLoad);
  // The e2e suite reads the arena through this, since the canvas has no DOM to inspect.
  arenaEl.inspect = () => ({ live, loading: live && serverNow() < scene.liveAt, liveAt: scene.liveAt, now: serverNow(), t: scene.t, convoy: convoyProgress(performance.now()), loaded: scene.loaded, boosts: scene.boosts, ground: scene.ground,
    workers: scene.workers.map((worker) => ({ ...worker, drawn: { x: actors.get(worker.id).x, y: actors.get(worker.id).y } })) });

  function startConvoy(animate) {
    live = false;
    release();
    for (const own of mine) own.dir = own.target = null;
    const from = new Map(scene.workers.map((worker) => [worker.id, { x: actors.get(worker.id).x, y: actors.get(worker.id).y }]));
    outro = animate && !still() ? { t0: performance.now(), hold: HOLD_MS, from, settled: false }
      : { t0: -1e9, hold: 0, from, settled: true };
    if (!animate || still()) for (const worker of scene.workers) actors.get(worker.id).cleared = true;
  }

  renderScores();
  syncHud();
  syncDock();
  if (!live) startConvoy(false);
  raf = requestAnimationFrame(frameLoop);

  return {
    round: view.round,
    frame(frame) {
      if (!live) return;
      skew = Math.min(skew, Date.now() - frame.t);
      const next = readFrame(view, frame);
      const perf = performance.now();
      for (const worker of next.workers) {
        const { samples } = actors.get(worker.id);
        samples.push({ t: frame.t, x: worker.x, y: worker.y });
        if (samples.length > 12) samples.shift();
      }
      for (const pile of next.ground) if (!piles.has(pile.id)) piles.set(pile.id, perf + 240);
      reconcile(next);
      for (const event of next.events) showEvent(event, next);
      scene = next;
      syncHud();
      syncDock();
    },
    update(next) {
      const wasLive = live;
      state = next;
      if (next.arena) view = next.arena;
      if (wasLive && next.phase !== 'bet') {
        const before = scene;
        scene = readFrame(view, view.frame);
        const perf = performance.now();
        for (const [i, worker] of scene.workers.entries()) {
          const spilled = !worker.mat && compareCash(before.workers[i].chips, 0) > 0;
          if (!spilled) continue;
          const actor = actors.get(worker.id);
          toss({ x: actor.x, y: actor.y - R - 8 }, { x: actor.x, y: actor.y }, before.workers[i].chips, 420);
          floater(actor.x, actor.y - R - 22, 'Spilled ' + cash(before.workers[i].chips), '#ff9d9d');
        }
        for (const pile of scene.ground) if (!piles.has(pile.id)) piles.set(pile.id, perf + 300);
        startConvoy(true);
        play('whistle');
        root.querySelector('.pvp').className = 'pvp game phase-' + next.phase;
      }
      renderScores();
      syncHud();
      syncDock();
    },
    destroy() {
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      window.removeEventListener('blur', release);
    },
  };
}
