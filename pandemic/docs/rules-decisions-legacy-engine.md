# Legacy rules in the engine: decisions

Code lives in `src/engine/legacy/`. Sources: rulebook pages 4 to 15 (no-spoilers edition), and the Reset Kit's `Restart Labels.pdf`, `Rules Cards.pdf` and `Packet Inserts.pdf`. Nothing here comes from memory of the hidden Season 1 text. Where the text is missing, the engine opens a `tableRule` prompt and the group resolves it by hand.

Every rule is inert outside a legacy game. Base games are unchanged: the 154 phase-1 tests pass untouched.

## Module map

| File | Owns |
|---|---|
| `state.ts` | Legacy runtime stored beside `GameState.legacy`, the `Obligation` union, `LegacyOverlayExt`, panic accessors |
| `obligations.ts` | The obligation queue and the `chooseCard` pending handler. One row per obligation kind |
| `rows.ts` | Modifier rows: Generalist, scars, upgrades, Family, and the `legacy` row (mutations, COdA, rioting, movement) |
| `moves.ts` | One `Move` model for legality (entry bans, rioting flights, Exhausted, card costs) and for the cost paid afterwards |
| `world.ts` | Panic levels, structure destruction, Faded figures and City Zero |
| `characters.ts` | Scars, Determined, lost characters, the Civilian |
| `actions.ts` | Legacy actions: the rule-card table, and the upgrade, relationship, mutation, sticker and objective actions |
| `events.ts` | Remote Treatment |
| `hooks.ts` | Setup, turn start and end, epidemics, draws, outbreaks, the 8-outbreak cap, after-input effects, game end |
| `outcome.ts` | `outcomeOf(state, seats, date)`: the `GameOutcome` for `finishGame` |

## Core edits (where the seam could not reach)

Each is a no-op for base games because nothing registers against it, or because it checks `mode === 'legacy'`.

1. `extensions.ts`, rows. New `Row.actionCost` and `Row.forbid` hooks and the `actionCost` and `forbidden` queries. Intimidated, Terrified, Feeble and COdA-403a change what an action costs, and many scars forbid actions. No existing query could say either.
2. `extensions.ts`, `activeRows`. In legacy games every player also activates the row id `legacy`. Mutations, COdA and panic rules belong to the board, not to a player id, and `core` was already taken by the base rules.
3. `extensions.ts`, action gates. `registerLegacyAction` also accepts the gate `legacy`, active in every legacy game. Upgrade and relationship actions (Flexible, Local Connections, Co-workers) have no RuleId.
4. `extensions.ts`, `LegacyActionDef.anyTime`. An action may be taken off-turn for no action. Efficient Sequencing ("can happen on another player's turn", rulebook p14), Hero ("at any time"), unfunded events (played like events) and the objective confirmation need it.
5. `extensions.ts` and `flow.ts`, hooks. `onSetup(g, overlay)`, `beforeOutbreak`, `onTurnStart`, `onTurnEnd`, `onEpidemic`, `onDraw`. Forecaster, Friends, PTSD, Obsessed, Demoralized, COdA-403d, Time Ticks On, Accelerated Incubation and the 8-outbreak choice fire at moments no existing hook marked.
6. `extensions.ts` and `flow.ts`, `registerCubePlacer`. COdA-403c and 403d place Faded figures instead of cubes. `placeCubes` asks the placers first.
7. `flow.ts`, `queuedOutbreakCities` and `prioritizeOutbreaks`. Reading and reordering the outbreak queue without the legacy code touching the reserved `q:` prefix.
8. `dispatch.ts`. Costs go through `actionCost`. `forbidden` runs after every action and event check. Off-turn players are offered `anyTime` actions.
9. `setup.ts`. Calls `onSetup` after the "Game begins" log line and before the first player's action count, so the Generalist starts with 5.
10. `index.ts`. Imports `./legacy/index.ts`.

## Type gaps (worked around, frozen types untouched)

- `CityLegacy.panic` is `1..5` and setup defaults it to 1, so "no sticker" and "unstable" look the same, and an existing setup test pins the default. The real level `0..5` lives in `legacy.panicLevels`, and `CityLegacy.panic` mirrors it once it is at least 1. Suggest `panic: 0..5` in `types.ts`.
- `RoleId` has no Civilian. A lost character's player gets the role string `civilian`, which has no row.
- `Pending.chooseCard.options` is `Card[]`. Scars are not cards, so a scar choice sends `options: []` and the legal answers carry the scar. City choices (starting station, relocation) send city cards as options.
- `LegacyOverlay` carries no month, scar availability or sticker stock. `LegacyOverlayExt` (in `state.ts`) adds optional `month`, `scarPool` and `militaryBasesLeft`. The server fills them from the campaign and `legacy.availability`.
- `GameOutcome` has no field for faded-figure counts, destroyed vaccine factories, military base stickers placed by Their Network Is Expanding, or scar regions (PTSD). See Remaining gaps.

## Setup (rulebook p6, p7)

- Hands 4/3/2, funded events equal to funding, 5 epidemic piles: done by the base `createGame` with the overlay. The server passes `epidemics: 5`.
- Characters start together at a research station. One station: everyone goes there. Several: the first player picks for the group (a `chooseCard` of station cities). None: the ruins of Atlanta.
- Permanent stations, military bases and vaccine factories come from the overlay through the base setup. A city already rioting has no station, because the campaign layer replaces it with a destroyed sticker.
- COdA-403c/d at setup: the starting cubes of that disease become Faded figures, city by city in infection order, so City Zero is the first city infected.
- Their Network Is Expanding (card P6-5 text): a military base goes on the first city infected at setup that has no starting or sabotaged base sticker. If the server reports no starting base stickers left, the effect is ignored, as printed. The sticker cannot be reported back (no `GameOutcome` field), so the log tells the table.

## Panic levels (rulebook p4, p13, p15)

- Every outbreak raises that city's panic by one. Level 5 takes no new sticker.
- Reaching level 2 removes a research station in that city and returns it to supply. A permanent one becomes `destroyedSticker` and is reported in `destroyedStations`. A vaccine factory goes too, because Packet XV ships a "starting vaccine factory destroyed due to rioting" sticker. Military bases are untouched (no text).
- Effects are cumulative. Rioting and worse: no Direct or Charter Flight into or out of the city (the Dispatcher's direct and charter modes included), and no research station built there (Build, Formidable and Government Grant). Shuttle flights, Airlift and Operations moves are not Direct or Charter Flights, so they stay legal.
- Collapsing: entering by Drive/Ferry costs one city card of the city's colour. Fallen: one more. The move is refused if the hand cannot pay. With several candidates the player picks each card.
- The 8-outbreak cap: when the outbreak queue holds more cities than the outbreaks left before the 8th, any player picks which ones outbreak (`chooseOutbreakOrder`, answered with `choose {cities}`), and those move to the front of the queue. The queue is FIFO, so exactly those cities outbreak, raise panic and scar characters before the game ends. Asked once per chain.

## Scars and lost characters (rulebook p5, p13)

- A character standing in an outbreaking city owes a scar (unless Grizzled). The player picks from `scarPool` (the campaign's available stickers), excluding scars the character already carries. One option is given without asking. No sticker left: no scar, logged.
- No free slot (2 slots for every role, the Reset Kit's dossier count) loses the character unless it carries Determined, in which case the scar covers Determined and the upgrade is gone. This matches the campaign layer's `placeScar`.
- A character in a city when it falls (reaches 5 in this outbreak) is lost. A city already fallen scars as usual.
- Lost: listed in `lostCharacters`, hand discarded, upgrades, scars and relationships cleared, role `civilian`, pawn placed in a research station city of the player's choice (Atlanta when none). The player keeps playing and keeps any remaining actions, per p5. The Civilian card's own text is not supplied, so it plays with base values (4 actions, hand 7, no ability).
- Losing every character loses the game (`lostAllCharacters`).
- A scar still owed when the game ends (the 8th outbreak, cube exhaustion) cannot be asked any more. The first available scar in sheet order is given, or the character is lost if there is no room.

## Characters

- Generalist: a row with 5 actions. Dispatcher, Medic, Scientist and Researcher use the base rows, whose text matches the legacy reference on p5.
- When the Dispatcher moves another pawn, her scars and upgrades apply and she pays any card costs (p5). Implemented by charging the `payer` of a move, which is the actor for `dispatcherMove`.
- An Airlift applies the moved pawn's own entry bans (Panicky, Hobbled, Hopeless).

## Modifier rows: implemented (texts from `Restart Labels.pdf`)

| Sticker | Implementation |
|---|---|
| Insomniac, Archive Access, Hacker | hand limit -1, +1, +1 |
| Overcautious, Easier Agents | cards to cure +1, -1 (for the mutated disease) |
| Suppressed | Treat removes every cube of that disease |
| Common Structure | `cureMutated` at any city |
| Efficient Sequencing | `cureMutated` costs nothing and any player may do it off-turn (outside pending decisions) |
| COdA-403a | Treat costs 2 actions; no cure |
| COdA-403b | no Treat (incl. Local Connections and Remote Treatment); no cure |
| COdA-403c | as b; infections place Faded figures instead of cubes; the city becomes Faded; the first is City Zero |
| COdA-403d | as c; drawing a city card of that colour adds a figure if fewer than 3 |
| Intimidated | Treat costs +1 in a rioting, collapsing or fallen city |
| Terrified | Drive/Ferry into a city with Faded figures costs +1 |
| Feeble | Quarantine costs +1 |
| Exhausted | at most 2 Drive/Ferry per turn (counted per payer) |
| Panicky, Hobbled, Hopeless | may not enter collapsing/fallen, fallen, vaccine-factory cities (any movement) |
| Fear of Small Planes | a Shuttle Flight (incl. Multiple Identities') costs a card; refused with an empty hand |
| Germaphobic | entering a station city costs a card if one is held |
| Regretful | leaving a city with 3 cubes of one colour costs a card if one is held |
| Obsessed | at turn end, an even non-empty hand discards one |
| Demoralized | discard a card when an Epidemic is revealed |
| Paranoid | Share Knowledge (plain or Co-workers) only with a relationship partner |
| Monophobic | Search only with another pawn in the city |
| Indecisive, Fear of Needles, Pyrophobic | no Build Roadblocks, Vaccinate, Sabotage |
| Weakened | more than 2 equipment cards: discard down to 2 |
| Grizzled | no scar from outbreaks |
| Flexible | action: discard a city card, take a same-coloured city card from the discard |
| Forecaster | turn start: the top 2 infection cards are logged |
| Pilot | Direct Flight keeps the card (the Dispatcher's Pilot applies to her direct mode) |
| Local Connections | once per turn, Treat in an adjacent city |
| Local Pressure | Quarantine an adjacent city while in a military base |
| Formidable | build a research station with an adjacent city's card |
| Veteran | Military Shuttle Flight without the LD 16 rule |
| Chopper Pilot | crosses roadblocks by Drive/Ferry without the card |
| Determined | a scar may cover it |
| Shady Background | noted in the Sabotage table prompt |
| Hero | Self Sacrifice costs no action and may be taken off-turn |
| Multiple Identities | Shuttle Flight between any two structures |
| Paramilitary Escort | leaving a city with Faded figures removes one |
| Friends | turn start in a friend's city: the top 2 player cards are logged |
| Rivals | when a rival's card goes from hand to discard, you may discard any two cards to take it (optional, answered or declined) |
| Co-workers | Share Knowledge when either of you is in the card's city, with consent |
| Family | turn start in a family member's city: +1 action |

## Table rules (text not supplied)

The action or effect exists, costs what the supplied text says (one action unless a sticker changes it), and opens a `tableRule` prompt naming it. Anyone confirms with `tableRuleDone`.

- Rule-card actions: Quarantine (LD 07), Build Roadblocks (LD 25), Equip (LD 29), Search (LD 32), Self Sacrifice (LD 37), Sabotage (P6-5), Vaccinate (Package 7). Each is gated on its RuleId and on the restricting scars above.
- Accelerated Incubation (LD 25, "Page 11"): a prompt at every epidemic's Increase step.
- Time Ticks On: a prompt when a sleeved Epidemic card is drawn. Sleeves are taken to be on Epidemic cards 1 to `timeTicksOn`.
- PTSD: a prompt at the start of the holder's turn. The board's six regions are not in the supplied files, so the engine cannot test "the region you gained this scar".
- Unfunded events (Grassroots Program, Trending Data Experimental Program, Air Strike, Tactical Centers Now Online, Nuclear Option): the City card is discarded and a prompt names the event.
- Remote Treatment: see below.
- A fourth Faded figure on a city: the overflow rule is not supplied.

## Remote Treatment and the event window (rulebook p15)

The engine opens an event window before every outbreak. P15 says no event may be played between drawing an infection card and resolving it, and its example says Remote Treatment cannot stop the first infection card's outbreak but can be played after it and before the next flip. Chain-reaction outbreaks are part of resolving the same card. So Remote Treatment is unplayable while any outbreak is queued (`playable` false, and `check` refuses). The windows before an infection flip and before an epidemic's Infect step are unchanged. The base events keep the wider window, since none of them can stop an outbreak.

The card text is not supplied. The frozen `EventArgs.cubes` shape suggests it removes named cubes, so it removes the cubes the player names (at least one, only treatable diseases) and opens a prompt asking the table to check the removal against the card. In base games it reports "not an event in this game", which an existing base test pins.

## Movement details

- Roadblocks: the supplied text never states the roadblock rule. Chopper Pilot's text ("Cross any Roadblock without discarding a card when doing Drive/Ferry") implies crossing one by Drive/Ferry costs a card. That inference is implemented: crossing costs any one card, and is refused with an empty hand.
- Military Shuttle Flight (LD 16): read as a Shuttle Flight between two cities with military bases, one action. Fear of Small Planes does not apply to it (it names Shuttle Flight).
- Card costs are charged after the move from the payer's hand: colour-restricted costs first. A forced choice is made automatically.

## Objectives (rulebook p4, p14)

- January's objective is printed on p4: discover cures to the 4 diseases. The base rule already wins on the fourth cure.
- `{t:'legacy', id:'declareObjectives'}`: any seated player confirms the month's objectives and the game is won at once (p14, "the game ends immediately"). Refused in January and when the month is unknown (no `month` in the overlay). Mandatory objectives and objective-based losses are not modelled.
- The fourth cure still wins in every month, because the engine cannot know a later month's objectives.

## Peeks and hidden information

Forecaster and Friends write the peeked cards to the game log, which every player sees. Legacy hands are public and play is cooperative with open talk. A viewer-only peek needs a `GameView` field the frozen type does not have. The runtime's last-input snapshot keeps only consent requests, so a Forecast's hidden order never reaches another viewer (pinned by a test).

## Outcome (`outcomeOf`)

`outcomeOf(state, seats, date)` maps players to characters with the server's seat list and reports: `won`, `lostCharacters`, `scars` in the order gained, `panic` increments per city, `destroyedStations` (permanent stations destroyed this game), `eradicated`, `fadedCities` (cities that became Faded this game) and `cityZero`. It reads stored state defensively. The server's best-effort mapping is deleted and `rooms.ts` calls it.

## Server wiring (`src/server/rooms.ts`)

- `endGame` uses `outcomeOf`.
- `start` passes `LegacyOverlayExt`: `month`, and when `LegacyApi.availability` exists, `scarPool` and `militaryBasesLeft`. `availability` is optional on `LegacyApi`, so the server tests' fake still fits. `main.ts` already passes the whole `legacy/api.ts` module, which exports it.
- Snapshots of campaign rooms carry `settings.fundedPool = legacy.fundedEventPool(campaign)`.

## Remaining gaps

- PTSD regions, the Civilian card's text, Remote Treatment's text, every unfunded event, equipment and rule-card action text, Accelerated Incubation, Time Ticks On, and the faded-figure overflow are table rules.
- Off-turn actions (Efficient Sequencing, Hero, unfunded events) are offered only while no decision is pending. Unfunded events do not open event windows and cannot be played during an event window or a hand-limit discard.
- Hero's free Self Sacrifice can be repeated. The action's text would say whether it can.
- `GameOutcome` cannot carry: Faded figure counts, destroyed vaccine factories, the military base sticker from Their Network Is Expanding, where a scar was gained (PTSD), quarantined or vaccinated cities.
- More than 6 permanent research stations would make `stationsInSupply` negative. The campaign layer's 8 starting station stickers allow it in principle.
- Mutations are disease-wide, so a positive mutation applies to every player's cure of that disease, as the sticker sits on the disease tracking area.
