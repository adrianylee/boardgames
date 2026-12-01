// Entry for public/dev/audio.html. Built to public/dev/audio-bench.js by `npm run build:audio-bench`.
import { audioStats, isMusicEnabled, isSfxEnabled, setMusic, setMusicEnabled, setSfxEnabled, sfx, unlock, type MusicState, type SfxKind } from './index.ts';
import { SFX_KINDS } from './plan.ts';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

let state: MusicState = 'game';
const slider = $<HTMLInputElement>('lvl');

function applyMusic(): void {
  const l = Number(slider.value);
  $('lvlv').textContent = String(l);
  setMusic(l, state);
  refresh();
}

const sfxHost = $('sfx');
for (const k of SFX_KINDS) {
  const b = document.createElement('button');
  b.textContent = k;
  b.dataset.sfx = k;
  b.onclick = () => { unlock(); sfx(k as SfxKind); refresh(); };
  sfxHost.appendChild(b);
}
$('all').onclick = async () => {
  unlock();
  for (const k of SFX_KINDS) { sfx(k); refresh(); await new Promise(r => setTimeout(r, k === 'epidemic' || k === 'pandemic' ? 3200 : 1100)); }
};

const tiers: [string, number][] = [['calm 0', 0], ['calm 1', 1], ['uneasy 2', 2], ['uneasy 3', 3], ['tense 4', 4], ['tense 5', 5], ['frantic 6', 6], ['frantic 7', 7], ['dread 8', 8]];
for (const [label, l] of tiers) {
  const b = document.createElement('button');
  b.textContent = label;
  b.onclick = () => { unlock(); state = 'game'; slider.value = String(l); applyMusic(); };
  $('tiers').appendChild(b);
}
for (const s of ['idle', 'game', 'lost', 'won'] as MusicState[]) {
  const b = document.createElement('button');
  b.textContent = s;
  b.dataset.state = s;
  b.onclick = () => { unlock(); state = s; applyMusic(); };
  $('states').appendChild(b);
}

slider.oninput = () => { unlock(); applyMusic(); };
$('unlock').onclick = () => { unlock(); refresh(); };
$('spam').onclick = () => { unlock(); for (let i = 0; i < 20; i++) setMusic(Number(slider.value), state); refresh(); };
$('msfx').onclick = () => { setSfxEnabled(!isSfxEnabled()); refresh(); };
$('mmus').onclick = () => { unlock(); setMusicEnabled(!isMusicEnabled()); refresh(); };

function refresh(): void {
  const s = audioStats();
  $('msfx').textContent = isSfxEnabled() ? 'Sfx on' : 'Sfx muted';
  $('msfx').classList.toggle('on', isSfxEnabled());
  $('mmus').textContent = isMusicEnabled() ? 'Music on' : 'Music muted';
  $('mmus').classList.toggle('on', isMusicEnabled());
  for (const b of Array.from($('states').children)) b.classList.toggle('on', (b as HTMLElement).dataset.state === state);
  $('stats').textContent = JSON.stringify(s, null, 2);
}

setInterval(refresh, 500);
(window as unknown as { __audio: unknown }).__audio = { audioStats, setMusic, sfx, unlock, setMusicEnabled, setSfxEnabled };
refresh();
