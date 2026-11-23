# Coup

An online table for Coup, two to six players, on one authoritative room engine.

## Look

The table has one look, Cold War Dossier, taken from prototypes/2-cold-war-dossier.html. Rivals are pinned to a corkboard as mugshot polaroids with their influence as sealed manila folders. Your own influence sits in a desk drawer as full dossiers, with your seven operations as index cards beside them. The centre is a green blotter with a rotary-dial console that carries every prompt: claims, challenges, blocks, proofs and losses. Coins are microfilm canisters that fly between the treasury tray and the players. A red string joins the actor and the target of a targeted action. A challenged claimant is lit by a swinging desk lamp. The court record types out on a teletype tape, and table chat runs as intercepted cables above the wire. Fonts are Stardos Stencil, Special Elite and Courier Prime. All portraits, mugshots and props are original inline SVG and CSS.

The landing page is an open case folder with the enlistment form. The lobby pins the joined agents to the corkboard beside the roster and the field manual. A nudge shakes the waiting player's screen with a bell and shows a slip in the bottom-right corner. Settings hold reduced motion and the nudge bell.

## Run locally

From this folder, run:

~~~sh
npm run dev
~~~

Node 22 or newer is sufficient. No install is needed for local hosting. Open http://localhost:8946. Create a court, share its code, and have rivals join from independent browser tabs or devices. A browser tab retains its own seat in session storage. Refresh resumes that seat.

The server listens on all interfaces. Players on your local network use this computer's LAN IP with port 8946, then enter the room code. Localhost links work on the hosting computer only. No public hosting is configured. Local rooms are held in memory and close when the server restarts. Empty rooms expire after 30 minutes.

For Cloudflare development, install the local development dependency with npm install, then run npm run dev:cloudflare. The Worker uses one SQLite Durable Object per room and persists room state. Deploy with npm run deploy; the live table is https://coup.beancryptomogul.workers.dev/

## Play

Invite two to six players. The host starts the game. Each player receives two private influences. Coins, revealed influences, and the court record are public.

On your turn, choose an action and press its declaration button. Targeted actions also require a living rival. Character actions allow every rival to accept or challenge before the counteraction window opens. A challenged player can prove a matching face-down role or concede. The loser selects an influence to reveal. A proved role returns to the deck and is replaced immediately.

For a block, all other living players receive a fresh opportunity to challenge. Accepting a claim is final for that window. Responses are explicit, with no timeout, so reconnecting players can continue their decisions.

The interface supports income, foreign aid, tax, steal, assassination, exchange, forced coups at ten coins, elimination, and rematches. The previous winner starts a rematch. The opening host starts the first game. A two-player game gives the starter one coin. The optional two-player draft variant is available in the lobby.

## Rules source and decisions

The supplied r131357.pdf contains the full five-role base game. No printed game components are missing for this implementation. Role names are unchanged. All portraits, typography treatments, interface layouts, and animations are original vector or CSS artwork. Reformation is not included.

The supplied edition explicitly refunds the cost of an action whose character claim is successfully challenged. This implementation follows that text. An assassination that is blocked still costs three coins. Newer editions or house rules can differ.

The supplied general rule returns an eliminated player's coins to the treasury immediately. Its example later describes stealing coins from a just-eliminated player, which conflicts with that general rule. This implementation follows the general rule. There are no coins to steal after that player's elimination.

The two-player draft variant's four unchosen cards from each personal five-role set are excluded from play. The third five-role set supplies each player's second card and the three-card court deck, as specified.

Challenge and block opportunities are serialized into separate windows. The first valid challenge starts resolution. The court uses explicit passes rather than real-time reaction deadlines. This is a timing adaptation for online play.

## Verification

Run npm test for deterministic engine checks. The test suite covers hidden influences, two-player setup and draft, forced Coup, refunds, block challenges, correct proof replacement, private exchange, double-influence assassination losses, illegal actions, and complete games at every player count from two to six.

Run node test/transport-smoke.mjs against a running server. Set BASE to another origin if required. This script creates independent clients, verifies hidden influences, makes a move, tests challenge and influence loss, and resumes a seat.

Browser and transport results are reported by the parent task. Engine tests alone do not prove live browser behavior.
