import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { scrollCardRow } from './scroll.ts';
import type { MatchAction } from '../game/match.ts';
import { TABLE_CARDS } from '../game/view.ts';
import type { GameView } from '../game/view.ts';
import { EffectChoice } from './EffectChoice.tsx';
import { Balance, CardTile, CityFilters, Coin, matchesCityFilter } from './Cards.tsx';
import type { CityFilter } from './Cards.tsx';
import { MarketSidebar } from './MarketSidebar.tsx';
import type { SeatColors } from './MarketSidebar.tsx';
import { DiceBoard, DiceTray } from './Dice.tsx';
import { Results } from './Results.tsx';
import type { TableControls } from '../worker/controls.ts';
import { TableMotion } from './TableMotion.tsx';

// The 3D city brings a renderer several times the size of the rest of the client, so it loads with the table.
const CityScene = lazy(() => import('./city3d/CityScene.tsx').then(module => ({ default: module.CityScene })));

type CityView = '2d' | '3d';
const CITY_VIEW_KEY = 'machi-city-view';

function savedCityView(): CityView {
  try {
    return localStorage.getItem(CITY_VIEW_KEY) === '2d' ? '2d' : '3d';
  } catch {
    return '3d';
  }
}

const rows = [
  ['low', 'Establishments · 1–6'],
  ['high', 'Establishments · 7–12'],
  ['landmarks', 'Landmarks'],
] as const;

function tablePhase(game: GameView) {
  switch (game.phase) {
    case 'opening': return `Opening round ${game.openingRound} of 3`;
    case 'roll': return 'Roll dice';
    case 'resolve': return game.resolutionStage ? 'Resolve the roll' : 'Build';
    case 'build': return 'Build';
    case 'choice': return 'Resolve effect';
    case 'finished': return '';
  }
}

function TurnClock({ start, serverNow }: { start: number; serverNow?: number }) {
  const [seconds, setSeconds] = useState(() => Math.max(0, Math.floor(((serverNow ?? Date.now()) - start) / 1000)));
  useEffect(() => {
    const age = Math.max(0, (serverNow ?? Date.now()) - start);
    const receivedAt = performance.now();
    const update = () => setSeconds(Math.floor((age + performance.now() - receivedAt) / 1000));
    update();
    const interval = window.setInterval(update, 250);
    return () => window.clearInterval(interval);
  }, [start, serverNow]);
  return <time className="turn-clock" aria-label="Elapsed turn time">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</time>;
}

export function GameTable({ game, self, cityId, online, canRematch, send, rematch, congratulate, controls, colors, nudge: nudgeButton }: {
  game: GameView;
  self: string;
  cityId: string;
  online: boolean;
  canRematch: boolean;
  send: (action: MatchAction | { type: 'dice-select'; dice: 1 | 2 }) => boolean;
  rematch: () => boolean;
  congratulate: () => boolean;
  controls?: TableControls;
  colors: SeatColors;
  nudge?: ReactNode;
}) {
  const [selection, setSelection] = useState<{ cityId: string; filter?: CityFilter }>();
  const filter = selection?.cityId === cityId ? selection.filter : undefined;
  const cityRow = useRef<HTMLDivElement>(null);
  const [cityView, setCityView] = useState(savedCityView);
  function chooseCityView(view: CityView) {
    setCityView(view);
    try {
      localStorage.setItem(CITY_VIEW_KEY, view);
    } catch {
      // Private browsing may refuse storage; the choice then lasts for this visit.
    }
  }
  const finished = game.phase === 'finished';
  // The game's end puts every table in 3D for the finale without overwriting the saved choice; 2D stays a click away.
  const [ended, setEnded] = useState(false);
  if (finished !== ended) {
    setEnded(finished);
    if (finished) setCityView('3d');
  }
  // Only a table that watched the game end plays the finale; one opened afterwards shows its aftermath.
  const watchedPlay = useRef(false);
  if (!finished) watchedPlay.current = true;
  // The 3D finale takes the market's place; in 2D the table keeps its usual end-of-game layout.
  const finale = finished && cityView === '3d';
  const finaleShown = useRef(false);
  const replayFinale = watchedPlay.current && !finaleShown.current;
  if (finale) finaleShown.current = true;
  const viewToggle = <div className="segmented city-view" role="group" aria-label="City view">
    {(['2d', '3d'] as const).map(view => <button key={view} type="button" aria-pressed={cityView === view}
      onClick={() => chooseCityView(view)}>{view.toUpperCase()}</button>)}
  </div>;
  const nudge = controls?.nudge;
  const nudgedAt = nudge?.target === self ? `${nudge.at ?? nudge.turn}:${nudge.count}` : undefined;
  const stage = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    function scroll(event: WheelEvent) {
      const row = event.target instanceof Element && event.target.closest<HTMLElement>('.card-row');
      if (row) scrollCardRow(event, row);
    }
    element.addEventListener('wheel', scroll, { passive: false });
    return () => element.removeEventListener('wheel', scroll);
  }, []);
  useEffect(() => {
    if (cityRow.current) cityRow.current.scrollLeft = 0;
  }, [cityId]);
  const city = game.cities.find(entry => entry.id === cityId);
  const visibleCity = city && [...city.establishments, ...city.landmarks].filter(stack => matchesCityFilter(TABLE_CARDS[stack.id], filter))
    .sort((a, b) => (TABLE_CARDS[a.id].numbers[0] ?? 13) - (TABLE_CARDS[b.id].numbers[0] ?? 13));
  const viewerCoins = game.cities.find(entry => entry.id === self)?.coins ?? 0;
  const activeCity = game.cities.find(entry => entry.id === game.activePlayerId);
  const isActive = game.activePlayerId === self;
  const turnStart = game.turnBeganAt ?? game.turnStartedAt;
  const canBuild = online && isActive && (game.phase === 'opening' || game.phase === 'build');

  return <div className="game-stage" ref={stage}>
    {game.phase === 'finished' ? <Results game={game} self={self} online={online} canRematch={canRematch} rematch={rematch} congratulate={congratulate} controls={controls} colors={colors} /> : <section className="panel turn-controls" aria-label="Turn controls">
      <div className="turn-heading">
        <div className="turn-title">
          <h2>{isActive ? 'Your turn' : `${activeCity?.name ?? 'Another player'}’s turn`}</h2>
          <p className="muted">{tablePhase(game)}</p>
        </div>
        <p className="turn-wallet" title="Your coins">
          <Coin value={viewerCoins} metal="gold" /><span>your {viewerCoins === 1 ? 'coin' : 'coins'}</span>
        </p>
      </div>
      {game.dice && game.phase !== 'roll' && game.resolutionStage !== 'roll' && <span className="roll-total">Rolled {game.dice.join(' + ')}{game.dice.length === 2 && ` = ${game.dice[0] + game.dice[1]}`}</span>}
      <div className="turn-actions">
        {turnStart !== undefined && <TurnClock start={turnStart} serverNow={game.serverNow} />}
        {online && isActive && game.phase === 'roll' && <DiceTray selected={game.diceSelection} onSelect={dice => send({ type: 'dice-select', dice })}
          onThrow={dice => send({ type: 'roll', dice })} />}
        {canBuild && <button className="secondary" onClick={() => send({ type: 'build', cardId: null })}>Pass</button>}
        {!isActive && nudgeButton}
      </div>
    </section>}
    {isActive && game.choice && <EffectChoice key={game.version} game={game} self={self} disabled={!online}
      choose={decision => send({ type: 'choose', decision })} />}
    <div className="market-neighborhood">
      <MarketSidebar game={game} self={self} colors={colors} />
    {finale ? <section className="panel city finale" aria-label="Final cities">
      <div className="city-heading"><h2>The cities, one last time</h2><div className="city-tools">{viewToggle}</div></div>
      <Suspense fallback={<div className="city-scene" data-finale />}>
        <CityScene game={game} self={self} cityId={cityId} finale={{ replay: replayFinale }} />
      </Suspense>
    </section> : <section className="panel market" aria-label="Market">
      <h2>Market</h2>
      {rows.map(([key, label]) => <section className="market-row" key={key}>
        <div className="market-heading"><h3>{label}</h3><span>{game.supply[key].remaining} in deck</span></div>
        <div className="card-row">
          {game.supply[key].stacks.map(stack => <CardTile key={stack.id} card={TABLE_CARDS[stack.id]}
            count={stack.count} cost={game.legalBuilds[stack.id]?.cost}
            unaffordable={(game.legalBuilds[stack.id]?.cost ?? 0) > viewerCoins}
            blocked={game.legalBuilds[stack.id]?.blocked}
            buy={canBuild && (game.phase !== 'opening' || key !== 'landmarks') ? () => send({ type: 'build', cardId: stack.id }) : undefined} />)}
          {!game.supply[key].stacks.length && <p className="muted">Sold out</p>}
        </div>
      </section>)}
      <DiceBoard game={game} />
    </section>}
    </div>
    {city && !finale && <section className="panel city" aria-label="Player city">
      <div className="city-heading">
        <div><h2>{city.id === self ? 'Your city' : `${city.name}’s city`}</h2>
          <div className="city-balance" data-motion-anchor={city.id === self ? self : undefined}><Balance amount={city.coins} /> <span className="muted">{city.landmarks.length}/3 landmarks</span></div></div>
        <div className="city-tools">
          {viewToggle}
          <CityFilters current={filter} select={value => { if (cityRow.current) cityRow.current.scrollLeft = 0; setSelection({ cityId, filter: value }); }} />
        </div>
      </div>
      {cityView === '3d' ? <Suspense fallback={<div className="city-scene" />}>
        <CityScene game={game} self={self} cityId={cityId} filter={filter} nudge={nudgedAt} />
      </Suspense> : <div className="card-row" ref={cityRow}>
        {visibleCity?.map(stack => {
          const card = TABLE_CARDS[stack.id];
          const at = card.color === 'landmark' ? game.landmarkTriggers?.[stack.id] : game.propertyActivations?.[city.id]?.[stack.id];
          return <CardTile inline key={`${city.id}:${stack.id}`} card={card} count={stack.count} earnings={city.propertyCoins?.[stack.id] ?? 0}
            earningsPartial={game.propertyCoinsPartial} activationAt={at} serverNow={game.serverNow} />;
        })}
        {!visibleCity?.length && <p className="muted">{filter ? 'No buildings match this filter.' : 'No buildings yet.'}</p>}
      </div>}
    </section>}
    <TableMotion events={game.events} />
  </div>;
}
