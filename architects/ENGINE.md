# Architects engine contract

The engine owns a plain JSON state. A reducer clones that state, validates a complete command, and returns the next state. A rejected command leaves the original state unchanged. This was chosen over mutable game objects because commands can be replayed, persisted, and tested without a server.

Mechanical IDs live in `src/content.js`. Display names and artwork belong to a later theme. The engine never interprets a display label. `getPlayerView` hides decks, draft choices, and other players' building hands.

The supplied PDFs do not provide complete printed card faces. `createGame` rejects a missing or incomplete standard content pack. An explicit `scenario: true` pack is supported for executable examples and tests, and is marked as a scenario in state. It is not the standard deck. Standard packs require 40 building cards, 40 apprentice cards, 10 double-sided market cards, and 11 reward cards. Content authoring remains necessary before a faithful standard game can start.

Base multiplayer worker actions are implemented for 2-5 players. Cards use a validated effect vocabulary. Unsupported effects, expansion mechanics, or powers cause errors rather than silently doing nothing. The PDF appendices include expansion content whose rulebooks were not supplied. That content is reference material, not enabled mechanics. Solo and two-player bot rules are not included in the supplied rulebook appendix and are not implemented.

API exports are `createGame(playerIds, options)`, `applyAction(state, playerId, command)`, `getPlayerView(state, playerId)`, `scoreGame(state)`, and `assertInvariants(state)`. `options.pack` is mandatory. `options.seed` is a nonzero unsigned integer. `options.profiles` optionally maps player IDs to supported profile IDs. By default all players use standard setup.

Commands during drafting are `{type:'draft', cardId}`. Each player keeps one card and passes the rest left, for three passes. During play use `{type:'place', location, ...}` or `{type:'retrieve', location}` if you have no available workers. `discardApprentices` may accompany a place command. When a turn ends above the hand limit, use `{type:'discard', cardIds}`. Card choices are supplied in a command's `choices` array, consumed in effect order. Resource substitution for Therese uses `payment` in each relevant cost-bearing subcommand. Every supplied payment must exactly equal the required cost after substitutions.

Locations are `forest`, `quarry`, `mines`, `silversmith`, `storehouse`, `workshop`, `town-centre`, `tax-stand`, `guardhouse`, `black-market`, and `guildhall`. Mines requires `resource:'clay'|'gold'`. Storehouse takes `actions:[{type:'virtue'|'marble',payment:{...}}|{type:'trade',apprenticeId}]`. Workshop takes `mode:'plans'|'hire'`, and hiring takes `row:0|1`, `column:0..3`. Town Centre takes `captures:[{location,playerId}]`. Guardhouse takes `actions:[{type:'imprison'|'release-prison'|'release-captured'|'pay-debt',method?:'silver'|'debt'}]`. Black Market takes `slot:0|1|2`, and middle market takes `mode:'hire'|'plans'`; plans enters the private choice phase described below. Guildhall takes `mode:'build',cardId` or `mode:'cathedral',discardId,payment`.

At the end of play the phase is `endgame`. Each player resolves their own constructed buildings in a chosen order with `{type:'resolve-endgame',order:[buildingIds],choices:[...]}`. After all players resolve effects, scores and shared winners are recorded. Endgame apprentice abilities and virtue overflow remain active. `scoreGame` reads the resulting values and never re-executes effects.

Pack building schema is `{id,cost,skills,virtue,points,effects,endEffects}`. Apprentice schema is `{id,skills,virtue,modifiers,trades,triggers}`. Modifiers include `workers:{location:amount}`, `hireDiscount`, `captureDiscount`, `guardhouseDiscount`, `marketDiscount`, `taxVirtueReduction`, and `marketVirtueReduction`. Trades are `{id,cost,gain,virtue}`. Triggers map `place:<location>`, `build`, `cathedral`, `gain-marble`, `gain-debt`, `pay-debt`, `imprison`, or `reset` to arrays of supported effects. Reset effects may have `condition:'no-prison'`.

Effects use `kind` with `gain`, `virtue`, `debt`, `draw`, `destroy-debt`, `pay-debt`, `release-prison`, `release-captured`, `imprison`, `capture`, `hire`, `reward`, `discard-apprentice`, `library`, `choose-resource`, `guildhall`, `score`, or `virtue-metric`. `score` and `virtue-metric` take `metric`, `divisor`, and optional `multiplier`; supported metrics are resources, buildings, paid-debts, unpaid-debts, captured-workers, cathedral-level, and skill counts. Resource-majority and cathedral-majority bonuses use `majority` with `metric`, `amount`, and `reward:'points'|'virtue'`. The content module lists the exact validation contract.

Source checks use ArchitectsRulebook_4web.pdf pages 4-18 and 20. Board images on pages 13, 15, 16, and 18 were inspected for guildhall capacities, cathedral costs, and virtue scoring. Guildhall capacities are 13, 16, 20, 24 for 2, 3, 4, 5 players. Cathedral capacity is 5,4,3,2,1 and level points are 2,4,7,12,20. No rule facts were taken from PDF instructions about software or websites.

## Verified coverage and limits

The 40 Node tests cover full scenario games from setup to scoring at every supported player count, as well as the source's 38-point scoring example. Other tests cover investment formulas, drafting, hiring and skipping, taxes, captures, ordered Guardhouse actions, private choices, skill requirements, construction, Cathedral capacity and costs, worker fallback, optional abilities, hand limits, final turns, rejection without state mutation, and worker/card conservation.

The executable effect vocabulary is a subset of the reference appendix. In particular it does not implement Influence, Tools, Adornments, Wonders, Donations, Contributions, the Artisan, Princess, Profiteer, bot turns, or cooperative scenarios. It also does not yet encode every base Building effect, including draw-three-keep-one selection as a card effect. Ambiguous source descriptions such as Lighthouse are not executable definitions. Such cards must not be presented as supported executable definitions. Unsupported operations are rejected by pack validation.

Supported variable powers are Ada, Bertha, Caroline, Clovis, Emma, Fara, Frederick, Guntram, Rudolf, and Therese. All other IDs are rejected. The complete 22-power reference catalog is separate from this supported subset.

Two source issues remain explicit. First, page17 says the players with the most imprisoned workers receive a debt, without exempting an all-zero tie. This engine uses that literal reading, and tests that all tied players receive one debt. It is a documented interpretation, not a verified clarification. Second, the supplied source does not explain the left market display at the exact reset that flips the last Small Market card. Rather than invent a recycling convention, the engine rejects a command that would cause that exhaustion. This is a known limit on long scenarios, and a verified clarification is needed to complete that edge case. Normal earlier resets are implemented and tested.

The initial right market has the board-printed bundle of two Marble, one Stone, and one Wood, visually inspected in the page4 setup diagram. All ten market cards initially remain in the left pile. Page12's one-Gold, one-Stone, two-Wood example is a later card display, not the initial board bundle.

The phase sequence includes `draft`, `play`, `market-choice`, `reset`, `discard`, `endgame`, and `finished`. Middle-market plans enter `market-choice` and privately reveal five cards. The player then submits `{type:'choose-market-plan',cardId}`.

When a reset is triggered, the triggering action finishes first. Market workers enter Prison and market cards refresh. Each player then sends `{type:'resolve-reset',order:[apprenticeIds],choices:[...],faraRelease:0|1}`. Omit `order` to use held-apprentice order. Only apprentices with reset triggers belong in that order. Optional prison releases consume a numeric choice. Fara may release zero or one. Prison penalties follow all player abilities. The original turn then resumes hand-limit and final-round checks.

Any command that gains overflow virtue may include `overflowDebtPolicy:'maximum'` to destroy as many debts as possible. The default declines destruction. For partial decisions, `overflowDebtChoices:[n,...]` supplies counts in overflow event order. Counts cannot exceed either the overflow or the unpaid debts. These decisions never count as debt payment.

Use `{type:'discard-apprentices',cardIds:[...]}` outside drafting to discard hired apprentices, including outside your turn. This command does not consume a turn.

Optional `hire`, `release-prison`, and `destroy-debt` effects set `optional:true`. A hire consumes a position choice or null. The other two consume a numeric count. Unknown effect kinds and unknown effect properties are rejected. Reward cards are restricted to automatic effects because their face is not known before the triggering action.

`options.startingPlayer` selects a starting player when integrating with a host. If omitted, the seeded generator selects one. Starting Silver follows clockwise order from that player.

Run `npm test` with Node22 or newer. There is no UI, network transport, hosting configuration, or deployment command.


Player IDs use 1-64 letters, digits, underscores, or hyphens, starting with a letter or digit. The reserved IDs constructor, prototype, and __proto__ are rejected. Only pack, seed, profiles, and startingPlayer setup options are accepted. Expansion or other unknown options fail explicitly.


Automatic `gain`, `virtue`, `draw`, and `release-prison` effects may set `target:'all'`. Conditions `no-prison` and `prison-at-least-three` apply separately to each recipient. This vocabulary can encode Abbey, Studio, Pillar, Monument, and Watchtower effects once their full printed card faces are supplied. Monument's printed owner virtue and its all-player virtue effect remain separate so the owner gains the stated total.

Players may independently send `{type:'set-overflow-policy',policy:'none'|'maximum'}` without consuming a turn. This controls optional debt destruction when another player's automatic effect grants them overflow virtue. An acting player's command policy never controls a rival's destruction choice. The default policy declines destruction.

Metrics also include `basic-resources`, which sums Wood, Stone, and Clay before applying a divisor, and `skill-sets`, which takes the minimum of the three skill counts. This supports Trading Post and the Dormitory/Storehouse skill-set effects.

An effect `{kind:'choice',options:[effectLists...]}` consumes a zero-based branch index from `choices`. An effect `{kind:'place',location:'mines'}` consumes a normal placement command for that fixed open location. It spends an additional available worker and resolves the full location action. Closed-location extra placements are rejected; `guildhall` has its own supported effect kind. These fields permit explicit base-card branch and extra-placement definitions, without executing text or accepting expansion locations.
