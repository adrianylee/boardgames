// Checks the role (pawn) palette against the disease colours, the flight-line colours and itself.
// Usage: node scripts/palette-check.mjs [--md]   (exit 1 on any violation; --md prints the docs/palette.md tables)
import { pathToFileURL } from 'node:url';
import { DISEASE_STYLE, ROLE_COLOUR } from '../src/client/cards/palette.ts';
import { MICROBE_TONE } from '../src/client/cards/microbes.ts';
import * as globeColors from '../src/client/globe/colors.ts';
import { SEAT_COLOURS } from '../src/client/shell/model.ts';

export const LIMITS = { minDeltaE: 25, sat: [45, 70], light: [55, 72], minContrast: 3 };
const TOL = 0.6;
export const BACKGROUNDS = { hud: '#050b14', hudPanel: '#0a121e', seaDeep: '#040f22', seaMid: '#071b38' };

const rgb = (h) => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const lin = (v) => {
  v /= 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
export function lab(hex) {
  const [r, g, b] = rgb(hex).map(lin);
  const X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const Y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}
export const labDelta = (x, y) => Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
/** CIE76 deltaE, the gate */
export const deltaE = (a, b) => labDelta(lab(a), lab(b));

/** CIEDE2000, reported alongside the CIE76 gate */
export function deltaE2000(a, b) {
  const [L1, a1, b1] = lab(a);
  const [L2, a2, b2] = lab(b);
  const d2r = Math.PI / 180;
  const C1 = Math.hypot(a1, b1);
  const C2 = Math.hypot(a2, b2);
  const Cb = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cb ** 7 / (Cb ** 7 + 25 ** 7)));
  const ap1 = (1 + G) * a1;
  const ap2 = (1 + G) * a2;
  const Cp1 = Math.hypot(ap1, b1);
  const Cp2 = Math.hypot(ap2, b2);
  const hp = (y, x) => {
    const h = Math.atan2(y, x) / d2r;
    return h < 0 ? h + 360 : h;
  };
  const h1 = Cp1 ? hp(b1, ap1) : 0;
  const h2 = Cp2 ? hp(b2, ap2) : 0;
  const dL = L2 - L1;
  const dC = Cp2 - Cp1;
  let dh = 0;
  if (Cp1 * Cp2) {
    dh = h2 - h1;
    if (dh > 180) dh -= 360;
    else if (dh < -180) dh += 360;
  }
  const dH = 2 * Math.sqrt(Cp1 * Cp2) * Math.sin((dh * d2r) / 2);
  const Lb = (L1 + L2) / 2;
  const Cpb = (Cp1 + Cp2) / 2;
  let hb = h1 + h2;
  if (Cp1 * Cp2) hb = Math.abs(h1 - h2) <= 180 ? hb / 2 : (hb + (hb < 360 ? 360 : -360)) / 2;
  const T = 1 - 0.17 * Math.cos((hb - 30) * d2r) + 0.24 * Math.cos(2 * hb * d2r) + 0.32 * Math.cos((3 * hb + 6) * d2r) - 0.2 * Math.cos((4 * hb - 63) * d2r);
  const Sl = 1 + (0.015 * (Lb - 50) ** 2) / Math.sqrt(20 + (Lb - 50) ** 2);
  const Sc = 1 + 0.045 * Cpb;
  const Sh = 1 + 0.015 * Cpb * T;
  const Rt = -2 * Math.sqrt(Cpb ** 7 / (Cpb ** 7 + 25 ** 7)) * Math.sin(60 * Math.exp(-(((hb - 275) / 25) ** 2)) * d2r);
  return Math.sqrt((dL / Sl) ** 2 + (dC / Sc) ** 2 + (dH / Sh) ** 2 + Rt * (dC / Sc) * (dH / Sh));
}

export function hslOf(hex) {
  const [r, g, b] = rgb(hex).map((v) => v / 255);
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const l = (mx + mn) / 2;
  const d = mx - mn;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s: s * 100, l: l * 100 };
}
export function hexOfHsl(h, s, l) {
  s /= 100;
  l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return '#' + [f(0), f(8), f(4)].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
}
const luminance = (hex) => {
  const [r, g, b] = rgb(hex).map(lin);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a, b) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

/** every colour a pawn must not be mistaken for */
export function avoidSet() {
  const out = new Map();
  const add = (name, hex) => {
    if (/^#[0-9a-f]{6}$/i.test(hex)) out.set(`${name} ${hex}`, hex.toLowerCase());
  };
  for (const [d, s] of Object.entries(DISEASE_STYLE)) for (const k of ['base', 'dark', 'light']) add(`${d} ${k}`, s[k]);
  for (const [d, t] of Object.entries(MICROBE_TONE)) add(`${d} halo`, t.halo);
  for (const [d, g] of Object.entries(globeColors.DISEASE_GLOW ?? {})) for (const k of ['fill', 'glow', 'top', 'side']) add(`${d} globe ${k}`, g[k]);
  for (const [k, v] of Object.entries(globeColors.ROUTE ?? {})) add(`route ${k}`, v);
  return out;
}

export function checkPalette(roles = ROLE_COLOUR, seats = SEAT_COLOURS) {
  const avoid = avoidSet();
  const problems = [];
  const rows = Object.entries(roles).map(([role, hex]) => {
    const { h, s, l } = hslOf(hex);
    let minAvoid = { de: Infinity, name: '' };
    for (const [name, a] of avoid) {
      const de = deltaE(hex, a);
      if (de < minAvoid.de) minAvoid = { de, name };
    }
    const minContrast = Math.min(...Object.values(BACKGROUNDS).map((bg) => contrast(hex, bg)));
    if (s < LIMITS.sat[0] - TOL || s > LIMITS.sat[1] + TOL) problems.push(`${role} ${hex}: saturation ${s.toFixed(0)} outside ${LIMITS.sat}`);
    if (l < LIMITS.light[0] - TOL || l > LIMITS.light[1] + TOL) problems.push(`${role} ${hex}: lightness ${l.toFixed(0)} outside ${LIMITS.light}`);
    if (minAvoid.de < LIMITS.minDeltaE) problems.push(`${role} ${hex}: deltaE ${minAvoid.de.toFixed(1)} to ${minAvoid.name}`);
    if (minContrast < LIMITS.minContrast) problems.push(`${role} ${hex}: contrast ${minContrast.toFixed(2)} below ${LIMITS.minContrast}`);
    return { role, hex, h, s, l, minAvoid, minContrast };
  });
  const pairs = [];
  for (let i = 0; i < rows.length; i++) {
    for (let j = i + 1; j < rows.length; j++) {
      const de = deltaE(rows[i].hex, rows[j].hex);
      pairs.push({ a: rows[i].role, b: rows[j].role, de, de2000: deltaE2000(rows[i].hex, rows[j].hex) });
      if (de < LIMITS.minDeltaE) problems.push(`${rows[i].role} vs ${rows[j].role}: deltaE ${de.toFixed(1)}`);
    }
  }
  const roleHexes = new Set(Object.values(roles).map((h) => h.toLowerCase()));
  for (const hex of seats) if (!roleHexes.has(hex.toLowerCase())) problems.push(`seat colour ${hex} is not a role colour`);
  const seatPairs = [];
  for (let i = 0; i < seats.length; i++) for (let j = i + 1; j < seats.length; j++) seatPairs.push(deltaE(seats[i], seats[j]));
  return { rows, pairs, problems, avoidCount: avoid.size, minPair: Math.min(...pairs.map((p) => p.de)), minSeatPair: Math.min(...seatPairs) };
}

function report(r) {
  console.log(`avoid set: ${r.avoidCount} colours; thresholds: deltaE76 >= ${LIMITS.minDeltaE}, S ${LIMITS.sat}, L ${LIMITS.light}, contrast >= ${LIMITS.minContrast}`);
  for (const x of r.rows) {
    console.log(`${x.role.padEnd(22)} ${x.hex} H${x.h.toFixed(0).padStart(3)} S${x.s.toFixed(0)} L${x.l.toFixed(0)}  nearest avoid ${x.minAvoid.de.toFixed(1)} (${x.minAvoid.name})  contrast ${x.minContrast.toFixed(2)}`);
  }
  console.log(`min role pair deltaE76 ${r.minPair.toFixed(1)}; min seat pair ${r.minSeatPair.toFixed(1)}`);
  for (const p of r.problems) console.error('VIOLATION', p);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const r = checkPalette();
  if (process.argv.includes('--md')) {
    console.log('| Role | Colour | H | S% | L% | Nearest disease or route | deltaE | Contrast |\n|---|---|---|---|---|---|---|---|');
    for (const x of r.rows) console.log(`| ${x.role} | \`${x.hex}\` | ${x.h.toFixed(0)} | ${x.s.toFixed(0)} | ${x.l.toFixed(0)} | ${x.minAvoid.name} | ${x.minAvoid.de.toFixed(1)} | ${x.minContrast.toFixed(2)} |`);
    console.log('\n| Closest role pairs | deltaE76 | deltaE2000 |\n|---|---|---|');
    for (const p of [...r.pairs].sort((a, b) => a.de - b.de).slice(0, 10)) console.log(`| ${p.a} / ${p.b} | ${p.de.toFixed(1)} | ${p.de2000.toFixed(1)} |`);
  } else report(r);
  process.exit(r.problems.length ? 1 : 0);
}
