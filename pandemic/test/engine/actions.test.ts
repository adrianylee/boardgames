import test from 'node:test';
import assert from 'node:assert/strict';
import { legalActions, viewFor } from '../../src/engine/api.ts';
import { act, calm, city, cur, has, mk, must, refuse, who } from './helpers.ts';
import { reduce } from '../../src/engine/api.ts';

const scene = () => calm(['scientist', 'researcher']);

test('drive moves along an edge for one action and refuses non-neighbours', () => {
  const g = scene();
  const after = act(g, 'p1', { t: 'drive', to: 'chicago' });
  assert.equal(who(after, 'p1').city, 'chicago');
  assert.equal(after.turn.actionsLeft, 3);
  assert.equal(who(g, 'p1').city, 'atlanta', 'input state is untouched');
  refuse(g, 'p1', { t: 'drive', to: 'tokyo' }, 'not connected');
});

test('only the active player may take turn actions', () => {
  refuse(scene(), 'p2', { t: 'drive', to: 'chicago' }, 'not your turn');
  refuse(scene(), 'nobody', { t: 'drive', to: 'chicago' }, 'not an active player');
});

test('direct flight discards the destination card', () => {
  const g = scene();
  who(g, 'p1').hand = [city('tokyo')];
  const after = act(g, 'p1', { t: 'directFlight', to: 'tokyo' });
  assert.equal(who(after, 'p1').city, 'tokyo');
  assert.equal(who(after, 'p1').hand.length, 0);
  assert.deepEqual(after.playerDiscard.at(-1), city('tokyo'));
  refuse(g, 'p1', { t: 'directFlight', to: 'paris' }, 'do not hold');
});

test('charter flight discards the card of the current city and goes anywhere', () => {
  const g = scene();
  refuse(g, 'p1', { t: 'charterFlight', to: 'sydney' }, 'do not hold');
  who(g, 'p1').hand = [city('atlanta')];
  const after = act(g, 'p1', { t: 'charterFlight', to: 'sydney' });
  assert.equal(who(after, 'p1').city, 'sydney');
  assert.deepEqual(after.playerDiscard.at(-1), city('atlanta'));
});

test('shuttle flight needs a station at both ends', () => {
  const g = scene();
  refuse(g, 'p1', { t: 'shuttleFlight', to: 'chicago' }, 'research station');
  g.cities.chicago.structures.researchStation.present = true;
  g.stationsInSupply = 4;
  const after = act(g, 'p1', { t: 'shuttleFlight', to: 'chicago' });
  assert.equal(who(after, 'p1').city, 'chicago');
  assert.equal(after.turn.actionsLeft, 3);
});

test('build station spends the city card, takes a station from supply, and refuses duplicates', () => {
  const g = scene();
  who(g, 'p1').city = 'paris';
  refuse(g, 'p1', { t: 'buildStation' }, 'need the');
  who(g, 'p1').hand = [city('paris')];
  const after = act(g, 'p1', { t: 'buildStation' });
  assert.equal(after.cities.paris.structures.researchStation.present, true);
  assert.equal(after.stationsInSupply, 4);
  assert.equal(who(after, 'p1').hand.length, 0);
  who(after, 'p1').hand = [city('paris')];
  refuse(after, 'p1', { t: 'buildStation' }, 'already has');
});

test('with all six stations built, building moves one and requires naming it', () => {
  const g = scene();
  for (const c of ['chicago', 'london', 'tokyo', 'cairo', 'lima'] as const) g.cities[c].structures.researchStation.present = true;
  g.stationsInSupply = 0;
  who(g, 'p1').city = 'paris';
  who(g, 'p1').hand = [city('paris')];
  refuse(g, 'p1', { t: 'buildStation' }, 'choose one to move');
  refuse(g, 'p1', { t: 'buildStation', remove: 'madrid' }, 'no station');
  const after = act(g, 'p1', { t: 'buildStation', remove: 'tokyo' });
  assert.equal(after.cities.tokyo.structures.researchStation.present, false);
  assert.equal(after.cities.paris.structures.researchStation.present, true);
  assert.equal(after.stationsInSupply, 0);
});

test('treat removes one cube, returns it to supply, and refuses an empty colour', () => {
  const g = scene();
  g.cities.atlanta.cubes.blue = 3;
  g.cubeSupply.blue = 21;
  const after = act(g, 'p1', { t: 'treat', disease: 'blue' });
  assert.equal(after.cities.atlanta.cubes.blue, 2);
  assert.equal(after.cubeSupply.blue, 22);
  refuse(g, 'p1', { t: 'treat', disease: 'red' }, 'nothing');
});

test('treat on a cured disease removes every cube', () => {
  const g = scene();
  g.cities.atlanta.cubes.blue = 3;
  g.cubeSupply.blue = 21;
  g.cures.blue = 'cured';
  const after = act(g, 'p1', { t: 'treat', disease: 'blue' });
  assert.equal(after.cities.atlanta.cubes.blue, 0);
  assert.equal(after.cubeSupply.blue, 24);
});

test('treating the last cube of a cured disease eradicates it', () => {
  const g = scene();
  g.cities.atlanta.cubes.blue = 1;
  g.cubeSupply.blue = 23;
  g.cures.blue = 'cured';
  assert.equal(act(g, 'p1', { t: 'treat', disease: 'blue' }).cures.blue, 'eradicated');
});

test('an eradicated disease never receives cubes again', () => {
  const g = scene();
  g.cures.blue = 'eradicated';
  g.playerDeck = [city('paris'), city('madrid'), ...g.playerDeck];
  g.infectionDeck = ['london', 'seoul', ...g.infectionDeck.filter((c) => c !== 'london' && c !== 'seoul')];
  const after = act(g, 'p1', { t: 'endActions' });
  assert.equal(after.cities.london.cubes.blue, 0);
  assert.equal(after.cities.seoul.cubes.red, 1);
  assert.deepEqual(after.infectionDiscard.slice(-2), ['london', 'seoul']);
});

test('share knowledge: give the matching card after the other player agrees', () => {
  const g = scene();
  who(g, 'p1').hand = [city('atlanta')];
  const ask = act(g, 'p1', { t: 'share', city: 'atlanta', direction: 'give', other: 'p2' });
  assert.equal(ask.pending?.t, 'consent');
  assert.equal(ask.turn.actionsLeft, 4, 'asking costs nothing');
  assert.equal(who(ask, 'p1').hand.length, 1, 'nothing moves until agreed');
  refuse(ask, 'p1', { t: 'drive', to: 'chicago' });
  refuse(ask, 'p1', { t: 'respond', accept: true }, 'must answer');
  const done = act(ask, 'p2', { t: 'respond', accept: true });
  assert.equal(done.pending, null);
  assert.equal(who(done, 'p2').hand.length, 1);
  assert.equal(who(done, 'p1').hand.length, 0);
  assert.equal(done.turn.actionsLeft, 3);
});

test('share knowledge: declining changes nothing and keeps the action', () => {
  const g = scene();
  who(g, 'p2').hand = [city('atlanta')];
  const ask = act(g, 'p1', { t: 'share', city: 'atlanta', direction: 'take', other: 'p2' });
  const done = act(ask, 'p2', { t: 'respond', accept: false });
  assert.equal(done.pending, null);
  assert.equal(who(done, 'p2').hand.length, 1);
  assert.equal(done.turn.actionsLeft, 4);
});

test('share knowledge only moves the card of the shared city, and only within one city', () => {
  const g = calm(['scientist', 'medic']);
  who(g, 'p2').hand = [city('paris')];
  refuse(g, 'p1', { t: 'share', city: 'paris', direction: 'take', other: 'p2' }, 'only the');
  who(g, 'p2').city = 'chicago';
  who(g, 'p2').hand = [city('atlanta')];
  refuse(g, 'p1', { t: 'share', city: 'atlanta', direction: 'take', other: 'p2' }, 'same city');
});

test('a share that pushes the receiver over the hand limit forces a discard', () => {
  const g = scene();
  who(g, 'p2').hand = ['paris', 'london', 'madrid', 'essen', 'milan', 'tokyo', 'seoul'].map((c) => city(c as never));
  who(g, 'p1').hand = [city('atlanta')];
  const ask = act(g, 'p1', { t: 'share', city: 'atlanta', direction: 'give', other: 'p2' });
  const done = act(ask, 'p2', { t: 'respond', accept: true });
  assert.deepEqual(done.pending, { t: 'discardForLimit', player: 'p2' });
  refuse(done, 'p1', { t: 'endActions' });
  const settled = act(done, 'p2', { t: 'discard', card: city('seoul') });
  assert.equal(settled.pending, null);
  assert.equal(who(settled, 'p2').hand.length, 7);
  assert.deepEqual(settled.playerDiscard.at(-1), city('seoul'));
});

test('cure needs a station, five cards of one colour, and uses them', () => {
  const g = calm(['researcher', 'medic']);
  const hand = ['sanFrancisco', 'chicago', 'montreal', 'newYork', 'washington'] as const;
  who(g, 'p1').hand = hand.map((c) => city(c));
  const cards = [...hand];
  const after = act(g, 'p1', { t: 'cure', disease: 'blue', cards });
  assert.equal(after.cures.blue, 'eradicated', 'no blue cubes on a calm board, so a new cure eradicates at once');
  assert.equal(who(after, 'p1').hand.length, 0);
  assert.equal(after.playerDiscard.length, 5);
  refuse(g, 'p1', { t: 'cure', disease: 'blue', cards: cards.slice(0, 4) }, 'exactly 5');
  refuse(g, 'p1', { t: 'cure', disease: 'yellow', cards }, 'not a yellow');
  who(g, 'p1').city = 'chicago';
  refuse(g, 'p1', { t: 'cure', disease: 'blue', cards }, 'research station');
});

test('cure discards leave the disease cured, not eradicated, while cubes remain', () => {
  const g = calm(['researcher', 'medic']);
  g.cities.tokyo.cubes.blue = 1;
  g.cubeSupply.blue = 23;
  const hand = ['sanFrancisco', 'chicago', 'montreal', 'newYork', 'washington'] as const;
  who(g, 'p1').hand = hand.map((c) => city(c));
  assert.equal(act(g, 'p1', { t: 'cure', disease: 'blue', cards: [...hand] }).cures.blue, 'cured');
});

test('four actions per turn, then only endActions', () => {
  let g = scene();
  for (const to of ['chicago', 'atlanta', 'chicago', 'atlanta'] as const) g = act(g, 'p1', { t: 'drive', to });
  assert.equal(g.turn.actionsLeft, 0);
  refuse(g, 'p1', { t: 'drive', to: 'chicago' }, 'not enough actions');
  assert.ok(has(g, 'p1', (a) => a.t === 'endActions'));
});

test('ending the turn draws two cards, infects, and passes the turn', () => {
  const g = scene();
  g.playerDeck = [city('paris'), city('london'), ...g.playerDeck];
  g.infectionDeck = ['tokyo', 'seoul', ...g.infectionDeck.filter((c) => c !== 'tokyo' && c !== 'seoul')];
  const after = act(g, 'p1', { t: 'endActions' });
  assert.deepEqual(who(after, 'p1').hand, [city('paris'), city('london')]);
  assert.equal(after.cities.tokyo.cubes.red, 1);
  assert.equal(after.cities.seoul.cubes.red, 1);
  assert.deepEqual(after.infectionDiscard.slice(-2), ['tokyo', 'seoul']);
  assert.equal(after.turn.player, 'p2');
  assert.equal(after.turn.actionsLeft, 4);
  assert.equal(after.turn.phase, 'actions');
});

test('legalActions is consistent with reduce: every listed action is accepted', () => {
  const g = mk(['dispatcher', 'operationsExpert', 'contingencyPlanner'], 4);
  for (const actor of g.players) {
    for (const o of legalActions(g, actor.id)) {
      assert.ok(reduce(g, actor.id, o.action).ok, `${actor.id}: ${o.label}`);
    }
  }
  assert.equal(legalActions(g, 'p2').filter((o) => o.cost > 0).length, 0, 'off-turn players have no costed actions');
});

test('viewFor hides decks and the rng, and shows forecast cards only to the player resolving it', () => {
  const g = mk(['medic', 'scientist'], 6);
  const v = viewFor(g, 'p1') as unknown as Record<string, unknown>;
  assert.equal('playerDeck' in v, false);
  assert.equal('infectionDeck' in v, false);
  assert.equal('rng' in v, false);
  assert.equal(v.playerDeckCount, g.playerDeck.length);
  assert.equal(v.infectionDeckCount, 39);
  assert.deepEqual(viewFor(g, null).options, []);
  assert.ok(viewFor(g, 'p1').options.length > 0);
  g.pending = { t: 'forecast', player: 'p1', cards: ['paris', 'london'] };
  assert.deepEqual(viewFor(g, 'p1').forecastPeek, ['paris', 'london']);
  assert.equal(viewFor(g, 'p2').forecastPeek, null);
  assert.deepEqual((viewFor(g, 'p2').pending as { cards: string[] }).cards, []);
  assert.deepEqual(cur(g).id, 'p1');
});
