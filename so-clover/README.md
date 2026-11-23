# So Clover! prototypes

One cooperative online game with a bright Herbarium look: white page, lime clover, one stylesheet (`public/style.css`).

## Run locally

Run Node.js 22 or newer from this folder.

~~~sh
npm run dev
~~~

The local server needs no package installation. Create a table and share its four-letter room code. Join in separate tabs to take separate seats. The game supports three to six players. Each tab keeps its own seat in session storage. Reloading restores that seat while the local server remains running.

Players on the same network use this computer's LAN address and port 8947. Public internet play needs a deployment or an existing network route. Local room state is held in memory. Restarting the server closes those rooms. The hosted Cloudflare Worker uses Durable Object storage.

## Play

Everyone receives four private keyword cards. The board's top, right, bottom, and left edges each have a pair of words. Write one clue for each pair, then seal the clues. Everyone writes at the same time.

When all players finish, the first player becomes the silent Spectator. Their four cards are shuffled with a decoy. Other players select or drag cards into the clover's four spaces. Rotate placed cards with the curved-arrow button. A selected pool card can also be rotated before placing it. To move a placed card, remove it and choose it from the pool again. Keyboard users can select a pool card, then select an empty board space.

All guessing players can arrange cards. The player to the Spectator's left submits the team's final arrangement. The server checks placements. Correct cards stay fixed after an incorrect first attempt, while incorrect cards return to the pool. A perfect first attempt scores six. The final attempt scores one point for each correct card. The Spectator or host advances to the next clover. Every player is Spectator once.

The host can choose one, two, or three decoy cards. One is the original game. Additional decoys implement the rulebook's extra challenge.

## Source data and assumptions

The user-supplied so-clover.pdf provides the rules. Its extracted text is retained as rules.txt.

The user-supplied So_Clover_Wordlist.xlsx supplies all 220 grouped cards. Columns D:G preserve Top, Right, Bottom, and Left edge words. The cards contain 880 word occurrences and 877 distinct words. The workbook's separately sorted word list is retained in words.json. Card groupings are retained in cards.json and src/cards.js. wordlist-provenance.json records the source path and extracted ranges. The source workbook is unchanged.

Cards and rotations are dealt at random without replacement. Each card gets an opaque random identity so candidate identifiers cannot reveal its original position or whether it is a decoy. Before the reveal, player views contain neither the solution nor another player's private clue board.

The supplied rules let the group choose the first Spectator. This prototype starts with the first seat, then follows seating order. The server checks exact card position and rotation. The card set has unique edge patterns, so this identifies the original outside keyword pairs.

The table judges clue meaning. Compounds, names, acronyms, numbers, and onomatopoeia are allowed. The server rejects empty clues, more than 40 characters, line breaks, and a clue that exactly repeats either keyword in its pair. It does not judge word families, translations, or invented words. Spectators cannot edit the reconstruction. Their in-app chat control is disabled during their puzzle. Your group must also enforce silence in voice or other channels.

The Record of Legends is represented by the final score and per-player clover totals. A permanent score archive is not implemented in the in-memory local server.

## Verify

~~~sh
npm test
node test/transport-smoke.mjs
~~~

The 17 engine tests cover the supplied card catalog, clockwise rotation, hidden views, simultaneous readiness, clue constraints, Spectator permissions, shared placement, both scoring attempts, complete-game totals, and reset behavior.

The transport test expects the local server at port 8947. It creates three clients, writes private clues, reconstructs all three clovers through authenticated WebSockets, checks the full 18-point game, and verifies seat resume. Set BASE to another server origin if needed.


## Clover interaction revision

Open /?demo=1 to try a clover without a room. The practice puzzle uses a separate original five-card word set. It never connects to a multiplayer room or reveals any live puzzle.

Each keyword card displays all four edge words. Four clue words sit directly on the clover's leaves. Card faces can turn clockwise or counterclockwise, and moving a placed card onto another placed card swaps their positions. Either drag a card or select it and click a destination. Fixed correct cards remain locked after the first submitted attempt.

Turn clover left/right rotates the whole clover in your own view. The cards and leaf clues turn together. This viewing preference never changes the logical solution, moves another player's screen, or grants the Spectator editing rights. Actual card placements and rotations still synchronize through the authoritative room engine.

Card movement and quarter-turn animation use the previous card's keyed position and orientation across room redraws. The reduced-motion system setting and the animations button in the top bar disable these effects. Typing a private clue writes it onto the matching leaf immediately.

The landing page contains the game name, a relevant clover illustration, room controls, Practice, and the legal pill at the bottom. In a room, the top bar holds sound, animations, rules, the host menu (decoy cards, new game), Copy invite and Exit. Players, Chat and Log sit in the right sidebar. Each player picks a colour in the lobby. The full 220 workbook card groupings remain unchanged.

Verification after this revision passed 20 deterministic engine tests and JavaScript syntax checks. Parent host/browser verification is separate; no screenshot claim is made here.

## Published Worker

Live game: https://so-clover.beancryptomogul.workers.dev/

This version uses the approved default presentation and one persistent Durable Object per room. `npm run deploy` publishes this game independently. Root release checks passed all 87 selected rules tests and real remote room flows. Local-only server room persistence differs from the hosted Durable Object adapter.
