# The Gang

A plain multiplayer rules table for three to ten players. No artwork, theme, prototypes, or hub changes are included.

Run `npm run dev` from this folder and open `http://localhost:8958`. No dependency install is needed for the local Node server. Create a table, share its code, and join from separate browsers or devices. Each tab stores its own seat token in session storage. Refresh resumes the seat. Local rooms stay in memory and close when the server stops.

Run `node --test test/engine.test.js test/deluxe.test.js test/worker.test.js` for the behavioral engine checks. `npm test` runs the same files where the shell expands the glob, which Windows shells do not. Cloudflare development and deployment use the included Worker and Durable Object configuration. Install the declared Wrangler dependency before using `npm run dev:cloudflare`. No deployment was performed.

## Modules

The lobby defaults to the base game. The host can select More Players, Jokers, Tools, and Extra Vaults, and the Deluxe settings listed below. More Players is required for seven to ten seats. Seven, eight, nine, and ten players use one, two, two, and three exit chips respectively.

The supplied Deluxe rulebook gives ten tools and four effects but does not give their multiplicities. The user approved a labeled provisional mix of three Goggles, three Lock Picks, two Smoke Grenades, and two Burner Phones. This enables Tools without pretending those counts match the physical deck. The host can replace it with a ten-entry JSON inventory of `goggles`, `lockpick`, `smoke`, and `phone`. All four tool effects and ten Burner Phone specialists are implemented.

Extra Vaults adds a five-success target and a five-card vault deck, with three blanks, a yellow lock, and an orange lock. A revealed lock applies to the next heist only.

## Deluxe settings

Every setting is off by default. The engine exports them as `SETTINGS` so a lobby can render the list without knowing the rules.

| Setting | Choices |
| --- | --- |
| Difficulty mode | Base, Advanced, Professional, Master Thief |
| Card stack order | In order from 1 to 10, or shuffled |
| Exit chips | Standard, Mastermind, Mega Mastermind, Easier |
| The Dealer | Off, Variant 1, Variant 2, Variant 3 |
| Poker variant | Texas Hold'em, Omaha, Seven Card Stud, Banana Split, Vote of Change |

Advanced mode plays the first heist plain. A success reveals a challenge card for the next heist and a failure reveals a specialist card. Professional adds one random challenge for the whole game. Master Thief keeps two challenges active, has no specialists, and loses at two alarms. All ten challenge cards and all ten specialist cards are implemented.

The Dealer works with Hold'em and Omaha. A table that could need more than the 52 cards is refused at the start with the reason. Seven Card Stud seats at most seven players.

Where the rulebook leaves a combination open, `SOURCE_NOTES.md` records the rule the engine applies. `ARCHITECTURE.md` lists every action, pending decision and view field.

## Online controls

Read your pocket cards and select Ready before chip play. This gives every player a chance to use an immediate Burner Phone specialist before the first chip round. Chip rounds advance as soon as every required star chip and exit chip has been claimed. Return your current chip before taking another of the same kind. A locked chip cannot be returned or stolen.

Showdown reveals proceed in ascending red-chip order. Use Lock Pick or Smoke immediately before your own reveal. Players with exits do not reveal and are excluded from the hand-order check. True ties can appear in any chip order. Equal zero-star chips are not ordered relative to one another.

Joker replacements pause for the owner to choose privately. Community alternatives are visibly grouped by position. The evaluator uses at most one card from each position. Informant recipients choose their own card, and only the nominated viewer receives that information. Coordinator choices move simultaneously. Con Artist waits until everyone acknowledges their original pocket and mixes only those cards.

The interface does not provide unrestricted chat. The rules still depend on players following the printed communication restrictions in any external conversation.

## Verification

The engine suite covers poker categories and kickers, ace-low straights, board-only ties, community alternatives, chip stealing and release, More Players counts, exit completion, pocket privacy, Joker replacement and redraw, Tools inventory validation, every Burner Phone specialist, one-use tools, vault locks, wins and losses, and complete five-success games at every player count from three through ten. The Deluxe suite covers each challenge card, exit variant, dealer variant, poker variant and difficulty mode, and plays random full games across the allowed mode, dealer and variant combinations at three to ten players.

Run the repository task's live transport check against a running server:

```sh
node test/transport-smoke.mjs http://localhost:8958 3
```

Browser QA is tracked by the parent task. Engine tests and transport checks do not by themselves verify the visual interface.
