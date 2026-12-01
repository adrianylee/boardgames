// Routes one action through gating, consent, cost and effect. `checkAction` is read-only and is what
// both `reduce` and `legalActions` use, so the two cannot disagree.
import { cityName, discardFromHand, getPlayer, mustPlayer, say } from './board.ts';
import { ACTIONS } from './actions.ts';
import { advance, normalize, windowAdmits } from './flow.ts';
import { actionCost, eventDef, forbidden, legacyActionDef, legacyActionDefs, pendingDef, runHooks } from './extensions.ts';
import type { ActionDef, LegacyActionDef, Of } from './extensions.ts';
import type { Action, ActionOption, GameState, PlayerId } from './types.ts';

function turnDef(g: GameState, action: Action): ActionDef | undefined {
  if (action.t === 'legacy') return legacyActionDef(g, action.id) as unknown as ActionDef | undefined;
  return (ACTIONS as Record<string, ActionDef | undefined>)[action.t];
}

const costOf = (g: GameState, actor: PlayerId, action: Action, def: ActionDef): number => actionCost(g, actor, action, def.cost(g, actor, action));

const isAnyTime = (g: GameState, actor: PlayerId, action: Action, def: ActionDef): boolean =>
  action.t === 'legacy' && !!(def as unknown as LegacyActionDef).anyTime?.(g, actor, action);

export function checkTurnAction(g: GameState, actor: PlayerId, action: Action): string | null {
  const def = turnDef(g, action);
  if (!def) return 'that action is not available';
  if (!isAnyTime(g, actor, action, def)) {
    if (g.turn.phase !== 'actions') return 'actions can only be taken in the actions phase';
    if (g.turn.player !== actor) return 'it is not your turn';
    if (g.turn.actionsLeft < costOf(g, actor, action, def)) return 'not enough actions left';
  }
  return def.check(g, actor, action) ?? forbidden(g, actor, action);
}

export function checkEvent(g: GameState, actor: PlayerId, action: Of<'playEvent'>): string | null {
  if (action.owner !== actor) return 'you can only play your own event cards';
  const def = eventDef(action.event);
  if (!def) return `${action.event} is not an event in this game`;
  const p = mustPlayer(g, actor);
  const held = p.hand.some((c) => c.kind === 'event' && c.event === action.event) || (p.stored?.kind === 'event' && p.stored.event === action.event);
  return held ? (def.check(g, actor, action.args ?? {}) ?? forbidden(g, actor, action)) : 'you do not hold that event';
}

export function checkAction(g: GameState, actor: PlayerId, action: Action): string | null {
  if (g.status !== 'playing') return 'the game is over';
  const me = getPlayer(g, actor);
  if (!me || me.lost) return 'you are not an active player in this game';
  if (g.pending) {
    const pd = pendingDef(g.pending.t);
    if (!pd) return `no rule resolves the pending ${g.pending.t} decision`;
    if (action.t === 'playEvent') {
      if (!pd.allowEvents) return 'event cards cannot be played during this decision';
      if (!windowAdmits(g, action.event)) return 'only Resilient Population may be played between an epidemic Infect and Intensify step';
      return checkEvent(g, actor, action);
    }
    return pd.check(g, actor, action, g.pending);
  }
  return action.t === 'playEvent' ? checkEvent(g, actor, action) : checkTurnAction(g, actor, action);
}

/** Runs a checked turn action, pausing for consent first when the action needs another player's yes. */
export function performTurn(g: GameState, actor: PlayerId, action: Action, consented: boolean): void {
  const def = turnDef(g, action)!;
  const who = consented ? null : def.consent?.(g, actor, action);
  if (who) {
    g.pending = { t: 'consent', requester: actor, responder: who, action, prompt: `${mustPlayer(g, actor).name} asks: ${def.label(g, action)}` };
    return;
  }
  const cost = isAnyTime(g, actor, action, def) ? 0 : costOf(g, actor, action, def);
  def.apply(g, actor, action);
  g.turn.actionsLeft -= cost;
}

export function performEvent(g: GameState, actor: PlayerId, action: Of<'playEvent'>, consented: boolean): void {
  const def = eventDef(action.event)!;
  const args = action.args ?? {};
  const who = consented ? null : def.consent?.(g, actor, args);
  const p = mustPlayer(g, actor);
  if (who) {
    g.pending = { t: 'consent', requester: actor, responder: who, action, prompt: `${p.name} asks to play ${def.label}` };
    return;
  }
  if (!discardFromHand(g, p, { kind: 'event', event: action.event }) && p.stored) {
    g.removedFromGame.push(p.stored);
    p.stored = null;
  }
  say(g, `${p.name} plays ${def.label}.`, 'event', { event: action.event, player: actor });
  def.apply(g, actor, args);
}

/** Applies an action already accepted by `checkAction` to a private draft. */
export function applyAction(g: GameState, actor: PlayerId, action: Action): void {
  const wasPlaying = g.status === 'playing';
  const pend = g.pending;
  g.pending = null;
  if (action.t === 'playEvent') performEvent(g, actor, action, false);
  else if (pend) pendingDef(pend.t)!.apply(g, actor, action, pend);
  else performTurn(g, actor, action, false);
  normalize(g);
  runHooks('afterAction', g, actor, action);
  advance(g);
  if (wasPlaying && g.status !== 'playing') runHooks('onGameEnd', g);
}

// ---------- enumeration ----------

function describe(g: GameState, a: Action): string {
  const def = a.t === 'playEvent' ? undefined : turnDef(g, a);
  if (def) return def.label(g, a);
  switch (a.t) {
    case 'playEvent': return `Play ${eventDef(a.event)?.label ?? a.event}${a.args?.city ? ` (${cityName(a.args.city)})` : ''}${a.args?.to ? ` to ${cityName(a.args.to)}` : ''}`;
    case 'discard': return `Discard ${a.card.kind === 'city' ? cityName(a.card.city) : a.card.kind === 'event' ? a.card.event : a.card.kind}`;
    case 'respond': return a.accept ? 'Agree' : 'Decline';
    case 'forecastOrder': return `Order: ${a.order.map(cityName).join(', ')}`;
    case 'proceed': return 'Continue';
    case 'tableRuleDone': return 'The table has resolved the rule';
    default: return a.t;
  }
}

function eventOptions(g: GameState, actor: PlayerId): Action[] {
  const p = mustPlayer(g, actor);
  const held = new Set<string>();
  for (const c of [...p.hand, ...(p.stored ? [p.stored] : [])]) if (c.kind === 'event') held.add(c.event);
  return [...held].flatMap((event) => {
    const def = eventDef(event as never);
    return def ? def.enumerate(g, actor).map((args): Action => ({ t: 'playEvent', event: def.id, owner: actor, args })) : [];
  });
}

export function legalActionList(g: GameState, actor: PlayerId): ActionOption[] {
  const me = getPlayer(g, actor);
  if (g.status !== 'playing' || !me || me.lost) return [];
  let candidates: Action[];
  if (g.pending) {
    const pd = pendingDef(g.pending.t);
    if (!pd) return [];
    candidates = [...pd.enumerate(g, actor, g.pending), ...(pd.allowEvents ? eventOptions(g, actor) : [])];
  } else {
    candidates = eventOptions(g, actor);
    const myTurn = g.turn.player === actor && g.turn.phase === 'actions';
    const defs = myTurn ? [...Object.values(ACTIONS), ...legacyActionDefs(g)] : legacyActionDefs(g).filter((d) => d.anyTime);
    for (const def of defs as ActionDef[]) candidates.push(...def.enumerate(g, actor));
  }
  const out: ActionOption[] = [];
  for (const action of candidates) {
    if (checkAction(g, actor, action) !== null) continue;
    const def = action.t === 'playEvent' || g.pending ? undefined : turnDef(g, action);
    out.push({ action, label: describe(g, action), cost: def && !isAnyTime(g, actor, action, def) ? costOf(g, actor, action, def) : 0 });
  }
  return out;
}
