// Voidwake art: original SVG icons, the Deep Space palette and the board layout shared by the HUD and the 3D map.
import { buildMap } from './data.js';

export const IC = {
  hit: '<path d="M12 1.5l1.8 4.6 4.2-2.6-1.2 4.8 4.9.4-3.9 3 3.6 3.3-4.9.2.9 4.9-4.2-2.6-1.9 4.6-1.8-4.6-4.3 2.4 1.1-4.8-4.9-.5 3.9-3-3.5-3.4 4.9-.1-.8-4.9 4.1 2.7z" stroke="none"/>',
  self: '<path d="M12.5 2c.6 4.4 6 6.6 6 12.3A6.4 6.4 0 015.6 14.6c0-3.2 1.8-5 3.3-6.4.1 2.2 1 3.3 2.1 3.7-.6-3.5.2-6.7 1.5-9.9z" stroke="none"/>',
  intercept: '<circle cx="12" cy="12" r="8.6" fill="none" stroke-width="2.6" stroke-dasharray="2.3 2.2"/>',
  bhit: '<path fill-rule="evenodd" d="M12 1.5l1.8 4.6 4.2-2.6-1.2 4.8 4.9.4-3.9 3 3.6 3.3-4.9.2.9 4.9-4.2-2.6-1.9 4.6-1.8-4.6-4.3 2.4 1.1-4.8-4.9-.5 3.9-3-3.5-3.4 4.9-.1-.8-4.9 4.1 2.7zM12 8.2l4.4 7.4H7.6z" stroke="none"/>',
  key: '<circle cx="8" cy="12" r="4.5" fill="none" stroke-width="2.8"/><path d="M12.5 12H22M18.5 12v4M21.5 12v3" stroke-width="2.8" fill="none"/>',
  magnate: '<ellipse cx="12" cy="7" rx="7" ry="3"/><path d="M5 7v5c0 1.7 3.1 3 7 3s7-1.3 7-3V7M5 12v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5" fill="none" stroke-width="2"/>',
  despot: '<rect x="2" y="8" width="11" height="8" rx="4" fill="none" stroke-width="2.4"/><rect x="11" y="8" width="11" height="8" rx="4" fill="none" stroke-width="2.4"/>',
  conqueror: '<path d="M5 5l14 14M19 5L5 19" stroke-width="2.6" fill="none"/><path d="M3 15l6 6M15 21l6-6" stroke-width="2.6" fill="none"/>',
  curator: '<path d="M6 3h12l4 6-10 12L2 9z" stroke="none"/><path d="M2 9h20M9 3l3 18 3-18" stroke="#1a1036" stroke-width="1" fill="none" opacity=".5"/>',
  seer: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" fill="none" stroke-width="2"/><circle cx="12" cy="12" r="3.3" stroke="none"/>',
  ini: '<path d="M12 1l4 11-4 11-4-11z" stroke="none"/><path d="M1 12l11-3 11 3-11 3z" stroke="none" opacity=".6"/>',
  ship: '<path d="M12 2l7 18-7-4-7 4z" stroke="none"/>',
  city: '<path d="M3 21V11h4V7h4v14M13 21V4h5v17M20 21v-8h2v8z" stroke="none"/>',
  port: '<circle cx="12" cy="12" r="7" fill="none" stroke-width="2.4"/><circle cx="12" cy="12" r="2.5" stroke="none"/>',
  envoy: '<path d="M12 2l7 10-7 10-7-10z" stroke="none"/>',
  cityTri: '<path d="M12 2.5L22.6 21H1.4z" stroke="none"/><path d="M8 18.5v-4.5h2.2v-2.4h2.4v6.9M14.2 18.5v-5.3h2.3v5.3" fill="#0b0f1f" stroke="none"/>',
  trophy: '<path d="M6 3h12v5a6 6 0 01-12 0zM9 19h6l1 2H8zM11 14h2v5h-2z" stroke="none"/>',
  captive: '<circle cx="12" cy="8" r="4" stroke="none"/><path d="M4 21c0-4 4-7 8-7s8 3 8 7" stroke="none"/>',
  infamy: '<path d="M12 2L2 21h20z" stroke="none"/><path d="M12 9v5M12 17v.5" stroke="#1a0a0a" stroke-width="2.4"/>',
  hand: '<rect x="4" y="3" width="11" height="16" rx="2" stroke="none" opacity=".55"/><rect x="9" y="5" width="11" height="16" rx="2" stroke="none"/>',
  deck: '<rect x="4" y="5" width="16" height="3" rx="1" stroke="none" opacity=".5"/><rect x="4" y="10.5" width="16" height="3" rx="1" stroke="none" opacity=".75"/><rect x="4" y="16" width="16" height="3" rx="1" stroke="none"/>',
};
export const ico = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24">${IC[n] || ''}</svg>`;
export const meeple = (col) => `<svg class="meep" viewBox="0 0 24 24"><path fill="${col}" stroke="rgba(0,0,0,.55)" stroke-width="1" d="M12 1.5a4 4 0 0 1 4 4c0 1.3-.5 2.2-1.2 2.9 2.6.6 7.7 1.9 7.7 4.4 0 1.5-2.4 1.6-4.5 1.3l2.8 6.6c.3.8-.2 1.8-1.2 1.8H15c-.7 0-1.1-.4-1.4-1L12 18l-1.6 3.5c-.3.6-.7 1-1.4 1H4.4c-1 0-1.5-1-1.2-1.8L6 14.1c-2.1.3-4.5.2-4.5-1.3 0-2.5 5.1-3.8 7.7-4.4A4 4 0 0 1 8 5.5a4 4 0 0 1 4-4Z"/></svg>`;

// One flat colour per ambition, worn by its planets, its resource tokens and its row on the ambitions board.
// Alloy and Fuel feed Magnate, Artifact feeds Curator, Psi feeds Seer. Arms feeds none.
export const PLANET_COL = { alloy: '#e0a83a', fuel: '#e0a83a', artifact: '#2fc0b0', psi: '#a35ee6', arms: '#d4513f' };
export const RES_INFO = {
  alloy: { name: 'Alloy', glyph: '▣' }, fuel: { name: 'Fuel', glyph: '◍' }, arms: { name: 'Arms', glyph: '✦' },
  artifact: { name: 'Artifact', glyph: '◈' }, psi: { name: 'Psi', glyph: '◉' },
};
for (const r in RES_INFO) RES_INFO[r].color = PLANET_COL[r];
export const SUIT_AMB = { alloy: 'magnate', fuel: 'magnate', artifact: 'curator', psi: 'seer' };
export const AMB_RES = { magnate: ['alloy', 'fuel'], curator: ['artifact'], seer: ['psi'] };
export const AMB_COL = { magnate: PLANET_COL.alloy, curator: PLANET_COL.artifact, seer: PLANET_COL.psi, despot: '#b9a7e6', conqueror: '#b9a7e6' };
export const RES_DESC = {
  alloy: ['Prelude: spend it to take a Build or Repair action.', 'Counts toward Magnate.'],
  fuel: ['Prelude: spend it to take a Move action.', 'Counts toward Magnate.'],
  arms: ["Prelude: spend it so this turn your card's pips can also take Battle actions.", 'Counts toward no ambition.'],
  artifact: ['Prelude: spend it to take a Secure action.', 'Counts toward Curator.'],
  psi: ['Prelude: spend it to take an action listed on the lead card.', 'Counts toward Seer.'],
};
// Action cards carry no art: a solid suit colour, with ink chosen to read on it.
export const SUIT_COLOR = { transit: '#2f78d0', industry: '#e8892c', warfare: '#c93a2c', governance: '#f1ede4' };
export const SUIT_INK = { transit: '#ffffff', industry: '#1c1408', warfare: '#ffffff', governance: '#1c1814' };
export const SUIT_ICON = { transit: 'ship', industry: 'city', warfare: 'conqueror', governance: 'envoy' };
export const DICE_COL = { skirmish: '#2f8fc4', assault: '#c23b2e', raid: '#e0782a' };
export const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];

// Board layout: sector s is centred at -60 + (s-1)*60 degrees (sector 1 at the upper right, numbered clockwise), so
// no sector hangs straight down behind your hand. The gate
// sits on the inner ring and planets a, b, c fan out on the outer ring. `view` is the in-play map from the server:
// it supplies adjacency (including the gate-to-gate path over covered sectors) and reshaped planet types.
export function layoutSystems(out = [], view = null) {
  const full = buildMap(), systems = [], byId = {}, sectors = [];
  for (let s = 1; s <= 6; s++) {
    const mid = -60 + (s - 1) * 60, covered = out.includes(s);
    sectors.push({ id: s, angle: mid, out: covered });
    const add = (id, angle) => {
      const v = view?.[id];
      const sys = { ...full[id], angle, out: covered, adj: covered ? [] : v ? v.adj : full[id].adj.filter((x) => !out.includes(full[x].sector)) };
      if (v?.type) sys.type = v.type;
      systems.push(sys); byId[id] = sys;
    };
    add(`g${s}`, mid);
    'abc'.split('').forEach((L, i) => add(`${s}${L}`, mid - 19 + i * 19));
  }
  return { systems, byId, sectors };
}
