# DNUP

A multiplayer table for two to five players in the Harbor Lights theme. Each card half prints its number upright and upside down, the active half is lit in its value colour and the half it rotates to is dark, and a bar marks 6 and 9.

## Run

Run `npm run dev` from this folder and open http://localhost:8957. Create a table and share its four-letter room code. Other players join with their own browser tabs or devices. Refresh resumes your seat. Local rooms live in memory and disappear when the server stops. The Cloudflare Worker transport persists room state in a Durable Object.

Run `npm test` for the engine tests. Run `node test/transport-smoke.mjs http://localhost:8957 3` from this folder against the running server for room authentication, reconnect, command rejection, and private-deck checks.

## Deck limitation

The supplied `rules_en.pdf` contains the rules but no complete inventory of paired values and player-count removal marks. The user authorized a clearly labeled provisional deck. Its 40 value pairs and removal groups are synthetic. It deals 24, 30, 36, or 40 cards at two, three, four, or five players. These counts and pairs are not claimed to match the physical deck.

The lobby and table display the limitation. A host can paste an official inventory into the lobby to replace it. Each JSON card has `id`, `values: [top, bottom]`, `minPlayers`, and `start`. Exactly one retained card must be the starred 1/5. Each count must deal evenly. Imported data is host-supplied and is not automatically certified as official.

## Rules and decisions

The engine follows the supplied two-page rulebook. The [publisher FAQ](https://www.dnup.game/en/how-to-play/) confirms that the starred 1/5 need not be played first, a player's own two-player areas can clash and prevent an empty-hand win, taking still targets an opponent, and reaching four tokens ends the game immediately.

At two players, the starter begins in Area 2, then the other player takes Area 1 and Area 2. Each area discards its own old set at the start of its next turn. A self-clash returns cards before the win check. Two round wins end the game.

At three to five players, the first empty hand earns two tokens and is skipped for the rest of the round. Their set stays on the table. If beaten, it is discarded. The second empty hand earns one token and ends the round. A player reaching four tokens wins immediately.

The server clears a previous set when it advances into that player's turn, before accepting their next command. This implements the mandatory discard step without an extra click. Dealing randomizes both card order and initial orientation. No individual card can be rotated independently.

## Structure

`src/engine.js` owns player hands, orientation, areas, scores, and transitions. Commands apply to a copy and commit only on success. `view` returns only the requesting player's hand and detached public values. `src/deck.js` holds the replaceable provisional inventory. The transport is copied from the existing Coup table. The public interface sends commands and renders the private view.

Tests cover setup at every count, deck import, atomic command rejection, private views, subset plays, same-size conflicts, rotated returns, opponent-only add and take, mandatory discard, both scoring positions, immediate victory, two-player turn order and self-clashes, and full-game card conservation.
