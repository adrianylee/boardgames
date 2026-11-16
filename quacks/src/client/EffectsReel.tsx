import { useCallback, useEffect, useRef, useState } from 'react';
import type { EffectFx, EffectKind, EffectReward, GameEvent } from '../game/engine.ts';
import type { Color } from '../game/data.ts';
import type { GameView } from '../game/view.ts';
import type { Lobby } from './room.ts';
import { Token } from './art/tokens.tsx';
import { relationTo, seatNames } from './Seating.tsx';
import { tokenName } from './tokenCatalogue.ts';
import { Ruby, Star, colorOf } from './ui.tsx';

export const EFFECT_ORDER: EffectKind[] = ['spider', 'ghost', 'moth'];
const COLOR_OF: Record<EffectKind, Color> = { spider: 'green', ghost: 'purple', moth: 'black' };
const TITLE: Record<EffectKind, { plural: string; none: string }> = {
  spider: { plural: 'Spiders', none: 'No spiders in the final two' },
  ghost: { plural: 'Ghosts', none: 'No ghosts' },
  moth: { plural: 'Moths', none: 'No moths' },
};
/** Decisions that keep a brewer's effect open until they answer. */
const DECIDING: Record<EffectKind, string[]> = { spider: ['green2', 'green4', 'green5'], ghost: ['purple2', 'purple4', 'bonus-shop'], moth: [] };
const FRESH_MS = 8000;

/** One brewer's part in one effect this round: what triggered it and every result so far. */
export interface EffectCard {
  playerId: string;
  trigger: EffectFx;
  results: EffectReward[];
  /** The brewer still has a choice to make. */
  pending: boolean;
}

type FxEvent = GameEvent & { fx: EffectFx };
const fxEvents = (game: GameView) => game.events.filter((event): event is FxEvent => event.kind === 'effect' && !!event.fx && event.round === game.round);
const isPending = (game: GameView, kind: EffectKind, playerId?: string) =>
  game.players.some(player => (!playerId || player.id === playerId) && player.deciding !== null && DECIDING[kind].includes(player.deciding));

/** Folds the round's structured effect events into one card per brewer per effect. */
export function effectCards(game: GameView, kind: EffectKind): Map<string, EffectCard> {
  const cards = new Map<string, EffectCard>();
  for (const event of fxEvents(game).filter(entry => entry.fx.effect === kind && entry.playerId)) {
    const card = cards.get(event.playerId!) ?? { playerId: event.playerId!, trigger: event.fx, results: [], pending: false };
    if (event.fx.reward) card.results.push(event.fx.reward);
    cards.set(event.playerId!, card);
  }
  for (const card of cards.values()) card.pending = isPending(game, kind, card.playerId);
  return cards;
}

export const effectsThisRound = (game: GameView) => EFFECT_ORDER.filter(kind => fxEvents(game).some(event => event.fx.effect === kind));

/**
 * Plays each effect the table has just resolved as a scene, in rule order. A scene stays up while any brewer is still choosing,
 * then lingers so the results can be read. History from before this client joined is not replayed.
 */
export function useEffectReel(game: GameView, reduced: boolean) {
  const [queue, setQueue] = useState<EffectKind[]>([]);
  const queued = useRef(new Set<string>());
  const seen = useRef<number | null>(null);
  const lastNews = useRef(0);
  const events = fxEvents(game);
  const latest = events.at(-1)?.id ?? 0;

  useEffect(() => {
    if (seen.current === null) seen.current = Math.max(0, ...events.filter(event => game.serverNow - event.at > FRESH_MS).map(event => event.id));
    const fresh = events.filter(event => event.id > seen.current!);
    seen.current = Math.max(seen.current, latest);
    if (!fresh.length) return;
    lastNews.current = Date.now();
    const incoming = EFFECT_ORDER.filter(kind => fresh.some(event => event.fx.effect === kind) && !queued.current.has(`${game.round}:${kind}`));
    for (const kind of incoming) queued.current.add(`${game.round}:${kind}`);
    if (incoming.length) setQueue(current => [...current, ...incoming]);
  }, [latest, game.round]);

  const current = queue[0] ?? null;
  const pending = current ? isPending(game, current) : false;
  const cardCount = current ? effectCards(game, current).size : 0;

  useEffect(() => {
    if (!current || pending) return;
    const hold = (reduced ? 2600 : 3400) + (reduced ? 0 : 420 * cardCount);
    const timer = setTimeout(() => { lastNews.current = Date.now(); setQueue(list => list.slice(1)); }, Math.max(400, lastNews.current + hold - Date.now()));
    return () => clearTimeout(timer);
  }, [current, pending, latest, cardCount, reduced]);

  const skip = useCallback(() => { lastNews.current = Date.now(); setQueue(list => list.slice(1)); }, []);
  return { scene: current, remaining: queue.length, skip };
}

function Rewards({ reward }: { reward: EffectReward }) {
  const gains = [
    reward.rubies !== 0 && <span key="ruby" className="fx-gain gems"><Ruby /> {reward.rubies > 0 ? '+' : '−'}{Math.abs(reward.rubies)}</span>,
    reward.vp > 0 && <span key="vp" className="fx-gain points"><Star /> +{reward.vp}</span>,
    reward.droplet > 0 && <span key="drop" className="fx-gain drop"><span aria-hidden="true">💧</span> +{reward.droplet}</span>,
    ...reward.tokens.map((token, index) => <span key={`t${index}`} className="fx-gain token" aria-label={`Gains ${tokenName(token.color, token.value)}`}>+<Token color={token.color} value={token.value} size={30} /></span>),
    reward.note && <span key="note" className="fx-gain note">{reward.note}</span>,
  ].filter(Boolean);
  return <>{gains.length ? gains : <span className="fx-gain note">No bonus</span>}</>;
}

function Card({ game, lobby, kind, card, index, playerId }: { game: GameView; lobby: Lobby; kind: EffectKind; card?: EffectCard; index: number; playerId: string }) {
  const seats = seatNames(lobby);
  const seat = seats.get(playerId);
  const relation = relationTo(game, lobby.self, playerId);
  const side = relation === 'left' ? 'Your left' : relation === 'right' ? 'Your right' : relation === 'both' ? 'Opponent' : '';
  return <article className={`fx-card ${card ? 'active' : 'idle'} ${card?.pending ? 'pending' : ''}`} style={{ ['--i' as string]: index, ['--c' as string]: colorOf(seat?.color).hex }}>
    <header>
      <span className="dot" style={{ ['--c' as string]: colorOf(seat?.color).hex }} />
      <b>{seat?.name ?? 'Brewer'}</b>{relation === 'you' && <span className="fx-tag">you</span>}{side && <span className="fx-tag side">{side}</span>}
    </header>
    {!card ? <p className="fx-none">{TITLE[kind].none}</p> : <>
      <div className="fx-tokens">{card.trigger.tokens.map((token, i) => <Token key={i} className="fx-chip" style={{ ['--k' as string]: i }} color={token.color} value={token.value} size={card.trigger.tokens.length > 4 ? 36 : 46} />)}</div>
      <p className="fx-because">{card.trigger.because}</p>
      {card.trigger.versus && <ul className="fx-versus" aria-label="Compared with">
        {card.trigger.versus.map(entry => {
          const label = entry.side === 'left' ? 'Left' : entry.side === 'right' ? 'Right' : entry.side === 'opponent' ? 'Opponent' : '';
          return <li key={entry.playerId}><span className="fx-vs-side">{label}</span><span className="dot" style={{ ['--c' as string]: colorOf(seats.get(entry.playerId)?.color).hex }} /><span className="fx-vs-name">{seats.get(entry.playerId)?.name}</span><b>{entry.count}</b></li>;
        })}
      </ul>}
      <div className="fx-rewards" aria-live="polite">
        {card.results.map((reward, i) => <Rewards key={i} reward={reward} />)}
        {card.pending && <span className="fx-wait">Choosing<i>.</i><i>.</i><i>.</i></span>}
      </div>
    </>}
  </article>;
}

/** The stage view for spider, ghost and moth effects: every brewer, who triggered what, and what it gave. */
export function EffectsStage({ game, lobby, kinds, onSkip, step }: { game: GameView; lobby: Lobby; kinds: EffectKind[]; onSkip?: () => void; step?: string }) {
  const rules = new Map<Color, string>(game.books);
  return <div className={`stage-inner effects ${onSkip ? 'reel' : 'still'}`}>
    {kinds.map(kind => {
      const cards = effectCards(game, kind);
      const color = COLOR_OF[kind];
      return <section key={kind} className="fx-scene" aria-label={`${TITLE[kind].plural} this round`}>
        <div className="fx-head">
          <Token color={color} value={1} size={54} />
          <div className="grow"><h2>{TITLE[kind].plural}</h2><p>{rules.get(color)}</p></div>
          {onSkip && <div className="fx-skip">{step && <span className="muted small">{step}</span>}<button className="small" onClick={onSkip}>Skip</button></div>}
        </div>
        <div className="fx-grid">
          {game.players.map((player, index) => <Card key={player.id} game={game} lobby={lobby} kind={kind} card={cards.get(player.id)} index={index} playerId={player.id} />)}
        </div>
      </section>;
    })}
  </div>;
}
