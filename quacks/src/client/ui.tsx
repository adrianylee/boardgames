import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { PLAYER_COLORS } from '../game/data.ts';
import { setSoundEnabled } from './sound.ts';

export const colorOf = (index: number | undefined) => PLAYER_COLORS[(index ?? 0) % PLAYER_COLORS.length];

export function Coin({ n }: { n?: number }) { return <span className="nowrap"><span className="coin" aria-hidden="true" />{n !== undefined && <> {n}</>}</span>; }
export function Ruby({ n }: { n?: number }) { return <span className="nowrap"><span className="ruby" aria-hidden="true" />{n !== undefined && <> {n}</>}</span>; }
export function Star({ n }: { n?: number }) { return <span className="nowrap"><span className="vp" aria-hidden="true" />{n !== undefined && <> {n}</>}</span>; }

const PATHS = {
  sun: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  moon: 'M20.5 14.2A8.8 8.8 0 0 1 9.8 3.5 9 9 0 1 0 20.5 14.2Z',
  help: 'M12 22A10 10 0 1 0 12 2a10 10 0 0 0 0 20Zm-3-13a3 3 0 0 1 6 0c0 2-3 2.3-3 4m0 4h.01',
  sound: 'M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6m2-8a7 7 0 0 1 0 10',
  muted: 'M4 9h4l5-4v14l-5-4H4zm12 1 5 5m0-5-5 5',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3a7.4 7.4 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14.5 3h-5l-.4 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2l.4 2.6h5l.4-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2Z',
  bell: 'M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8m4.3 13a2 2 0 0 0 3.4 0',
  link: 'M10 13a4 4 0 0 0 6 .5l3-3a4 4 0 1 0-5.6-5.7l-1.7 1.7m2.3 4.5a4 4 0 0 0-6-.5l-3 3a4 4 0 1 0 5.6 5.7l1.7-1.7',
  exit: 'M11 20H4V4h7m3 4 4 4-4 4m-5-4h9',
  chat: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z',
  users: 'M16 20v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm13 9v-1a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  book: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5v14Zm0 0A2.5 2.5 0 0 0 6.5 22H20v-5',
  x: 'M18 6 6 18M6 6l12 12',
  up: 'M12 19V5m-6 6 6-6 6 6',
  down: 'M12 5v14m6-6-6 6-6-6',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  vote: 'M9 11l3 3 8-8M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9',
  pot: 'M4 10h16v2.5a8 8 0 0 1-16 0V10Zm-2 0h20M8 6.5c0-1.4 1-2 1-3.5m6 3.5c0-1.4 1-2 1-3.5',
  chevron: 'm6 9 6 6 6-6',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
};
export type IconName = keyof typeof PATHS;
export function Icon({ name, size = 20, className }: { name: IconName; size?: number; className?: string }) {
  return <svg className={className} aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d={PATHS[name]} /></svg>;
}

export function BagIcon({ className }: { className?: string }) {
  return <svg className={className} viewBox="0 0 40 40" aria-hidden="true">
    <path d="M14 8c2 3 10 3 12 0l-2 6h-8z" fill="#c79a5c" stroke="#6e4318" strokeWidth="2" strokeLinejoin="round" />
    <path d="M15 14h10c8 4 11 11 9 17-2 5-8 6-14 6S8 36 6 31c-2-6 1-13 9-17z" fill="#9b6bff" stroke="#4a2a86" strokeWidth="2.2" strokeLinejoin="round" />
    <path d="M14 14q6 3 12 0" stroke="#ffd34d" strokeWidth="2.4" fill="none" strokeLinecap="round" />
    <ellipse cx="14" cy="24" rx="2.6" ry="5" fill="#fff" opacity=".35" />
  </svg>;
}

export function Modal({ title, onClose, children, wide }: { title: ReactNode; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);
  return <div className="overlay" onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="modal" role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined} style={wide ? { width: 'min(980px, 100%)' } : undefined}>
      <header><h2>{title}</h2><button className="icon ghost" aria-label="Close" onClick={onClose}><Icon name="x" /></button></header>
      {children}
    </div>
  </div>;
}

// ---------- preferences ----------
export interface Prefs { theme: 'system' | 'light' | 'dark'; sound: boolean; motion: boolean; stats: boolean; vibrate: boolean }
const defaults: Prefs = { theme: 'system', sound: true, motion: true, stats: true, vibrate: true };
function load(): Prefs {
  try { return { ...defaults, ...JSON.parse(localStorage.getItem('quacks-prefs') ?? '{}') }; } catch { return defaults; }
}
const PrefsContext = createContext<{ prefs: Prefs; set: (patch: Partial<Prefs>) => void }>({ prefs: defaults, set: () => {} });
export function PrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState(load);
  useEffect(() => {
    try { localStorage.setItem('quacks-prefs', JSON.stringify(prefs)); localStorage.setItem('quacks-theme', prefs.theme); } catch { /* private mode */ }
    if (prefs.theme === 'system') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = prefs.theme;
    document.body.classList.toggle('reduce-motion', !prefs.motion);
    setSoundEnabled(prefs.sound);
  }, [prefs]);
  return <PrefsContext.Provider value={{ prefs, set: patch => setPrefs(current => ({ ...current, ...patch })) }}>{children}</PrefsContext.Provider>;
}
export const usePrefs = () => useContext(PrefsContext);
export function reducedMotion(prefs: Prefs) {
  return !prefs.motion || (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);
}

// The settings themselves. With `party` they carry the marks the lobby hub reads to draw them in its own Settings menu
// (shared/party/embed.js); that copy is never shown.
export function SettingsFields({ party = false }: { party?: boolean }) {
  const { prefs, set } = usePrefs();
  const volumeKey = 'party-volume:quacks';
  const [storedVolume, changeVolume] = useState(() => {
    try { return Number(localStorage.getItem(volumeKey) ?? 100); } catch { return 100; }
  });
  const volume = prefs.sound ? storedVolume : 0;
  function updateVolume(value: number) {
    changeVolume(value);
    try { localStorage.setItem(volumeKey, String(value)); } catch {}
    window.dispatchEvent(new StorageEvent('storage', { key: volumeKey, newValue: String(value) }));
    if (value > 0 && !prefs.sound) set({ sound: true });
  }
  const mark = (label: string, group = 'Game') => (party ? { 'data-party-setting': label, 'data-party-group': group } : {});
  return <div className="stack">
      <div className="setting"><h4>Theme</h4>
        <div className="segmented" role="group" aria-label="Theme" {...mark('Theme', 'Theme')}>
          {(['system', 'light', 'dark'] as const).map(theme => <button key={theme} aria-pressed={prefs.theme === theme} onClick={() => set({ theme })}>
            {theme === 'system' ? 'Match device' : theme === 'light' ? 'Light' : 'Dark'}</button>)}
        </div>
      </div>
      {party
        ? <input type="checkbox" {...mark('Sound effects', 'Sound')} checked={prefs.sound} onChange={event => set({ sound: event.target.checked })} />
        : <label className="effects-volume">
            <span>Effects volume<span className="hint">Bubbles, explosions, the nudge bell and the shop till.</span></span>
            <input type="range" min={0} max={100} value={volume} aria-valuetext={volume + '%'} onChange={event => updateVolume(Number(event.target.value))} />
            <output aria-hidden="true">{volume}%</output>
          </label>}
      <label className="switch"><input type="checkbox" {...mark('Animations')} checked={prefs.motion} onChange={event => set({ motion: event.target.checked })} />
        <span>Animations<span className="hint">Turn off for a calmer table. Your device's reduced-motion setting is always respected.</span></span></label>
      <label className="switch"><input type="checkbox" {...mark('Show my pull odds')} checked={prefs.stats} onChange={event => set({ stats: event.target.checked })} />
        <span>Show my pull odds<span className="hint">Only when the room allows statistics.</span></span></label>
      <label className="switch"><input type="checkbox" {...mark('Vibrate on nudges and explosions')} checked={prefs.vibrate} onChange={event => set({ vibrate: event.target.checked })} />
        <span>Vibrate on nudges and explosions<span className="hint">Phones and tablets that support it.</span></span></label>
    </div>;
}
export function SettingsModal({ onClose }: { onClose: () => void }) {
  return <Modal title="Settings" onClose={onClose}><SettingsFields /></Modal>;
}

export function Confetti() {
  const colors = ['#ff6aa8', '#ffd34d', '#8a5cf0', '#5fe0a0', '#7fd3ff'];
  return <div className="confetti" aria-hidden="true">
    {Array.from({ length: 70 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, background: colors[i % 5], animationDelay: `${(i % 14) * .12}s`, animationDuration: `${2.6 + (i % 5) * .3}s` }} />)}
  </div>;
}
