// The five base event cards as a table.
import { ALL_CITIES, cityName, getPlayer, mustPlayer, say, stationCities } from './board.ts';
import { checkStationPlacement, movePawn, placeStation } from './actions.ts';
import { registerEvent } from './extensions.ts';
import type { EventArgs } from './types.ts';

registerEvent({
  id: 'airlift',
  label: 'Airlift',
  playable: () => true,
  check: (g, actor, a) => {
    const pawn = a.pawn ? getPlayer(g, a.pawn) : undefined;
    if (!pawn || pawn.lost) return 'choose a pawn to move';
    if (!a.to || !ALL_CITIES.includes(a.to) || a.to === pawn.city) return 'choose a different destination';
    return null;
  },
  consent: (_g, actor, a) => (a.pawn && a.pawn !== actor ? a.pawn : null),
  apply: (g, actor, a) => {
    movePawn(g, a.pawn!, a.to!, 'airlift', actor, `Airlift: ${mustPlayer(g, a.pawn!).name} flies to ${cityName(a.to!)}.`);
  },
  enumerate: (g) => g.players.filter((p) => !p.lost).flatMap((p) => ALL_CITIES.filter((c) => c !== p.city).map((to): EventArgs => ({ pawn: p.id, to }))),
});

registerEvent({
  id: 'forecast',
  label: 'Forecast',
  playable: (g) => g.infectionDeck.length > 0,
  check: (g) => (g.infectionDeck.length > 0 ? null : 'the infection deck is empty'),
  apply: (g, actor) => {
    const cards = g.infectionDeck.slice(0, 6);
    g.pending = { t: 'forecast', player: actor, cards };
    say(g, `Forecast: ${getPlayer(g, actor)?.name} looks at the top ${cards.length} infection cards.`, 'forecast', { player: actor, cards: cards.length });
  },
  enumerate: () => [{}],
});

registerEvent({
  id: 'governmentGrant',
  label: 'Government Grant',
  playable: () => true,
  check: (g, _actor, a) => (a.city ? checkStationPlacement(g, a.city, a.remove) : 'choose a city'),
  apply: (g, actor, a) => placeStation(g, a.city!, a.remove, actor),
  enumerate: (g) =>
    ALL_CITIES.flatMap((city): EventArgs[] => (g.stationsInSupply > 0 ? [{ city }] : stationCities(g).map((remove) => ({ city, remove })))),
});

registerEvent({
  id: 'oneQuietNight',
  label: 'One Quiet Night',
  playable: () => true,
  check: () => null,
  apply: (g, actor) => {
    g.oneQuietNight = true;
    say(g, 'One Quiet Night: the next infect step is skipped.', 'quietNight', { player: actor });
  },
  enumerate: () => [{}],
});

registerEvent({
  id: 'resilientPopulation',
  label: 'Resilient Population',
  playable: (g) => g.infectionDiscard.length > 0,
  check: (g, _actor, a) => (a.city && g.infectionDiscard.includes(a.city) ? null : 'choose a card in the infection discard'),
  apply: (g, _actor, a) => {
    g.infectionDiscard.splice(g.infectionDiscard.indexOf(a.city!), 1);
    g.removedFromGame.push({ kind: 'city', city: a.city! });
    say(g, `Resilient Population: ${cityName(a.city!)} is removed from the game.`, 'removeInfectionCard', { city: a.city! });
  },
  enumerate: (g) => [...new Set(g.infectionDiscard)].map((city): EventArgs => ({ city })),
});
