// Core pending decisions. Each kind says which responses are legal and what they do.
import { cityName, discardFromHand, mustPlayer, sameCard, say } from './board.ts';
import { checkEvent, checkTurnAction, performEvent, performTurn } from './dispatch.ts';
import { registerPending } from './extensions.ts';
import { runWindowStep } from './flow.ts';
import type { Action } from './types.ts';

const isAction = <T extends Action['t']>(a: Action, t: T): a is Extract<Action, { t: T }> => a.t === t;

registerPending('discardForLimit', {
  allowEvents: true,
  enumerate: (g, actor, p) => (actor === p.player ? mustPlayer(g, actor).hand.map((card): Action => ({ t: 'discard', card })) : []),
  check: (g, actor, a, p) => {
    if (!isAction(a, 'discard')) return 'discard a card, or play an event';
    if (actor !== p.player) return 'another player must discard';
    return mustPlayer(g, actor).hand.some((c) => sameCard(c, a.card)) ? null : 'you do not hold that card';
  },
  apply: (g, actor, a) => {
    if (!isAction(a, 'discard')) return;
    discardFromHand(g, mustPlayer(g, actor), a.card);
    say(g, `${mustPlayer(g, actor).name} discards down to the hand limit.`, 'discard', { player: actor, card: a.card });
  },
});

registerPending('consent', {
  allowEvents: false,
  enumerate: (_g, actor, p) => (actor === p.responder ? [{ t: 'respond', accept: true }, { t: 'respond', accept: false }] : []),
  check: (g, actor, a, p) => {
    if (!isAction(a, 'respond')) return 'answer the request';
    if (actor !== p.responder) return `${mustPlayer(g, p.responder).name} must answer`;
    if (!a.accept) return null;
    return p.action.t === 'playEvent' ? checkEvent(g, p.requester, p.action) : checkTurnAction(g, p.requester, p.action);
  },
  apply: (g, _actor, a, p) => {
    if (!isAction(a, 'respond')) return;
    if (!a.accept) {
      say(g, `${mustPlayer(g, p.responder).name} declined.`, 'consent', { player: p.responder, accept: false });
      return;
    }
    say(g, `${mustPlayer(g, p.responder).name} agreed.`, 'consent', { player: p.responder, accept: true });
    if (p.action.t === 'playEvent') performEvent(g, p.requester, p.action, true);
    else performTurn(g, p.requester, p.action, true);
  },
});

registerPending('forecast', {
  allowEvents: false,
  enumerate: (_g, actor, p) => (actor === p.player ? [{ t: 'forecastOrder', order: [...p.cards] }, { t: 'forecastOrder', order: [...p.cards].reverse() }] : []),
  check: (_g, actor, a, p) => {
    if (!isAction(a, 'forecastOrder')) return 'order the infection cards';
    if (actor !== p.player) return 'only the player who played Forecast orders the cards';
    const want = [...p.cards].sort();
    const got = [...a.order].sort();
    return want.length === got.length && want.every((c, i) => c === got[i]) ? null : `the order must use exactly: ${p.cards.map(cityName).join(', ')}`;
  },
  apply: (g, _actor, a, p) => {
    if (!isAction(a, 'forecastOrder')) return;
    g.infectionDeck.splice(0, p.cards.length, ...a.order);
    say(g, 'The top of the infection deck was rearranged.', 'forecastOrdered', { player: p.player });
  },
});

registerPending('eventWindow', {
  allowEvents: true,
  enumerate: () => [{ t: 'proceed' }],
  check: (_g, _actor, a) => (isAction(a, 'proceed') ? null : 'play an event or continue'),
  apply: (g, _actor, _a, p) => runWindowStep(g, p),
});

registerPending('tableRule', {
  allowEvents: false,
  enumerate: () => [{ t: 'tableRuleDone' }],
  check: (_g, _actor, a) => (isAction(a, 'tableRuleDone') ? null : 'confirm once the table has resolved the rule'),
  apply: (g, _actor, _a, p) => say(g, `Table rule resolved: ${p.ruleId}.`, 'tableRule'),
});
