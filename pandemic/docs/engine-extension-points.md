# Engine extension points

Phase 2 adds the Pandemic Legacy rules as `src/engine/legacy/*` by registering rows, actions, events, pending handlers and hooks. It does not edit the core. This file is the contract for that.

All registration functions live in `src/engine/extensions.ts` and return a disposer (tests use it to restore the registry). Register at import time, and import the legacy module from `src/engine/index.ts` only when phase 2 lands.

## Module map

| File | Role |
|---|---|
| `extensions.ts` | Registries and the modifier queries. The only seam. |
| `flow.ts` | Turn state machine, outbreaks, epidemics. Calls queries and hooks, never ids. |
| `dispatch.ts` | One `checkAction` (read-only, shared by `reduce` and `legalActions`) and `applyAction`. |
| `actions.ts` | Base turn actions as a table keyed by action tag. |
| `events.ts` | The five base events as `EventDef` rows. |
| `roles.ts` | The seven base roles as `Row`s. |
| `pending.ts` | The base pending decisions as `PendingDef`s. |
| `setup.ts` | `createGame`. |

## 1. Rows and modifier queries

A `Row` is keyed by an id and contributes to a player when that player has the id. The ids a player activates are, in fold order:

1. `core` (always)
2. `player.role`
3. each of `player.upgrades`
4. each of `player.scars`
5. `relationship:<kind>` for each of `player.relationships`
6. each of `game.rules` (a RuleId row applies to every player)

Unknown ids are skipped. Phase 2 therefore only calls `registerRow({ id: 'grizzled', ... })`.

Fold queries (each row gets the running value and returns the next):

| Query | Base value | Row hook | Used by |
|---|---|---|---|
| `handLimit(g, pid)` | 7 | `handLimit(v, ctx)` | discard prompt |
| `actionsPerTurn(g, pid)` | 4 | `actionsPerTurn(v, ctx)` | start of turn |
| `cardsToCure(g, pid, d)` | 5 | `cardsToCure(v, ctx)` | Discover Cure |
| `treatCount(g, pid, city, d)` | 1 | `treatCount(v, ctx)` | Treat. `Infinity` removes all. |
| `buildNeedsCard(g, pid)` | true | `buildNeedsCard(v, ctx)` | Build Station |
| `canGiveAnyCard(g, pid)` | false | `giveAnyCard(v, ctx)` | Share Knowledge (give) |
| `edgeBlocked(g, pid, from, to)` | false | `edgeBlocked(v, ctx)` | Drive and dispatcher drive |

Boolean-OR queries over every active player:

| Query | Row hook | Meaning |
|---|---|---|
| `cubesBlocked(g, city, d)` | `blocksCubes(ctx)` | no cube of `d` may be placed at `city`, so no outbreak there either |
| `autoTreats(g, pid, d)` | `autoTreat(ctx)` | free removal of `d` from the holder's own city, run after every accepted input |
| `hasAbility(g, pid, tag)` | `abilities: [tag]` | unlocks `opsMove`, `dispatcherMove`, `contingencyTake` |

A new modifier means one new optional hook on `Row`, one query function beside the others, and one call site in the core. No branch on an id.

## 2. Legacy actions

`registerLegacyAction(rule: RuleId, def)` registers the handler for `{ t: 'legacy', id: def.id }`. The action exists only when `rule` is in `game.rules`, so a base game never reaches it. `def` is an `ActionDef<{t:'legacy'}>`:

- `cost(g, actor, a)`: actions consumed. The turn gate (actions phase, your turn, enough actions) is applied by the core.
- `check(g, actor, a)`: read-only, returns an error string or `null`.
- `apply(g, actor, a)`: mutates a private draft. Open a `tableRule` pending for effects the engine does not model: `g.pending = { t: 'tableRule', ruleId, prompt }`.
- `consent?(g, actor, a)`: another player who must agree first. The core creates the `consent` pending and re-runs `check` on accept.
- `enumerate(g, actor)`: candidate actions. Over-generating is fine, each one is filtered through `check`.
- `label(g, a)`: text for `legalActions`.

## 3. Events

`registerEvent(def)` adds or overrides an `EventDef` by `EventId` (`remoteTreatment`, `airStrike`, ...). `playable(g)` decides whether holding the card opens an event window. `check`/`apply` take the `EventArgs`. `apply` runs after the card has left the hand and may set `g.pending` (Forecast does). `consent` works as for actions.

## 4. Pending decisions

`registerPending(t, def)` handles a pending kind. `allowEvents` says whether `playEvent` is legal while it is open. `enumerate`, `check` and `apply` receive the pending. `g.pending` is already cleared when `apply` runs, so `apply` may set a new one. `chooseOutbreakOrder` and `chooseCard` have no base handler: phase 2 must register them before it ever sets them.

## 5. Hooks

`registerHooks({ onOutbreak, afterAction, onGameEnd })`:

- `onOutbreak(g, city, disease)` fires after the counter rose and before cubes spread. This is where panic, scars and fallen cities attach. Use a pending decision for any choice a player must make.
- `afterAction(g, actor, action)` fires after every accepted input, after normalisation and before the engine advances.
- `onGameEnd(g)` fires once when `status` leaves `playing`.

Hooks mutate the draft state they are given and must stay pure and deterministic. Randomness comes from `nextFloat(g)`, `nextInt(g, n)` and `shuffle(g, items)` in `rng.ts`, which advance `g.rng`.

## 6. How the next step is chosen

`advance(g)` in `flow.ts` re-derives what happens next from state alone: outbreak queue, epidemic stage, queued epidemics, a player over their hand limit, then the phase. Anything that replaces `pending` (a Forecast, a consent request, a table rule) is safe because `advance` restores the interrupted step afterwards. The continuation lives in `turn.used` under reserved prefixes: `q:<city>:<disease>` (outbreak queue, FIFO), `ep:infect`, `ep:intensify`, `drew`, plus `opsMove`. Legacy code must not reuse those strings and may add its own once-per-turn flags to `turn.used`.

## 7. Legacy overlay data

`createGame(config, overlay)` copies `rules`, seats (role, upgrades, scars, relationships), `cities[*]` as `CityState.legacy` and `structures`, `diseases`, `fundedEvents` (as event cards in the player deck) and `permanentRoadblocks`. The frozen `GameState.legacy` has no field for `unfundedEvents`, `equipment` or `timeTicksOn`, so they are stored as extra properties of `state.legacy` (type `LegacyExtras` exported from `setup.ts`). They survive a JSON round trip.

## 8. Writing a phase 2 module

```ts
// src/engine/legacy/index.ts
import { registerRow, registerLegacyAction, registerHooks, registerEvent } from '../extensions.ts';

registerRow({ id: 'hobbled', handLimit: (v) => v - 1 });
registerLegacyAction('quarantine', { id: 'quarantine', cost: () => 1, check, apply, enumerate, label });
registerHooks({ onOutbreak(g, city) { /* panic level up */ } });
```

Then add `import './legacy/index.ts';` to `src/engine/index.ts`. Test it with the same disposers the engine tests use (`test/engine/extensions.test.ts`).
