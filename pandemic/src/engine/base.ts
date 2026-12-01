// Base-game engine entry. Registers the base rules only, so a bundle that imports this file
// (the Cloudflare worker) never loads src/engine/legacy. `index.ts` adds the Legacy rules on top.
import './roles.ts';
import './events.ts';
import './pending.ts';
import { DISEASES } from '../data/map.ts';
import { CUBES_PER_DISEASE, epidemicCounts } from './board.ts';
import { applyAction, checkAction, legalActionList } from './dispatch.ts';
import { createGame, epidemicsFor } from './setup.ts';
import type { Action, Disease, GameState, GameView, PlayerId, ReduceResult } from './types.ts';

export { createGame, epidemicsFor };
export { BASE_EVENT_TAGS } from './eventTags.ts';
export type { BaseEventTag } from './eventTags.ts';

/** Pure. Never mutates `state`. Errors are values, not throws. */
export function reduce(state: GameState, actor: PlayerId, action: Action): ReduceResult {
  let error: string | null;
  try {
    error = checkAction(state, actor, action);
  } catch {
    error = 'malformed action';
  }
  if (error) return { ok: false, error };
  const g = structuredClone(state);
  const start = g.log.length;
  applyAction(g, actor, action);
  return { ok: true, state: g, events: g.log.slice(start) };
}

/** Every legal input for `actor` right now, including event cards they hold when it is not their turn. */
export function legalActions(state: GameState, actor: PlayerId) {
  return legalActionList(state, actor);
}

export function viewFor(state: GameState, viewer: PlayerId | null): GameView {
  const { playerDeck, infectionDeck, rng: _rng, ...rest } = structuredClone(state);
  const epidemics = epidemicCounts(state);
  const view: GameView = {
    ...rest,
    playerDeckCount: playerDeck.length,
    infectionDeckCount: infectionDeck.length,
    deck: {
      playerDeck: playerDeck.length,
      playerDiscard: rest.playerDiscard.length,
      infectionDeck: infectionDeck.length,
      infectionDiscard: rest.infectionDiscard.length,
      epidemicsTotal: epidemics.total,
      epidemicsLeft: epidemics.left,
    },
    supplyLimit: Object.fromEntries(DISEASES.map((d) => [d, CUBES_PER_DISEASE])) as Record<Disease, number>,
    forecastPeek: null,
    viewer,
    options: viewer ? legalActionList(state, viewer) : [],
  };
  if (view.pending?.t === 'forecast') {
    if (viewer === view.pending.player) view.forecastPeek = [...view.pending.cards];
    else view.pending = { ...view.pending, cards: [] };
  }
  return view;
}
