// Voidwake art: original SVG icons, resource colours and the board geometry shared by the HUD and the 3D board.
import { DICE as RAW_DICE, buildMap } from "./data.js";

export const IC = {
  alloy: '<path d="M3 18 6.6 10h10.8L21 18Z"/><path d="M6.6 10 8.6 6h6.8l2 4Z" opacity=".65"/>',
  fuel: '<path d="M12 2.5S5 10.6 5 15a7 7 0 0 0 14 0c0-4.4-7-12.5-7-12.5Z"/>',
  arms: '<path d="M12 2 14 10 22 12 14 14 12 22 10 14 2 12 10 10Z"/>',
  artifact: '<path fill-rule="evenodd" d="M12 2 20.5 12 12 22 3.5 12ZM12 7.5 8.3 12l3.7 4.5 3.7-4.5Z"/>',
  psi: '<path fill-rule="evenodd" d="M1.5 12C6 4.5 18 4.5 22.5 12 18 19.5 6 19.5 1.5 12Zm10.5 4a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm0-2a2 2 0 1 1 0-4 2 2 0 0 1 0 4Z"/>',
  governance: '<path d="M12 2 22 7H2Z"/><path d="M4 9h3v9H4zm6.5 0h3v9h-3zM17 9h3v9h-3zM2 19.5h20V22H2z"/>',
  warfare: '<path d="M4 2l8.5 8.5-2 2L2 4V2zM20 2h2v2l-8.5 8.5-2-2z"/><path d="M5 14l5 5-2 2-1.5-1.5L4 22l-2-2 2.5-2.5L3 16zm14 0 2 2-1.5 1.5L22 20l-2 2-2.5-2.5L16 21l-2-2z"/>',
  industry: '<path fill-rule="evenodd" d="M10.3 2h3.4l.5 2.6 1.9.8 2.2-1.5 2.4 2.4-1.5 2.2.8 1.9 2.6.5v3.4l-2.6.5-.8 1.9 1.5 2.2-2.4 2.4-2.2-1.5-1.9.8-.5 2.6h-3.4l-.5-2.6-1.9-.8-2.2 1.5-2.4-2.4 1.5-2.2-.8-1.9L1.4 13.7v-3.4l2.6-.5.8-1.9-1.5-2.2 2.4-2.4 2.2 1.5 1.9-.8ZM12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z"/>',
  transit: '<path d="M3 5h4l7 7-7 7H3l7-7zm8 0h4l7 7-7 7h-4l7-7z"/>',
  magnate: '<path d="M3 8l4.5 3.5L12 4l4.5 7.5L21 8l-2 11H5Z"/>',
  despot: '<path fill-rule="evenodd" d="M8 3a5 5 0 0 0-5 5v1h3V8a2 2 0 0 1 4 0v1h3V8a5 5 0 0 0-5-5ZM3 11h10v10H3Zm5 3a1.5 1.5 0 0 0-.8 2.8V19h1.6v-2.2A1.5 1.5 0 0 0 8 14Z"/><path d="M15 12h6v2h-6zm0 4h6v2h-6z" opacity=".6"/>',
  conqueror: '<path d="M12 2l2.2 4.8 5.3.6-3.9 3.6 1 5.2L12 13.6 7.4 16.2l1-5.2L4.5 7.4l5.3-.6Z"/><path d="M6 18h12v3H6z"/>',
  curator: '<path fill-rule="evenodd" d="M12 2 20.5 12 12 22 3.5 12ZM12 7.5 8.3 12l3.7 4.5 3.7-4.5Z"/>',
  seer: '<path fill-rule="evenodd" d="M1.5 12C6 4.5 18 4.5 22.5 12 18 19.5 6 19.5 1.5 12Zm10.5 4a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm0-2a2 2 0 1 1 0-4 2 2 0 0 1 0 4Z"/>',
  any: '<path d="M12 2l2.6 6.9L22 9.3l-5.8 4.6 2 7.1L12 17l-6.2 4 2-7.1L2 9.3l7.4-.4Z"/>',
  hit: '<path d="M12 1l2.2 6.3L20.5 4l-3.3 6 5.8 2-5.8 2 3.3 6-6.3-3.3L12 23l-2.2-6.3L3.5 20l3.3-6L1 12l5.8-2-3.3-6 6.3 3.3Z"/>',
  self: '<path fill-rule="evenodd" d="M12 1l2.2 6.3L20.5 4l-3.3 6 5.8 2-5.8 2 3.3 6-6.3-3.3L12 23l-2.2-6.3L3.5 20l3.3-6L1 12l5.8-2-3.3-6 6.3 3.3ZM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z"/>',
  intercept: '<path fill-rule="evenodd" d="M12 2l9 3.5V11c0 5.5-3.8 9.6-9 11-5.2-1.4-9-5.5-9-11V5.5Zm0 5-1.2 3.8H7l3 2.3-1.1 3.7 3.1-2.3 3.1 2.3-1.1-3.7 3-2.3h-3.8Z"/>',
  bhit: '<path d="M3 21V10l5-4v4l5-4v4l5-4v15Z"/><path d="M19 1l1 3 3 1-3 1-1 3-1-3-3-1 3-1Z"/>',
  key: '<path fill-rule="evenodd" d="M8 3a5 5 0 0 0-1.3 9.8V22h3v-2h2.5v-2.5H9.7v-4.7A5 5 0 0 0 8 3Zm0 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4Z"/>',
  lock: '<path fill-rule="evenodd" d="M7 10V7a5 5 0 0 1 10 0v3h2v12H5V10Zm3 0h4V7a2 2 0 0 0-4 0Z"/>',
  crown: '<path d="M2 7l5 4 5-7 5 7 5-4-2.5 12h-15Z"/>',
  bell: '<path d="M12 2a6 6 0 0 0-6 6v5l-2 3v1h16v-1l-2-3V8a6 6 0 0 0-6-6Zm-2.5 17a2.5 2.5 0 0 0 5 0Z"/>',
  trophy: '<path d="M6 2h12v3h3v3a5 5 0 0 1-4.3 5A6 6 0 0 1 13 16.7V19h4v3H7v-3h4v-2.3A6 6 0 0 1 7.3 13 5 5 0 0 1 3 8V5h3Zm0 5H5v1a3 3 0 0 0 1.4 2.5A10 10 0 0 1 6 7Zm12 0v1a10 10 0 0 1-.4 2.5A3 3 0 0 0 19 8V7Z"/>',
  captive: '<path fill-rule="evenodd" d="M7 7a5 5 0 1 1 10 0A5 5 0 0 1 7 7Zm-4 15c0-5 4-8 9-8s9 3 9 8Z"/><path d="M2 12h20v2H2z" opacity=".5"/>',
  infamy: '<path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 1.5-4.5 2.5-6 .3 2 1.2 3 2.5 3.5C10.5 8 11 5 12 2Z"/>',
  city: '<path d="M3 21V9l4-3v15Zm5 0V4h6v17Zm7 0v-9h6v9Z"/>',
  starport: '<path fill-rule="evenodd" d="M12 2l8.7 5v10L12 22l-8.7-5V7Zm0 6a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z"/>',
  ship: '<path d="M12 2l3 9 6 6v2l-6-2-1 4h-4l-1-4-6 2v-2l6-6Z"/>',
  gear: '<path fill-rule="evenodd" d="M10.3 2h3.4l.5 2.6 1.9.8 2.2-1.5 2.4 2.4-1.5 2.2.8 1.9 2.6.5v3.4l-2.6.5-.8 1.9 1.5 2.2-2.4 2.4-2.2-1.5-1.9.8-.5 2.6h-3.4l-.5-2.6-1.9-.8-2.2 1.5-2.4-2.4 1.5-2.2-.8-1.9L1.4 13.7v-3.4l2.6-.5.8-1.9-1.5-2.2 2.4-2.4 2.2 1.5 1.9-.8ZM12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z"/>',
  signal: '<path d="M11 13h2v9h-2z"/><path d="M12 10a2 2 0 1 0 0-.01ZM7.8 14.2a6 6 0 0 1 0-8.4L6.4 4.4a8 8 0 0 0 0 11.2Zm8.4 0 1.4 1.4a8 8 0 0 0 0-11.2l-1.4 1.4a6 6 0 0 1 0 8.4Z"/>',
};
export const svg = (name, extra = "") => `<svg viewBox="0 0 24 24" fill="currentColor" ${extra}>${IC[name] || ""}</svg>`;
export const meeple = (col) => `<svg class="meep" viewBox="0 0 24 24"><path fill="${col}" stroke="rgba(0,0,0,.55)" stroke-width="1" d="M12 1.5a4 4 0 0 1 4 4c0 1.3-.5 2.2-1.2 2.9 2.6.6 7.7 1.9 7.7 4.4 0 1.5-2.4 1.6-4.5 1.3l2.8 6.6c.3.8-.2 1.8-1.2 1.8H15c-.7 0-1.1-.4-1.4-1L12 18l-1.6 3.5c-.3.6-.7 1-1.4 1H4.4c-1 0-1.5-1-1.2-1.8L6 14.1c-2.1.3-4.5.2-4.5-1.3 0-2.5 5.1-3.8 7.7-4.4A4 4 0 0 1 8 5.5a4 4 0 0 1 4-4Z"/><path fill="rgba(255,255,255,.35)" d="M10 4a2.5 2.5 0 0 1 3-1 3 3 0 0 0-3 2.5Z"/></svg>`;

export const RES_INFO = {
  alloy: { name: "Alloy", color: "#b9772f" },
  fuel: { name: "Fuel", color: "#d8b13a" },
  arms: { name: "Arms", color: "#d0483b" },
  artifact: { name: "Artifact", color: "#3fb4b0" },
  psi: { name: "Psi", color: "#c05bd6" },
};
export const SUIT_COLOR = { governance: "#4f7fd9", warfare: "#d0483b", industry: "#d98a2b", transit: "#3aa57a" };
export const DICE = RAW_DICE;
export const ROMAN = ["I", "II", "III", "IV", "V", "VI"];

// Board geometry: sector s is centred at -90 + (s-1)*60 degrees (sector 1 at the top, numbered clockwise).
// The gate sits on the inner ring; planets a, b, c sit on the outer ring in clockwise order.
export function ALL_SYSTEMS(out = [], viewMap = null) {
  const full = buildMap();
  const systems = [], byId = {}, sectors = [];
  for (let s = 1; s <= 6; s++) {
    const mid = -90 + (s - 1) * 60;
    sectors.push({ id: s, angle: mid, out: out.includes(s) });
    const add = (id, angle, r) => {
      const base = full[id], a = (angle * Math.PI) / 180, v = viewMap?.[id];
      const sys = { ...base, id, angle, r, x: Math.cos(a) * r, y: Math.sin(a) * r, out: out.includes(s), adj: v ? v.adj : out.includes(s) ? [] : base.adj.filter((x) => !out.includes(full[x].sector)) };
      if (v?.type) sys.type = v.type;
      systems.push(sys); byId[id] = sys;
    };
    add(`g${s}`, mid, 0.42);
    "abc".split("").forEach((L, i) => add(`${s}${L}`, mid - 19 + i * 19, 0.8));
  }
  return { systems, byId, sectors, center: { x: 0, y: 0, r: 0.22 } };
}
// Every sector line is a wall between planet c of one sector and planet a of the next.
export const RIFT_PAIRS = [1, 2, 3, 4, 5, 6].map((s) => [`${s}c`, `${(s % 6) + 1}a`]);
