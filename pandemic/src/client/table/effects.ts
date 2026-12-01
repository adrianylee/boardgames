// DOM side of the animation director: one function per timeline item kind. Effects draw into the table's fx layer,
// call the globe and audio, and never touch game state. `stopEffects` clears everything for the skip button.
import type { CityId, Disease } from '../../data/map.ts';
import type { Card, PlayerId } from '../../engine/types.ts';
import type { GlobeHandle } from '../globe/api.ts';
import type { SfxKind } from '../audio/index.ts';
import type { TimelineItem } from './director.ts';
import { h } from './dom.ts';
import { cityName, eventName, humanize, infectionRate, outcomeText } from './model.ts';

export interface FxCtx {
  layer: HTMLElement;
  globe(): GlobeHandle | null;
  sfx(kind: SfxKind): void;
  cardFace(card: Card | { kind: 'infection'; city: CityId }, opts?: { width?: number }): HTMLElement;
  cardBack(kind: 'player' | 'infection', opts?: { width?: number }): HTMLElement;
  name(id: PlayerId): string;
  colour(id: PlayerId): string;
  /** a HUD element to fly from or to, by its data-fx key */
  anchor(key: string): HTMLElement | null;
}

export const DISEASE_HEX: Record<Disease, string> = { blue: '#3a86ff', yellow: '#ffd21f', black: '#aab2c5', red: '#ff3b3b' };

const timers = new Set<ReturnType<typeof setTimeout>>();
const later = (ms: number, fn: () => void): void => {
  const t = setTimeout(() => {
    timers.delete(t);
    fn();
  }, ms);
  timers.add(t);
};

function transient(ctx: FxCtx, el: HTMLElement, ms: number): HTMLElement {
  el.style.setProperty('--fx-ms', `${ms}ms`);
  ctx.layer.append(el);
  later(ms, () => el.remove());
  return el;
}

function caption(ctx: FxCtx, ms: number, title: string, text: string, tone: 'info' | 'epidemic' | 'outbreak' | 'cure' | 'turn' = 'info', progress = false): void {
  ctx.layer.querySelector('.fx-caption')?.remove();
  transient(ctx, h('div', { class: `fx-caption ${tone}`, role: 'status', 'aria-live': 'polite' },
    h('b', null, title),
    text ? h('span', null, text) : null,
    progress ? h('i', { class: 'fx-progress' }) : null), ms);
}

/** Pop a class on a HUD element so its CSS animation replays. */
function bump(ctx: FxCtx, key: string, cls: string, ms = 1600): void {
  const el = ctx.anchor(key);
  if (!el) return;
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
  later(ms, () => el.classList.remove(cls));
}

function centreOf(el: HTMLElement | null, layer: HTMLElement): { x: number; y: number } {
  const box = layer.getBoundingClientRect();
  if (!el) return { x: box.width / 2, y: box.height / 2 };
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2 - box.left, y: r.top + r.height / 2 - box.top };
}

/** A card (or card back) flies between two HUD anchors. */
function fly(ctx: FxCtx, card: HTMLElement, from: string | null, to: string | null, ms: number, delay = 0, scale = 1): void {
  const a = centreOf(from ? ctx.anchor(from) : null, ctx.layer);
  const b = centreOf(to ? ctx.anchor(to) : null, ctx.layer);
  const wrap = h('div', { class: 'fx-fly' }, card);
  ctx.layer.append(wrap);
  const anim = wrap.animate([
    { transform: `translate(${a.x}px,${a.y}px) translate(-50%,-50%) scale(${0.6 * scale}) rotate(-8deg)`, opacity: 0 },
    { transform: `translate(${(a.x + b.x) / 2}px,${Math.min(a.y, b.y) - 60}px) translate(-50%,-50%) scale(${1.15 * scale}) rotate(4deg)`, opacity: 1, offset: 0.5 },
    { transform: `translate(${b.x}px,${b.y}px) translate(-50%,-50%) scale(${0.7 * scale}) rotate(0deg)`, opacity: 0.2 },
  ], { duration: ms, delay, easing: 'cubic-bezier(.45,.05,.35,1)', fill: 'both' });
  anim.finished.then(() => wrap.remove(), () => wrap.remove());
}

function stamp(ctx: FxCtx, cls: string, words: string, ms: number): void {
  transient(ctx, h('div', { class: `fx-stamp ${cls}` }, words), ms);
}

const EPIDEMIC_TEXT = {
  increase: (rate: number): [string, string] => [`1. Increase`, `The infection rate marker moves up. From now on ${rate} infection cards are flipped every turn.`],
  infect: (city: string): [string, string] => [`2. Infect`, `The bottom card of the infection deck is drawn. ${city} receives 3 cubes at once; any excess breaks out.`],
  intensify: (cards: number): [string, string] => [`3. Intensify`, `The ${cards} cards of the infection discard are shuffled and put on top of the infection deck. Those cities will be hit again soon.`],
};

function epidemicWash(ctx: FxCtx, ms: number): void {
  const corners = ['tl', 'tr', 'bl', 'br', 'tc', 'bc'].map((c) => h('span', { class: `fx-ep-word ${c}` }, 'EPIDEMIC'));
  transient(ctx, h('div', { class: 'fx-epidemic', 'aria-hidden': 'true' }, h('div', { class: 'fx-ep-flash' }), corners, h('div', { class: 'fx-ep-centre' }, 'EPIDEMIC')), ms);
}

export function playItem(item: TimelineItem, ctx: FxCtx): void {
  const g = ctx.globe();
  const ms = item.ms;
  switch (item.k) {
    case 'move': {
      ctx.sfx(item.teleport ? 'teleport' : 'move');
      void g?.arc(item.from, item.to, item.arc).catch(() => {});
      const verb = item.arc === 'drive' ? 'drives to' : item.arc === 'shuttle' ? 'takes a shuttle to' : item.arc === 'airlift' ? 'is airlifted to' : 'flies to';
      caption(ctx, ms, ctx.name(item.player), `${verb} ${cityName(item.to)}`, 'info');
      if (item.teleport) bump(ctx, `player:${item.player}`, 'fx-ping', ms);
      break;
    }
    case 'share':
      ctx.sfx('share');
      fly(ctx, ctx.cardFace({ kind: 'city', city: item.city }, { width: 96 }), `player:${item.from}`, `player:${item.to}`, ms);
      caption(ctx, ms, 'Shared knowledge', `${ctx.name(item.from)} gives ${cityName(item.city)} to ${ctx.name(item.to)}`, 'info');
      break;
    case 'treat':
      ctx.sfx('treat');
      g?.flash(item.city, 'treat', item.disease);
      bump(ctx, `supply:${item.disease}`, 'fx-gain');
      caption(ctx, ms, 'Treated', `${item.n} ${item.disease} cube${item.n === 1 ? '' : 's'} removed in ${cityName(item.city)}`, 'info');
      break;
    case 'build':
      ctx.sfx('build');
      g?.flash(item.city, 'station');
      caption(ctx, ms, 'Research station', `built in ${cityName(item.city)}`, 'info');
      break;
    case 'cure':
      ctx.sfx('cure');
      bump(ctx, `cure:${item.disease}`, 'fx-cure', ms);
      transient(ctx, h('div', { class: 'fx-burst', style: `--c:${DISEASE_HEX[item.disease]}` }), ms);
      stamp(ctx, 'cure', `${humanize(item.disease)} cure discovered`, ms);
      break;
    case 'eradicate':
      ctx.sfx('eradicate');
      bump(ctx, `cure:${item.disease}`, 'fx-eradicate', ms);
      transient(ctx, h('div', { class: 'fx-burst big', style: `--c:${DISEASE_HEX[item.disease]}` }), ms);
      transient(ctx, h('div', { class: 'fx-burst big late', style: `--c:${DISEASE_HEX[item.disease]}` }), ms);
      stamp(ctx, 'eradicate', `${humanize(item.disease)} eradicated`, ms);
      break;
    case 'infect':
      ctx.sfx('infect');
      g?.flash(item.city, 'infect', item.disease);
      bump(ctx, 'pile:infectionDiscard', 'fx-ping', ms);
      caption(ctx, ms, 'Infection', `${cityName(item.city)} (${item.cubes.reduce((n, c) => n + c.n, 0)} cube${item.cubes.reduce((n, c) => n + c.n, 0) === 1 ? '' : 's'})`, 'info');
      break;
    case 'spread':
      if (item.from) void g?.arc(item.from, item.city, 'outbreak').catch(() => {});
      g?.flash(item.city, 'infect', item.disease);
      break;
    case 'prevented':
      caption(ctx, ms, 'Protected', `no ${item.disease} cube lands in ${cityName(item.city)}`, 'info');
      break;
    case 'outbreak':
      ctx.sfx('outbreak');
      g?.focus(item.city);
      g?.flash(item.city, 'outbreak', item.disease);
      bump(ctx, 'track:outbreaks', 'fx-hit', ms);
      transient(ctx, h('div', { class: 'fx-red', 'aria-hidden': 'true' }), ms);
      transient(ctx, h('div', { class: 'fx-banner outbreak', role: 'alert' },
        h('small', null, item.chain > 1 ? `Chain reaction ${item.chain}` : 'Outbreak'),
        h('b', null, cityName(item.city)),
        h('span', null, `${humanize(item.disease)} spreads to every connected city. Outbreaks ${item.count} of 8.`)), ms);
      break;
    case 'epidemic': {
      const of = item.of > 1 ? ` (${item.ordinal} of ${item.of})` : '';
      epidemicWash(ctx, ms);
      if (item.step === 'increase') {
        ctx.sfx('epidemic');
        bump(ctx, 'track:rate', 'fx-hit', ms);
        const [t, s] = EPIDEMIC_TEXT.increase(item.rate ?? infectionRate(item.rateIndex ?? 0));
        caption(ctx, ms, `Epidemic${of}: ${t}`, s, 'epidemic', true);
      } else if (item.step === 'infect') {
        ctx.sfx('infect');
        if (item.city) {
          g?.focus(item.city);
          g?.flash(item.city, 'epidemic', item.disease);
          later(400, () => ctx.globe()?.flash(item.city!, 'epidemic', item.disease));
          fly(ctx, ctx.cardFace({ kind: 'infection', city: item.city }, { width: 120 }), 'pile:infectionDeck', null, Math.min(ms, 2400), 0, 1.6);
        }
        const [t, s] = EPIDEMIC_TEXT.infect(item.city ? cityName(item.city) : 'A city');
        caption(ctx, ms, `Epidemic${of}: ${t}`, s, 'epidemic', true);
      } else {
        ctx.sfx('draw');
        const n = Math.max(3, Math.min(item.cards ?? 6, 12));
        for (let i = 0; i < n; i++) fly(ctx, ctx.cardBack('infection', { width: 70 }), 'pile:infectionDiscard', 'pile:infectionDeck', 1100, 250 + i * 280);
        later(n * 280 + 1300, () => ctx.sfx('draw'));
        bump(ctx, 'pile:infectionDeck', 'fx-shuffle', ms);
        const [t, s] = EPIDEMIC_TEXT.intensify(item.cards ?? 0);
        caption(ctx, ms, `Epidemic${of}: ${t}`, s, 'epidemic', true);
      }
      break;
    }
    case 'draw':
      ctx.sfx('draw');
      if (item.epidemic) {
        fly(ctx, ctx.cardFace(item.card, { width: 120 }), 'pile:playerDeck', null, ms, 0, 1.8);
        caption(ctx, ms, 'Epidemic drawn', `${ctx.name(item.player)} draws an Epidemic card.`, 'epidemic');
      } else {
        fly(ctx, ctx.cardBack('player', { width: 56 }), 'pile:playerDeck', `player:${item.player}`, ms + 300);
      }
      break;
    case 'event':
      ctx.sfx('event');
      fly(ctx, ctx.cardFace({ kind: 'event', event: item.event as never }, { width: 120 }), `player:${item.player}`, null, ms, 0, 1.4);
      caption(ctx, ms, eventName(item.event), `played by ${ctx.name(item.player)}`, 'cure');
      break;
    case 'store':
      ctx.sfx('select');
      caption(ctx, ms, 'Stored', `${ctx.name(item.player)} keeps ${eventName(item.event)} for later`, 'info');
      break;
    case 'forecast':
      caption(ctx, ms, 'Forecast', `${ctx.name(item.player)} studies the top of the infection deck`, 'info');
      break;
    case 'quiet':
      caption(ctx, ms, 'One Quiet Night', 'The next Infect Cities step is skipped.', 'cure');
      break;
    case 'removeInfection':
      ctx.sfx('event');
      caption(ctx, ms, 'Resilient Population', `${cityName(item.city)} is removed from the infection discard for good`, 'cure');
      break;
    case 'turn':
      caption(ctx, ms, `${ctx.name(item.player)}'s turn`, '', 'turn');
      bump(ctx, `player:${item.player}`, 'fx-ping', ms);
      break;
    case 'end':
      if (item.result === 'lost') {
        ctx.sfx('pandemic');
        transient(ctx, h('div', { class: 'fx-collapse', role: 'alert' },
          h('div', { class: 'fx-collapse-title' }, 'PANDEMIC'),
          h('div', { class: 'fx-collapse-reason' }, outcomeText({ status: 'lost', endReason: item.reason ?? undefined }))), ms);
      } else {
        ctx.sfx('win');
        transient(ctx, h('div', { class: 'fx-victory', role: 'alert' }, h('div', { class: 'fx-victory-title' }, 'CURED'), h('div', null, outcomeText({ status: 'won' }))), ms);
      }
      break;
  }
}

export function stopEffects(ctx: FxCtx): void {
  for (const t of timers) clearTimeout(t);
  timers.clear();
  ctx.layer.replaceChildren();
}
