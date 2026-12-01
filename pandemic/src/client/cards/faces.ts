import { CITY_BY_ID } from '../../data/map.ts';
import type { CityId } from '../../data/map.ts';
import type { Card } from '../../engine/types.ts';
import { FONT_DISPLAY, FONT_TEXT } from '../fonts.ts';
import type { EventId } from '../../legacy/ids.ts';
import { biohazardGlyph, diseaseGlyph, esc, eventGlyph, medCross } from './glyphs.ts';
import { miniMapInner } from './icons.ts';
import { EVENT_INFO } from './info.ts';
import { DISEASE_STYLE, EVENT_GOLD } from './palette.ts';
import { MAP_H, MAP_W } from './project.ts';

export interface CardOpts {
  /** pixel width; height follows the 5:7 aspect */
  width?: number;
  selected?: boolean;
  disabled?: boolean;
  /** viewer colour used for the selection ring */
  ring?: string;
  /** show a play button affordance on event cards */
  playable?: boolean;
}

export type FaceCard = Card | { kind: 'infection'; city: CityId };


const GREEN = '#3ddc6a';
const STYLE_ID = 'pd-card-styles';

const CSS = `
.pd-card{position:relative;display:inline-block;flex:none;box-sizing:border-box;border-radius:5.6%;overflow:visible;user-select:none;
  box-shadow:0 2px 6px rgba(0,0,0,.45);transition:transform .14s ease,box-shadow .14s ease,filter .14s ease,opacity .14s ease;font-family:${FONT_TEXT}}
.pd-card__art{position:absolute;inset:0;width:100%;height:100%;display:block}
.pd-card--selected{transform:translateY(-6%);box-shadow:0 0 0 3px #12161d,0 0 0 6px var(--pd-ring,#ffe14a),0 10px 22px rgba(0,0,0,.55)}
.pd-card--disabled{opacity:.45;filter:grayscale(.85);cursor:not-allowed}
.pd-card:not(.pd-card--disabled):not(.pd-card--back):hover{transform:translateY(-3%)}
.pd-card--selected:not(.pd-card--disabled):hover{transform:translateY(-6%)}
.pd-card__text{position:absolute;left:8%;right:8%;top:59%;height:26%;display:flex;align-items:center;justify-content:center;text-align:center;
  font-size:1.18em;line-height:1.15;font-weight:700;color:${EVENT_GOLD.ink};pointer-events:none}
.pd-card__steps{position:absolute;left:8%;right:8%;top:57%;display:grid;gap:.45em;font-size:1em;line-height:1.12;color:#d9f7e1;pointer-events:none}
.pd-card__steps b{color:${GREEN};letter-spacing:.06em}
.pd-card__play{position:absolute;left:50%;bottom:3.2%;transform:translateX(-50%);font:700 .9em/1 ${FONT_TEXT};letter-spacing:.14em;
  padding:.42em 1.4em;border-radius:99px;border:2px solid ${EVENT_GOLD.ink};background:${EVENT_GOLD.ink};color:${EVENT_GOLD.light};cursor:pointer}
.pd-card__play:hover:not(:disabled){background:#fff6d0;color:${EVENT_GOLD.ink}}
.pd-card__play:disabled{cursor:not-allowed;opacity:.6}
`;

function ensureStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const s = document.createElement('style');
  s.id = STYLE_ID;
  s.textContent = CSS;
  document.head.appendChild(s);
}

let uid = 0;

const R = 14;
const topRounded = (h: number) => `M0 ${R}Q0 0 ${R} 0H${250 - R}Q250 0 250 ${R}V${h}H0Z`;
const glyphAt = (inner: string, x: number, y: number, size: number) => `<g transform="translate(${x} ${y}) scale(${size / 100})">${inner}</g>`;
const mapPanel = (city: CityId, x: number, y: number, w: number, colour?: string) =>
  `<svg x="${x}" y="${y}" width="${w}" height="${(w * MAP_H) / MAP_W}" viewBox="0 0 ${MAP_W} ${MAP_H}">${miniMapInner(city, colour)}</svg>`;

/** font size that keeps `text` within `avail` px of a 250 px card */
export function fitSize(text: string, avail: number, max: number): number {
  return Math.min(max, Math.floor((avail / Math.max(1, text.length * 0.56)) * 10) / 10);
}

const nameText = (text: string, y: number, fill: string, max: number, avail = 214): string => {
  const up = text.toUpperCase();
  return `<text x="125" y="${y}" text-anchor="middle" font-family="${FONT_DISPLAY}" font-weight="700" font-size="${fitSize(up, avail, max)}" fill="${fill}" letter-spacing=".5">${esc(up)}</text>`;
};

const camelWords = (id: string): string => id.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());

function shell(opts: CardOpts, kind: string, art: string, extra: string, data: Record<string, string>): HTMLElement {
  ensureStyles();
  const w = opts.width ?? 160;
  const el = document.createElement('div');
  el.className = `pd-card pd-card--${kind}${opts.selected ? ' pd-card--selected' : ''}${opts.disabled ? ' pd-card--disabled' : ''}`;
  el.style.cssText = `width:${w}px;height:${Math.round((w * 7) / 5)}px;font-size:${w / 20}px;--pd-ring:${opts.ring ?? '#ffe14a'}`;
  for (const [k, v] of Object.entries(data)) el.dataset[k] = v;
  if (opts.selected) el.setAttribute('aria-pressed', 'true');
  if (opts.disabled) el.setAttribute('aria-disabled', 'true');
  el.innerHTML = `<svg class="pd-card__art" viewBox="0 0 250 350" preserveAspectRatio="none" aria-hidden="true">${art}</svg>${extra}`;
  return el;
}

function cityArt(city: CityId, infection: boolean): string {
  const c = CITY_BY_ID[city];
  const s = DISEASE_STYLE[c.color];
  const body = infection ? '#0e2a22' : '#f4eedb';
  const label = infection ? '#9ff0b6' : s.dark;
  return (
    `<rect x="1.5" y="1.5" width="247" height="347" rx="${R}" fill="${body}" stroke="${infection ? GREEN : s.dark}" stroke-width="3"/>` +
    `<path d="${topRounded(92)}" fill="${s.base}"/><rect y="92" width="250" height="5" fill="${s.dark}"/>` +
    `<text x="125" y="22" text-anchor="middle" font-family="${FONT_DISPLAY}" font-weight="700" font-size="11" letter-spacing="2.2" fill="${s.ink}" opacity=".85">${infection ? 'INFECTION' : 'CITY'}</text>` +
    glyphAt(`<circle cx="50" cy="50" r="48" fill="#fff" opacity=".92"/>${diseaseGlyph(c.color)}`, 12, 6, 30) +
    glyphAt(`<circle cx="50" cy="50" r="48" fill="#fff" opacity=".92"/>${diseaseGlyph(c.color)}`, 208, 6, 30) +
    nameText(c.name, 66, s.ink, 38) +
    `<rect x="11" y="107" width="228" height="90" rx="5" fill="${s.dark}"/>` +
    mapPanel(city, 12, 108, 226) +
    glyphAt(`<circle cx="50" cy="50" r="49" fill="${s.base}" opacity=".16"/>${diseaseGlyph(c.color)}`, 77, 208, 96) +
    `<text x="125" y="335" text-anchor="middle" font-family="${FONT_DISPLAY}" font-weight="700" font-size="14" letter-spacing="3" fill="${label}">${s.label.toUpperCase()} DISEASE</text>`
  );
}

function eventArt(e: EventId, name: string): string {
  const id = `pd-g${uid++}`;
  const g = EVENT_GOLD;
  const stripes = Array.from({ length: 14 }, (_, i) => `<polygon points="${i * 20},0 ${i * 20 + 10},0 ${i * 20 - 2},12 ${i * 20 - 12},12" fill="${g.ink}"/>`).join('');
  return (
    `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd25a"/><stop offset="1" stop-color="#e0961a"/></linearGradient></defs>` +
    `<rect x="1.5" y="1.5" width="247" height="347" rx="${R}" fill="url(#${id})" stroke="${g.ink}" stroke-width="3"/>` +
    `<path d="${topRounded(14)}" fill="${g.light}"/><g>${stripes}</g>` +
    `<text x="125" y="34" text-anchor="middle" font-family="${FONT_DISPLAY}" font-weight="700" font-size="11" letter-spacing="4" fill="${g.dark}">EVENT</text>` +
    nameText(name, 62, g.ink, 28) +
    `<circle cx="125" cy="130" r="58" fill="${g.light}" stroke="${g.ink}" stroke-width="4"/><circle cx="125" cy="130" r="50" fill="none" stroke="${g.dark}" stroke-width="1.5" stroke-dasharray="3 4"/>` +
    glyphAt(eventGlyph(e), 75, 80, 100) +
    `<rect x="14" y="207" width="222" height="90" rx="8" fill="${g.light}" opacity=".55"/>`
  );
}

function epidemicArt(): string {
  return (
    `<rect x="1.5" y="1.5" width="247" height="347" rx="${R}" fill="#0a1510" stroke="${GREEN}" stroke-width="3"/>` +
    `<path d="${topRounded(46)}" fill="#16a34a"/>` +
    `<text x="125" y="34" text-anchor="middle" font-family="${FONT_DISPLAY}" font-weight="700" font-size="27" letter-spacing="5" fill="#04130a">EPIDEMIC</text>` +
    `<circle cx="125" cy="130" r="64" fill="#10241a" stroke="${GREEN}" stroke-width="2.5"/>` +
    glyphAt(biohazardGlyph(GREEN, '#10241a'), 60, 65, 130)
  );
}

function backArt(kind: 'player' | 'infection'): string {
  const player = kind === 'player';
  const bg = player ? '#0f4c5c' : '#0e3b22';
  const fg = player ? '#bfeaf2' : GREEN;
  const rings = [100, 80, 60].map((r) => `<circle cx="125" cy="175" r="${r}" fill="none" stroke="${fg}" stroke-width="1" opacity=".25"/>`).join('');
  return (
    `<rect x="1.5" y="1.5" width="247" height="347" rx="${R}" fill="${bg}" stroke="${fg}" stroke-width="3"/>` +
    `<rect x="12" y="12" width="226" height="326" rx="8" fill="none" stroke="${fg}" stroke-width="1.5" opacity=".6"/>` +
    rings +
    glyphAt(player ? medCross(fg) : biohazardGlyph(fg, bg), 65, 115, 120) +
    `<text x="125" y="46" text-anchor="middle" font-family="${FONT_DISPLAY}" font-weight="700" font-size="19" letter-spacing="6" fill="${fg}">PANDEMIC</text>` +
    `<text x="125" y="322" text-anchor="middle" font-family="${FONT_DISPLAY}" font-weight="700" font-size="14" letter-spacing="5" fill="${fg}">${player ? 'PLAYER' : 'INFECTION'}</text>`
  );
}

function genericArt(name: string): string {
  return (
    `<rect x="1.5" y="1.5" width="247" height="347" rx="${R}" fill="#d9dde4" stroke="#4b5563" stroke-width="3"/>` +
    nameText(name, 180, '#1f2937', 26)
  );
}

export function cardFace(card: FaceCard, opts: CardOpts = {}): HTMLElement {
  switch (card.kind) {
    case 'city': {
      const c = CITY_BY_ID[card.city];
      const el = shell(opts, 'city', cityArt(card.city, false), '', { kind: 'city', city: card.city, disease: c.color });
      el.setAttribute('aria-label', `${c.name} city card, ${c.color}`);
      return el;
    }
    case 'infection': {
      const c = CITY_BY_ID[card.city];
      const el = shell(opts, 'infection', cityArt(card.city, true), '', { kind: 'infection', city: card.city, disease: c.color });
      el.setAttribute('aria-label', `${c.name} infection card, ${c.color}`);
      return el;
    }
    case 'event': {
      const info = EVENT_INFO[card.event];
      const name = info?.name ?? camelWords(card.event);
      const play = opts.playable ? `<button type="button" class="pd-card__play" data-action="play"${opts.disabled ? ' disabled' : ''}>PLAY</button>` : '';
      const text = `<div class="pd-card__text">${esc(info?.text ?? '')}</div>`;
      const el = shell(opts, 'event', eventArt(card.event, name), text + play, { kind: 'event', event: card.event });
      el.setAttribute('aria-label', `${name} event card`);
      return el;
    }
    case 'epidemic': {
      const steps =
        `<div class="pd-card__steps"><div><b>1 INCREASE</b> Move the infection rate marker forward 1 space.</div>` +
        `<div><b>2 INFECT</b> Draw the bottom Infection card and put 3 cubes on that city.</div>` +
        `<div><b>3 INTENSIFY</b> Shuffle the Infection discard pile and put it on top of the Infection deck.</div></div>`;
      const el = shell(opts, 'epidemic', epidemicArt(), steps, { kind: 'epidemic' });
      el.setAttribute('aria-label', 'Epidemic card');
      return el;
    }
    case 'equipment': {
      const name = camelWords(card.equipment);
      return shell(opts, 'equipment', genericArt(name), '', { kind: 'equipment', equipment: card.equipment });
    }
  }
}

export function cardBack(kind: 'player' | 'infection', opts: CardOpts = {}): HTMLElement {
  const el = shell(opts, 'back', backArt(kind), '', { kind: 'back', deck: kind });
  el.classList.add('pd-card--back');
  el.setAttribute('aria-label', `${kind} deck`);
  return el;
}
