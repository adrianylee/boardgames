// The extension seam. Core rules never branch on a role, upgrade, scar or rule id: they ask the
// modifier queries below, which fold the active rows. Legacy rules (phase 2) plug in by calling
// the register* functions from src/engine/legacy/*. See docs/engine-extension-points.md.
import type { CityId, Disease } from '../data/map.ts';
import type { EventId, RuleId } from '../legacy/ids.ts';
import type { Action, ActionOption, Card, EventArgs, GameState, LegacyOverlay, Pending, PlayerId, PlayerState } from './types.ts';
import { getPlayer } from './board.ts';

export type ActionTag = Action['t'];
export type Of<T extends ActionTag> = Extract<Action, { t: T }>;
export type Dispose = () => void;

// ---------- rows: role abilities, upgrades, scars, relationships, rule ids ----------

export interface RowCtx {
  readonly g: GameState;
  readonly p: PlayerState;
}

/**
 * One table row. Its id is a RoleId, UpgradeId, ScarId, RuleId, or `relationship:<kind>`.
 * A row contributes to a player when the player has that id, or, for a RuleId, when the game has it.
 * Fold queries receive the running value and return the new one.
 */
export interface Row {
  readonly id: string;
  /** Ability actions this row unlocks (opsMove, dispatcherMove, contingencyTake). */
  readonly abilities?: readonly ActionTag[];
  handLimit?(v: number, c: RowCtx): number;
  actionsPerTurn?(v: number, c: RowCtx): number;
  cardsToCure?(v: number, c: RowCtx & { disease: Disease }): number;
  /** Cubes removed by one Treat. Infinity removes all. */
  treatCount?(v: number, c: RowCtx & { disease: Disease; city: CityId }): number;
  buildNeedsCard?(v: boolean, c: RowCtx): boolean;
  /** Share Knowledge: may give a card that does not match the city. */
  giveAnyCard?(v: boolean, c: RowCtx): boolean;
  /** True when this holder prevents `disease` cubes (and so outbreaks) at `city`. Any holder blocking is enough. */
  blocksCubes?(c: RowCtx & { city: CityId; disease: Disease }): boolean;
  /** True when this holder removes cubes of `disease` from their own city for free. */
  autoTreat?(c: RowCtx & { disease: Disease }): boolean;
  /** Drive/Ferry between the two cities is forbidden. */
  edgeBlocked?(v: boolean, c: { g: GameState; from: CityId; to: CityId }): boolean;
  /** Actions this holder spends on `action` (Intimidated, COdA-403a, Terrified, Feeble). Folded over the action's own cost. */
  actionCost?(v: number, c: RowCtx & { action: Action }): number;
  /** Why this holder may not take `action` (turn action or event), or null. Checked after the action's own check. */
  forbid?(c: RowCtx & { action: Action }): string | null;
}

const rows = new Map<string, Row>();
/** Row id active for every player of a legacy game. */
export const LEGACY_ROW = 'legacy';

function swap<K, V>(map: Map<K, V>, key: K, value: V): Dispose {
  const prev = map.get(key);
  map.set(key, value);
  return () => {
    if (prev === undefined) map.delete(key);
    else map.set(key, prev);
  };
}

export const registerRow = (row: Row): Dispose => swap(rows, row.id, row);

export function activeRows(g: GameState, p: PlayerState): Row[] {
  const ids = ['core', ...(g.mode === 'legacy' ? [LEGACY_ROW] : []), p.role, ...p.upgrades, ...p.scars, ...p.relationships.map((r) => `relationship:${r.kind}`), ...g.rules];
  const out: Row[] = [];
  for (const id of ids) {
    const row = rows.get(id);
    if (row) out.push(row);
  }
  return out;
}

function fold<V>(g: GameState, pid: PlayerId, base: V, pick: (row: Row) => ((v: V, c: RowCtx) => V) | undefined): V {
  const p = getPlayer(g, pid);
  if (!p) return base;
  let v = base;
  for (const row of activeRows(g, p)) {
    const f = pick(row);
    if (f) v = f.call(row, v, { g, p });
  }
  return v;
}

export const handLimit = (g: GameState, pid: PlayerId): number => fold(g, pid, 7, (r) => r.handLimit);
export const actionsPerTurn = (g: GameState, pid: PlayerId): number => fold(g, pid, 4, (r) => r.actionsPerTurn);
export const buildNeedsCard = (g: GameState, pid: PlayerId): boolean => fold(g, pid, true, (r) => r.buildNeedsCard);
export const canGiveAnyCard = (g: GameState, pid: PlayerId): boolean => fold(g, pid, false, (r) => r.giveAnyCard);

export function cardsToCure(g: GameState, pid: PlayerId, disease: Disease): number {
  return fold(g, pid, 5, (r) => r.cardsToCure && ((v, c) => r.cardsToCure!(v, { ...c, disease })));
}

export function treatCount(g: GameState, pid: PlayerId, city: CityId, disease: Disease): number {
  return fold(g, pid, 1, (r) => r.treatCount && ((v, c) => r.treatCount!(v, { ...c, disease, city })));
}

export function edgeBlocked(g: GameState, pid: PlayerId, from: CityId, to: CityId): boolean {
  return fold(g, pid, false, (r) => r.edgeBlocked && ((v) => r.edgeBlocked!(v, { g, from, to })));
}

export function actionCost(g: GameState, pid: PlayerId, action: Action, base: number): number {
  return fold(g, pid, base, (r) => r.actionCost && ((v, c) => r.actionCost!(v, { ...c, action })));
}

export function forbidden(g: GameState, pid: PlayerId, action: Action): string | null {
  const p = getPlayer(g, pid);
  if (!p) return null;
  for (const row of activeRows(g, p)) {
    const why = row.forbid?.({ g, p, action });
    if (why) return why;
  }
  return null;
}

export function hasAbility(g: GameState, pid: PlayerId, tag: ActionTag): boolean {
  const p = getPlayer(g, pid);
  return !!p && activeRows(g, p).some((r) => r.abilities?.includes(tag));
}

export function cubesBlocked(g: GameState, city: CityId, disease: Disease): boolean {
  for (const p of g.players) {
    if (p.lost) continue;
    for (const row of activeRows(g, p)) if (row.blocksCubes?.({ g, p, city, disease })) return true;
  }
  return false;
}

export function autoTreats(g: GameState, pid: PlayerId, disease: Disease): boolean {
  const p = getPlayer(g, pid);
  return !!p && !p.lost && activeRows(g, p).some((r) => r.autoTreat?.({ g, p, disease }));
}

// ---------- actions ----------

/** `check` is read-only. `apply` runs on a private draft after `check` passed and may mutate it freely. */
export interface ActionDef<A extends Action = Action> {
  cost(g: GameState, actor: PlayerId, a: A): number;
  check(g: GameState, actor: PlayerId, a: A): string | null;
  apply(g: GameState, actor: PlayerId, a: A): void;
  /** Another player who must agree before this takes effect. */
  consent?(g: GameState, actor: PlayerId, a: A): PlayerId | null;
  /** Candidate actions. Each is filtered through `check`, so over-generating is fine. */
  enumerate(g: GameState, actor: PlayerId): A[];
  label(g: GameState, a: A): string;
}

export type LegacyActionDef = ActionDef<Of<'legacy'>> & {
  readonly id: string;
  /** True when this action may be taken off-turn or outside the actions phase (no action cost). Never while a decision is pending. */
  anyTime?(g: GameState, actor: PlayerId, a: Of<'legacy'>): boolean;
};

/** A gate is a RuleId, or `legacy` for actions every legacy game has (upgrade, mutation and relationship actions). */
export type ActionGate = RuleId | typeof LEGACY_ROW;
const legacyActions = new Map<ActionGate, Map<string, LegacyActionDef>>();

/** A gate unlocks the action `def.id`: `{t:'legacy', id}` is legal only when the game's rules include `rule` (or the game is legacy, for `legacy`). */
export function registerLegacyAction(rule: ActionGate, def: LegacyActionDef): Dispose {
  let byId = legacyActions.get(rule);
  if (!byId) legacyActions.set(rule, (byId = new Map()));
  return swap(byId, def.id, def);
}

const gates = (g: GameState): ActionGate[] => (g.mode === 'legacy' ? [...g.rules, LEGACY_ROW] : g.rules);

export function legacyActionDef(g: GameState, id: string): LegacyActionDef | undefined {
  for (const rule of gates(g)) {
    const def = legacyActions.get(rule)?.get(id);
    if (def) return def;
  }
  return undefined;
}

export function legacyActionDefs(g: GameState): LegacyActionDef[] {
  return gates(g).flatMap((rule) => [...(legacyActions.get(rule)?.values() ?? [])]);
}

// ---------- event cards ----------

export interface EventDef {
  readonly id: EventId;
  readonly label: string;
  /** Whether holding it is worth opening an event window for. */
  playable(g: GameState): boolean;
  check(g: GameState, actor: PlayerId, args: EventArgs): string | null;
  /** The card has already left the hand. May set `g.pending` (Forecast). */
  apply(g: GameState, actor: PlayerId, args: EventArgs): void;
  consent?(g: GameState, actor: PlayerId, args: EventArgs): PlayerId | null;
  enumerate(g: GameState, actor: PlayerId): EventArgs[];
  /** Cards that leave the game on play instead of going to the discard. */
  removesFromGame?: boolean;
}

const events = new Map<EventId, EventDef>();
export const registerEvent = (def: EventDef): Dispose => swap(events, def.id, def);
export const eventDef = (id: EventId): EventDef | undefined => events.get(id);

// ---------- pending decisions ----------

export interface PendingDef<T extends Pending = Pending> {
  /** Whether playEvent is legal while this decision is open. */
  readonly allowEvents: boolean;
  enumerate(g: GameState, actor: PlayerId, p: T): Action[];
  check(g: GameState, actor: PlayerId, a: Action, p: T): string | null;
  /** `g.pending` is already cleared. May set a new one. The engine re-derives the next step afterwards. */
  apply(g: GameState, actor: PlayerId, a: Action, p: T): void;
}

const pendings = new Map<Pending['t'], PendingDef>();
export function registerPending<K extends Pending['t']>(t: K, def: PendingDef<Extract<Pending, { t: K }>>): Dispose {
  return swap(pendings, t, def as unknown as PendingDef);
}
export const pendingDef = (t: Pending['t']): PendingDef | undefined => pendings.get(t);

// ---------- lifecycle hooks ----------

export interface Hooks {
  /** After the outbreak counter rose and before cubes spread. */
  onOutbreak?(g: GameState, city: CityId, disease: Disease): void;
  /** After every accepted action or response, once state is normalised and before the engine advances. */
  afterAction?(g: GameState, actor: PlayerId, a: Action): void;
  /** When status first leaves 'playing'. */
  onGameEnd?(g: GameState): void;
  /** End of createGame, before the first player's action count is set. `overlay` is the legacy overlay, if any. */
  onSetup?(g: GameState, overlay: LegacyOverlay | undefined): void;
  /** Before the next queued outbreak resolves (and before its event window). Setting `g.pending` pauses it. */
  beforeOutbreak?(g: GameState): void;
  /** A turn just began (`turn` already set) or just ended (before the next player is chosen). */
  onTurnStart?(g: GameState, player: PlayerId): void;
  onTurnEnd?(g: GameState, player: PlayerId): void;
  /** An epidemic's Increase step just ran. */
  onEpidemic?(g: GameState): void;
  /** A player card was drawn in the draw step (epidemics included). */
  onDraw?(g: GameState, player: PlayerId, card: Card): void;
}

const hookSets = new Set<Hooks>();
export function registerHooks(h: Hooks): Dispose {
  hookSets.add(h);
  return () => void hookSets.delete(h);
}
export function runHooks<K extends keyof Hooks>(name: K, ...args: Parameters<NonNullable<Hooks[K]>>): void {
  for (const h of hookSets) (h[name] as ((...a: unknown[]) => void) | undefined)?.(...args);
}

// ---------- cube placement ----------

/** Returns true when it handled one cube of `disease` at `city` itself (COdA faded figures), so no cube is placed. */
export type CubePlacer = (g: GameState, city: CityId, disease: Disease) => boolean;
const cubePlacers = new Set<CubePlacer>();
export function registerCubePlacer(f: CubePlacer): Dispose {
  cubePlacers.add(f);
  return () => void cubePlacers.delete(f);
}
export function placedInstead(g: GameState, city: CityId, disease: Disease): boolean {
  for (const f of cubePlacers) if (f(g, city, disease)) return true;
  return false;
}

export type { ActionOption };
