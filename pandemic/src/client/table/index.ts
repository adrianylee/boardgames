// The game screen around the globe: top banner, left rail (players, actions, piles, log), right rail (cube supply),
// bottom hand tray, piles popup and the animation director. `mountTable(host, deps)` is the shell's entry point.
import { DISEASES } from '../../data/map.ts';
import type { CityId, Disease } from '../../data/map.ts';
import type { ActionOption, Card, GameEvent, GameView, PlayerId, PlayerState, RoleId } from '../../engine/types.ts';
import type * as AudioModule from '../audio/index.ts';
import type { MusicState } from '../audio/index.ts';
import * as Cards from '../cards/api.ts';
import type { GlobeApi as GlobeCallbacks, GlobeHandle } from '../globe/api.ts';
import { mountGlobe as realMountGlobe } from '../globe/index.ts';
import { createRunner, heldBack, planTimeline, realSleep } from './director.ts';
import type { Held, Runner } from './director.ts';
import { h, patch, pressBadge, storageGet, storageSet } from './dom.ts';
import type { Child } from './dom.ts';
import { DISEASE_HEX, playItem, stopEffects } from './effects.ts';
import type { FxCtx } from './effects.ts';
import {
  INFECTION_RATES, MAX_OUTBREAKS, actionWindow, cardName, cityColour, cityName, deckSummary, describePending, destinationOf, discardsOf, humanize,
  infectionRate, outcomeText, pawnsOf, pileTopFirst, resolveClick, sameCard, seatOf, sortHand, supplyLimit, supplyState, targetsOf, turnControls, waitingOn,
} from './model.ts';
import type { ActionRow, ActionWindow, Armed, SeatInfo, TurnControls, UndoRoom } from './model.ts';
import { TABLE_CSS } from './styles.ts';

// ---------- contract with the shell ----------

/** The subset of the server's room `state` frame the table reads. */
export interface TableRoom extends UndoRoom {
  you: number;
  players: ReadonlyArray<SeatInfo & { role: RoleId | null }>;
  game: GameView | null;
  /** seat the game waits on */
  waiting: number | null;
  nudge: { id: number; from: number; to: number; count: number } | null;
  seq: number;
  /** the last undo, diffed by id like nudge */
  undone?: { id: number; from: number; label: string } | null;
}

export type TableMsg = { type: 'act'; action: unknown } | { type: 'undo' } | { type: 'nudge' };

export interface TableDeps {
  getState(): TableRoom;
  onState(fn: (state: TableRoom) => void): () => void;
  /** `events` frames arrive just before the `state` that contains their effects */
  onEvents(fn: (events: GameEvent[], seq: number) => void): () => void;
  onError?(fn: (message: string) => void): () => void;
  send(msg: TableMsg): unknown;
  toast?(message: string): void;
  audio: typeof AudioModule;
  /** override the globe module (tests, harness); defaults to src/client/globe */
  globe?: { mountGlobe(host: HTMLElement, api: GlobeCallbacks): GlobeHandle };
  /** draw the sound and music toggles in the table tool row (the hub banner normally hosts them) */
  soundControls?: boolean;
}

export interface TableHandle {
  destroy(): void;
}

type PileId = 'playerDiscard' | 'infectionDiscard' | 'removed';
type SectionId = 'players' | 'actions' | 'piles' | 'log';

const STYLE_ID = 'pd-table-styles';
/** intrinsic cure marker size; CSS scales .tb-vial svg to the banner size */
const VIAL_PX = 64;
const COLLAPSE_KEY = 'pandemic-table-collapsed';

function injectStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  document.head.append(h('style', { id: STYLE_ID }, TABLE_CSS));
}

const roleColour = (role: RoleId): string => Cards.ROLE_INFO[role]?.colour ?? '#9fb3c8';
const roleName = (role: RoleId): string => Cards.ROLE_INFO[role]?.name ?? humanize(role);
const cardKey = (c: Card): string => JSON.stringify(c);
const PHASE_LABEL: Record<string, string> = { actions: 'Actions', draw: 'Drawing', infect: 'Infecting', ended: 'Game over' };

function icon(el: SVGElement | null | undefined): Child {
  return el ?? null;
}

/** The sound and music toggles; reflect and flip the audio module's persisted settings. */
export function soundControls(audio: typeof AudioModule): HTMLElement {
  const wrap = h('span', { class: 'tb-sound' });
  const draw = (): void => {
    const sfx = audio.isSfxEnabled();
    const music = audio.isMusicEnabled();
    wrap.replaceChildren(
      h('button', { type: 'button', class: `tb-tool${sfx ? ' on' : ''}`, 'aria-pressed': String(sfx), title: sfx ? 'Sound effects on' : 'Sound effects off', onClick: () => { audio.unlock(); audio.setSfxEnabled(!sfx); draw(); } },
        speakerIcon(sfx), h('span', null, 'Sound')),
      h('button', { type: 'button', class: `tb-tool${music ? ' on' : ''}`, 'aria-pressed': String(music), title: music ? 'Music on' : 'Music off', onClick: () => { audio.unlock(); audio.setMusicEnabled(!music); draw(); } },
        noteIcon(music), h('span', null, 'Music')));
  };
  draw();
  return wrap;
}

function svgIcon(paths: string, off: boolean): SVGElement {
  const s = h('svg', { viewBox: '0 0 24 24', width: 18, height: 18, 'aria-hidden': 'true', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }) as SVGElement;
  s.innerHTML = paths + (off ? '<line x1="3" y1="3" x2="21" y2="21"/>' : '');
  return s;
}
const speakerIcon = (on: boolean): SVGElement => svgIcon('<path d="M4 9v6h4l5 4V5L8 9H4z"/>' + (on ? '<path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>' : ''), !on);
const noteIcon = (on: boolean): SVGElement => svgIcon('<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>', !on);
const bellIcon = (): SVGElement => svgIcon('<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>', false);
const undoIcon = (): SVGElement => svgIcon('<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>', false);

// ---------- mount ----------

export function mountTable(host: HTMLElement, deps: TableDeps): TableHandle {
  injectStyles();
  const audio = deps.audio;

  let room = deps.getState();
  let pendingEvents: { events: GameEvent[]; seq: number } | null = null;
  const seen = { nudge: room.nudge?.id ?? 0, undone: room.undone?.id ?? 0 };

  const collapsed: Record<SectionId, boolean> = { players: false, actions: false, piles: false, log: false };
  try {
    Object.assign(collapsed, JSON.parse(storageGet(COLLAPSE_KEY) ?? '{}'));
  } catch {
    /* corrupt entry: defaults */
  }

  const ui = {
    armed: null as Armed | null,
    open: null as string | null,
    chooser: null as { city: CityId; options: ActionOption[] } | null,
    selected: new Set<string>(),
    forecast: null as CityId[] | null,
    message: null as string | null,
    handOpen: true,
    drawer: null as 'left' | 'right' | null,
    pile: null as PileId | null,
    hover: null as CityId | null,
    endDismissed: false,
    confirmEnd: false,
    tip: null as { pid: PlayerId; y: number } | null,
  };

  // ----- skeleton -----
  const root = h('div', { class: 'tb', 'data-drawer': 'none' });
  const globeHost = h('div', { class: 'tb-globe' });
  const top = h('header', { class: 'tb-top', 'aria-label': 'Game status' });
  const left = h('aside', { class: 'tb-left', 'aria-label': 'Players, actions, piles and log' });
  const right = h('aside', { class: 'tb-right', 'aria-label': 'Disease cubes remaining' });
  const hand = h('section', { class: 'tb-hand', 'aria-label': 'Your hand' });
  const hover = h('div', { class: 'tb-hover', 'aria-live': 'off' });
  const skip = h('button', { type: 'button', class: 'tb-skip', hidden: true, onClick: () => runner.skip() }, 'Skip animation', h('kbd', null, 'Esc'));
  const fx = h('div', { class: 'tb-fx' });
  const modal = h('div', { class: 'tb-modal-host' });
  const toasts = h('div', { class: 'tb-toasts', role: 'log', 'aria-live': 'polite' });
  const tip = h('div', { class: 'tb-tip', role: 'tooltip', hidden: true });
  const drawers = h('div', { class: 'tb-drawer-btns' },
    h('button', { type: 'button', class: 'tb-tool', onClick: () => toggleDrawer('left') }, 'Actions'),
    h('button', { type: 'button', class: 'tb-tool', onClick: () => toggleDrawer('right') }, 'Cubes'));
  root.append(globeHost, top, left, right, hand, hover, skip, drawers, fx, modal, toasts, tip);
  host.append(root);

  // ----- banner skeleton: persistent markers so position changes animate -----
  const turnBox = h('div', { class: 'tb-turn' });
  const outMarker = h('i', { class: 'tb-marker', 'aria-hidden': 'true' });
  const outTrack = h('div', { class: 'tb-track outbreaks', 'data-fx': 'track:outbreaks', role: 'img' },
    Array.from({ length: MAX_OUTBREAKS + 1 }, (_, i) => h('span', { class: `tb-slot${i >= 6 ? ' hot' : ''}${i === MAX_OUTBREAKS ? ' skull' : ''}` }, i === MAX_OUTBREAKS ? icon(Cards.skullIcon(20)) : String(i))),
    outMarker);
  const rateMarker = h('i', { class: 'tb-marker rate', 'aria-hidden': 'true' });
  const rateTrack = h('div', { class: 'tb-track rate', 'data-fx': 'track:rate', role: 'img' },
    INFECTION_RATES.map((r) => h('span', { class: 'tb-slot' }, String(r))), rateMarker);
  const cureEls = Object.fromEntries(DISEASES.map((d) => [d, h('div', { class: 'tb-cure', 'data-fx': `cure:${d}`, style: `--c:${DISEASE_HEX[d]}` })])) as unknown as Record<Disease, HTMLElement>;
  const tools = h('div', { class: 'tb-tools' });
  // Never shown here: the hub lobby's banner copies their text as chips (data-status in public/index.html).
  const outTag = h('span', { id: 'outbreakTag' });
  const epiTag = h('span', { id: 'epidemicTag' });
  top.append(
    h('div', { hidden: true }, outTag, epiTag),
    turnBox,
    h('div', { class: 'tb-tracks' },
      h('div', { class: 'tb-trackbox' }, h('div', { class: 'tb-label' }, 'Outbreaks'), outTrack),
      h('div', { class: 'tb-trackbox' }, h('div', { class: 'tb-label rate-label' }, 'Infection rate'), rateTrack)),
    h('div', { class: 'tb-cures' }, h('div', { class: 'tb-label' }, 'Cures'), h('div', { class: 'tb-cure-row' }, DISEASES.map((d) => cureEls[d]))),
    tools);

  const nudgeBtn = h('button', { type: 'button', class: 'tb-tool talk', onClick: sendNudge }, bellIcon(), h('span', { class: 'lbl' }, 'Nudge'));
  tools.append(nudgeBtn);
  if (deps.soundControls) tools.append(soundControls(audio));

  // ----- globe -----
  const mountGlobe = deps.globe?.mountGlobe ?? realMountGlobe;
  let globe: GlobeHandle | null = null;
  try {
    globe = mountGlobe(globeHost, { onCity: (c) => clickCity(c), onHover: (c) => hoverCity(c) });
  } catch (e) {
    console.error('globe failed to mount', e);
  }

  // ----- director -----
  const fxCtx: FxCtx = {
    layer: fx,
    globe: () => globe,
    sfx: (k) => audio.sfx(k),
    cardFace: (c, o) => Cards.cardFace(c, o),
    cardBack: (k, o) => Cards.cardBack(k, o),
    name: (id) => view()?.players.find((p) => p.id === id)?.name ?? id,
    colour: (id) => colourOf(view()?.players.find((p) => p.id === id)),
    anchor: (key) => root.querySelector<HTMLElement>(`[data-fx="${CSS.escape(key)}"]`),
  };
  const runner: Runner = createRunner({
    play: (item) => playItem(item, fxCtx),
    stop: () => stopEffects(fxCtx),
    onChange: () => render(),
    sleep: realSleep,
  });

  // ----- derived -----
  function view(): GameView | null {
    return room.game;
  }
  function colourOf(p: PlayerState | undefined): string {
    return p ? Cards.seatColourOf(Math.max(0, (view()?.players ?? []).findIndex((q) => q.id === p.id))) : '#9fb3c8';
  }
  const seats = (): SeatInfo[] => room.players.map((p) => ({ name: p.name, online: p.online, seat: p.seat }));
  function held(): Held {
    return heldBack(runner.remaining());
  }
  /** The state as the HUD should show it: markers the director has not reached yet stay where they were. */
  function shown(v: GameView, hb: Held): GameView {
    if (!runner.busy) return v;
    const cubeSupply = { ...v.cubeSupply };
    for (const d of DISEASES) cubeSupply[d] += hb.supply[d] ?? 0;
    return {
      ...v,
      outbreaks: Math.max(0, v.outbreaks - hb.outbreaks),
      infectionRateIndex: hb.rateIndex ?? v.infectionRateIndex,
      cures: { ...v.cures, ...hb.cures },
      cubeSupply,
      ...(hb.ending ? { status: 'playing' as const, turn: { ...v.turn, phase: v.turn.phase === 'ended' ? 'infect' as const : v.turn.phase } } : {}),
    };
  }

  // ----- actions -----
  function act(option: ActionOption | { action: unknown }): void {
    if (runner.busy) return;
    audio.unlock();
    ui.armed = null;
    ui.open = null;
    ui.chooser = null;
    ui.message = null;
    deps.send({ type: 'act', action: option.action });
    render();
  }

  function undo(): void {
    if (!turnControls(view()!, room).undo) return;
    audio.unlock();
    ui.armed = null;
    ui.open = null;
    ui.chooser = null;
    ui.message = null;
    deps.send({ type: 'undo' });
  }

  /** "End turn early": a confirm dialog first unless touch move is on. */
  function endEarly(tc: TurnControls, end: ActionOption): void {
    if (tc.endEarlyPrompt) {
      ui.confirmEnd = true;
      render();
      requestAnimationFrame(() => modal.querySelector<HTMLElement>('[data-focus="end-yes"]')?.focus());
    } else act(end);
  }

  function closeConfirmEnd(): void {
    ui.confirmEnd = false;
    render();
    root.querySelector<HTMLElement>('[data-focus="end-early"]')?.focus();
  }

  function sendNudge(): void {
    audio.unlock();
    deps.send({ type: 'nudge' });
  }

  function clickCity(city: CityId): void {
    const v = view();
    if (!v || runner.busy || v.status !== 'playing') return;
    const w = actionWindow(v);
    const out = resolveClick(w, ui.armed, city);
    if (out.kind === 'act') return act(out.option);
    if (out.kind === 'choose') {
      ui.chooser = { city, options: out.options };
      ui.message = null;
      audio.sfx('select');
    } else {
      ui.chooser = null;
      ui.message = targetsOf(w, ui.armed).size ? `${cityName(city)} is not a target for this action.` : null;
    }
    render();
  }

  function hoverCity(city: CityId | null): void {
    ui.hover = city;
    drawHover();
  }

  function arm(row: ActionRow): void {
    audio.sfx('select');
    if (ui.open === row.key) {
      ui.open = null;
      ui.armed = null;
    } else {
      ui.open = row.key;
      ui.armed = row.pick === 'map' ? { key: row.key } : row.pick === 'list' ? null : { key: row.key };
      if (row.pick === 'pawnMap') {
        const pawns = pawnsOf(row);
        if (pawns.length === 1) ui.armed = { key: row.key, pawn: pawns[0] };
      }
    }
    ui.chooser = null;
    ui.message = null;
    render();
    if (ui.open) root.querySelector(`[data-row="${CSS.escape(ui.open)}"]`)?.scrollIntoView({ block: 'nearest' });
  }

  function toggleCard(c: Card): void {
    const k = cardKey(c);
    if (ui.selected.has(k)) ui.selected.delete(k);
    else ui.selected.add(k);
    audio.sfx('select');
    const v = view();
    if (c.kind === 'event' && v) {
      const row = actionWindow(v).groups.flatMap((g) => g.rows).find((r) => r.key === `event:${c.event}`);
      if (row?.options.length && ui.selected.has(k) && ui.open !== row.key) {
        collapsed.actions = false;
        arm(row);
        root.querySelector(`[data-row="${CSS.escape(row.key)}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        return;
      }
    }
    render();
  }

  function toggleSection(id: SectionId): void {
    collapsed[id] = !collapsed[id];
    storageSet(COLLAPSE_KEY, JSON.stringify(collapsed));
    render();
  }

  function toggleDrawer(which: 'left' | 'right'): void {
    ui.drawer = ui.drawer === which ? null : which;
    root.dataset.drawer = ui.drawer ?? 'none';
  }

  // ----- render -----
  let insetsKey = '';
  function render(): void {
    const v = view();
    if (!v) return;
    const hb = held();
    const sv = shown(v, hb);
    const w = actionWindow(v);
    if (v.pending?.t !== 'forecast' || v.viewer !== v.pending.player) ui.forecast = null;
    else if (!ui.forecast) ui.forecast = [...(v.forecastPeek ?? [])];
    const me = w.me;
    if (me) for (const k of [...ui.selected]) if (![...me.hand, ...(me.stored ? [me.stored] : [])].some((c) => cardKey(c) === k)) ui.selected.delete(k);

    const tc = turnControls(v, room);
    if (!tc.endEarlyPrompt) ui.confirmEnd = false;
    root.classList.toggle('busy', runner.busy);
    root.classList.toggle('confirming', tc.awaitingConfirm);
    skip.hidden = !runner.busy;
    drawBanner(sv);
    patch(left, leftRail(v, w, tc));
    patch(right, rightRail(sv));
    patch(hand, handTray(v, w, tc));
    drawModal(v, tc);
    drawHover();
    updateGlobe(v, w, hb);
    requestAnimationFrame(updateInsets);
  }

  function updateGlobe(v: GameView, w: ActionWindow, hb: Held): void {
    if (!globe) return;
    const colour = colourOf(w.me ?? undefined);
    const pulses = new Map<CityId, string>();
    if (w.me) for (const c of w.me.hand) if (c.kind === 'city' && ui.selected.has(cardKey(c))) pulses.set(c.city, colour);
    try {
      globe.update(v, {
        targets: runner.busy || v.status !== 'playing' ? new Set() : targetsOf(w, ui.armed),
        picked: ui.chooser?.city ?? null,
        cardPulses: pulses,
        holdCubes: hb.cubes,
      });
    } catch (e) {
      console.error('globe update failed', e);
    }
  }

  function updateInsets(): void {
    const narrow = root.clientWidth < 900;
    if (narrow) root.style.setProperty('--top-h', `${Math.ceil(top.scrollHeight)}px`);
    else root.style.removeProperty('--top-h');
    if (!globe) return;
    const r = root.getBoundingClientRect();
    const insets = {
      top: Math.round(top.getBoundingClientRect().bottom - r.top),
      left: narrow ? 0 : Math.round(left.getBoundingClientRect().right - r.left),
      right: narrow ? 0 : Math.round(r.right - right.getBoundingClientRect().left),
      bottom: 28,
    };
    const key = JSON.stringify(insets);
    if (key === insetsKey) return;
    insetsKey = key;
    globe.setInsets(insets);
  }

  // ----- banner -----
  function drawBanner(v: GameView): void {
    const turn = v.players.find((p) => p.id === v.turn.player);
    const pend = describePending(v);
    const waitId = waitingOn(v);
    const waiter = v.players.find((p) => p.id === waitId);
    const pips = Math.max(4, v.turn.actionsLeft);
    patch(turnBox, [
      h('div', { class: 'tb-label' }, v.status === 'playing' ? 'Turn' : 'Game over'),
      turn ? h('div', { class: 'tb-turn-name', style: `--pc:${colourOf(turn)}` }, h('i', { class: 'tb-dot' }), turn.name, turn.id === v.viewer ? h('em', null, 'you') : null) : null,
      h('div', { class: 'tb-turn-sub' },
        turn ? roleName(turn.role) : '',
        h('span', { class: `tb-phase ${v.turn.phase}` }, PHASE_LABEL[v.turn.phase] ?? v.turn.phase)),
      v.turn.phase === 'actions' && v.status === 'playing'
        ? h('div', { class: 'tb-pips', 'aria-label': `${v.turn.actionsLeft} actions left` }, Array.from({ length: pips }, (_, i) => h('i', { class: i < v.turn.actionsLeft ? 'on' : '' })))
        : null,
      pend && waiter && waiter.id !== turn?.id ? h('div', { class: 'tb-turn-wait' }, `Waiting on ${waiter.name}`) : null,
      !pend && turn && turn.id !== v.viewer && v.status === 'playing' && v.turn.phase === 'actions' && v.turn.actionsLeft <= 0
        ? h('div', { class: 'tb-turn-wait' }, `${turn.name} is confirming the turn`) : null,
    ]);
    const slotW = (track: HTMLElement): number => (track.firstElementChild as HTMLElement | null)?.offsetWidth ?? 0;
    const place = (marker: HTMLElement, track: HTMLElement, i: number): void => {
      const slots = track.querySelectorAll<HTMLElement>('.tb-slot');
      slots.forEach((s, k) => s.classList.toggle('past', k < i));
      slots.forEach((s, k) => s.classList.toggle('cur', k === i));
      const s = slots[i];
      marker.style.transform = `translateX(${s ? s.offsetLeft + (s.offsetWidth - slotW(track)) / 2 : 0}px)`;
    };
    place(outMarker, outTrack, Math.min(v.outbreaks, MAX_OUTBREAKS));
    outTrack.setAttribute('aria-label', `${v.outbreaks} of ${MAX_OUTBREAKS} outbreaks`);
    outTrack.classList.toggle('danger', v.outbreaks >= 6);
    const deck = deckSummary(v);
    outTag.textContent = `Outbreaks ${v.outbreaks}/${MAX_OUTBREAKS}`;
    epiTag.textContent = `Epidemics ${deck.epidemicsLeft}/${deck.epidemicsTotal} left`;
    place(rateMarker, rateTrack, v.infectionRateIndex);
    rateTrack.setAttribute('aria-label', `Infection rate ${infectionRate(v.infectionRateIndex)}`);
    for (const d of DISEASES) {
      const st = v.cures[d];
      const el = cureEls[d];
      el.dataset.state = st;
      el.title = `${humanize(d)}: ${st === 'uncured' ? 'no cure yet' : st}`;
      patch(el, [h('span', { class: 'tb-vial' }, icon(Cards.cureMarker(d, st, VIAL_PX))), h('small', null, st === 'uncured' ? humanize(d) : st === 'cured' ? 'Cured' : 'Eradicated')]);
    }
    const target = room.waiting !== null ? room.players.find((p) => p.seat === room.waiting) : undefined;
    const canNudge = v.status === 'playing' && !!target && room.waiting !== room.you;
    nudgeBtn.toggleAttribute('disabled', !canNudge);
    nudgeBtn.title = canNudge ? `Nudge ${target!.name}: the game is waiting on them` : room.waiting === room.you ? 'The game is waiting on you' : 'Nobody to nudge';
    (nudgeBtn.querySelector('.lbl') as HTMLElement).textContent = canNudge ? `Nudge ${target!.name}` : 'Nudge';
  }

  // ----- left rail -----
  function section(id: SectionId, title: string, extra: Child, body: () => Child, cls = ''): HTMLElement {
    const open = !collapsed[id];
    return h('section', { class: `tb-sec ${id} ${cls}${open ? '' : ' closed'}` },
      h('h2', null,
        h('button', { type: 'button', class: 'tb-sec-toggle', 'aria-expanded': String(open), 'data-focus': `sec:${id}`, onClick: () => toggleSection(id) },
          h('span', { class: 'chev', 'aria-hidden': 'true' }), title),
        extra),
      open ? body() : null);
  }

  function leftRail(v: GameView, w: ActionWindow, tc: TurnControls): Child {
    return h('div', { class: 'tb-rail-scroll', 'data-scroll': 'left' },
      section('players', 'Players', h('span', { class: 'tb-count' }, `${v.players.length}`), () => playersList(v)),
      section('actions', 'Actions', actionsHeader(v, w), () => actionsWindow(v, w, tc), 'tb-actions'),
      section('piles', 'Decks and discards', null, () => piles(v)),
      section('log', 'Log', null, () => logList(v)));
  }

  function playersList(v: GameView): Child {
    const waitId = waitingOn(v);
    return h('ul', { class: 'tb-players' }, v.players.map((p, i) => {
      const seat = seatOf(p, i, seats());
      const online = seat?.online ?? true;
      const isTurn = p.id === v.turn.player && v.status === 'playing';
      const show = (e: Event): void => {
        const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
        ui.tip = { pid: p.id, y: r.top };
        drawTip();
      };
      const hide = (): void => {
        ui.tip = null;
        drawTip();
      };
      return h('li', {
        class: `tb-player${isTurn ? ' turn' : ''}${p.id === v.viewer ? ' me' : ''}`,
        style: `--pc:${colourOf(p)}`,
        'data-fx': `player:${p.id}`,
        tabindex: 0,
        'aria-label': `${p.name}, ${roleName(p.role)}, in ${cityName(p.city)}, ${p.hand.length} cards${online ? '' : ', offline'}`,
        onMouseenter: show, onMouseleave: hide, onFocus: show, onBlur: hide,
      },
        h('div', { class: 'tb-player-head' },
          h('span', { class: 'tb-role-badge' }, icon(Cards.roleIcon(p.role, 26))),
          h('div', { class: 'tb-player-id' },
            h('b', null, p.name, p.id === v.viewer ? h('em', null, 'you') : null),
            h('small', null, roleName(p.role), ' · ', cityName(p.city))),
          h('div', { class: 'tb-player-meta' },
            isTurn ? h('span', { class: 'tb-tag turn' }, 'Turn') : null,
            waitId === p.id && !isTurn ? h('span', { class: 'tb-tag wait' }, 'Deciding') : null,
            h('span', { class: `tb-handcount${p.hand.length > 7 ? ' over' : ''}`, title: `${p.hand.length} cards in hand` }, `${p.hand.length}`),
            h('i', { class: `tb-online${online ? ' on' : ''}`, title: online ? 'Online' : 'Offline' }))),
        h('div', { class: 'tb-chips', 'aria-label': `${p.name}'s hand` },
          sortHand(p.hand).map((c) => chip(c)),
          p.stored ? h('span', { class: 'tb-chip stored', title: 'Stored on the Contingency Planner card' }, `Stored: ${cardName(p.stored)}`) : null));
    }));
  }

  function chip(c: Card): HTMLElement {
    if (c.kind === 'city') return h('span', { class: `tb-chip ${cityColour(c.city)}` }, cityName(c.city));
    return h('span', { class: `tb-chip ${c.kind}` }, cardName(c));
  }

  function drawTip(): void {
    const v = view();
    const t = ui.tip;
    const p = t && v?.players.find((x) => x.id === t.pid);
    if (!t || !p) {
      tip.hidden = true;
      return;
    }
    const info = Cards.ROLE_INFO[p.role];
    patch(tip, h('div', { class: 'tb-tip-card', style: `--pc:${colourOf(p)}` },
      h('div', { class: 'tb-tip-head' }, icon(Cards.roleIcon(p.role, 40)), h('div', null, h('b', null, info?.name ?? roleName(p.role)), h('small', null, p.name))),
      info ? h('p', { class: 'tb-tip-sum' }, info.summary) : null,
      info ? h('ul', null, info.abilities.map((a) => h('li', null, a))) : null));
    tip.hidden = false;
    const r = root.getBoundingClientRect();
    const lr = left.getBoundingClientRect();
    tip.style.left = `${lr.right - r.left + 10}px`;
    tip.style.top = `${Math.max(8, Math.min(t.y - r.top, r.height - tip.offsetHeight - 8))}px`;
  }

  function actionsHeader(v: GameView, w: ActionWindow): Child {
    if (v.status !== 'playing') return null;
    if (w.myTurn && v.turn.phase === 'actions' && !v.pending) return h('span', { class: 'tb-left-count' }, h('b', null, `${w.actionsLeft}`), ` action${w.actionsLeft === 1 ? '' : 's'} left`);
    return null;
  }

  function actionsWindow(v: GameView, w: ActionWindow, tc: TurnControls): Child {
    const pend = describePending(v);
    const busy = runner.busy;
    return h('div', { class: `tb-actwin${busy ? ' locked' : ''}`, 'aria-busy': String(busy) },
      busy ? h('div', { class: 'tb-lock' }, h('span', null, 'Resolving...'), h('button', { type: 'button', class: 'tb-btn ghost', onClick: () => runner.skip() }, 'Skip')) : null,
      ui.message ? h('div', { class: 'tb-msg', role: 'status' }, ui.message) : null,
      pend ? pendingPrompt(v, w, pend) : null,
      ui.chooser ? chooser() : null,
      !pend && w.gate && v.status === 'playing' ? h('div', { class: 'tb-gate' }, w.gate) : null,
      h('div', { class: 'tb-groups' }, w.groups.map((g) => h('div', { class: `tb-group ${g.id}` },
        h('h3', null, g.title),
        g.rows.length ? g.rows.map((r) => actionRow(v, r)) : h('p', { class: 'tb-none' }, g.id === 'role' ? roleNote(w) : 'No event cards in play.')))),
      turnEnd(w, tc));
  }

  /** Undo, and either End turn early or Confirm turn, at the foot of the actions window. */
  function turnEnd(w: ActionWindow, tc: TurnControls): Child {
    const end = w.endTurn;
    if (!tc.mine || (!end && !tc.undo)) return null;
    return h('div', { class: `tb-end${tc.awaitingConfirm ? ' confirm' : ''}` },
      tc.awaitingConfirm ? h('p', { class: 'tb-end-status', role: 'status' }, tc.status) : null,
      h('div', { class: 'tb-end-btns' },
        undoButton(tc),
        end && tc.endEarly ? h('button', { type: 'button', class: 'tb-btn end ghost', 'data-focus': 'end-early', disabled: runner.busy, onClick: () => endEarly(tc, end) },
          'End turn early', h('small', null, ` (${tc.actionsLeft} left)`)) : null,
        end && tc.awaitingConfirm ? confirmButton(end) : null));
  }

  function undoButton(tc: TurnControls, big = false): Child {
    if (!tc.undo) return null;
    return h('button', { type: 'button', class: `tb-btn undo${big ? ' big' : ''}`, title: `${tc.undo} (Ctrl+Z)`, 'aria-keyshortcuts': 'Control+Z', onClick: () => undo() },
      undoIcon(), h('span', { class: 'tb-undo-label' }, tc.undo));
  }

  function confirmButton(end: ActionOption, big = false): Child {
    return h('button', { type: 'button', class: `tb-btn primary confirm${big ? ' big' : ''}`, disabled: runner.busy, onClick: () => act(end) }, 'Confirm turn');
  }

  function roleNote(w: ActionWindow): string {
    if (!w.me) return 'Spectators have no role.';
    const info = Cards.ROLE_INFO[w.me.role];
    return `${info?.name ?? roleName(w.me.role)}: no extra action. ${info?.summary ?? ''}`;
  }

  function actionRow(v: GameView, r: ActionRow): HTMLElement {
    const legal = r.options.length > 0;
    const open = ui.open === r.key && legal;
    const armed = ui.armed?.key === r.key;
    const head = h('button', {
      type: 'button',
      class: `tb-row${legal ? ' legal' : ''}${open ? ' open' : ''}${armed ? ' armed' : ''}${r.kind === 'event' ? ' event' : ''}`,
      disabled: !legal || runner.busy,
      'aria-expanded': legal ? String(open) : undefined,
      title: legal ? r.hint : r.reason ?? '',
      'data-focus': `row:${r.key}`,
      onClick: () => arm(r),
    },
      h('span', { class: 'tb-row-title' }, r.title),
      h('span', { class: 'tb-row-sub' }, legal ? r.hint : r.reason),
      legal ? h('span', { class: 'tb-row-n', title: r.pick === 'pawnMap' ? 'pawns' : r.pick === 'cardMap' ? 'cards' : r.pick === 'map' ? 'destinations' : 'choices' }, `${rowCount(r)}`) : null);
    return h('div', { class: 'tb-row-wrap', 'data-row': r.key }, head, open ? rowBody(v, r) : null);
  }

  function rowCount(r: ActionRow): number {
    if (r.pick === 'pawnMap') return pawnsOf(r).length;
    if (r.pick === 'cardMap') return discardsOf(r).length;
    if (r.pick === 'map') return new Set(r.options.map((o) => destinationOf(o.action))).size;
    return r.options.length;
  }

  function rowBody(v: GameView, r: ActionRow): Child {
    const name = (id: PlayerId): string => v.players.find((p) => p.id === id)?.name ?? id;
    if (r.pick === 'list') {
      return h('div', { class: 'tb-row-body' }, r.options.map((o) => h('button', { type: 'button', class: `tb-btn opt${r.kind === 'event' ? ' gold' : ''}`, onClick: () => act(o) }, optionLabel(o))));
    }
    const targets = targetsOf(actionWindow(v), ui.armed).size;
    const mapHint = h('div', { class: 'tb-pickhint' }, h('i', { class: 'tb-beacon' }), targets ? `Pick a lit city on the globe (${targets})` : 'Choose above first', h('button', { type: 'button', class: 'tb-btn ghost small', onClick: () => cancelArm() }, 'Cancel'));
    if (r.pick === 'pawnMap') {
      return h('div', { class: 'tb-row-body' },
        h('div', { class: 'tb-pickrow' }, h('span', null, 'Pawn'), pawnsOf(r).map((pid) => {
          const p = v.players.find((x) => x.id === pid);
          return h('button', { type: 'button', class: `tb-pawn${ui.armed?.pawn === pid ? ' on' : ''}`, style: `--pc:${colourOf(p)}`, onClick: () => { ui.armed = { key: r.key, pawn: pid }; audio.sfx('select'); render(); } }, h('i', { class: 'tb-dot' }), name(pid));
        })),
        ui.armed?.pawn ? mapHint : null);
    }
    if (r.pick === 'cardMap') {
      return h('div', { class: 'tb-row-body' },
        h('div', { class: 'tb-pickrow' }, h('span', null, 'Discard'), discardsOf(r).map((c) => h('button', { type: 'button', class: `tb-chip ${cityColour(c)} pick${ui.armed?.discard === c ? ' on' : ''}`, onClick: () => { ui.armed = { key: r.key, discard: c }; audio.sfx('select'); render(); } }, cityName(c)))),
        ui.armed?.discard ? mapHint : null);
    }
    const quick = r.options.length <= 8 && (r.kind === 'direct' || r.kind === 'shuttle' || r.kind === 'drive');
    return h('div', { class: 'tb-row-body' },
      mapHint,
      quick ? h('div', { class: 'tb-quick' }, r.options.map((o) => h('button', { type: 'button', class: 'tb-btn opt small', onClick: () => act(o) }, optionLabel(o)))) : null);
  }

  function optionLabel(o: ActionOption): string {
    const a = o.action;
    if (a.t === 'cure') return `${humanize(a.disease)} cure: ${a.cards.map(cityName).join(', ')}`;
    if (a.t === 'treat') {
      const v = view();
      const here = v?.players.find((p) => p.id === v.viewer)?.city;
      const n = here && v ? v.cities[here].cubes[a.disease] : 0;
      return `Treat ${a.disease} (${n} cube${n === 1 ? '' : 's'} here)`;
    }
    return o.label;
  }

  function cancelArm(): void {
    ui.armed = null;
    ui.open = null;
    ui.chooser = null;
    render();
  }

  function chooser(): Child {
    const c = ui.chooser!;
    return h('div', { class: 'tb-prompt choose', role: 'group', 'aria-label': `Ways to reach ${cityName(c.city)}` },
      h('div', { class: 'tb-prompt-title' }, `${cityName(c.city)}: choose how`),
      h('div', { class: 'tb-prompt-btns' },
        c.options.map((o) => h('button', { type: 'button', class: 'tb-btn primary', onClick: () => act(o) }, optionLabel(o), o.cost ? h('small', null, ` ${o.cost} action`) : null)),
        h('button', { type: 'button', class: 'tb-btn ghost', onClick: () => cancelArm() }, 'Cancel')));
  }

  function pendingPrompt(v: GameView, w: ActionWindow, pend: NonNullable<ReturnType<typeof describePending>>): Child {
    const p = v.pending!;
    const name = (id: PlayerId | null): string => (id ? v.players.find((x) => x.id === id)?.name ?? id : 'anyone');
    const body: Child[] = [];
    if (p.t === 'forecast' && v.viewer === p.player && ui.forecast) {
      const list = ui.forecast;
      body.push(h('ol', { class: 'tb-forecast' }, list.map((c, i) => h('li', { class: cityColour(c) },
        h('span', null, i === 0 ? `${cityName(c)} (next)` : cityName(c)),
        h('button', { type: 'button', class: 'tb-mini', 'aria-label': `Move ${cityName(c)} up`, disabled: i === 0, onClick: () => { swap(list, i, i - 1); render(); } }, '▲'),
        h('button', { type: 'button', class: 'tb-mini', 'aria-label': `Move ${cityName(c)} down`, disabled: i === list.length - 1, onClick: () => { swap(list, i, i + 1); render(); } }, '▼')))));
      body.push(h('button', { type: 'button', class: 'tb-btn primary', onClick: () => act({ action: { t: 'forecastOrder', order: [...list] } }) }, 'Confirm order'));
    } else if (p.t === 'discardForLimit' && pend.mine) {
      const me = w.me!;
      const chosen = me.hand.filter((c) => ui.selected.has(cardKey(c)));
      const opt = chosen.length === 1 ? w.decisions.find((d) => d.action.t === 'discard' && sameCard(d.action.card, chosen[0]!)) : undefined;
      body.push(h('p', { class: 'tb-prompt-hint' }, `You hold ${me.hand.length}. Select one card in your hand below, then discard it. Event cards can be played instead.`));
      body.push(h('button', { type: 'button', class: 'tb-btn primary', disabled: !opt, onClick: () => opt && act(opt) }, opt ? `Discard ${cardName(chosen[0]!)}` : chosen.length > 1 ? 'Select only one card' : 'Select a card to discard'));
    } else if (pend.mine && w.decisions.length) {
      body.push(h('div', { class: 'tb-prompt-btns' }, w.decisions.map((o) => h('button', {
        type: 'button',
        class: `tb-btn ${o.action.t === 'respond' && !o.action.accept ? 'ghost' : 'primary'}`,
        onClick: () => act(o),
      }, o.label))));
    } else if (!pend.mine) {
      body.push(h('p', { class: 'tb-prompt-hint' }, `Waiting on ${name(pend.waitingOn)}.`));
    }
    return h('div', { class: `tb-prompt ${p.t}${pend.mine ? ' mine' : ''}`, role: 'group', 'aria-label': pend.title },
      h('div', { class: 'tb-prompt-title' }, pend.title, pend.waitingOn ? h('small', null, ` for ${name(pend.waitingOn)}`) : null),
      h('p', { class: 'tb-prompt-detail' }, pend.detail),
      body);
  }

  function swap<T>(list: T[], i: number, j: number): void {
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j]!, list[i]!];
  }

  // ----- piles -----
  function piles(v: GameView): Child {
    const d = deckSummary(v);
    const hb = held();
    const pile = (id: string, label: string, n: number, art: Child, click: PileId | null, extra: Child = null): HTMLElement => {
      const attrs = {
        class: `tb-pile${click ? ' clickable' : ''}${n === 0 ? ' empty' : ''}`,
        'data-fx': `pile:${id}`,
        ...(click ? { type: 'button', onClick: () => openPile(click), 'aria-label': `${label}: ${n} cards. Open the list.`, 'aria-haspopup': 'dialog' } : { 'aria-label': `${label}: ${n} cards` }),
      };
      return h(click ? 'button' : 'div', attrs,
        h('div', { class: 'tb-pile-art', style: `--depth:${Math.min(6, Math.ceil(n / 6))}` }, art),
        h('div', { class: 'tb-pile-meta' }, h('b', null, `${n}`), h('span', null, label)),
        extra);
    };
    const topFace = (c: Card | { kind: 'infection'; city: CityId } | undefined, kind: 'player' | 'infection'): Child =>
      c ? Cards.cardFace(c, { width: 64 }) : Cards.cardBack(kind, { width: 64, disabled: true });
    const lastInf = v.infectionDiscard.at(-1);
    return h('div', { class: 'tb-piles' },
      h('div', { class: 'tb-epi', title: 'Epidemic cards still in the player deck' },
        h('span', { class: 'tb-epi-icon', 'aria-hidden': 'true' }, 'EPIDEMIC'),
        h('b', null, `${d.epidemicsLeft}`),
        h('span', null, ` left of ${d.epidemicsTotal}`)),
      h('div', { class: 'tb-pile-grid' },
        pile('playerDeck', 'Player deck', d.playerDeck, Cards.cardBack('player', { width: 64 }), null,
          d.deckDoomed ? h('span', { class: 'tb-doom', title: 'Fewer than 2 cards: the next draw loses the game' }, icon(Cards.skullIcon(18))) : null),
        pile('playerDiscard', 'Player discard', d.playerDiscard, topFace(v.playerDiscard.at(-1), 'player'), 'playerDiscard'),
        pile('infectionDeck', 'Infection deck', d.infectionDeck, Cards.cardBack('infection', { width: 64 }), null),
        pile('infectionDiscard', 'Infection discard', d.infectionDiscard, topFace(lastInf ? { kind: 'infection', city: lastInf } : undefined, 'infection'), 'infectionDiscard')),
      h('button', { type: 'button', class: 'tb-link', onClick: () => openPile('removed'), 'aria-haspopup': 'dialog' }, `Removed from game (${d.removed})`));
  }

  function openPile(id: PileId): void {
    ui.pile = id;
    audio.sfx('select');
    render();
    requestAnimationFrame(() => modal.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus());
  }

  function closePile(): void {
    const was = ui.pile;
    ui.pile = null;
    render();
    if (was) root.querySelector<HTMLElement>(`[data-fx="pile:${was}"]`)?.focus();
  }

  function drawModal(v: GameView, tc: TurnControls): void {
    const kids: Child[] = [];
    const end = actionWindow(v).endTurn;
    if (ui.confirmEnd && tc.endEarlyPrompt && end) kids.push(confirmEndModal(tc.endEarlyPrompt, end));
    else if (ui.pile) kids.push(pileModal(v, ui.pile));
    else if (v.status !== 'playing' && !runner.busy && !ui.endDismissed) kids.push(endModal(v));
    patch(modal, kids);
  }

  function pileModal(v: GameView, id: PileId): Child {
    const tabs: Array<{ id: PileId; label: string; n: number }> = [
      { id: 'playerDiscard', label: 'Player discard', n: v.playerDiscard.length },
      { id: 'infectionDiscard', label: 'Infection discard', n: v.infectionDiscard.length },
      { id: 'removed', label: 'Removed from game', n: v.removedFromGame.length },
    ];
    const cards: Array<Card | { kind: 'infection'; city: CityId }> =
      id === 'playerDiscard' ? v.playerDiscard : id === 'infectionDiscard' ? v.infectionDiscard.map((city) => ({ kind: 'infection' as const, city })) : v.removedFromGame;
    const entries = pileTopFirst(cards);
    return h('div', { class: 'tb-modal-back', onClick: (e: Event) => { if (e.target === e.currentTarget) closePile(); } },
      h('div', { class: 'tb-modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'tb-pile-title', onKeydown: trapFocus },
        h('header', null,
          h('h2', { id: 'tb-pile-title' }, 'Discard piles'),
          h('button', { type: 'button', class: 'tb-btn ghost', onClick: closePile, 'aria-label': 'Close' }, 'Close')),
        h('div', { class: 'tb-tabs', role: 'tablist' }, tabs.map((t) => h('button', {
          type: 'button', role: 'tab', 'aria-selected': String(t.id === id), class: `tb-tab${t.id === id ? ' on' : ''}`,
          onClick: () => { ui.pile = t.id; render(); requestAnimationFrame(() => modal.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus()); },
        }, t.label, h('span', { class: 'tb-count' }, `${t.n}`)))),
        h('p', { class: 'tb-modal-note' }, entries.length ? 'In pile order, the top card first.' : 'This pile is empty.'),
        h('ol', { class: 'tb-pile-list', role: 'tabpanel' }, entries.map((e) => h('li', { class: e.top ? 'top' : '' },
          h('span', { class: 'tb-pos' }, e.top ? 'Top' : `#${e.position}`),
          Cards.cardFace(e.item, { width: 104 }),
          h('span', { class: 'tb-pile-name' }, e.item.kind === 'infection' ? cityName(e.item.city) : cardName(e.item)))))));
  }

  function confirmEndModal(prompt: string, end: ActionOption): Child {
    return h('div', { class: 'tb-modal-back', onClick: (e: Event) => { if (e.target === e.currentTarget) closeConfirmEnd(); } },
      h('div', { class: 'tb-modal ask', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'tb-ask-title', 'aria-describedby': 'tb-ask-text', onKeydown: trapFocus },
        h('h2', { id: 'tb-ask-title' }, 'End your turn early?'),
        h('p', { id: 'tb-ask-text' }, prompt),
        h('div', { class: 'tb-ask-btns' },
          h('button', { type: 'button', class: 'tb-btn ghost', onClick: () => closeConfirmEnd() }, 'Keep playing'),
          h('button', { type: 'button', class: 'tb-btn primary', 'data-focus': 'end-yes', onClick: () => { ui.confirmEnd = false; act(end); } }, 'End turn'))));
  }

  function endModal(v: GameView): Child {
    const won = v.status === 'won';
    const cured = DISEASES.filter((d) => v.cures[d] !== 'uncured').length;
    return h('div', { class: `tb-modal-back end ${won ? 'won' : 'lost'}` },
      h('div', { class: `tb-modal end ${won ? 'won' : 'lost'}`, role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'tb-end-title', onKeydown: trapFocus },
        h('h2', { id: 'tb-end-title' }, won ? 'Victory' : 'Pandemic'),
        h('p', { class: 'tb-end-reason' }, outcomeText(v)),
        h('p', { class: 'tb-end-stats' }, `Outbreaks ${v.outbreaks} of 8 · cures ${cured} of 4 · player deck ${deckSummary(v).playerDeck}`),
        h('button', { type: 'button', class: 'tb-btn primary', 'data-focus': 'end-ok', onClick: () => { ui.endDismissed = true; render(); } }, 'View the board')));
  }

  function trapFocus(e: KeyboardEvent): void {
    if (e.key !== 'Tab') return;
    const box = e.currentTarget as HTMLElement;
    const f = Array.from(box.querySelectorAll<HTMLElement>('button:not([disabled])'));
    if (!f.length) return;
    const first = f[0]!;
    const last = f.at(-1)!;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  function logList(v: GameView): Child {
    const lines = v.log.slice(-80);
    return h('ol', { class: 'tb-log', 'data-scroll': 'log', 'data-stick': 'bottom' }, lines.map((e) => h('li', { class: e.tag ?? '' }, e.text)));
  }

  // ----- right rail -----
  function rightRail(v: GameView): Child {
    return h('div', { class: 'tb-supply' },
      h('h2', { class: 'tb-label' }, 'Cubes left'),
      DISEASES.map((d) => {
        const left = v.cubeSupply[d];
        const limit = supplyLimit(v, d);
        const st = supplyState(left);
        const eradicated = v.cures[d] === 'eradicated';
        return h('div', {
          class: `tb-cubes ${st}${eradicated ? ' eradicated' : ''}`, style: `--c:${DISEASE_HEX[d]}`, 'data-fx': `supply:${d}`,
          'aria-label': `${humanize(d)}: ${left} of ${limit} cubes left${st === 'dead' ? '. None left: the next one placed loses the game' : st === 'warn' ? '. Danger' : ''}`,
        },
          h('div', { class: 'tb-cube-icon' }, icon(eradicated ? Cards.eradicatedMicrobeIcon(d, 26) : Cards.diseaseIcon(d, 26))),
          h('div', { class: 'tb-cube-n' }, st === 'dead' ? icon(Cards.skullIcon(34)) : `${left}`),
          h('div', { class: 'tb-cube-bar' }, h('i', { style: `width:${Math.max(0, Math.min(100, (left / limit) * 100))}%` })),
          h('small', null, eradicated ? 'Eradicated' : st === 'dead' ? 'Defeat at next cube' : st === 'warn' ? 'Critical' : `of ${limit}`));
      }));
  }

  // ----- hand tray -----
  /** The floating bar over the hand once every action is spent: Undo beside Confirm turn. */
  function confirmBar(w: ActionWindow, tc: TurnControls): Child {
    if (!tc.awaitingConfirm || !w.endTurn) return null;
    return h('div', { class: 'tb-confirm-bar', role: 'group', 'aria-label': 'Finish your turn' },
      h('p', { class: 'tb-confirm-text', role: 'status' }, tc.status),
      h('div', { class: 'tb-confirm-btns' }, undoButton(tc, true), confirmButton(w.endTurn, true)));
  }

  function handTray(v: GameView, w: ActionWindow, tc: TurnControls): Child {
    const me = w.me;
    if (!me) return h('div', { class: 'tb-hand-bar' }, h('span', { class: 'tb-label' }, 'Spectating'));
    const cards = sortHand(me.hand);
    const colour = colourOf(me);
    const eventRows = new Map(w.groups.flatMap((g) => g.rows).filter((r) => r.event).map((r) => [r.event as string, r]));
    const over = me.hand.length > 7;
    const width = root.clientWidth < 1500 ? 86 : 104;
    const face = (c: Card, stored = false): HTMLElement => {
      const k = cardKey(c);
      const playable = c.kind === 'event' && (eventRows.get(c.event)?.options.length ?? 0) > 0 && !runner.busy;
      const el = Cards.cardFace(c, { width, selected: ui.selected.has(k), ring: colour, playable });
      return h('button', {
        type: 'button',
        class: `tb-card${ui.selected.has(k) ? ' sel' : ''}${c.kind === 'event' ? ' event' : ''}${stored ? ' stored' : ''}`,
        'aria-pressed': String(ui.selected.has(k)),
        'aria-label': `${cardName(c)}${c.kind === 'event' ? ' event card' : ''}${playable ? ', playable now' : ''}`,
        'data-focus': `card:${k}`,
        style: `--pc:${colour}`,
        onClick: () => toggleCard(c),
      }, el, stored ? h('span', { class: 'tb-card-tag' }, 'Stored') : null);
    };
    return [
      confirmBar(w, tc),
      h('div', { class: 'tb-hand-bar' },
        h('button', { type: 'button', class: 'tb-hand-toggle', 'aria-expanded': String(ui.handOpen), onClick: () => { ui.handOpen = !ui.handOpen; render(); } },
          h('span', { class: 'chev', 'aria-hidden': 'true' }), 'Your hand'),
        h('span', { class: `tb-hand-count${over ? ' over' : ''}` }, `${me.hand.length} / 7`),
        ui.selected.size ? h('button', { type: 'button', class: 'tb-btn ghost small', onClick: () => { ui.selected.clear(); render(); } }, `Clear selection (${ui.selected.size})`) : h('span', { class: 'tb-hand-hint' }, 'Select cards to light them up on the globe. Gold event cards play at any time.')),
      ui.handOpen ? h('div', { class: 'tb-hand-cards', 'data-scroll': 'hand' }, cards.map((c) => face(c)), me.stored ? face(me.stored, true) : null, cards.length || me.stored ? null : h('p', { class: 'tb-none' }, 'No cards.')) : null,
    ];
  }

  function drawHover(): void {
    const v = view();
    const c = ui.hover;
    if (!v || !c) {
      hover.hidden = true;
      return;
    }
    const st = v.cities[c];
    const here = v.players.filter((p) => p.city === c);
    hover.hidden = false;
    patch(hover, [
      h('b', { class: cityColour(c) }, cityName(c)),
      DISEASES.filter((d) => st.cubes[d] > 0).map((d) => h('span', { class: `tb-hc ${d}` }, `${st.cubes[d]} ${d}`)),
      st.structures.researchStation.present ? h('span', { class: 'tb-hc station' }, 'Research station') : null,
      here.map((p) => h('span', { class: 'tb-hc pawn', style: `--pc:${colourOf(p)}` }, p.name)),
    ]);
  }

  // ----- table talk -----
  function toast(text: string, cls = ''): void {
    const t = h('div', { class: `tb-toast ${cls}` }, text);
    toasts.append(t);
    setTimeout(() => t.classList.add('out'), 3200);
    setTimeout(() => t.remove(), 3700);
  }

  function talk(r: TableRoom): void {
    const seatName = (seat: number): string => r.players.find((p) => p.seat === seat)?.name ?? 'Someone';
    if (r.nudge && r.nudge.id > seen.nudge) {
      seen.nudge = r.nudge.id;
      const n = r.nudge;
      const times = n.count > 1 ? ` ×${n.count}` : '';
      if (n.to === r.you) {
        audio.sfx('nudge');
        toast(`${seatName(n.from)} nudges you: it's your move${times}`, 'nudge me');
        left.querySelector('.tb-actions')?.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }], { duration: 300, iterations: 2 });
      } else {
        if (n.from !== r.you) audio.sfx('nudge');
        toast(`${seatName(n.from)} nudged ${seatName(n.to)}${times}`, 'nudge');
      }
      pressBadge(nudgeBtn, n.count);
    }
    if (r.undone && r.undone.id > seen.undone) {
      seen.undone = r.undone.id;
      if (runner.busy) runner.skip();
      toast(r.undone.from === r.you ? `Undid ${r.undone.label}` : `${seatName(r.undone.from)} undid a move`, 'undo');
    }
  }

  // ----- wiring -----
  const MUSIC: Record<GameView['status'], MusicState> = { playing: 'game', won: 'won', lost: 'lost' };
  function onState(s: TableRoom): void {
    room = s;
    const v = s.game;
    if (pendingEvents && s.seq >= pendingEvents.seq) {
      runner.enqueue(planTimeline(pendingEvents.events));
      pendingEvents = null;
    }
    if (v) audio.setMusic(v.outbreaks, MUSIC[v.status]);
    if (v && v.status === 'playing') ui.endDismissed = false;
    talk(s);
    render();
  }

  const offs = [
    deps.onState(onState),
    deps.onEvents((events, seq) => {
      pendingEvents = pendingEvents && pendingEvents.seq < seq ? { events: [...pendingEvents.events, ...events], seq } : { events, seq };
    }),
    deps.onError?.((m) => {
      ui.message = m;
      audio.sfx('error');
      render();
    }) ?? (() => {}),
  ];

  const onKey = (e: KeyboardEvent): void => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
      const t = e.target as HTMLElement | null;
      if (t?.closest('input, textarea, [contenteditable="true"]')) return;
      const v = view();
      if (v && turnControls(v, room).undo) {
        e.preventDefault();
        undo();
      }
      return;
    }
    if (e.key !== 'Escape') return;
    if (ui.confirmEnd) return closeConfirmEnd();
    if (ui.pile) return closePile();
    if (runner.busy) return runner.skip();
    if (ui.chooser || ui.armed || ui.open) return cancelArm();
    if (ui.selected.size) {
      ui.selected.clear();
      render();
    }
  };
  const onResize = (): void => {
    globe?.resize();
    render();
  };
  const unlock = (): void => audio.unlock();
  window.addEventListener('keydown', onKey);
  window.addEventListener('resize', onResize);
  root.addEventListener('pointerdown', unlock, { once: true });

  onState(room);
  requestAnimationFrame(() => {
    globe?.resize();
    render();
  });

  return {
    destroy() {
      for (const off of offs) off();
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
      runner.skip();
      globe?.destroy();
      root.remove();
    },
  };
}

export { planTimeline } from './director.ts';
