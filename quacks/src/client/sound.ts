// Synthesized sound effects (no audio files to license or load).
let context: AudioContext | null = null;
let enabled = true;

export function setSoundEnabled(value: boolean) { enabled = value; }

function audio() {
  if (!enabled || typeof window === 'undefined' || !('AudioContext' in window)) return null;
  context ??= new AudioContext();
  if (context.state === 'suspended') void context.resume().catch(() => {});
  return context.state === 'running' ? context : null;
}

export function unlockAudio() {
  if (!enabled || !('AudioContext' in window)) return;
  context ??= new AudioContext();
  if (context.state === 'suspended') void context.resume().catch(() => {});
}

function tone(ctx: AudioContext, freq: number, start: number, length: number, type: OscillatorType = 'sine', volume = .06, slideTo?: number) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const at = ctx.currentTime + start;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, at + length);
  gain.gain.setValueAtTime(.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + .012);
  gain.gain.exponentialRampToValueAtTime(.0001, at + length);
  osc.connect(gain).connect(ctx.destination);
  osc.start(at);
  osc.stop(at + length + .02);
}

function noise(ctx: AudioContext, start: number, length: number, volume: number, lowpass: number) {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * length), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2;
  const source = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  filter.type = 'lowpass';
  filter.frequency.value = lowpass;
  gain.gain.value = volume;
  source.buffer = buffer;
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start(ctx.currentTime + start);
}

export type Sound = 'click' | 'draw' | 'plop' | 'boom' | 'ruby' | 'die' | 'nudge' | 'coins' | 'stop' | 'flask' | 'win' | 'turn' | 'card' | 'chat';

export function play(sound: Sound) {
  const ctx = audio();
  if (!ctx) return;
  switch (sound) {
    case 'click': tone(ctx, 620, 0, .05, 'sine', .03, 340); break;
    case 'draw': noise(ctx, 0, .18, .05, 1800); tone(ctx, 300, .05, .1, 'triangle', .03, 520); break;
    case 'plop': tone(ctx, 520, 0, .14, 'sine', .07, 180); tone(ctx, 900, .06, .08, 'sine', .025, 1400); break;
    case 'boom':
      noise(ctx, 0, 1.6, .7, 700);
      noise(ctx, .02, .5, .5, 4200);
      noise(ctx, .35, 1.4, .3, 320);
      tone(ctx, 140, 0, .9, 'sawtooth', .16, 30);
      tone(ctx, 82, .03, 1.3, 'sine', .28, 26);
      tone(ctx, 55, .2, 1.5, 'sine', .2, 22);
      break;
    case 'ruby': [1319, 1568, 2093].forEach((f, i) => tone(ctx, f, i * .06, .22, 'sine', .04)); break;
    case 'die': for (let i = 0; i < 6; i++) tone(ctx, 180 + Math.random() * 120, i * .09, .05, 'triangle', .05); break;
    case 'nudge':
      [0, .18].forEach(start => { tone(ctx, 1046, start, .5, 'sine', .07); tone(ctx, 1568, start + .01, .45, 'sine', .035); tone(ctx, 2093, start + .02, .3, 'sine', .02); });
      break;
    case 'coins': [988, 1319, 1175, 1568].forEach((f, i) => tone(ctx, f, i * .05, .12, 'square', .015)); break;
    case 'stop': tone(ctx, 440, 0, .12, 'sine', .05); tone(ctx, 660, .1, .2, 'sine', .05); break;
    case 'flask': tone(ctx, 300, 0, .25, 'sine', .05, 900); noise(ctx, .05, .2, .03, 3000); break;
    case 'win': [523, 659, 784, 1046, 1318].forEach((f, i) => tone(ctx, f, i * .11, .4, 'triangle', .05)); break;
    case 'turn': tone(ctx, 784, 0, .12, 'sine', .04); tone(ctx, 1046, .1, .18, 'sine', .04); break;
    case 'card': noise(ctx, 0, .25, .06, 5000); tone(ctx, 700, .1, .25, 'sine', .03, 1100); break;
    case 'chat': tone(ctx, 880, 0, .08, 'sine', .025); break;
  }
}

export function vibrate(pattern: number | number[]) {
  try {
    if ((navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive === false) return;
    navigator.vibrate?.(pattern);
  } catch { /* not supported */ }
}
