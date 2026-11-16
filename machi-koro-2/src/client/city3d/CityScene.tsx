import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { TABLE_CARDS } from '../../game/view.ts';
import type { GameView, TableCard, TableCity } from '../../game/view.ts';
import { CardSummary, Coin, EffectText, matchesCityFilter } from '../Cards.tsx';
import type { CityFilter } from '../Cards.tsx';
import { CityWorld } from './world.ts';
import type { Staging } from './world.ts';

const kinds: Record<TableCard['color'], string> = {
  blue: 'Blue · primary industry', green: 'Green · secondary industry', red: 'Red · restaurant',
  purple: 'Purple · major establishment', landmark: 'Landmark',
};

function when(card: TableCard) {
  if (card.numbers.length) return `Activates on ${card.numbers.join(' or ')}`;
  return card.persistent ? 'Lasting effect' : 'Takes effect when built';
}

function owned(city: TableCity) {
  return [...city.landmarks, ...city.establishments];
}

function BuildingTip({ card, count, coins, partial, at }: { card: TableCard; count: number; coins: number; partial?: boolean; at: { x: number; y: number } }) {
  const tip = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = tip.current!;
    const { offsetWidth: width, offsetHeight: height } = element;
    const above = at.y - height - 14;
    element.style.left = `${Math.max(10, Math.min(at.x + 18, innerWidth - width - 10))}px`;
    element.style.top = `${above >= 10 ? above : Math.min(at.y + 22, innerHeight - height - 10)}px`;
  });
  return createPortal(<div ref={tip} className="panel card-preview city-tip" data-color={card.color} data-passive role="tooltip">
    <CardSummary card={card} compact={false} />
    <p className="city-tip-kind">{kinds[card.color]} · {when(card)}</p>
    <p><EffectText text={card.effect} /></p>
    <dl className="city-tip-facts">
      <dt>Value</dt><dd>{card.prices.map((price, index) => <Coin key={index} value={price} />)}</dd>
      <dt>Owned</dt><dd>{count} {count === 1 ? 'copy' : 'copies'}</dd>
      <dt>Coins produced</dt><dd>{partial ? '≥ ' : ''}<Coin value={coins} metal="gold" /></dd>
    </dl>
    {partial && <p className="muted">Earlier turns were not recorded, so this count may be incomplete.</p>}
  </div>, document.body);
}

/**
 * The selected player's city as a small island; every city shares one ocean so the camera can fly between them.
 * With `finale` every city is shown at once under its owner's name, and `replay` plays their destruction.
 */
export function CityScene({ game, self, cityId, filter, nudge, finale }: {
  game: GameView; self: string; cityId: string; filter?: CityFilter;
  /** Changes each time this player is nudged. */
  nudge?: string;
  finale?: { replay: boolean };
}) {
  const host = useRef<HTMLDivElement>(null);
  const flash = useRef<HTMLDivElement>(null);
  const world = useRef<CityWorld | undefined>(undefined);
  const [hovered, setHovered] = useState<string | null>(null);
  const [pointer, setPointer] = useState({ x: 0, y: 0 });
  const [staging] = useState<Staging>(() => finale ? { kind: 'finale', replay: finale.replay } : { kind: 'city' });
  const heardNudge = useRef(nudge);

  useEffect(() => {
    const element = host.current!;
    const scene = new CityWorld(element, staging,
      () => flash.current?.animate([{ opacity: .9 }, { opacity: 0 }], { duration: 700, easing: 'ease-out' }), setHovered);
    world.current = scene;
    const paint = () => scene.theme(document.documentElement.dataset.theme === 'dark');
    paint();
    const theme = new MutationObserver(paint);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    const size = new ResizeObserver(([entry]) => scene.resize(entry.contentRect.width, entry.contentRect.height));
    size.observe(element);
    const sight = new IntersectionObserver(([entry]) => scene.watch(entry.isIntersecting));
    sight.observe(element);
    // A touch never "leaves", so a tap anywhere else puts the tooltip away.
    const away = (event: PointerEvent) => { if (!element.contains(event.target as Node)) scene.point(null); };
    document.addEventListener('pointerdown', away);
    return () => {
      for (const watcher of [theme, size, sight]) watcher.disconnect();
      document.removeEventListener('pointerdown', away);
      scene.dispose();
      world.current = undefined;
    };
  }, []);

  useEffect(() => {
    const labels = Object.fromEntries(Array.from(host.current!.querySelectorAll<HTMLElement>('[data-city-label]'),
      plate => [plate.dataset.cityLabel!, plate]));
    world.current?.sync({ game, cityId, labels, matches: id => matchesCityFilter(TABLE_CARDS[id], filter) });
  }, [game, cityId, filter]);

  useEffect(() => {
    if (nudge && nudge !== heardNudge.current) world.current?.nudge(self);
    heardNudge.current = nudge;
  }, [nudge, self]);

  const city = game.cities.find(entry => entry.id === cityId);
  const stacks = city ? owned(city) : [];
  const stack = stacks.find(entry => entry.id === hovered);
  const shown = stacks.filter(entry => matchesCityFilter(TABLE_CARDS[entry.id], filter));
  function track(event: ReactPointerEvent) {
    world.current?.point(event.clientX, event.clientY);
    setPointer({ x: event.clientX, y: event.clientY });
  }

  if (finale) {
    return <div className="city-scene" data-finale ref={host}>
      <div className="city-flash" ref={flash} />
      {game.cities.map(entry => <p key={entry.id} className="city-label" data-city-label={entry.id}>{entry.name}’s city</p>)}
    </div>;
  }
  return <div className="city-scene" ref={host} onPointerMove={track} onPointerDown={track}
    onPointerLeave={event => { if (event.pointerType !== 'touch') world.current?.point(null); }}>
    <div className="city-flash" ref={flash} />
    {!shown.length && <p className="muted city-scene-note">{filter ? 'No buildings match this filter.' : 'No buildings yet.'}</p>}
    <ul className="city-roster" aria-label="Buildings">
      {shown.map(entry => <li key={entry.id} data-card={entry.id}>
        {TABLE_CARDS[entry.id].name}{entry.count > 1 && ` ×${entry.count}`}, {city?.propertyCoins?.[entry.id] ?? 0} coins this game
      </li>)}
    </ul>
    {stack && <BuildingTip card={TABLE_CARDS[stack.id]} count={stack.count} coins={city?.propertyCoins?.[stack.id] ?? 0}
      partial={game.propertyCoinsPartial} at={pointer} />}
  </div>;
}
