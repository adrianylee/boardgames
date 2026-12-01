# Engine rule decisions

Every ambiguity the engine hit and the choice it made. Sources: the Pandemic Legacy rulebook pages 5 to 15, plus the standard 4th edition base set where the rulebook is silent. Each entry names the test that pins it.

Base games were later audited against the base rulebook (`zm7101_pandemic_rules.pdf`, 8 pages). Where the two disagree, base games follow the base rulebook and legacy games keep the entry as written. Entries 2, 6, 29 and 32 changed for base games. `docs/base-rules-audit.md` has the full rule-by-rule table.

## Turn and flow

1. **Ending actions is explicit.** The engine never advances on its own when `actionsLeft` hits 0. The active player sends `endActions`. This keeps Event cards playable after the last action. (`actions.test.ts`)
2. **Both draws happen before any epidemic resolves.** The rulebook says to draw the top 2 together and resolve Epidemics afterwards (p11). In legacy games Epidemic cards go to the player discard the moment they are drawn. In base games they go to `removedFromGame` (base rulebook p6: "After resolving any Epidemic cards, remove them from the game"). (`flow.test.ts`)
3. **Hand limit is checked after epidemics and before infection.** p15: "after first resolving any Epidemic cards". The same prompt fires immediately after Share Knowledge for the receiver, who may be a player whose turn it is not. Event cards in hand count toward the limit and may be played instead of discarded. A Contingency Planner stored event does not count. (`flow.test.ts`, `actions.test.ts`)
4. **The next step is re-derived, not remembered.** `advance` computes it from state (see `engine-extension-points.md`). A consequence: after a Forecast, consent request or discard that interrupts an event window, the window is reopened only if some player still holds a playable event. Otherwise the step runs. (`events.test.ts`)
5. **Who answers an event window.** Any player may send `proceed`. The engine does not track whose turn to "pass", because with several players the group decides at the table. One `proceed` closes the window for everyone. (`flow.test.ts`)
6. **Base games: event windows follow base rulebook p7.** Events may not be played "in between drawing and resolving a card". So a base game opens a window before each infection card flip, before the second of two epidemics drawn together (after the first resolves), and, for Resilient Population only, between an epidemic's Infect and Intensify steps, as its card text allows. There is no window inside an epidemic or before an outbreak. (`flow.test.ts`)

   **Legacy games: event windows are the three the brief asked for.** Before each infection card flip, before the epidemic Infect step, and before each outbreak. They open only when some player (including a stored Contingency event) holds an event whose `playable` is true. Resilient Population is unplayable with an empty infection discard. **Conflict with the rulebook, flagged for phase 2:** p15's example says an Event may not be played between flipping an infection card and resolving it, but may be played after that outbreak finishes and before the next flip. No base event can prevent an outbreak, so the base game is unaffected. Legacy events that remove cubes (Remote Treatment) will need the outbreak window narrowed to chain-reaction outbreaks or the effect rejected at the first one.
7. **Events during other decisions.** Playable when nothing is pending, during an `eventWindow`, and during `discardForLimit`. Not playable during `consent`, `forecast` or `tableRule`. A player must answer or decline first. (`events.test.ts`)
8. **A lost player is skipped** when turns rotate. Base games never set `lost`.
9. **The Infect step with an empty infection deck** reshuffles the discard into the deck. The rules never reach this state with 48 cards. It is a guard, not a rule.

## Epidemics, infection, outbreaks

10. **Epidemic Infect** takes the bottom card, discards it, and places up to 3 cubes one at a time. If the city fills before 3 are placed, exactly one outbreak occurs and the remaining cubes are not placed (p11). An eradicated colour places nothing. (`flow.test.ts`)
11. **Intensify** shuffles the whole infection discard, including the epidemic's card, and puts it on top of the existing deck.
12. **Double epidemic** runs Increase, Infect, Intensify twice. The second Infect takes the card that is now at the bottom, as the rulebook's example describes.
13. **Outbreak chains** resolve first in, first out. A city is added to `outbreakChain` the moment it is queued, so it cannot be queued twice and a city already in the chain receives no further cube (p13). The outbreak counter rises when the city actually outbreaks, so the eighth outbreak loses before later queued ones run. The chain set is cleared when the queue empties. (`flow.test.ts`)
14. **Supply exhaustion** loses when a cube must be placed and none of that colour remain. A city at 3 cubes outbreaks instead, so it loses only if the outbreak then needs a cube it cannot place.
15. **Deck exhaustion** loses at the draw step when the player deck holds fewer than 2 cards. Exactly 2 is a legal draw. No reshuffle. (`flow.test.ts`)
16. **Eradication** happens the moment a disease is `cured` and no cubes of it remain, whether that is after a Treat, a cure discovered on a clean board, or a Medic auto-treat. It is checked in one idempotent pass after every accepted input. Eradicated colours never gain cubes, but their infection card is still flipped and discarded (p12). (`actions.test.ts`)
17. **Victory** is checked after every accepted input, so curing the fourth disease wins mid-turn. A game that is already lost is not re-checked.

## Actions

18. **Discover Cure needs exactly `cardsToCure` cards** (5, or 4 for the Scientist), all of the disease colour, at any city with a research station. Extra cards cannot be discarded. (`roles.test.ts`)
19. **Treat** removes 1 cube, or every cube when the disease is cured or the actor is the Medic. Both come from table rows (`core` and `medic`), not a role branch.
20. **Build Station** with all six built requires naming which one to move (`remove`). `remove` is rejected while any station is still in supply. Government Grant follows the same rule.
21. **Share Knowledge** needs the other player to agree in every case, including a plain give, via a `consent` pending. Declining costs nothing. The shared card must be the card of the city both players are in, except that the Researcher may hand over any city card and any player may take any city card from the Researcher (p15 overlooked rules and the p9 Cairo example). The old base ruling that taking from the Researcher must match is therefore not used.
22. **Dispatcher** moves any pawn as her own using her own cards: drive, direct (her card of the destination), charter (her card of the pawn's current city), shuttle, or `join` another pawn's city for free. The pawn's owner must agree unless it is her own pawn. She is charged one action. The plain move actions still work for her own pawn.
23. **Operations Expert** builds without a card. Her special move is once per turn (tracked as the `opsMove` flag in `turn.used`), starts at a station, and discards any city card.
24. **Contingency Planner** may take an event from the player discard (not the infection discard, not a hand) if her stored slot is empty, for one action. Playing the stored event removes the card from the game instead of discarding it. Her stored event is public.
25. **Medic** clears cubes of a cured disease from his city for free after every accepted input: arrival by any means, an Airlift, a Dispatcher move, or a cure discovered while he stands there. He also prevents cube placement of a cured disease in his city, including from epidemics and outbreaks.
26. **Quarantine Specialist** blocks any cube placement in her city and neighbouring cities, from infection cards, epidemics and outbreaks. Because the cube is not placed, no outbreak can start or spread there. She does not interrupt the initial infection at setup.
27. **Airlift on another player's pawn** needs that player's agreement through the same consent flow. The event card stays in hand until they agree.
28. **`playEvent.owner` must equal the actor.** Players play only their own events.

## Events

29. **One Quiet Night** sets a flag that skips the next Infect Cities step when it starts. The card says "skip the next Infect Cities step", and the base rulebook allows events between infection cards, so a step already under way is not the "next" one. It never affects an epidemic's Infect. Played during an infection step it applies to the following turn's step, not the remaining cards of the current one. The flag survives until used. (`events.test.ts`)
30. **Resilient Population** removes one chosen infection-discard card from the game and records it in `removedFromGame` as a city card. The event card itself goes to the player discard, so the Contingency Planner can take it. In `removedFromGame`, city cards are infection cards and event cards are player cards. The test invariants rely on this split.
31. **Forecast** takes the top six infection cards, or fewer if the deck is smaller, and any permutation is accepted. The order is visible only to the player resolving it, because `viewFor` blanks `pending.cards` for others. `legalActions` lists only the identity and reversed orders as examples.

## Setup

32. **First player.** Base games: the player whose starting hand holds the most populous City card goes first (base rulebook p3, step 6). Populations live in `src/engine/population.ts` because the frozen map has none. They were transcribed from memory of the printed cards, so only their order is relied on. A tie, or a table where nobody holds a City card, goes to the earlier seat. Pass `firstPlayer: 'seat'` on the config to start with the first seat instead. Legacy games keep the first seat. (`rulebook.test.ts`)
33. **Roles** not named in the config are drawn from the seven base roles without repeats. Named roles must be distinct in base games.
34. **Event cards are dealt like any other card**, so a starting hand can hold one. The base deck has the 5 events (or `config.events`) plus 48 cities, split into `epidemics` piles whose sizes differ by at most one, larger piles first, with one epidemic shuffled into each pile and pile 1 on top.
35. **Starting infection** places 3, 3, 3, 2, 2, 2, 1, 1, 1 cubes on nine distinct cities. All pawns start in Atlanta, which holds the only station (5 in supply).
36. **Randomness order** is fixed (roles, infection deck, player deck, deal, piles), so a seed fixes the game. Later shuffles (Intensify) advance the same `rng`.
37. **Invalid configs throw** from `createGame` because its frozen signature returns a state, not a result. `reduce` never throws on bad input and returns `{ ok: false, error }`, including for malformed JSON actions.

## Legacy mode (data only)

38. `createGame` with `mode: 'legacy'` and an overlay copies rules, seats, per-city legacy data, structures, disease legacy, roadblocks and funded events into state. Atlanta gets a station unless the overlay specifies Atlanta structures. Funded events are shuffled into the player deck as event cards, which the base engine cannot play until phase 2 registers them. The base event cards are not added. `epidemics` may be 1 to 6.
39. **Roadblocks** are stored but not enforced. Phase 2 enforces them through `edgeBlocked`.
40. The `generalist` role has no row yet, so it plays with base values until phase 2 registers one.

## Gaps in the frozen types (worked around, not edited)

- `Turn` has no field for the resolution continuation, so it lives in `turn.used` under `q:`, `ep:` and `drew` prefixes.
- `GameState.legacy` has no field for the overlay's `unfundedEvents`, `equipment` or `timeTicksOn`. They are stored as extra properties of `state.legacy` (`LegacyExtras`).
- `Pending.chooseOutbreakOrder` and `Pending.chooseCard` have no base handler. Nothing in the base game sets them.
- `Pending.eventWindow` names no player, so any player answers it (decision 5).
- There is no place to record a first-player choice or a turn counter.
