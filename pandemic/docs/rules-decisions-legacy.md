# Campaign layer: ambiguities and decisions

Code lives in `src/legacy/`. Sources are the Reset Kit PDFs and rulebook pages 3 to 5 and 14 to 16. Gaps in the sources are in `docs/MISSING.md`.

## Contract additions

1. `Campaign` has one field beyond the frozen type: `lastEradicated?: Disease[]`, written by `finishGame`. Positive mutations are limited to a disease eradicated in the last game (rulebook p14) and no frozen field holds that. It is plain JSON and survives `JSON.stringify`. Suggest adding it to `types.ts`.
2. `src/legacy/api.ts` also exports `isCampaignOver` and `availability(c)` (what can be stuck right now, for the lobby UI).
3. `src/legacy/*` imports `isAdjacent`, `edgeKey`, `CITY_BY_ID`, `DISEASES` from `src/data/map.ts` and `LEGACY_ROLES` from `src/engine/types.ts` at runtime, a small widening of "legacy depends on engine/types only". Needed to validate cities and roadblock edges.

## Stock and packets

- `stock` is the remaining kit total. A sticker is available only when it ships in Packet Zero or in a packet one of whose doors is open. Available = packet total opened minus what was spent, never above stock. This is derived, not stored. Rejection says "No X available".
- Counts come from the Readme packet lists and the sticker sheet on `Restart Labels.pdf`. The sheet carries one of each upgrade, COdA stickers 1 each, scars 1 each except PTSD, Insomniac, Overcautious (2 each, 24 scar stickers), mutations Common Structure 3, Efficient Sequencing 3, Easier Agents 2, Suppressed 1 (the brief said "Common Structure x3"; the others are counted off the image).
- Which packet holds which sheet items was read off `02 - Label Division Example.png`: Zero holds the mutations, scars PTSD to Regretful and the first six upgrades. III holds Exhausted, Panicky, Hobbled. IV holds Local Pressure, Formidable, Veteran. V holds Terrified, Feeble, Paranoid. X holds Paramilitary Escort. XII holds Chopper Pilot, Determined, Hacker. XIV holds Shady Background, Hero, Multiple Identities. XV holds Monophobic through Pyrophobic. The picture is low resolution, the split of relationship stickers is the least certain (next point).
- Relationships: the sheet prints each kind as two identical stickers per column pair, one for each dossier. I treat a relationship as 2 stickers, so each kind has 2 relationships in the kit, 1 in Packet II and 1 in Packet VI. The left two columns (Friends, Co-workers, Rivals, Family) go to II and the right two to VI. No cap on relationships per character, the kit does not state one. Any relationship between a pair blocks another between the same pair.
- Atlanta's research station is printed on the board, so it spends no sticker. Stock stays 8.
- Packet Zero says "3 Unfunded event sleeves" and names two. Stock holds the two named, plus Air Strike (V), Tactical Centers Now Online and Nuclear Option (XII).
- Faded city stickers: the Readme materials list says 42, Packet V says 44 plus 1 City Zero. Catalog records 44 + 1. `StickerStock` has no field for them so nothing enforces the count.
- Equipment: one sleeve per type per packet entry. Grenade Belt is in VIII (2), XII (1), XIII (1), so 4 in total. Field Hospital 1 in VIII, 1 in X.
- Equipment, unfunded events: a City card takes one sticker or sleeve, so a city already holding an unfunded event cannot take equipment and the reverse.
- The Equipment end game upgrade is gated on the `equip` rule (LD 29 card text: "You may use the Equipment end game upgrade").
- Replaced upgrade stickers (sticking over an old one, rulebook p14) are not returned to stock.
- `finishGame` never rejects for stock or packet reasons. The game already happened, so scars, panic and stations are recorded and stock floors at 0.

## Doors and packages

- Door numbers 1 to 47 are accepted. Mapped doors open their packet. The 6 doors no packet lists (10, 11, 39, 40, 41, 45) are accepted and only recorded. Doors outside 1 to 47 are rejected. Each door opens once.
- The first open door of a packet applies the whole packet's effect once. Later doors of the same packet only record.
- Packet I needs `disease`. It sets that disease's `coda` and `Campaign.coda` to `coda403a`. II, V, VI each replace the previous letter on the disease that holds it and fail with a message if the previous letter is not on any disease. The chain is strict.
- Packet II opens Package 1, III Package 2, V Package 3, VI Package 4, IX Package 5. Packet XI never opens Package 7 on its own ("ONLY when you have everything the Immunologist needs"). The group does that with `openPackage 7`. `openPackage` rejects a package already open, packet-driven openings are idempotent.
- Packet IX sets `timeTicksOn` to 5 (its 5 sleeves) and unlocks `timeTicksOn`.
- Rule ids with no printed trigger: `panicLevels`, `scars` are in force from game 1 (rulebook p3 to p5). `fadedFigures` unlocks with Package 3 (Faded Figures). `vaccinate` unlocks with Package 7 (vaccine factories and doses). `timeTicksOn` unlocks with Packet IX. These are decisions, the kit does not print them.
- P6-5 is not on the Legacy Deck, it is in Package 6. Opening Package 6 unlocks `sabotage` and `theirNetworkIsExpanding`.

## Legacy Deck

- `legacyDeckPos` is the number of the last card revealed (0 = none). `revealLegacyCard(n)` needs `pos < n <= 62`, so it rejects the same card or going back. Skipping ahead is allowed and unlocks every rule card crossed. A rule unlocks when its card number is reached, inclusive (the rule card sits in front of card LD nn).
- Table: 7 quarantine, 16 militaryShuttle, 25 buildRoadblocks and acceleratedIncubation, 29 equip, 32 search, 37 selfSacrifice.

## Characters

- Roles are limited to the five rulebook characters and each can exist once, lost ones included (a lost card is torn up). Because roles are unique, the role identifies the character, which is how "was in the last game" is matched against the calendar row.
- Ids are `c1`, `c2`, ... in creation order. Any member may play any living character (rulebook p5), so `seat.playerId` need not equal `character.owner`.
- 2 scar slots, 2 upgrade slots, 4 upgrade slots for the Generalist. A scar on a full character loses the character and is not placed or spent. One exception: Determined ("You may put a scar on top of this upgrade") lets one more scar in and the Determined sticker is removed as covered. The covered slot then reads as free again, a simplification.
- `slot` for `characterUpgrade` must be inside the character's slots. A slot beyond the current upgrade count appends, a slot below replaces (stuck over).
- Characters can only receive upgrades when they played the last recorded game. The seat roles of the last calendar row decide that.
- Lost characters cannot be scarred, upgraded, given relationships or seated.

## Overlay and funding

- `fundedEventPool` is every non-unfunded `EVENT_IDS` entry (airlift, forecast, governmentGrant, oneQuietNight, resilientPopulation, remoteTreatment). The kit does not list Season 1's funded events, so this follows the frozen ids file.
- `overlayFor` requires exactly `min(funding, pool size)` distinct pool events, 2 to 4 distinct seats, living characters. Seat name is the character name and relationships are kept only for partners who are seated (mapped to their player ids).
- The overlay is a deep copy.

## finishGame

- Calendar row stores the funding the game was played at (before the result), the month and half it was played in, and the seat list (`playerId`, seat `name`, `role`). `upgrades` starts empty and each chosen upgrade appends a readable line.
- Win -2, lose +2, clamped 0 to 10. Win advances the month (early half). Early lose replays as late. Late lose advances.
- Month 12 end state: `month` stays 12, no extra flag. The year is over when the last calendar row is December and it was a win or a late-half loss (`isCampaignOver`). After that `finishGame` and `overlayFor` fail. Upgrades owed from the last game can still be chosen.
- Lost characters are marked. Scars are placed in order on each character with the same slot rule. A reported scar on a lost character is ignored.
- Panic: `GameOutcome.panic` is an increase per city. Stored level is 1 to 5 and a city with no entry is level 0. Each level passed spends one sticker of that level, flooring at 0. Reaching level 2 or more replaces a permanent research station with a destroyed sticker (rioting destroys stations, rulebook p4 and p15). So do cities in `destroyedStations` that carry a permanent station. A destroyed one is `present:false, permanent:true, destroyedSticker:true`. Destroyed station stickers are not counted, `StickerStock` has no field.
- `cityZero` is stored only when no city is City Zero yet. `fadedCities` set `faded`. City Zero does not imply faded.
- `upgradesOwed` is set to 2 (not added to).
- Rule not modelled: setup effect of Their Network Is Expanding (places an extra starting military base sticker each game). `GameOutcome` cannot carry it, see MISSING.

## Command validation not in the kit

- A disease may be renamed. Overwriting is allowed.
- Positive mutation needs the disease eradicated in the last game, the sticker in hand, and no duplicate on that disease. All four mutations are treated as positive (the sheet lists all four with the positive-mutation text).
- Starting research station is rejected in a city already at panic 2 or more (no building in rioting cities, rulebook p15) or one that already has the sticker. Whether the city has a station in play is not tracked between games, so that check is left to the group.
- Permanent roadblocks: exactly 3 edges per upgrade (Packet VII), each a real connection, none already roadblocked.
- Starting military base and vaccine factory: at most one per city, and not on a city with a destroyed sticker.
- The blank "." sticker on `Restart Labels.pdf` is ignored.
