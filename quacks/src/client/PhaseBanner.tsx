import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { GameView } from '../game/view.ts';

export const PHASES = [
  { key: 'fortune', name: 'Fortune teller', sub: 'Reveal a card', icon: '🔮' },
  { key: 'brew', name: 'Brew potions', sub: 'Everyone draws at once', icon: '🧪' },
  { key: 'distill', name: 'Distill essence', sub: 'Alchemists only', icon: '⚗️' },
  { key: 'die', name: 'Bonus die', sub: 'Furthest safe brewer rolls', icon: '🎲' },
  { key: 'effects', name: 'Spiders, ghosts, moths', sub: 'Green → purple → black', icon: '🕷️' },
  { key: 'rubies', name: 'Bonus rubies', sub: 'Gem on your final space', icon: '💎' },
  { key: 'score', name: 'Score', sub: 'Points and money', icon: '⭐' },
  { key: 'shop', name: 'Shop', sub: 'Clockwise from the start player', icon: '🛒' },
  { key: 'spend', name: 'Spend rubies', sub: 'Refill flask or move droplet', icon: '💧' },
  { key: 'rats', name: 'Rats', sub: 'Catch-up for next round', icon: '🐀' },
] as const;

export type PhaseKey = typeof PHASES[number]['key'];

export function currentPhaseKey(game: GameView): PhaseKey | 'done' {
  if (game.phase === 'patients' || game.phase === 'fortune') return 'fortune';
  if (game.phase === 'brew') return 'brew';
  if (game.phase === 'evaluate') {
    if (game.stage === 'distill') return game.settings.alchemists ? 'distill' : 'die';
    if (game.stage === 'die') return 'die';
    if (game.stage === 'green' || game.stage === 'purple') return 'effects';
    return 'score';
  }
  if (game.phase === 'shop') return 'shop';
  if (game.phase === 'rubies') return 'spend';
  return game.phase === 'finished' ? 'done' : 'rats';
}

/** The one-line explanation under a phase's name, with the final round's twists. */
export function phaseSub(key: PhaseKey, round: number) {
  if (round === 9 && key === 'shop') return 'Final round: buy victory points';
  if (round === 9 && key === 'spend') return '2 rubies → 1 VP';
  return PHASES.find(phase => phase.key === key)?.sub ?? '';
}

/**
 * A single thin row of the round's phases. The current phase sits in the middle of the strip, earlier ones trail off to its left
 * and later ones to its right, joined by arrows. The whole row slides when the phase changes, and the edges fade so it never
 * runs past the strip at any width.
 */
export function PhaseBanner({ game }: { game: GameView }) {
  const now = currentPhaseKey(game);
  const phases = PHASES.filter(phase => phase.key !== 'distill' || game.settings.alchemists);
  const index = phases.findIndex(phase => phase.key === now);
  const view = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLOListElement>(null);
  const [shift, setShift] = useState(0);
  const [glide, setGlide] = useState(false);

  const centre = () => {
    const strip = view.current;
    const current = track.current?.querySelector<HTMLElement>('[aria-current="step"] .phase-chip');
    if (strip && current) setShift(Math.round(strip.clientWidth / 2 - (current.offsetLeft + current.offsetWidth / 2)));
  };
  useLayoutEffect(centre, [index, phases.length]);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setGlide(true));
    const watch = new ResizeObserver(centre);
    if (view.current) watch.observe(view.current);
    if (track.current) watch.observe(track.current);
    return () => { cancelAnimationFrame(frame); watch.disconnect(); };
  }, []);

  return <nav className="phase-banner" aria-label="Round phases">
    <div className="phase-view" ref={view}>
      <ol className={`phase-track ${glide ? 'glide' : ''}`} ref={track} style={{ transform: `translateX(${shift}px)` }}>
        {phases.map((phase, i) => <li key={phase.key} className={`phase-step ${i === index ? 'now' : i < index ? 'past' : 'next'}`} aria-current={i === index ? 'step' : undefined}>
          {i > 0 && <svg className="phase-arrow" aria-hidden="true" viewBox="0 0 16 10" width="16" height="10"><path d="M1 5h13M10 1.5 14 5l-4 3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>}
          <span className="phase-chip"><span aria-hidden="true">{phase.icon}</span>{phase.name}</span>
        </li>)}
      </ol>
    </div>
  </nav>;
}
