// Dev harness for the globe (globe.html in the bench folder, never in public/): a real base game driven by a
// weighted-random bot, a tiny stand-in for the animation director, buttons that reach every visual the renderer
// offers, and a full-board stress case with a frame-time probe (globeHarness.crowd, globeHarness.measure).
import { CITY_BY_ID, DISEASES } from '../../data/map.ts';
import type { CityId, Disease } from '../../data/map.ts';
import { createGame, legalActions, reduce, viewFor } from '../../engine/base.ts';
import type { ActionOption, GameEvent, GameState } from '../../engine/types.ts';
import type { FlashKind, GlobeCtx } from './api.ts';
import { roleColour } from './colors.ts';
import { mountGlobe } from './index.ts';

type ArcKind = 'drive' | 'direct' | 'charter' | 'shuttle' | 'airlift' | 'outbreak';
const WEIGHT: Record<string, number> = {
  cure: 60, treat: 14, buildStation: 3, drive: 8, directFlight: 3, charterFlight: 1.5, shuttleFlight: 3, share: 3, endActions: 1.2, proceed: 1, discard: 1,
};
const VIA: Record<string, ArcKind> = { drive: 'drive', directFlight: 'direct', charterFlight: 'charter', shuttleFlight: 'shuttle', airlift: 'airlift', dispatch: 'direct', opsMove: 'charter' };

let seed = 20261201;
const rnd = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

let g: GameState = createGame({
  mode: 'base', seed, epidemics: 5,
  players: [{ id: 'p1', name: 'Ana' }, { id: 'p2', name: 'Ben' }, { id: 'p3', name: 'Cy' }, { id: 'p4', name: 'Di' }],
});
let picked: CityId | null = null;
let showTargets = true;
let cardPulses = new Map<CityId, string>();
const holdCubes = new Map<CityId, Partial<Record<Disease, number>>>();
let busy = false;

const host = document.getElementById('globe')!;
const status = document.getElementById('status')!;
const logEl = document.getElementById('log')!;
const hoverEl = document.getElementById('hover')!;

const globe = mountGlobe(host, {
  onCity(city) {
    const v = viewFor(g, g.turn.player);
    const moves = v.options.filter((o) => 'to' in o.action && o.action.to === city && ['drive', 'directFlight', 'charterFlight', 'shuttleFlight'].includes(o.action.t));
    if (picked === city && moves.length) {
      void apply(g.turn.player, moves.find((o) => o.action.t === 'drive') ?? moves[0]!);
    } else {
      picked = picked === city ? null : city;
      draw();
    }
  },
  onHover(city) {
    hoverEl.textContent = city ? `hover: ${CITY_BY_ID[city].name}` : '';
  },
});
host.addEventListener('globe:hover', (e) => {
  const d = (e as CustomEvent).detail as { player: string | null } | null;
  if (d?.player) {
    const p = g.players.find((q) => q.id === d.player)!;
    hoverEl.textContent = `hover: ${p.name} (${p.role})`;
  }
});

function ctx(): GlobeCtx {
  const v = viewFor(g, g.turn.player);
  const targets = new Set<CityId>();
  if (showTargets) for (const o of v.options) if ('to' in o.action && ['drive', 'directFlight', 'charterFlight', 'shuttleFlight'].includes(o.action.t)) targets.add(o.action.to as CityId);
  return { targets, picked, cardPulses, holdCubes };
}

function draw(): void {
  globe.update(viewFor(g, g.turn.player), ctx());
  const p = g.players.find((q) => q.id === g.turn.player)!;
  status.textContent = `${p.name} (${p.role}) ${g.turn.phase}, ${g.turn.actionsLeft} actions | outbreaks ${g.outbreaks}/8 | ${g.status}`;
}

function choose(state: GameState): { actor: string; option: ActionOption } | null {
  for (const actor of [state.turn.player, ...state.players.map((p) => p.id)]) {
    const opts = legalActions(state, actor);
    if (!opts.length) continue;
    const total = opts.reduce((s, o) => s + (WEIGHT[o.action.t] ?? 0.5), 0);
    let r = rnd() * total;
    for (const o of opts) {
      r -= WEIGHT[o.action.t] ?? 0.5;
      if (r <= 0) return { actor, option: o };
    }
    return { actor, option: opts[opts.length - 1]! };
  }
  return null;
}

/** Stand-in for the table's animation director: arcs first, then the new board, then city flashes in order. */
async function play(events: GameEvent[], next: GameState): Promise<void> {
  const d = (e: GameEvent, k: string) => e.data?.[k] as string | undefined;
  for (const e of events.filter((x) => x.tag === 'move')) {
    await globe.arc(d(e, 'from') as CityId, d(e, 'to') as CityId, VIA[d(e, 'via') ?? 'drive'] ?? 'drive');
  }
  g = next;
  picked = null;
  draw();
  for (const e of events) {
    const city = d(e, 'city') as CityId | undefined;
    if (!city) continue;
    if (e.tag === 'outbreak') {
      globe.flash(city, 'outbreak', d(e, 'disease'));
      const cause = d(e, 'cause') as CityId | undefined;
      if (cause) await globe.arc(cause, city, 'outbreak');
    } else if (e.tag === 'epidemic' && d(e, 'step') === 'infect') globe.flash(city, 'epidemic');
    else if (e.tag === 'cubes' && d(e, 'source') !== 'setup') globe.flash(city, 'infect', d(e, 'disease'));
    else if (e.tag === 'treat') globe.flash(city, 'treat', d(e, 'disease'));
    else if (e.tag === 'station') globe.flash(city, 'station');
  }
  for (const e of events.filter((x) => x.tag === 'cure')) {
    const who = g.players.find((p) => p.id === d(e, 'player'));
    if (who) globe.flash(who.city, 'cure', d(e, 'disease'));
  }
}

async function apply(actor: string, option: ActionOption): Promise<boolean> {
  const res = reduce(g, actor, option.action);
  if (!res.ok) return false;
  logEl.textContent = res.events.map((e) => e.text).slice(-3).join('  ');
  await play(res.events, res.state);
  return true;
}

async function step(): Promise<boolean> {
  if (g.status !== 'playing' || busy) return false;
  const c = choose(g);
  if (!c) return false;
  busy = true;
  try { return await apply(c.actor, c.option); } finally { busy = false; }
}

/** Fast-forward without animation until `pred` matches an action's events. */
function runUntil(pred: (evs: GameEvent[]) => boolean, max = 800): void {
  for (let i = 0; i < max && g.status === 'playing'; i++) {
    const c = choose(g);
    if (!c) break;
    const res = reduce(g, c.actor, c.option.action);
    if (!res.ok) break;
    g = res.state;
    if (pred(res.events)) { logEl.textContent = res.events.map((e) => e.text).slice(-3).join('  '); break; }
  }
  draw();
}

/** Harness-only board edit so every infection level, a crowded city and stations are on screen at once. */
function showcase(): void {
  const set = (c: CityId, cubes: Partial<Record<Disease, number>>) => { for (const d of DISEASES) g.cities[c].cubes[d] = cubes[d] ?? 0; };
  g = structuredClone(g);
  set('paris', { blue: 3 });
  set('essen', { blue: 1 });
  set('london', { blue: 2 });
  set('istanbul', { black: 2, blue: 1 });
  set('cairo', { black: 1 });
  set('delhi', { black: 3, red: 1 });
  set('kolkata', { black: 1 });
  set('tokyo', { red: 3, blue: 2 });
  set('shanghai', { red: 2 });
  set('lagos', { yellow: 2 });
  set('saoPaulo', { yellow: 1 });
  set('mexicoCity', { yellow: 3 });
  set('chicago', { blue: 1, yellow: 1, black: 1, red: 1 });
  set('newYork', {});
  for (const c of ['paris', 'hongKong', 'atlanta'] as CityId[]) g.cities[c].structures.researchStation.present = true;
  g.players.forEach((p, i) => { p.city = (['atlanta', 'atlanta', 'atlanta', 'paris'] as CityId[])[i]!; });
  draw();
}

/** Stress board: every city carries three piles (3, 2 and 1 cubes), six stations, all four pawns spread out. */
function crowd(): void {
  g = structuredClone(g);
  for (const id of Object.keys(g.cities) as CityId[]) {
    const home = CITY_BY_ID[id].color;
    const rest = DISEASES.filter((d) => d !== home);
    for (const d of DISEASES) g.cities[id].cubes[d] = d === home ? 3 : d === rest[0] ? 2 : d === rest[1] ? 1 : 0;
  }
  for (const c of ['atlanta', 'paris', 'hongKong', 'cairo', 'saoPaulo', 'tokyo'] as CityId[]) g.cities[c].structures.researchStation.present = true;
  g.players.forEach((p, i) => { p.city = (['atlanta', 'paris', 'tokyo', 'cairo'] as CityId[])[i]!; });
  draw();
}

/**
 * Frame cost while the globe turns every frame: rAF intervals (what the user sees) and main-thread time inside each
 * animation-frame callback (what our code costs). Arrow-key presses on the globe force a camera move each frame.
 */
async function measure(ms = 4000): Promise<{ frames: number; fps: number; meanMs: number; p95Ms: number; maxMs: number; cpuMeanMs: number; cpuP95Ms: number }> {
  const canvas = host.querySelector<HTMLCanvasElement>('.glb-top')!;
  const raf = window.requestAnimationFrame.bind(window);
  const cpu: number[] = [];
  window.requestAnimationFrame = (cb) => raf((t) => { const t0 = performance.now(); cb(t); cpu.push(performance.now() - t0); });
  const gaps: number[] = [];
  let last = 0;
  const end = performance.now() + ms;
  await new Promise<void>((done) => {
    const loop = (t: number) => {
      if (last) gaps.push(t - last);
      last = t;
      canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      if (performance.now() < end) raf(loop);
      else done();
    };
    raf(loop);
  });
  window.requestAnimationFrame = raf;
  const q = (xs: number[], p: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * p))] ?? 0;
  const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / Math.max(1, xs.length);
  const r = (x: number) => Math.round(x * 100) / 100;
  return { frames: gaps.length, fps: r(1000 / mean(gaps)), meanMs: r(mean(gaps)), p95Ms: r(q(gaps, 0.95)), maxMs: r(Math.max(...gaps)), cpuMeanMs: r(mean(cpu)), cpuP95Ms: r(q(cpu, 0.95)) };
}

function pulseHand(on: boolean): void {
  const p = g.players.find((q) => q.id === g.turn.player)!;
  cardPulses = new Map();
  if (on) for (const c of p.hand.filter((x) => x.kind === 'city').slice(0, 2)) if (c.kind === 'city') cardPulses.set(c.city, roleColour(p.role));
  draw();
}

function hold(city: CityId, ms = 1500): void {
  const st = g.cities[city].cubes;
  holdCubes.set(city, { ...st });
  draw();
  setTimeout(() => { holdCubes.delete(city); globe.flash(city, 'infect'); draw(); }, ms);
}

let insets = false;
function toggleInsets(): void {
  insets = !insets;
  globe.setInsets(insets ? { top: 110, right: 260, bottom: 170, left: 300 } : { top: 0, right: 0, bottom: 0, left: 0 });
  document.body.classList.toggle('hud', insets);
}

let timer = 0;
const bind = (id: string, fn: () => void) => document.getElementById(id)?.addEventListener('click', fn);
bind('step', () => void step());
bind('auto', () => {
  if (timer) { clearInterval(timer); timer = 0; } else timer = window.setInterval(() => { void step().then((ok) => { if (!ok && g.status !== 'playing') { clearInterval(timer); timer = 0; } }); }, 900);
  document.getElementById('auto')!.setAttribute('aria-pressed', String(!!timer));
});
bind('outbreak', () => runUntil((evs) => evs.some((e) => e.tag === 'outbreak')));
bind('epidemic', () => runUntil((evs) => evs.some((e) => e.tag === 'epidemic')));
bind('showcase', showcase);
bind('pulses', () => pulseHand(cardPulses.size === 0));
bind('targets', () => { showTargets = !showTargets; draw(); });
bind('insets', toggleInsets);
bind('hold', () => hold('paris'));
for (const k of ['drive', 'direct', 'charter', 'shuttle', 'airlift', 'outbreak'] as ArcKind[]) {
  const [from, to]: [CityId, CityId] = k === 'drive' ? ['atlanta', 'washington'] : k === 'shuttle' ? ['atlanta', 'paris'] : k === 'outbreak' ? ['paris', 'essen'] : k === 'airlift' ? ['atlanta', 'tokyo'] : k === 'charter' ? ['sanFrancisco', 'tokyo'] : ['atlanta', 'london'];
  bind(`arc-${k}`, () => void globe.arc(from, to, k));
}
for (const k of ['outbreak', 'epidemic', 'infect', 'cure', 'station', 'treat'] as FlashKind[]) {
  bind(`fx-${k}`, () => globe.flash(k === 'outbreak' ? 'paris' : k === 'epidemic' ? 'delhi' : k === 'station' ? 'washington' : 'atlanta', k, k === 'cure' ? 'blue' : k === 'treat' ? 'blue' : undefined));
}
window.addEventListener('resize', () => globe.resize());

Object.assign(window, {
  globeHarness: {
    step: async (n = 1) => { for (let i = 0; i < n; i++) await step(); },
    fast: (n = 1) => { for (let i = 0; i < n && g.status === 'playing'; i++) { const c = choose(g); if (!c) break; const r = reduce(g, c.actor, c.option.action); if (r.ok) g = r.state; } draw(); },
    runToOutbreak: () => runUntil((evs) => evs.some((e) => e.tag === 'outbreak')),
    runToEpidemic: () => runUntil((evs) => evs.some((e) => e.tag === 'epidemic')),
    showcase,
    crowd,
    measure,
    /** board edit without the engine: set one city's cubes or station, then redraw (animates like a real change) */
    setCity: (c: CityId, cubes: Partial<Record<Disease, number>>, station?: boolean) => {
      g = structuredClone(g);
      for (const d of DISEASES) g.cities[c].cubes[d] = cubes[d] ?? 0;
      if (station !== undefined) g.cities[c].structures.researchStation.present = station;
      draw();
    },
    movePlayer: (i: number, c: CityId) => { g = structuredClone(g); g.players[i]!.city = c; draw(); },
    pulseHand,
    hold,
    insets: toggleInsets,
    pick: (c: CityId | null) => { picked = c; draw(); },
    targets: (on: boolean) => { showTargets = on; draw(); },
    arc: (a: CityId, b: CityId, k: ArcKind) => globe.arc(a, b, k),
    flash: (c: CityId, k: FlashKind, col?: string) => globe.flash(c, k, col),
    focus: (c: CityId) => globe.focus(c),
    state: () => g,
    destroy: () => { globe.destroy(); return host.childElementCount; },
  },
});

draw();
