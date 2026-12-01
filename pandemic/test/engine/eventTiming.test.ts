import test from 'node:test';
import assert from 'node:assert/strict';
import { legalActions, reduce } from '../../src/engine/api.ts';
import type { EventId } from '../../src/legacy/ids.ts';
import type { Action, EventArgs, GameState, PlayerId, RoleId } from '../../src/engine/types.ts';
import { act, calm, city, endTurnWith, ev, who } from './helpers.ts';

const EVENTS = ['airlift', 'forecast', 'governmentGrant', 'oneQuietNight', 'resilientPopulation'] as const satisfies readonly EventId[];
type Hold = 'hand' | 'stored';

/** Gives `holder` the event, in hand or on the Contingency Planner's card. */
function give(g: GameState, holder: PlayerId, e: EventId, how: Hold): void {
  if (how === 'hand') who(g, holder).hand.push(ev(e));
  else who(g, holder).stored = ev(e);
}

const SEVEN = ['london', 'paris', 'madrid', 'essen', 'milan', 'tokyo', 'osaka'] as const;

/**
 * Every moment the rulebook lets an event be played, built with p2 (never the turn player here) already holding it.
 * p1 is the turn player throughout.
 */
const MOMENTS: Record<string, (roles: RoleId[], hold: (g: GameState) => void) => GameState> = {
  'off turn, before any action': (roles, hold) => {
    const g = calm(roles);
    hold(g);
    return g;
  },
  'mid-actions, after the turn player acted': (roles, hold) => {
    const g = calm(roles);
    hold(g);
    return act(g, 'p1', { t: 'drive', to: 'chicago' });
  },
  'while the turn player discards to the hand limit': (roles, hold) => {
    const g = calm(roles);
    who(g, 'p1').hand = SEVEN.map((c) => city(c));
    hold(g);
    const s = endTurnWith(g, ['lima', 'bogota']);
    assert.equal(s.pending?.t, 'discardForLimit');
    return s;
  },
  'in the infection window before the first infection card': (roles, hold) => {
    const g = calm(roles);
    hold(g);
    const s = endTurnWith(g, ['lima', 'bogota']);
    assert.deepEqual(s.pending, { t: 'eventWindow', reason: 'infectCard' });
    assert.equal(s.cities.lima.cubes.yellow, 0, 'before the first flip');
    return s;
  },
  'in the infection window between two infection cards': (roles, hold) => {
    const g = calm(roles);
    hold(g);
    const s = act(endTurnWith(g, ['lima', 'bogota']), 'p1', { t: 'proceed' });
    assert.deepEqual(s.pending, { t: 'eventWindow', reason: 'infectCard' });
    assert.equal(s.cities.lima.cubes.yellow, 1, 'after the first flip');
    return s;
  },
  'between two epidemics drawn together': (roles, hold) => {
    const g = calm(roles);
    hold(g);
    let s = endTurnWith(g, ['lima', 'bogota'], [{ kind: 'epidemic', n: 8 }, { kind: 'epidemic', n: 9 }]);
    while (s.pending?.t === 'eventWindow' && s.turn.used.includes('ep:intensify')) s = act(s, 'p1', { t: 'proceed' });
    assert.deepEqual(s.pending, { t: 'eventWindow', reason: 'epidemicInfect' });
    assert.equal(s.turn.epidemicsQueued, 1, 'the first epidemic is resolved, the second not started');
    return s;
  },
};

/** A legal set of arguments for each event in `g`, and what must be true after it resolves. */
function argsFor(e: EventId, g: GameState, holder: PlayerId): { args: EventArgs; check: (after: GameState) => void } {
  switch (e) {
    case 'airlift': return { args: { pawn: holder, to: 'sydney' }, check: (s) => assert.equal(who(s, holder).city, 'sydney') };
    case 'forecast': return { args: {}, check: (s) => assert.equal(s.pending?.t, 'forecast') };
    case 'governmentGrant': return { args: { city: 'sydney' }, check: (s) => assert.equal(s.cities.sydney.structures.researchStation.present, true) };
    case 'oneQuietNight': return { args: {}, check: (s) => assert.ok(s.oneQuietNight || s.log.slice(g.log.length).some((e) => e.tag === 'infectSkipped'), 'armed, or already skipped this turn of infections') };
    case 'resilientPopulation': {
      const target = g.infectionDiscard[0]!;
      return { args: { city: target }, check: (s) => assert.ok(s.removedFromGame.some((c) => c.kind === 'city' && c.city === target)) };
    }
    default: throw new Error(e);
  }
}

function playableFor(g: GameState, actor: PlayerId, e: EventId): boolean {
  return legalActions(g, actor).some((o) => o.action.t === 'playEvent' && o.action.event === e && o.cost === 0);
}

for (const [moment, build] of Object.entries(MOMENTS)) {
  for (const hold of ['hand', 'stored'] as const) {
    test(`every event is offered to and accepted from a non-turn player (${hold}): ${moment}`, () => {
      for (const e of EVENTS) {
        // Intensify just emptied the infection discard, so Resilient Population has no card to remove there.
        if (moment === 'between two epidemics drawn together' && e === 'resilientPopulation') continue;
        const roles: RoleId[] = ['medic', hold === 'stored' ? 'contingencyPlanner' : 'scientist'];
        const g = build(roles, (s) => give(s, 'p2', e, hold));
        assert.equal(playableFor(g, 'p2', e), true, `${e} is listed for p2`);
        assert.equal(playableFor(g, 'p1', e), false, `${e} is not listed for p1, who does not hold it`);
        const { args, check } = argsFor(e, g, 'p2');
        const res = reduce(g, 'p2', { t: 'playEvent', event: e, owner: 'p2', args });
        assert.ok(res.ok, `${e}: ${res.ok ? '' : res.error}`);
        check(res.state);
        if (g.turn.phase === 'actions') {
          assert.equal(res.state.turn.player, 'p1', `${e} does not change whose turn it is`);
          assert.equal(res.state.turn.actionsLeft, g.turn.actionsLeft, `${e} costs no action`);
        }
        const p2 = who(res.state, 'p2');
        assert.ok(!p2.hand.some((c) => c.kind === 'event') && p2.stored === null, `${e} left p2`);
        const pile = hold === 'stored' ? res.state.removedFromGame : res.state.playerDiscard;
        assert.ok(pile.some((c) => c.kind === 'event' && c.event === e), `${e} went to ${hold === 'stored' ? 'the removed pile' : 'the discard'}`);
      }
    });
  }
}

test('the turn player may also play their own events mid-actions and while discarding to the hand limit', () => {
  const g = calm(['scientist', 'medic']);
  who(g, 'p1').hand = [...SEVEN.slice(0, 6).map((c) => city(c)), ev('governmentGrant')];
  const mid = act(g, 'p1', { t: 'drive', to: 'chicago' });
  assert.equal(playableFor(mid, 'p1', 'governmentGrant'), true);
  const over = endTurnWith(mid, ['lima', 'bogota']);
  assert.deepEqual(over.pending, { t: 'discardForLimit', player: 'p1' });
  const after = act(over, 'p1', { t: 'playEvent', event: 'governmentGrant', owner: 'p1', args: { city: 'lima' } });
  assert.equal(who(after, 'p1').hand.length, 8);
  assert.deepEqual(after.pending, { t: 'discardForLimit', player: 'p1' }, 'still one over the limit');
});

test('between an epidemic\'s Infect and Intensify steps only Resilient Population is offered, and it keeps the card out of the reshuffle', () => {
  const g = calm(['scientist', 'medic']);
  who(g, 'p2').hand = [ev('resilientPopulation'), ev('oneQuietNight'), ev('airlift')];
  g.infectionDeck = [...g.infectionDeck.filter((c) => c !== 'lima'), 'lima'];
  const s = endTurnWith(g, ['bogota', 'santiago'], [{ kind: 'epidemic', n: 8 }, city('moscow')]);
  assert.deepEqual(s.pending, { t: 'eventWindow', reason: 'epidemicInfect' });
  assert.equal(s.cities.lima.cubes.yellow, 3, 'Infect has run');
  assert.ok(s.turn.used.includes('ep:intensify'), 'Intensify has not');
  const events = legalActions(s, 'p2').filter((o) => o.action.t === 'playEvent').map((o) => (o.action as Extract<Action, { t: 'playEvent' }>).event);
  assert.deepEqual([...new Set(events)], ['resilientPopulation']);
  assert.match((reduce(s, 'p2', { t: 'playEvent', event: 'oneQuietNight', owner: 'p2' }) as { error: string }).error, /only Resilient Population/);
  const after = act(s, 'p2', { t: 'playEvent', event: 'resilientPopulation', owner: 'p2', args: { city: 'lima' } });
  assert.ok(after.removedFromGame.some((c) => c.kind === 'city' && c.city === 'lima'));
  assert.equal(after.infectionDeck.includes('lima') || after.infectionDiscard.includes('lima'), false, 'lima never returns to the infection deck');
});

test('no event can be played between drawing an epidemic and resolving it: Increase and Infect run in the same step', () => {
  const g = calm(['scientist', 'medic']);
  who(g, 'p2').hand = [ev('airlift'), ev('oneQuietNight')];
  const res = reduce(endTurnPrep(g), 'p1', { t: 'endActions' });
  assert.ok(res.ok);
  const steps = res.events.filter((e) => e.tag === 'epidemic').map((e) => e.data!.step);
  assert.deepEqual(steps, ['increase', 'infect', 'intensify'], 'the whole epidemic resolved before any pause');
  assert.deepEqual(res.state.pending, { t: 'eventWindow', reason: 'infectCard' }, 'the first pause is the infection window');
});

function endTurnPrep(g: GameState): GameState {
  const s = structuredClone(g);
  s.playerDeck = [{ kind: 'epidemic', n: 8 }, city('moscow'), ...s.playerDeck];
  return s;
}

test('no event can be played while a Forecast is being ordered, even by other players', () => {
  const g = calm(['scientist', 'medic']);
  who(g, 'p1').hand = [ev('forecast')];
  who(g, 'p2').hand = [ev('oneQuietNight')];
  const s = act(g, 'p1', { t: 'playEvent', event: 'forecast', owner: 'p1' });
  assert.equal(s.pending?.t, 'forecast');
  assert.equal(playableFor(s, 'p2', 'oneQuietNight'), false);
  assert.match((reduce(s, 'p2', { t: 'playEvent', event: 'oneQuietNight', owner: 'p2' }) as { error: string }).error, /cannot be played/);
});

test('Airlift of another player\'s pawn from inside an infection window waits for consent, then the infections continue', () => {
  const g = calm(['scientist', 'medic']);
  who(g, 'p2').hand = [ev('airlift')];
  const w = endTurnWith(g, ['lima', 'bogota']);
  assert.equal(w.pending?.t, 'eventWindow');
  const ask = act(w, 'p2', { t: 'playEvent', event: 'airlift', owner: 'p2', args: { pawn: 'p1', to: 'lima' } });
  assert.deepEqual([ask.pending?.t, ask.pending?.t === 'consent' && ask.pending.responder], ['consent', 'p1']);
  assert.equal(ask.cities.lima.cubes.yellow, 0, 'nothing flips while consent is open');
  const done = act(ask, 'p1', { t: 'respond', accept: true });
  assert.equal(who(done, 'p1').city, 'lima');
  assert.equal(done.cities.lima.cubes.yellow, 1, 'the infections resumed');
  assert.equal(done.turn.player, 'p2', 'and the turn passed');
});

test('the Contingency Planner plays a stored event off turn, and it leaves the game', () => {
  const g = calm(['scientist', 'contingencyPlanner']);
  who(g, 'p2').stored = ev('governmentGrant');
  const s = act(g, 'p2', { t: 'playEvent', event: 'governmentGrant', owner: 'p2', args: { city: 'cairo' } });
  assert.equal(s.cities.cairo.structures.researchStation.present, true);
  assert.equal(who(s, 'p2').stored, null);
  assert.deepEqual(s.removedFromGame, [ev('governmentGrant')]);
  assert.equal(s.playerDiscard.length, 0);
});

test('Government Grant with all six stations built moves one, chosen by the player', () => {
  const g = calm(['scientist', 'medic']);
  for (const c of ['chicago', 'london', 'tokyo', 'cairo', 'lima'] as const) g.cities[c].structures.researchStation.present = true;
  g.stationsInSupply = 0;
  who(g, 'p2').hand = [ev('governmentGrant')];
  const options = legalActions(g, 'p2').filter((o) => o.action.t === 'playEvent' && o.action.args?.city === 'sydney');
  assert.deepEqual(options.map((o) => (o.action as Extract<Action, { t: 'playEvent' }>).args!.remove).sort(), ['atlanta', 'cairo', 'chicago', 'lima', 'london', 'tokyo']);
  const s = act(g, 'p2', { t: 'playEvent', event: 'governmentGrant', owner: 'p2', args: { city: 'sydney', remove: 'tokyo' } });
  assert.equal(s.cities.tokyo.structures.researchStation.present, false);
  assert.equal(s.cities.sydney.structures.researchStation.present, true);
  assert.equal(s.stationsInSupply, 0);
});

test('One Quiet Night played off turn skips the current player\'s coming Infect Cities step', () => {
  const g = calm(['scientist', 'medic']);
  who(g, 'p2').hand = [ev('oneQuietNight')];
  const s = act(g, 'p2', { t: 'playEvent', event: 'oneQuietNight', owner: 'p2' });
  const after = endTurnWith(s, ['lima', 'bogota']);
  assert.equal(after.cities.lima.cubes.yellow, 0);
  assert.equal(after.turn.player, 'p2');
  assert.ok(after.log.some((e) => e.tag === 'infectSkipped' && e.data!.player === 'p1'));
});
