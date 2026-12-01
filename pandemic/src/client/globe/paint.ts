// 2D canvas painters for the screen-space layer over the globe: rings, beacons and one-shot flashes. Pieces are 3D (pieces.ts).
import type { FlashKind } from './api.ts';

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

export function withAlpha(colour: string, a: number): string {
  if (colour.startsWith('#') && (colour.length === 7 || colour.length === 4)) {
    const hex = colour.length === 4 ? colour.slice(1).split('').map((c) => c + c).join('') : colour.slice(1);
    const n = parseInt(hex, 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${Math.max(0, Math.min(1, a)).toFixed(3)})`;
  }
  return colour;
}

export function ring(g: G, x: number, y: number, r: number, colour: string, width: number, alpha: number, dash?: number[], rot = 0): void {
  if (alpha <= 0.01 || r <= 0) return;
  g.save();
  g.globalAlpha = alpha;
  g.lineWidth = width;
  g.strokeStyle = colour;
  if (dash) {
    g.setLineDash(dash);
    g.lineDashOffset = rot;
  }
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.stroke();
  g.restore();
}

export function glowDisc(g: G, x: number, y: number, r: number, colour: string, alpha: number): void {
  if (alpha <= 0.01 || r <= 0) return;
  const rg = g.createRadialGradient(x, y, 0, x, y, r);
  rg.addColorStop(0, withAlpha(colour, alpha));
  rg.addColorStop(0.45, withAlpha(colour, alpha * 0.45));
  rg.addColorStop(1, withAlpha(colour, 0));
  g.fillStyle = rg;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}

/** Vertical light column rising from (x, y). */
export function pillar(g: G, x: number, y: number, w: number, h: number, colour: string, alpha: number): void {
  if (alpha <= 0.01) return;
  const lg = g.createLinearGradient(0, y, 0, y - h);
  lg.addColorStop(0, withAlpha(colour, alpha));
  lg.addColorStop(1, withAlpha(colour, 0));
  g.fillStyle = lg;
  g.fillRect(x - w / 2, y - h, w, h);
  const core = g.createLinearGradient(0, y, 0, y - h * 0.8);
  core.addColorStop(0, withAlpha('#ffffff', alpha));
  core.addColorStop(1, withAlpha('#ffffff', 0));
  g.fillStyle = core;
  g.fillRect(x - w * 0.12, y - h * 0.8, w * 0.24, h * 0.8);
}

/**
 * Selected-card beacon in the player's colour: light column, two dashed rings sweeping outward and a rotating
 * reticle. Deliberately unlike the solid infection rings.
 */
export function drawBeacon(g: G, x: number, y: number, s: number, colour: string, t: number, still: boolean): void {
  const k = still ? 0.5 : (t % 1600) / 1600;
  const k2 = (k + 0.5) % 1;
  pillar(g, x, y, 24 * s, 210 * s, colour, 0.8);
  glowDisc(g, x, y, 64 * s, colour, 0.7);
  ring(g, x, y, 24 * s, colour, 5 * s, 1);
  ring(g, x, y, 24 * s, '#ffffff', 1.5 * s, 0.9);
  for (const kk of [k, k2]) ring(g, x, y, (26 + kk * 70) * s, colour, 6 * s, (1 - kk), [12 * s, 6 * s], t / 40);
  g.save();
  g.translate(x, y);
  g.rotate(still ? 0 : t / 900);
  g.fillStyle = colour;
  g.strokeStyle = 'rgba(3, 8, 20, 0.9)';
  g.lineWidth = 1.5;
  for (let i = 0; i < 4; i++) {
    g.rotate(Math.PI / 2);
    g.beginPath();
    g.moveTo(0, -30 * s); g.lineTo(-7 * s, -42 * s); g.lineTo(7 * s, -42 * s); g.closePath();
    g.fill();
    g.stroke();
  }
  g.restore();
}

// ---------- one-shot flashes at a city ----------

export interface FlashSpec {
  dur: number;
  /** k runs 0..1; s is the screen scale; colour is resolved by the caller */
  draw(g: G, x: number, y: number, k: number, s: number, colour: string): void;
}

const out = (k: number) => 1 - (1 - k) ** 3;

export const FLASH: Readonly<Record<FlashKind, FlashSpec>> = {
  outbreak: {
    dur: 1500,
    draw(g, x, y, k, s, c) {
      glowDisc(g, x, y, (40 + 60 * out(k)) * s, '#ff2a2a', 0.8 * (1 - k));
      for (let i = 0; i < 3; i++) {
        const kk = Math.max(0, Math.min(1, k * 1.4 - i * 0.18));
        ring(g, x, y, (14 + 120 * out(kk)) * s, i ? c : '#ffffff', (7 - i * 2) * s, (1 - kk) * 0.95);
      }
      g.save();
      g.translate(x, y);
      g.globalAlpha = 1 - k;
      g.strokeStyle = '#ffd0d0';
      g.lineWidth = 3 * s;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        const r0 = (20 + 50 * out(k)) * s;
        g.beginPath();
        g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
        g.lineTo(Math.cos(a) * (r0 + 22 * s), Math.sin(a) * (r0 + 22 * s));
        g.stroke();
      }
      g.restore();
    },
  },
  epidemic: {
    dur: 2200,
    draw(g, x, y, k, s) {
      const green = '#7dff5a';
      const flare = k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85;
      pillar(g, x, y, 34 * s, 260 * s, green, 0.8 * flare);
      glowDisc(g, x, y, (70 + 90 * out(k)) * s, green, 0.9 * flare);
      ring(g, x, y, (20 + 170 * out(k)) * s, green, 10 * s * (1 - k) + 2, 1 - k);
      ring(g, x, y, (20 + 110 * out(Math.max(0, k - 0.12))) * s, '#ffffff', 4 * s, (1 - k) * 0.9);
      ring(g, x, y, 34 * s, green, 3 * s, flare, [6 * s, 6 * s], k * 300);
    },
  },
  infect: {
    dur: 800,
    draw(g, x, y, k, s, c) {
      ring(g, x, y, (70 - 58 * out(k)) * s, c, 4 * s, Math.min(1, k * 3) * (1 - k * 0.6));
      if (k > 0.6) glowDisc(g, x, y, 34 * s, c, (1 - k) * 2.2);
    },
  },
  cure: {
    dur: 1700,
    draw(g, x, y, k, s, c) {
      const lift = out(Math.min(1, k * 2)) * 46 * s;
      const pop = k < 0.5 ? 1 : 1 - (k - 0.5) * 2;
      g.save();
      g.translate(x, y - lift);
      g.globalAlpha = Math.max(0, pop);
      g.fillStyle = withAlpha(c, 0.9);
      g.strokeStyle = '#ffffff';
      g.lineWidth = 2 * s;
      g.beginPath();
      g.roundRect(-6 * s, -18 * s, 12 * s, 26 * s, 5 * s);
      g.fill();
      g.stroke();
      g.fillStyle = '#ffffff';
      g.fillRect(-7 * s, -22 * s, 14 * s, 5 * s);
      g.restore();
      if (k > 0.45) {
        const b = (k - 0.45) / 0.55;
        glowDisc(g, x, y - 46 * s, (30 + 70 * out(b)) * s, c, 0.9 * (1 - b));
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * TAU + i;
          const r = (10 + 110 * out(b)) * s * (0.7 + 0.3 * ((i * 7) % 5) / 4);
          g.fillStyle = withAlpha(i % 3 ? c : '#ffffff', 1 - b);
          g.beginPath();
          g.arc(x + Math.cos(a) * r, y - 46 * s + Math.sin(a) * r, 4 * s * (1 - b * 0.5), 0, TAU);
          g.fill();
        }
        ring(g, x, y - 46 * s, (16 + 120 * out(b)) * s, c, 4 * s, 1 - b);
      }
    },
  },
  station: {
    dur: 1300,
    draw(g, x, y, k, s) {
      pillar(g, x, y, 22 * s, 180 * s, '#bdf8ff', 0.85 * (1 - k));
      ring(g, x, y, (12 + 80 * out(k)) * s, '#e6fdff', 5 * s * (1 - k) + 1, 1 - k);
      glowDisc(g, x, y, 50 * s, '#bdf8ff', 0.7 * (1 - k));
    },
  },
  treat: {
    dur: 1200,
    draw(g, x, y, k, s, c) {
      for (let i = 0; i < 7; i++) {
        const kk = Math.max(0, Math.min(1, k * 1.3 - i * 0.05));
        const a = (i / 7) * TAU;
        glowDisc(g, x + Math.cos(a) * (12 + 26 * out(kk)) * s, y - 8 * s - out(kk) * 70 * s, 12 * s * (1 - kk * 0.6), c, 0.9 * (1 - kk));
      }
      ring(g, x, y, (10 + 40 * out(k)) * s, '#ffffff', 3 * s, (1 - k) * 0.8, [4 * s, 5 * s]);
    },
  },
};
/** Airlift beam: a column of light that collapses at the origin (k 0..0.5) and blooms at the destination (0.5..1). */
export function drawBeam(g: G, x: number, y: number, phase: number, s: number, colour: string, collapsing: boolean): void {
  const a = collapsing ? 1 - phase : phase;
  const w = (collapsing ? 30 * (1 - phase) + 4 : 4 + 30 * Math.sin(phase * Math.PI)) * s;
  pillar(g, x, y, w, 320 * s, colour, 0.95 * Math.min(1, a * 1.6));
  glowDisc(g, x, y, 60 * s, colour, 0.8 * a);
  ring(g, x, y, (collapsing ? 40 * (1 - phase) + 6 : 6 + 60 * phase) * s, '#ffffff', 3 * s, a);
}
