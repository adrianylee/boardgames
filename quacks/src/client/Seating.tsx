import type { GameView } from '../game/view.ts';
import type { Lobby } from './room.ts';
import { colorOf } from './ui.tsx';

export interface Neighbours { left: string; right: string }

/** Seat order is play order: the next seat clockwise sits on your left, the previous one on your right. */
export function neighboursOf(game: GameView, id: string): Neighbours {
  const n = game.players.length;
  const index = Math.max(0, game.players.findIndex(player => player.id === id));
  return { left: game.players[(index + 1) % n].id, right: game.players[(index - 1 + n) % n].id };
}

export function seatNames(lobby: Lobby) {
  return new Map(lobby.players.map(seat => [seat.id, seat]));
}

/** "Your left", "Your right" or null, from the viewer's chair. */
export function relationTo(game: GameView, viewer: string, id: string): 'you' | 'left' | 'right' | 'both' | null {
  if (id === viewer) return 'you';
  const { left, right } = neighboursOf(game, viewer);
  if (left === id && right === id) return 'both';
  return left === id ? 'left' : right === id ? 'right' : null;
}

const SIZE = 220;
const CENTRE = SIZE / 2;
const RADIUS = 72;

/** The table from above with the viewer at the bottom. Play and shopping pass clockwise. */
export function SeatingRing({ game, lobby, viewing, onView }: { game: GameView; lobby: Lobby; viewing: string; onView: (id: string) => void }) {
  const seats = seatNames(lobby);
  const n = game.players.length;
  const selfIndex = Math.max(0, game.players.findIndex(player => player.id === lobby.self));
  const mine = neighboursOf(game, lobby.self);
  const spot = (index: number) => {
    const angle = Math.PI / 2 + ((index - selfIndex + n) % n) / n * Math.PI * 2;
    return { x: CENTRE + Math.cos(angle) * RADIUS, y: CENTRE + Math.sin(angle) * RADIUS };
  };
  const arrowAt = (turn: number) => {
    const angle = Math.PI / 2 + turn * Math.PI * 2;
    const x = CENTRE + Math.cos(angle) * RADIUS, y = CENTRE + Math.sin(angle) * RADIUS;
    const heading = angle + Math.PI / 2;
    return `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(heading * 180 / Math.PI).toFixed(1)})`;
  };
  return <figure className="seating" aria-label="Seating order">
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="group" aria-label={`Seating: ${game.players.map(player => seats.get(player.id)?.name).join(', ')}, going clockwise`}>
      <circle cx={CENTRE} cy={CENTRE} r={RADIUS} className="ring-track" />
      {Array.from({ length: n }, (_, i) => <path key={i} d="M-5 -5 L5 0 L-5 5 Z" className="ring-arrow" transform={arrowAt((i + .5) / n)} />)}
      <text x={CENTRE} y={CENTRE - 4} textAnchor="middle" className="ring-title">Clockwise</text>
      <text x={CENTRE} y={CENTRE + 12} textAnchor="middle" className="ring-sub">play and shopping</text>
      {game.players.map((player, index) => {
        const seat = seats.get(player.id);
        const { x, y } = spot(index);
        const side = relationTo(game, lobby.self, player.id);
        const start = player.id === game.startPlayerId;
        const label = side === 'you' ? 'You' : side === 'both' ? 'Opponent' : side === 'left' ? 'Left' : side === 'right' ? 'Right' : '';
        return <g key={player.id} className={`ring-seat ${viewing === player.id ? 'viewing' : ''}`} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}
          role="button" tabIndex={0} aria-label={`${seat?.name}${label ? `, ${label.toLowerCase()}` : ''}. View their cauldron`}
          onClick={() => onView(player.id)} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onView(player.id); } }}>
          <circle r={19} fill={colorOf(seat?.color).hex} className="ring-dot" />
          <text y={6} textAnchor="middle" className="ring-initial">{(seat?.name ?? '?').slice(0, 1).toUpperCase()}</text>
          {start && <text x={15} y={-12} className="ring-flame" aria-hidden="true">🔥</text>}
          {label && <text y={y > CENTRE + 30 ? 34 : -26} textAnchor="middle" className={`ring-label ${side}`}>{label}</text>}
        </g>;
      })}
    </svg>
    <figcaption>
      {n === 2 ? 'With two brewers, each is the other’s neighbour.' : <>Your left is <b>{seats.get(mine.left)?.name}</b>, your right is <b>{seats.get(mine.right)?.name}</b>.</>}
      <span className="muted"> Moths and some fortunes compare you with your neighbours.</span>
    </figcaption>
  </figure>;
}
