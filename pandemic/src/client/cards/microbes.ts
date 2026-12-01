import type { Disease } from '../../data/map.ts';
import { DISEASE_STYLE } from './palette.ts';

// Markup for a 0 0 100 100 box. Every microbe is a union silhouette (light halo, dark rim, flat fill) with details on top.

export type CureStatus = 'uncured' | 'cured' | 'eradicated';
export const CURE_STATUSES: readonly CureStatus[] = ['uncured', 'cured', 'eradicated'];

export interface MicrobeTone {
  readonly base: string;
  /** dark outline, reads on light surroundings */
  readonly rim: string;
  /** highlight and organelle tint */
  readonly light: string;
  /** thin outer outline, reads on dark surroundings */
  readonly halo: string;
}

const tone = (d: Disease): MicrobeTone => {
  const s = DISEASE_STYLE[d];
  return { base: s.base, rim: s.dark, light: s.light, halo: d === 'black' ? '#c4c4d2' : s.light };
};

export const MICROBE_TONE: Readonly<Record<Disease, MicrobeTone>> = { blue: tone('blue'), yellow: tone('yellow'), black: tone('black'), red: tone('red') };

const RIM = 2.2;
const HALO = 2.4;

const r1 = (n: number): string => String(Math.round(n * 10) / 10);
const CAP = 'stroke-linecap="round" stroke-linejoin="round"';

interface Part {
  /** stroke width for open line parts, undefined for filled shapes */
  readonly w?: number;
  readonly r?: number;
  readonly h?: number;
  readonly mk: (attrs: string) => string;
}

interface Build {
  readonly parts: Part[];
  readonly detail: (t: MicrobeTone) => string;
}

const solid = (mk: (a: string) => string): Part => ({ mk });
const stroke = (w: number, mk: (a: string) => string, r = RIM, h = HALO): Part => ({ w, r, h, mk });

function silhouette(parts: readonly Part[], t: MicrobeTone): string {
  const layer = (color: string, grow: (p: Part) => number, fillOnly = false): string =>
    parts
      .map((p) => {
        const g = grow(p);
        if (p.w === undefined) return p.mk(fillOnly ? `fill="${color}"` : `fill="${color}" stroke="${color}" stroke-width="${r1(2 * g)}" ${CAP}`);
        return p.mk(`fill="none" stroke="${color}" stroke-width="${r1(p.w + 2 * g)}" ${CAP}`);
      })
      .join('');
  return layer(t.halo, (p) => (p.r ?? RIM) + (p.h ?? HALO)) + layer(t.rim, (p) => p.r ?? RIM) + layer(t.base, () => 0, true);
}

const polar = (cx: number, cy: number, r: number, deg: number): [number, number] => [cx + r * Math.cos((deg * Math.PI) / 180), cy + r * Math.sin((deg * Math.PI) / 180)];

function blue(): Build {
  const n = 12;
  const parts: Part[] = [];
  const tips: Array<[number, number]> = [];
  for (let i = 0; i < n; i++) {
    const a = (i * 360) / n - 90;
    const [x1, y1] = polar(50, 50, 22, a);
    const [x2, y2] = polar(50, 50, 34, a);
    const [tx, ty] = polar(50, 50, 37.5, a);
    tips.push([tx, ty]);
    parts.push(stroke(4.4, (at) => `<line x1="${r1(x1)}" y1="${r1(y1)}" x2="${r1(x2)}" y2="${r1(y2)}" ${at}/>`));
    parts.push(solid((at) => `<circle cx="${r1(tx)}" cy="${r1(ty)}" r="6.2" ${at}/>`));
  }
  parts.push(solid((at) => `<circle cx="50" cy="50" r="25" ${at}/>`));
  const detail = (t: MicrobeTone): string =>
    `<path d="M32 43A19 19 0 0 1 45 31" fill="none" stroke="${t.light}" stroke-width="4.4" stroke-linecap="round" opacity=".9"/>` +
    `<path d="M37 56q4.5-9 9 0t9 0 9 0" fill="none" stroke="${t.rim}" stroke-width="2.6" stroke-linecap="round" opacity=".75"/>` +
    `<circle cx="42" cy="44" r="2.6" fill="${t.light}" opacity=".6"/><circle cx="60" cy="42" r="2.2" fill="${t.light}" opacity=".6"/><circle cx="55" cy="63" r="2.2" fill="${t.light}" opacity=".6"/>` +
    tips.map(([x, y]) => `<circle cx="${r1(x - 1.5)}" cy="${r1(y - 1.5)}" r="1.5" fill="${t.light}" opacity=".85"/>`).join('');
  return { parts, detail };
}

function yellow(): Build {
  const rot = 'transform="rotate(-28 50 50)"';
  const tail = (x: number, y: number, run: number): Part => stroke(3.2, (at) => `<path d="M${x} ${y}q-4-6-8 0t-8 0t-${run} 0" ${at} ${rot}/>`, 1.1, 1.2);
  const stub = (x: number, y: number): Part => stroke(2.6, (at) => `<path d="M${x} ${y}q4-4 7 0t5 0" ${at} ${rot}/>`, 1.1, 1.2);
  const parts: Part[] = [
    tail(34, 42, 8),
    tail(30, 50, 10),
    tail(34, 58, 8),
    stub(84, 44),
    stub(84, 57),
    solid((at) => `<rect x="26" y="35" width="62" height="30" rx="15" ${at} ${rot}/>`),
  ];
  const detail = (t: MicrobeTone): string =>
    `<g ${rot}><rect x="36" y="40" width="46" height="5" rx="2.5" fill="${t.light}" opacity=".7"/>` +
    `<path d="M38 54q4-6 8 0t8 0 8 0 8 0" fill="none" stroke="${t.rim}" stroke-width="2.4" stroke-linecap="round" opacity=".7"/>` +
    `<circle cx="40" cy="59" r="2.2" fill="${t.light}"/><circle cx="55" cy="59" r="1.8" fill="${t.light}"/><circle cx="70" cy="59" r="2" fill="${t.light}"/><circle cx="78" cy="52" r="1.8" fill="${t.light}"/></g>`;
  return { parts, detail };
}

const SPIRAL = 'M12 52Q18 22 24 52T36 52T48 52T60 52T72 52T84 52T92 52';

function black(): Build {
  const rot = 'transform="rotate(-24 50 50)"';
  const parts: Part[] = [stroke(10, (at) => `<path d="${SPIRAL}" ${at} ${rot}/>`)];
  const detail = (t: MicrobeTone): string =>
    `<g ${rot}><path d="${SPIRAL}" transform="translate(0 -2.4)" fill="none" stroke="${t.light}" stroke-width="2.4" stroke-linecap="round" opacity=".75"/>` +
    `<path d="M12 52H92" fill="none" stroke="${t.light}" stroke-width="1.4" stroke-dasharray="2 3.4" opacity=".55"/></g>`;
  return { parts, detail };
}

function blobPath(pts: ReadonlyArray<readonly [number, number]>): string {
  const n = pts.length;
  let d = `M${r1(pts[0]![0])} ${r1(pts[0]![1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i + n - 1) % n]!;
    const p1 = pts[i]!;
    const p2 = pts[(i + 1) % n]!;
    const p3 = pts[(i + 2) % n]!;
    d += `C${r1(p1[0] + (p2[0] - p0[0]) / 6)} ${r1(p1[1] + (p2[1] - p0[1]) / 6)} ${r1(p2[0] - (p3[0] - p1[0]) / 6)} ${r1(p2[1] - (p3[1] - p1[1]) / 6)} ${r1(p2[0])} ${r1(p2[1])}`;
  }
  return `${d}Z`;
}

const AMOEBA = blobPath([29, 24, 30, 23, 27, 25, 31, 22].map((r, i) => polar(48, 51, r, i * 45)));

function red(): Build {
  const pod = (w: number, d: string): Part => stroke(w, (at) => `<path d="${d}" ${at}/>`);
  const parts: Part[] = [
    pod(14, 'M60 40Q68 32 74 26'),
    pod(13, 'M34 54Q24 54 15 50'),
    pod(12, 'M54 64Q60 76 56 86'),
    pod(9, 'M64 62Q76 62 83 70'),
    solid((at) => `<path d="${AMOEBA}" ${at}/>`),
  ];
  const detail = (t: MicrobeTone): string =>
    `<path d="M31 45Q35 35 46 33" fill="none" stroke="${t.light}" stroke-width="4.2" stroke-linecap="round" opacity=".85"/>` +
    `<circle cx="47" cy="52" r="9.5" fill="${t.light}" opacity=".55" stroke="${t.rim}" stroke-width="2"/><circle cx="49" cy="54" r="3.6" fill="${t.rim}"/>` +
    `<circle cx="62" cy="58" r="3.4" fill="none" stroke="${t.light}" stroke-width="1.8"/><circle cx="34" cy="62" r="2.8" fill="none" stroke="${t.light}" stroke-width="1.8"/>` +
    `<circle cx="64" cy="48" r="1.8" fill="${t.light}"/><circle cx="40" cy="40" r="1.6" fill="${t.light}"/><circle cx="55" cy="68" r="1.8" fill="${t.light}"/>`;
  return { parts, detail };
}

const BUILDERS: Readonly<Record<Disease, () => Build>> = { blue, yellow, black, red };

/** inner markup of the microbe for a disease, in a 0 0 100 100 box */
export function microbeMarkup(d: Disease): string {
  const t = MICROBE_TONE[d];
  const { parts, detail } = BUILDERS[d]();
  return `<g data-microbe="${d}">${silhouette(parts, t)}${detail(t)}</g>`;
}

export const DISC_FILL = '#10161f';
const OUTLINE = '#0d0d12';

/** white do-not-enter sign over a 0 0 100 100 box */
export function prohibition(): string {
  const ring = (colour: string, w: number): string => `<circle cx="50" cy="50" r="31" fill="none" stroke="${colour}" stroke-width="${w}"/>`;
  const slash = (colour: string, w: number): string => `<path d="M28.1 28.1L71.9 71.9" fill="none" stroke="${colour}" stroke-width="${w}"/>`;
  return `<g data-part="prohibition">${ring(OUTLINE, 11.4)}${slash(OUTLINE, 11.4)}${ring('#ffffff', 8)}${slash('#ffffff', 8)}</g>`;
}

/** inner markup of a top banner cure marker, in a 0 0 100 100 box */
export function cureMarkerInner(d: Disease, status: CureStatus): string {
  const t = MICROBE_TONE[d];
  if (status === 'uncured') {
    return (
      `<g data-part="disc"><circle cx="50" cy="50" r="48" fill="${t.halo}"/><circle cx="50" cy="50" r="45.4" fill="${DISC_FILL}"/></g>` +
      `<g data-part="microbe" transform="translate(11 11) scale(.78)">${microbeMarkup(d)}</g>`
    );
  }
  const circle = (fill: string, edge: string, w: number): string => `<circle cx="50" cy="50" r="44" fill="${fill}" stroke="${edge}" stroke-width="${w}"/>`;
  const disc = `<g data-part="disc">${circle(t.halo, t.halo, 2 * (RIM + HALO))}${circle(t.rim, t.rim, 2 * RIM)}${circle(t.base, 'none', 0)}</g>`;
  return status === 'cured' ? disc : disc + prohibition();
}
