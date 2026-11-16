import { useEffect, useRef, useState } from 'react';
import { RAT_TAILS, ratTailsBetween } from '../game/data.ts';
import type { GameView } from '../game/view.ts';
import type { Lobby } from './room.ts';
import { colorOf } from './ui.tsx';

// The scoring track: 50 spaces around the edge of the board, walked clockwise from the
// top-left corner. Scores past 50 lap the board.
const CELL = 58, X0 = 36, Y0 = 20, WIDTH = 1000, HEIGHT = 678;

function cell(index: number) {
  if (index <= 15) return { x: X0 + index * CELL, y: Y0 };
  if (index <= 24) return { x: X0 + 15 * CELL, y: Y0 + (index - 15) * CELL };
  if (index <= 40) return { x: X0 + (40 - index) * CELL, y: Y0 + 10 * CELL };
  return { x: X0, y: Y0 + (50 - index) * CELL };
}

/** Walks each marker one space at a time towards its real score. */
function useWalk(targets: Record<string, number>, instant: boolean) {
  const [shown, setShown] = useState(targets);
  const goal = useRef(targets);
  goal.current = targets;
  const key = Object.entries(targets).map(([id, value]) => `${id}:${value}`).join('|');
  useEffect(() => {
    if (instant) { setShown(goal.current); return; }
    const timer = setInterval(() => {
      setShown(current => {
        let moved = false;
        const next: Record<string, number> = {};
        for (const [id, target] of Object.entries(goal.current)) {
          const at = current[id] ?? target;
          const step = Math.max(1, Math.ceil(Math.abs(target - at) / 18));
          next[id] = at < target ? at + step : at > target ? at - step : at;
          if (next[id] !== at) moved = true;
        }
        if (!moved) { clearInterval(timer); return current; }
        return next;
      });
    }, 190);
    return () => clearInterval(timer);
  }, [key, instant]);
  return shown;
}

export function ScoreBoard({ game, lobby, reduced, onMoving }: { game: GameView; lobby: Lobby; reduced: boolean; onMoving?: (moving: boolean) => void }) {
  const seats = new Map(lobby.players.map(seat => [seat.id, seat]));
  const shown = useWalk(Object.fromEntries(game.players.map(player => [player.id, player.vp])), reduced);
  const moving = game.players.some(player => (shown[player.id] ?? player.vp) !== player.vp);
  useEffect(() => {
    onMoving?.(moving);
    return () => onMoving?.(false);
  }, [moving, onMoving]);
  const leader = Math.max(...game.players.map(player => player.vp));
  const ranking = [...game.players].sort((a, b) => b.vp - a.vp);
  const onSpace = new Map<number, string[]>();
  for (const player of game.players) {
    const space = (shown[player.id] ?? player.vp) % 50;
    onSpace.set(space, [...(onSpace.get(space) ?? []), player.id]);
  }

  return <div className="scoreboard">
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={`Scoreboard. ${ranking.map(player => `${seats.get(player.id)?.name ?? 'Player'} ${player.vp} points`).join(', ')}`}>
      <rect x={8} y={2} width={WIDTH - 16} height={HEIGHT - 4} rx={34} fill="#2b1650" stroke="#f5b82e" strokeWidth={4} />
      <rect x={X0 + CELL + 8} y={Y0 + CELL + 8} width={14 * CELL - 16} height={9 * CELL - 16} rx={22} fill="#3a2068" stroke="#ffffff22" strokeWidth={2} />
      {Array.from({ length: 50 }, (_, index) => {
        const { x, y } = cell(index);
        const tail = RAT_TAILS.includes(index === 0 ? 50 : index);
        const five = index % 5 === 0;
        return <g key={index}>
          <rect x={x + 3} y={y + 3} width={CELL - 6} height={CELL - 6} rx={12} fill={index === 0 ? '#f5b82e' : five ? '#ffe9b0' : '#fbf5ff'} stroke={tail ? '#ff6aa8' : '#8a5cf0'} strokeWidth={tail ? 3.5 : 2} />
          <text x={x + CELL / 2} y={y + (tail ? 27 : 37)} textAnchor="middle" fontFamily="Fredoka,sans-serif" fontWeight={five ? 700 : 500} fontSize={index === 0 ? 17 : 21} fill="#2f1d4a">{index === 0 ? '0 · 50' : index}</text>
          {tail && <path d={`M${x + 16} ${y + 44}c5-9 11-9 14-3s9 6 13-3`} fill="none" stroke="#ff6aa8" strokeWidth={4} strokeLinecap="round" />}
        </g>;
      })}
      {game.players.map(player => {
        const score = shown[player.id] ?? player.vp;
        const space = score % 50;
        const group = onSpace.get(space) ?? [player.id];
        const slot = group.indexOf(player.id);
        const angle = (slot / group.length) * Math.PI * 2 - Math.PI / 2;
        const spread = group.length > 1 ? 13 : 0;
        const { x, y } = cell(space);
        const seat = seats.get(player.id);
        const laps = Math.floor(score / 50);
        return <g key={player.id} className="score-marker" style={{ transform: `translate(${x + CELL / 2 + Math.cos(angle) * spread}px, ${y + CELL / 2 + Math.sin(angle) * spread}px)` }}>
          <circle r={group.length > 1 ? 14 : 18} fill={colorOf(seat?.color).hex} stroke="#fff" strokeWidth={3.5} />
          <text y={6} textAnchor="middle" fontFamily="Fredoka,sans-serif" fontWeight={700} fontSize={group.length > 1 ? 14 : 17} fill="#fff">{(seat?.name ?? '?').slice(0, 1).toUpperCase()}</text>
          {laps > 0 && <g transform="translate(14,-14)"><circle r={10} fill="#f5b82e" stroke="#2b1650" strokeWidth={2} /><text y={4} textAnchor="middle" fontFamily="Fredoka,sans-serif" fontWeight={700} fontSize={11} fill="#2b1650">+{laps * 50}</text></g>}
        </g>;
      })}
    </svg>
    <div className="scoreboard-centre">
      <div className="scoreboard-head">
        <h2>Scoreboard</h2>
        <div className="scoreboard-rounds" aria-label={`Round ${game.round} of 9`}>
          {Array.from({ length: 9 }, (_, i) => <i key={i} className={i + 1 < game.round ? 'done' : i + 1 === game.round ? 'now' : ''}>{i + 1}</i>)}
        </div>
      </div>
      <ol className="scoreboard-list">
        {ranking.map(player => {
          const seat = seats.get(player.id);
          const tails = ratTailsBetween(player.vp, leader);
          return <li key={player.id}>
            <span className="dot" style={{ ['--c' as string]: colorOf(seat?.color).hex }} />
            <b>{seat?.name}{player.id === lobby.self && ' (you)'}</b>
            <span className="tails" title="Rat tails between this brewer and the leader">{tails > 0 ? `${tails} rat tail${tails === 1 ? '' : 's'} behind` : 'in the lead'}</span>
            <span className="points">{player.vp}</span>
          </li>;
        })}
      </ol>
      <p className="scoreboard-note"><svg viewBox="0 0 34 16" aria-hidden="true"><path d="M2 12c5-9 11-9 14-3s9 6 13-3" fill="none" stroke="#ff6aa8" strokeWidth="4" strokeLinecap="round" /></svg>
        Rat tails: at the start of each round, your rat moves one space for every tail between you and the leader.</p>
    </div>
  </div>;
}
