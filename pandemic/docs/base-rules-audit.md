# Base Pandemic rules audit

The base engine (`src/engine/*`, base mode) checked rule by rule against the official rulebook `zm7101_pandemic_rules.pdf` (Z-Man, 2015, 8 pages, all read). Page numbers are the printed ones, which match the PDF pages. The event card texts are not in the rulebook, so they come from the user's photo of the cards. Legacy games were not changed.

Status values:

- **matches** means the engine already did this.
- **fixed** means the engine deviated and was changed in this audit.
- **intentional** means the engine differs on purpose, for the reason given.

Test names refer to `test/engine/<file>`.

## Deviations fixed

1. **First player.** The engine always started with the first seat. p3 says the player with the highest City population goes first. Fixed with a population table in `src/engine/population.ts`.
2. **Event timing.** The engine opened event windows before an epidemic's Infect step and before every outbreak. p7 forbids events "in between drawing and resolving a card", and its example forbids Airlift between an infection card and its outbreak. Base windows are now before each infection card, between two epidemics drawn together, and before Intensify for Resilient Population only.
3. **Resilient Population mid-epidemic.** The card allows play between an epidemic's Infect and Intensify steps. The engine had no window there, so the Infect card was always reshuffled before RP could remove it. Fixed as part of 2.
4. **Resolved Epidemic cards.** The engine put them in the player discard. p6 says to remove them from the game. Fixed: base games move them to `removedFromGame`.

## Rule table

| # | Rule | Page | Rulebook text (short) | Status | Pinned by |
|---|---|---|---|---|---|
| 1 | Components | p1 | 48 Infection cards; 59 Player cards (48 City, 6 Epidemic, 5 Event); 96 cubes, 24 per colour; 6 stations | matches. The user's set agrees: 48 cities per deck, 5 events, 6 epidemics. | setup: `setup conserves cards and cubes for every player count and epidemic count` (via `invariants`) |
| 2 | Roles in the box | p1, p8 | 7 Role cards: Contingency Planner, Dispatcher, Medic, Operations Expert, Quarantine Specialist, Researcher, Scientist | matches. The engine has exactly these 7. **Difference with the user's copy:** it has 5 role cards and 4 quick-reference cards. The 2008 first edition shipped 5 roles (Dispatcher, Medic, Operations Expert, Researcher, Scientist), so the user's set is probably that edition (an inference, not checked against the cards). The engine draws from all 7 unless roles are named in the config. To play with only those 5, name each player's role. | setup: `roles are distinct and drawn from the base roles when not requested` |
| 3 | Setup 1: stations and supply | p2 | Put 6 stations and cubes nearby. Place 1 station in Atlanta | matches | setup: `every pawn starts in Atlanta, which holds the only research station; 5 stations remain` |
| 4 | Setup 2: outbreak and cure markers | p2 | Outbreaks marker on 0. Cure markers vial side up | matches | setup: `every pawn starts in Atlanta, ...` (outbreaks 0); flow: `three cures is not a win` |
| 5 | Setup 3: infection rate and 9 cities | p3 | Rate marker on the leftmost 2. Flip 3 cities for 3 cubes, 3 for 2, 3 for 1. 18 cubes. Cards to the infection discard | matches | setup: `starting infection places 18 cubes: three cities each with 3, 2 and 1` |
| 6 | Setup 4: roles and pawns | p2 | Deal 1 role face up per player. Pawns in Atlanta | matches | setup: `roles are distinct ...`, `every pawn starts in Atlanta ...` |
| 7 | Starting hand by player count | p2 | 2 players 4 cards, 3 players 3, 4 players 2. Epidemics set aside before dealing | matches | setup: `setup conserves cards and cubes ...` |
| 8 | Epidemic difficulty | p3 | 4, 5 or 6 Epidemic cards (Introductory, Standard, Heroic). Remove unused ones | matches. Base configs outside 4 to 6 throw. | setup: `invalid configs throw at the boundary`, `setup conserves cards and cubes ...` |
| 9 | Setup 5: player deck piles | p3 | Piles as equal as possible, one per epidemic. Shuffle 1 Epidemic into each. Smaller piles on the bottom | matches | setup: `each epidemic pile holds exactly one epidemic ...`; rulebook: `p3 step 5: smaller piles go on the bottom of the player deck` |
| 10 | Setup 6: first player | p3 | "The player with the highest City population goes first" | **fixed**. Populations are not in the frozen map data or the rulebook, so `src/engine/population.ts` holds the figures printed on the 2013 City cards. They were transcribed from memory, not from the user's cards, so check them against a card or two. Only their order matters. Chicago and Lima share 9,121,000, and a tie goes to the earlier seat. `firstPlayer: 'seat'` on the config restores seat order. | rulebook: `p3 step 6: the player holding the most populous City card goes first`, `first player: a tie goes to the earlier seat, ...` |
| 11 | Turn structure | p3 | Do 4 actions, draw 2 Player cards, infect cities | matches | actions: `four actions per turn, then only endActions`, `ending the turn draws two cards, infects, and passes the turn` |
| 12 | Next player | p3, p7 | The player on the left goes next | matches. Seat order is the table order. | actions: `ending the turn draws two cards, ...` |
| 13 | Up to 4 actions | p4 | "You may do up to 4 actions each turn" | matches. `endActions` may be sent early. | actions: `four actions per turn, then only endActions` |
| 14 | Drive / Ferry | p4 | Move along a white line. Lines off the edge wrap around | matches | actions: `drive moves along an edge for one action and refuses non-neighbours` |
| 15 | Direct Flight | p4 | Discard a City card to move to that city | matches | actions: `direct flight discards the destination card` |
| 16 | Charter Flight | p4 | Discard the card matching your city to move anywhere | matches | actions: `charter flight discards the card of the current city and goes anywhere` |
| 17 | Shuttle Flight | p4 | Station to station | matches | actions: `shuttle flight needs a station at both ends` |
| 18 | Build a Research Station | p4 | Discard the matching City card. If all 6 are built, take one from anywhere | matches | actions: `build station spends the city card, ...`, `with all six stations built, building moves one and requires naming it` |
| 19 | Number of research stations | p1, p4 | 6. Extras are set aside | matches | `invariants` in every bot game (bot: `300 seeded random-legal-move games ...`) |
| 20 | Treat Disease | p4 | Remove 1 cube. If the colour is cured, remove all cubes of that colour | matches | actions: `treat removes one cube, ...`, `treat on a cured disease removes every cube` |
| 21 | Treat with several cured colours | p4 | One Treat per cured colour | matches | rulebook: `p4: cubes of several cured diseases in one city take one Treat per colour` |
| 22 | Eradication | p4, p6 | Removing the last cube of a cured disease eradicates it. Infecting an eradicated colour places no cube | matches | actions: `treating the last cube of a cured disease eradicates it`, `an eradicated disease never receives cubes again` |
| 23 | Share Knowledge | p4, p8 | Give or take the card matching the city you both stand in. Both must agree. It may be the other player's card you take | matches. The other player answers a consent prompt. | actions: `share knowledge: give the matching card after the other player agrees`, `... declining changes nothing ...`, `... only moves the card of the shared city ...` |
| 24 | Hand limit after a share | p4, p8 | The receiver over 7 discards or plays an Event immediately | matches | actions: `a share that pushes the receiver over the hand limit forces a discard` |
| 25 | Discover a Cure | p4, p8 | At any station, discard 5 City cards of one colour. The station's colour does not matter | matches | actions: `cure needs a station, five cards of one colour, and uses them`; rulebook: `p8: a cure may be discovered at any research station, whatever its colour` |
| 26 | Cure on a clean board | p4 | No cubes of the colour on the board means it is eradicated at once | matches | eventTags: `a cure on a clean board emits cure then eradicate`; roles: `Medic clears cured diseases ...` |
| 27 | Draw 2 and deck loss | p6, p7 | Draw 2 together. Fewer than 2 left when about to draw loses. Do not reshuffle | matches. Exactly 2 is a legal draw. | flow: `fewer than two player cards at the draw step loses the game` |
| 28 | Epidemic steps and order | p6 | 1 Increase, 2 Infect the bottom card with 3 cubes, 3 Intensify: reshuffle only the infection discard onto the deck | matches | flow: `an epidemic raises the rate, infects the bottom card with 3 cubes, ...`; eventTags: `an epidemic emits increase, infect (with its cubes) and intensify in that order` |
| 29 | Epidemic Infect on a city with cubes | p6 | Add only enough to reach 3, then outbreak | matches | flow: `an epidemic in a city that already has cubes fills it to 3 and then breaks out once` |
| 30 | Two epidemics at once | p6 | Do the three steps once, then again. The second Infect card is then the only card reshuffled | matches | flow: `a double epidemic resolves both in turn, ...` |
| 31 | Resolved epidemics | p6 | "After resolving any Epidemic cards, remove them from the game" | **fixed**. They were going to the player discard. | flow: `an epidemic raises the rate, ...` (asserts `removedFromGame`), `a double epidemic resolves both in turn, ...` |
| 32 | No replacement for an Epidemic | p6, p8 | Do not draw replacement cards | matches | rulebook: `p6: no replacement card is drawn for an Epidemic` |
| 33 | Epidemic, hand limit, infect order | p6 | Hand limit applies "after first resolving any Epidemic cards you may have drawn" | matches. Epidemics resolve, then the hand limit, then Infect Cities. This was one of the three flagged ambiguities, and the rulebook settles it as the engine had it. | flow: `drawing past the hand limit forces a discard after epidemics and before infection` |
| 34 | Hand limit | p6, p7 | Over 7 cards: discard or play Events down to 7. Only Player cards count | matches | flow: `drawing past the hand limit ...`, `two cards over the limit take two discards`, `an event card can be played instead of discarding` |
| 35 | Contingency Planner card and hand limit | p8 | The stored Event "does not count against his hand limit" | matches | rulebook: `p8: the Contingency Planner stored event does not count against her hand limit; event cards in hand do` |
| 36 | Infect Cities | p6 | Flip rate-many cards one at a time, 1 cube each. A 4th cube becomes an outbreak instead. Discard the card | matches | actions: `ending the turn draws two cards, infects, and passes the turn` |
| 37 | Infection rate track | p3, p6 | 2 2 2 3 3 4 4 | matches | flow: `the infection rate follows 2 2 2 3 3 4 4 and stops at the end of the track` |
| 38 | Outbreak and chain reactions | p7 | Marker +1. 1 cube on every connected city. A connected city at 3 outbreaks after the current one. No cube to cities that already outbroke while resolving the current card | matches | flow: `an outbreak chain spreads once per city and never re-triggers a city already in the chain`, `each outbreak cube is the outbreaking colour ...`; eventTags: `an outbreak chain emits outbreaks in resolution order ...` |
| 39 | Outbreak limit | p7 | The marker reaching the last space (8) loses | matches | flow: `the eighth outbreak loses the game` |
| 40 | Cube supply loss | p6, p7 | Not enough cubes of a colour "actually needed on the board" loses, in an epidemic, outbreak or infection | matches | flow: `running out of cubes of a colour loses the game`, `an outbreak that needs a cube from an empty supply loses` |
| 41 | Win | p7 | Win as soon as all 4 cures are discovered. Eradication not needed | matches | flow: `curing the fourth disease wins immediately, mid-turn`, `three cures is not a win` |
| 42 | Events: who and cost | p7 | Any player may play Events during a turn. Not an action. The player who plays one decides how it is used | matches | events: `events are free and can be played by any holder at any time outside a blocking decision`, `legalActions lists event plays for holders even off turn` |
| 43 | Events: timing | p7 | Any time "except in between drawing and resolving a card". After the first of two epidemics. The example forbids Airlift between an infection card and its outbreak, and allows it before the next card | **fixed**. The engine had windows before the epidemic Infect step and before each outbreak. | flow: `p7: no event may be played inside an epidemic or before an outbreak; ...`, `with two epidemics drawn together, events may be played after the first resolves and not before`, `an event window opens before each infection card only when someone holds a playable event` |
| 44 | Events: discard | p7 | After playing an Event card, discard it | matches | events: `events are free and can be played ...` |
| 45 | Events during an open prompt | p7 | "Any time" | intentional. Events cannot be played while a consent or Forecast prompt is open (decision 7). The holder answers first, then plays. Nothing in the base game is lost by waiting one prompt. | events: `events cannot be played while a consent request is open` |
| 46 | Shared knowledge (open or private hands) | p7 | Introductory (4 epidemics): hands face up. Standard and Heroic (5, 6): keep hands private. "Experienced groups may decide to play with open hands" | intentional. Hands are always open, which is the rulebook's own open-hands option for 5 and 6. Private hands would need `viewFor` to redact other hands, the draw events and the Share Knowledge options, and `GameView` has no field for a hidden hand's size. | robust: `hands are public: every viewer sees every hand and the stored event` |
| 47 | Discard piles | p7 | Either discard pile may be examined at any time | matches. Both are in every `GameView`. | actions: `viewFor hides decks and the rng, ...` |
| 48 | Contingency Planner | p8 | As an action, take an Event from anywhere in the player discard onto the role card. One at a time. Removed from the game when played | matches | roles: `Contingency Planner stores an event from the discard outside her hand and plays it once, removing it`; robust: `a stored Contingency Planner event counts as a playable event for opening windows` |
| 49 | Dispatcher moves | p8 | Move any pawn to a city with another pawn, or another player's pawn as if it were his own. His own cards pay. A Charter card must match the city the pawn leaves | matches | roles: `Dispatcher modes: drive, charter, shuttle, join; her own pawn needs no consent` |
| 50 | Dispatcher consent | p8 | "if its owner agrees" | matches. The owner answers a consent prompt. His own pawn needs none. | roles: `Dispatcher moves another pawn with its owner consent, using her own cards` |
| 51 | Dispatcher only moves | p8 | He may not direct other pawns to take other actions | matches. The only Dispatcher action is `dispatcherMove`. | roles: `only the Dispatcher can dispatch` |
| 52 | Dispatcher and the Operations Expert move | p8 | The Dispatcher may not use the OE's special move on the OE's pawn | matches | rulebook: `p8: the Dispatcher cannot use the Operations Expert move on her pawn` |
| 53 | Medic Treat | p8 | Removes all cubes of the colour, not 1 | matches | roles: `Medic treat removes every cube of the colour in one action` |
| 54 | Medic automatic removal | p8 | For a cured disease, removes all its cubes by entering or being in a city, free, on other players' turns too (Dispatcher, Airlift) | matches | roles: `Medic clears cured diseases for free on arrival and when a cure is found beneath him`; rulebook: `p8: the Medic clears a cured disease when Airlifted on another player's turn` |
| 55 | Medic prevention | p8 | Prevents placing cubes (and outbreaks) of cured diseases in his location | matches | roles: `Medic prevents cubes of a cured disease in his city but not of an uncured one` |
| 56 | Operations Expert build | p8 | Builds in his city without discarding a City card | matches | roles: `Operations Expert builds a station without a card` |
| 57 | Operations Expert move | p8 | Once per turn, from a research station to any city, discarding any City card | matches | roles: `Operations Expert moves from a station to any city by discarding any card, once a turn`, `opsMove is unavailable to roles without the ability` |
| 58 | Quarantine Specialist radius | p8 | Prevents outbreaks and cube placement in her city and all connected cities | matches | roles: `Quarantine Specialist blocks cubes in her city and its neighbours, and so blocks outbreaks there` |
| 59 | Quarantine Specialist and setup | p8 | She does not affect cubes placed during setup | matches | rulebook: `p8: the Quarantine Specialist does not affect cubes placed during setup` |
| 60 | Researcher | p8 | May give any City card to a player in her city. The transfer must be from her hand. It may happen on either player's turn. Overlooked rules: on your turn you may take any City card from the Researcher | matches. This was a flagged ambiguity, and p8 settles it as the engine had it. Taking from the Researcher needs no city match. Taking from anyone else does. | roles: `Researcher can hand over any city card, and any player may take any city card from the Researcher`, `without the Researcher only the card of the shared city moves, in either direction` |
| 61 | Scientist | p8 | Needs only 4 cards to cure | matches | roles: `Scientist cures with four cards` |
| 62 | Government Grant | card | Add 1 station to any city, no City card needed | matches. With all 6 built it moves one, like Build. | events: `Government Grant builds a station anywhere without a card, or moves one when all six stand` |
| 63 | Forecast | card | Draw, look at and rearrange the top 6 infection cards, put them back on top | matches | events: `Forecast lets the player reorder the top six infection cards and nothing else`, `Forecast played inside an infection window returns to that window ...` |
| 64 | Airlift | card | Move any 1 pawn to any city. Get permission before moving another player's pawn | matches | events: `Airlift moves any pawn; another player's pawn needs that player to agree` |
| 65 | Resilient Population | card | Remove any 1 card in the infection discard from the game. May be played between the Infect and Intensify steps of an epidemic | **fixed** (the mid-epidemic window) | events: `Resilient Population removes a chosen card of the infection discard from the game`; flow: `Resilient Population, and only it, may be played between an epidemic Infect and Intensify` |
| 66 | One Quiet Night | card | Skip the next Infect Cities step | matches. This was a flagged ambiguity. Played between infection cards (allowed by p7), the step already under way finishes, and the next player's step is skipped, because a step in progress is not the "next" one. It never skips an epidemic's Infect step, which is not an Infect Cities step. | events: `One Quiet Night skips the next infect step only, and never an epidemic infect`; rulebook: `One Quiet Night played between infection cards skips the next Infect Cities step, not the rest of this one` |

## The three flagged ambiguities

1. **Researcher card taking.** p8 is explicit. "On your turn, you may take *any* City card *from* the Researcher (only), if you are both in the same city", and the transfer "can occur on either player's turn". The engine already did this (row 60).
2. **Epidemic draw and hand limit order.** p6: the hand limit applies "after first resolving any Epidemic cards you may have drawn". The engine already did this (row 33).
3. **One Quiet Night timing.** The rulebook gives no example. The card says "skip the next Infect Cities step". The engine applies it to the next step that starts, never the rest of a step under way (row 66).

A fourth, the first player, was also open. p3 settles it, and it is fixed (row 10).

## Second pass: role pages and event timing (hub build)

The p8 role pages and the p7 event rules were re-read against the engine for the hub release. No deviation was found, so no rule code changed. Each ability now has its own test in `test/engine/roleAbilities.test.ts`, named after the rulebook sentence it pins:

| Role | Ability (p8) | Status | Test |
|---|---|---|---|
| Contingency Planner | Takes an Event from anywhere in the discard, as an action | matches | `Contingency Planner: as an action, takes an Event card from anywhere in the Player Discard Pile` |
| Contingency Planner | One stored Event at a time | matches | `Contingency Planner: only 1 Event card can be on the role card at a time` |
| Contingency Planner | The stored Event is outside the hand limit | matches | `Contingency Planner: the stored event does not count against the hand limit` |
| Contingency Planner | The stored Event is removed from the game when played | matches | `Contingency Planner: the stored event is removed from the game when played` |
| Dispatcher | Moves any pawn, with its owner's consent, to a city holding another pawn | matches | `Dispatcher: moves any pawn, if its owner agrees, to any city containing another pawn` |
| Dispatcher | Moves another pawn as his own, paying from his own hand; a Charter card matches the city the pawn leaves | matches | `Dispatcher: moves another player's pawn as if it were his own, discarding from his own hand, with consent` |
| Dispatcher | Cannot use the Operations Expert move on her pawn | matches | `Dispatcher: may not use the Operations Expert's special move on the Operations Expert's pawn` |
| Medic | Treat removes all cubes of one colour | matches | `Medic: Treat Disease removes all cubes of one colour` |
| Medic | Removes cured cubes on entering, on other players' turns too | matches | `Medic: removes cured cubes for free on entering a city, even when moved on another player's turn` |
| Medic | Removes cured cubes where he stands when the cure is found | matches | `Medic: removes cured cubes from the city he is in when the cure is discovered` |
| Medic | Prevents cubes and outbreaks of cured diseases in his city | matches | `Medic: prevents placing cubes and outbreaks of cured diseases in his location` |
| Operations Expert | Builds without a City card | matches | `Operations Expert: builds a research station in his city without discarding a City card` |
| Operations Expert | Once per turn, station to any city for any City card | matches | `Operations Expert: once per turn, moves from a research station to any city by discarding any City card` |
| Quarantine Specialist | Prevents cubes and outbreaks in her city and every connected city | matches | `Quarantine Specialist: prevents outbreaks and cube placement in her city and all connected cities` |
| Quarantine Specialist | Does not affect setup cubes | matches | `Quarantine Specialist: does not affect cubes placed during setup` |
| Researcher | Gives any City card from her hand | matches | `Researcher: gives any City card from her hand to a player in the same city` |
| Researcher | Another player may take any City card from her on that player's turn | matches | `Researcher: on another player's turn, that player may take any City card from her` |
| Researcher | The free transfer only leaves her hand | matches | `Researcher: the free transfer is only from her hand, never into it` |
| Scientist | Cures with 4 cards, not 5 | matches | `Scientist: needs only 4 City cards of one colour to Discover a Cure` |

Event timing (p7, "Event cards can be played at any time, except in between drawing and resolving a card") is pinned by `test/engine/eventTiming.test.ts`. For each of the five events, held in hand or stored by the Contingency Planner, a player who is not taking the turn is offered the card by `legalActions` and `reduce` accepts it at each of these moments: off turn before any action, mid-actions, during the hand-limit discard, in the infection window before the first and between infection cards, and between two epidemics drawn together (Resilient Population is skipped there because Intensify has just emptied the infection discard). The same file pins the refusals: nothing but Resilient Population between an epidemic's Infect and Intensify, no window between drawing an epidemic and resolving it, and no event while a Forecast or consent prompt is open. Only the holder may play a card; p7 says "the player who plays an Event card decides how it is used", and the engine keeps `owner === actor`.

Setup difficulty (p3 step 5: Introductory 4, Standard 5, Heroic 6 Epidemic cards) is `epidemicsFor(difficulty)` in `src/engine/setup.ts`, pinned by `test/engine/base.test.ts`. Games are dealt from a crypto random seed unless a test passes `seed`.