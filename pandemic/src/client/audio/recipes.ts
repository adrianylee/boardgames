// Sfx recipes as pure data. engine.ts turns them into WebAudio nodes.
import type { SfxKind } from './index.ts';
import { midiHz } from './plan.ts';

export type Wave = 'sine' | 'triangle' | 'sawtooth' | 'square';

interface VoiceBase {
  /** start offset in seconds */
  t: number;
  /** total length in seconds */
  d: number;
  /** peak gain */
  g: number;
  /** attack seconds (default 0.004) */
  a?: number;
  /** release seconds (default: rest of d) */
  r?: number;
  pan?: number;
}
export interface ToneVoice extends VoiceBase {
  k: 'tone';
  w: Wave;
  f: number;
  /** glide target */
  f2?: number;
  /** detune in cents; adds a second oscillator at -det and +det */
  det?: number;
  lp?: number;
  lp2?: number;
  vib?: { rate: number; depth: number };
}
export interface NoiseVoice extends VoiceBase {
  k: 'noise';
  /** filter kind and cutoff */
  type: 'lowpass' | 'highpass' | 'bandpass';
  f: number;
  f2?: number;
  q?: number;
}
export type Voice = ToneVoice | NoiseVoice;
export interface Recipe {
  gain: number;
  /** reverb send 0..1 */
  wet: number;
  voices: Voice[];
}

const tone = (t: number, d: number, w: Wave, f: number, g: number, o: Partial<ToneVoice> = {}): ToneVoice => ({ k: 'tone', t, d, w, f, g, ...o });
const noise = (t: number, d: number, type: NoiseVoice['type'], f: number, g: number, o: Partial<NoiseVoice> = {}): NoiseVoice => ({ k: 'noise', t, d, type, f, g, ...o });
const n = (m: number) => midiHz(m);

function cureArpeggio(t0: number, g: number): Voice[] {
  const notes = [72, 76, 79, 84, 88];
  const v: Voice[] = [];
  notes.forEach((m, i) => {
    v.push(tone(t0 + i * 0.075, 0.5, 'triangle', n(m), g, { det: 6 }));
    v.push(tone(t0 + i * 0.075, 0.3, 'sine', n(m + 12), g * 0.25));
  });
  return v;
}

function bubbles(t0: number, g: number): Voice[] {
  const spots = [0.02, 0.09, 0.13, 0.23, 0.29, 0.4, 0.46];
  return spots.map((s, i) => tone(t0 + s, 0.06, 'sine', 380 + i * 90, g, { f2: 900 + i * 160, a: 0.003 }));
}

export const RECIPES: Record<SfxKind, Recipe> = {
  move: {
    gain: 0.9, wet: 0.05,
    voices: [
      tone(0, 0.11, 'sine', 150, 0.5, { f2: 62 }),
      noise(0, 0.07, 'lowpass', 1100, 0.3, { f2: 300 }),
      tone(0.14, 0.1, 'sine', 175, 0.4, { f2: 70 }),
      noise(0.14, 0.06, 'lowpass', 1300, 0.22, { f2: 350 }),
    ],
  },
  teleport: {
    gain: 0.7, wet: 0.45,
    voices: [
      tone(0, 0.75, 'sawtooth', 180, 0.22, { f2: 1500, lp: 500, lp2: 5000, a: 0.08, r: 0.2, det: 9 }),
      noise(0, 0.75, 'bandpass', 400, 0.22, { f2: 5200, q: 3, a: 0.1, r: 0.2 }),
      ...[0.5, 0.58, 0.66, 0.74].map((s, i) => tone(s, 0.5, 'sine', n(96 + [0, 4, 7, 12][i]!), 0.1, { det: 12 })),
    ],
  },
  share: {
    gain: 0.8, wet: 0.2,
    voices: [
      noise(0, 0.07, 'bandpass', 5200, 0.38, { f2: 1800, q: 1.2 }),
      noise(0.1, 0.07, 'bandpass', 5800, 0.34, { f2: 2000, q: 1.2 }),
      tone(0.2, 0.7, 'sine', n(88), 0.22),
      tone(0.2, 0.5, 'sine', n(95), 0.08),
    ],
  },
  cure: {
    gain: 0.75, wet: 0.3,
    voices: [...cureArpeggio(0, 0.16), ...bubbles(0.05, 0.1), tone(0.4, 0.8, 'sine', n(84), 0.12)],
  },
  eradicate: {
    gain: 0.75, wet: 0.5,
    voices: [
      ...cureArpeggio(0, 0.13),
      ...[36, 43, 48, 52, 55].flatMap((m): Voice[] => [
        tone(0.2, 2.2, 'sawtooth', n(m), 0.05, { a: 0.9, r: 0.9, lp: 650, lp2: 900, det: 8 }),
      ]),
      noise(0.2, 2.2, 'bandpass', 700, 0.06, { q: 4, a: 0.9, r: 0.9 }),
      noise(1.15, 0.35, 'highpass', 5500, 0.22),
      ...[3120, 4180, 5700, 7300, 6200].map((f, i) => tone(1.15 + i * 0.03, 0.45 + i * 0.05, 'sine', f, 0.07, { pan: (i - 2) * 0.4 })),
    ],
  },
  epidemic: {
    gain: 0.85, wet: 0.45,
    voices: [
      ...[0, 0.7, 1.4].flatMap((s): Voice[] => [
        tone(s, 0.32, 'sawtooth', 466, 0.14, { lp: 1900, a: 0.02, det: 7 }),
        tone(s + 0.34, 0.32, 'sawtooth', 349, 0.14, { lp: 1900, a: 0.02, det: 7 }),
      ]),
      tone(0, 2.6, 'sine', 95, 0.55, { f2: 26, a: 0.02 }),
      noise(0, 3.4, 'lowpass', 260, 0.35, { f2: 70, a: 0.05 }),
      tone(0.6, 4.8, 'triangle', 55, 0.22, { f2: 49, a: 0.6, det: 14, lp: 400 }),
    ],
  },
  outbreak: {
    gain: 0.85, wet: 0.3,
    voices: [
      tone(0, 0.5, 'sine', 120, 0.6, { f2: 38 }),
      noise(0, 1.0, 'lowpass', 340, 0.4, { f2: 90, a: 0.01 }),
      tone(0.05, 0.14, 'sawtooth', 880, 0.14, { lp: 2400 }),
      tone(0.22, 0.2, 'sawtooth', 740, 0.14, { lp: 2400, f2: 700 }),
      tone(0.5, 0.6, 'triangle', 61, 0.2, { f2: 50, lp: 300 }),
    ],
  },
  pandemic: {
    gain: 0.85, wet: 0.55,
    voices: [
      ...[45, 52, 57, 60].flatMap((m): Voice[] => [
        tone(0, 6.2, 'sawtooth', n(m), 0.08, { f2: n(m) * 0.5, a: 0.08, r: 3.5, det: 11, lp: 1200, lp2: 180 }),
        tone(0, 6.2, 'square', n(m + 12), 0.025, { f2: n(m + 12) * 0.5, a: 0.08, r: 3.5, det: 17, lp: 900, lp2: 150 }),
      ]),
      ...[0, 0.38, 0.9, 1.5].flatMap((s): Voice[] => [
        tone(s, 0.16, 'sine', 70, 0.7, { f2: 38 }),
        tone(s + 0.19, 0.14, 'sine', 62, 0.5, { f2: 34 }),
      ]),
      noise(2.2, 0.9, 'lowpass', 200, 0.15, { f2: 60, a: 0.3 }),
    ],
  },
  infect: {
    gain: 0.8, wet: 0.08,
    voices: [
      tone(0, 0.04, 'square', 1250, 0.12, { f2: 520, lp: 3000 }),
      tone(0, 0.11, 'sine', 340, 0.4, { f2: 250 }),
      noise(0, 0.025, 'highpass', 3500, 0.18),
    ],
  },
  build: {
    gain: 0.8, wet: 0.12,
    voices: [
      noise(0, 0.04, 'bandpass', 2200, 0.35, { q: 2 }),
      tone(0, 0.09, 'sine', 210, 0.45, { f2: 130 }),
      noise(0.1, 0.04, 'bandpass', 2400, 0.3, { q: 2 }),
      tone(0.1, 0.09, 'sine', 240, 0.4, { f2: 150 }),
      tone(0.22, 0.28, 'triangle', n(79), 0.16),
      tone(0.26, 0.28, 'triangle', n(86), 0.1),
    ],
  },
  treat: {
    gain: 0.75, wet: 0.2,
    voices: [
      noise(0, 0.22, 'bandpass', 3200, 0.17, { f2: 1100, q: 1.4, a: 0.03 }),
      tone(0.02, 0.35, 'sine', n(83), 0.2, { f2: n(76) }),
      tone(0.14, 0.3, 'sine', n(88), 0.12),
    ],
  },
  event: {
    gain: 0.75, wet: 0.35,
    voices: [
      noise(0, 0.1, 'bandpass', 1200, 0.3, { f2: 6000, q: 1.5, a: 0.01 }),
      ...[84, 88, 91, 96, 100].map((m, i) => tone(0.1 + i * 0.05, 0.4, 'sine', n(m), 0.13 - i * 0.012, { pan: i % 2 ? 0.3 : -0.3 })),
    ],
  },
  draw: {
    gain: 0.8, wet: 0.05,
    voices: [
      noise(0, 0.14, 'bandpass', 1400, 0.28, { f2: 3600, q: 0.9, a: 0.02 }),
      tone(0.12, 0.05, 'sine', 420, 0.18, { f2: 300 }),
    ],
  },
  nudge: {
    gain: 0.85, wet: 0.08,
    voices: [
      tone(0, 0.09, 'sine', 210, 0.5, { f2: 105 }),
      noise(0, 0.04, 'lowpass', 900, 0.2),
      tone(0.17, 0.1, 'sine', 235, 0.45, { f2: 112 }),
      noise(0.17, 0.04, 'lowpass', 900, 0.18),
    ],
  },
  cheer: {
    gain: 0.7, wet: 0.25,
    voices: [
      tone(0, 0.5, 'sawtooth', 330, 0.17, { f2: 560, lp: 1800, lp2: 3200, a: 0.03, r: 0.1, vib: { rate: 22, depth: 14 } }),
      tone(0, 0.5, 'square', 331, 0.05, { f2: 561, lp: 1500, a: 0.03, r: 0.1 }),
      ...[0.34, 0.4, 0.46, 0.52, 0.6, 0.66].map((s, i) => noise(s, 0.1, 'highpass', 4500 + i * 400, 0.12, { pan: (i % 3 - 1) * 0.5 })),
    ],
  },
  select: {
    gain: 0.7, wet: 0.05,
    voices: [
      tone(0, 0.04, 'sine', 1250, 0.2),
      tone(0.012, 0.045, 'sine', 1880, 0.1),
    ],
  },
  error: {
    gain: 0.7, wet: 0.05,
    voices: [
      tone(0, 0.12, 'triangle', 233, 0.3, { lp: 800 }),
      tone(0.11, 0.18, 'triangle', 175, 0.3, { lp: 800, f2: 160 }),
    ],
  },
  win: {
    gain: 0.75, wet: 0.35,
    voices: [
      ...[[60, 0, 0.14], [60, 0.16, 0.14], [64, 0.32, 0.14], [67, 0.48, 0.2]].flatMap(([m, s, d]): Voice[] => [
        tone(s!, d!, 'sawtooth', n(m!), 0.13, { lp: 2400, a: 0.01, det: 6 }),
        tone(s!, d!, 'square', n(m! + 12), 0.03, { lp: 2000, a: 0.01 }),
      ]),
      ...[72, 76, 79, 84].map((m): Voice => tone(0.72, 1.4, 'sawtooth', n(m), 0.1, { lp: 2800, a: 0.02, r: 0.9, det: 7 })),
      tone(0.72, 1.4, 'sine', n(48), 0.3, { a: 0.02, r: 0.9 }),
      tone(0.72, 0.4, 'sine', 90, 0.4, { f2: 55 }),
      ...[0.85, 0.95, 1.1, 1.25].map((s, i): Voice => tone(s, 0.5, 'sine', n(96 + i * 3), 0.05)),
    ],
  },
  tick: {
    gain: 0.5, wet: 0,
    voices: [
      noise(0, 0.018, 'bandpass', 3200, 0.3, { q: 3 }),
      tone(0, 0.025, 'sine', 1600, 0.12),
    ],
  },
};

export function recipeDuration(r: Recipe): number {
  return Math.max(...r.voices.map(v => v.t + v.d));
}
