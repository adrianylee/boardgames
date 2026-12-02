// FROZEN CONTRACT. Audio worker implements everything; others only call it.
import { AudioEngine, browserEnv, type AudioStats } from './engine.ts';

export type SfxKind =
  | 'move' | 'teleport' | 'share' | 'cure' | 'eradicate' | 'epidemic' | 'outbreak' | 'pandemic'
  | 'infect' | 'build' | 'treat' | 'event' | 'draw' | 'nudge' | 'select' | 'error' | 'win' | 'tick';
export type MusicState = 'idle' | 'game' | 'lost' | 'won';

let engine: AudioEngine | null = null;
const eng = (): AudioEngine => (engine ??= new AudioEngine(browserEnv()));

export function sfx(kind: SfxKind): void { eng().sfx(kind); }
export function setMusic(outbreaks: number, state: MusicState): void { eng().setMusic(outbreaks, state); }
/** alias used by BUILD-SPEC prose */
export const setMusicLevel = setMusic;
export function setSfxEnabled(on: boolean): void { eng().setSfxEnabled(on); }
export function setMusicEnabled(on: boolean): void { eng().setMusicEnabled(on); }
export function isSfxEnabled(): boolean { return eng().isSfxEnabled(); }
export function isMusicEnabled(): boolean { return eng().isMusicEnabled(); }
export function getSfxVolume(): number { return eng().getSfxVolume(); }
export function getMusicVolume(): number { return eng().getMusicVolume(); }
export function setSfxVolume(level: number): void { eng().setSfxVolume(level); }
export function setMusicVolume(level: number): void { eng().setMusicVolume(level); }
/** call from the first user gesture; safe to call repeatedly */
export function unlock(): void { eng().unlock(); }
/** unlock now if the browser already allows sound (an iframe given autoplay by a page the player clicked) */
export function unlockIfAllowed(): void { eng().unlockIfAllowed(); }
/** diagnostics for the dev bench and tests */
export function audioStats(): AudioStats { return eng().stats(); }
