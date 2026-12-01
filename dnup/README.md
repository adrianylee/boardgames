# DNUP

A multiplayer table for two to five players. Each card shows its active number large in the top left corner, with the number on the other end in a badge beneath it. The same pair is printed upside down in the opposite corner, so a card reads from across the table. A bar marks 6 and 9. Your hand is sorted by the active number. The site shell follows the house layout: Create and Join tabs, `/?room=ABCD` invite links, a lobby, and a top bar with Copy invite, theme, sound, rules and leave.

## Run

Run `npm run dev` from this folder and open http://localhost:8957. Create a table and share its four-letter room code. Other players join with their own browser tabs or devices. Refresh resumes your seat. Local rooms live in memory and disappear when the server stops. The Cloudflare Worker transport persists room state in a Durable Object.

Run `npm test` for the engine tests. Run `node test/transport-smoke.mjs http://localhost:8957 3` from this folder against the running server for room authentication, reconnect, command rejection, and private-deck checks.

## Deck

`src/deck.js` lists all 40 cards with the fewest players each is used at. 26 cards have no removal symbol, 4 join at three players, 6 at four, and 4 at five. That deals 26, 30, 36 or 40 cards, which is 13, 10, 9 or 8 per player. The list comes from a community transcription of the published deck by player count. Its number totals match the transcription at every count, and every pair in the rulebook examples appears in it. The engine test asserts the hand sizes and the per-number totals at each count.

## Rules and decisions

The engine follows the supplied two-page rulebook. The [publisher FAQ](https://www.dnup.game/en/how-to-play/) confirms that the starred 1/5 need not be played first, a player's own two-player areas can clash and prevent an empty-hand win, taking still targets an opponent, and reaching four tokens ends the game immediately.

At two players, the starter begins in Area 2, then the other player takes Area 1 and Area 2. Each area discards its own old set at the start of its next turn. A self-clash returns cards before the win check. Two round wins end the game.

At three to five players, the first empty hand earns two tokens and is skipped for the rest of the round. Their set stays on the table. If beaten, it is discarded. The second empty hand earns one token and ends the round. A player reaching four tokens wins immediately.

The server clears a previous set when it advances into that player's turn, before accepting their next command. This implements the mandatory discard step without an extra click. Dealing randomizes both card order and initial orientation. No individual card can be rotated independently.

## Structure

`src/engine.js` owns player hands, orientation, areas, scores, and transitions. Commands apply to a copy and commit only on success. `view` returns only the requesting player's hand and detached public values. `src/deck.js` holds the card list. The transport is copied from the existing Coup table. The public interface sends commands and renders the private view.

Tests cover the deck and number totals at every count, atomic command rejection, private views, subset plays, same-size conflicts, rotated returns, opponent-only add and take, mandatory discard, both scoring positions, immediate victory, two-player turn order and self-clashes, and full-game card conservation.
