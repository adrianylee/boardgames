# Pandemic: wire protocol

Authoritative sources: `src/room/room.ts` (`view`, rules of the lobby and table) and `src/worker.ts` (HTTP and socket). The engine (`src/engine/base.ts`) owns game rules. The server holds all state. The client renders `state` and sends intents. Never compute rules on the client; `state.game.options` already lists every legal action for the viewer.

## HTTP (JSON, all `POST`)

| Route | Body | Result |
| --- | --- | --- |
| `/api/create` | `{ name }` | `{ code, id, token }`. Name 1-20 chars, else 400 `{error}` |
| `/api/:CODE/join` | `{ name }` | `{ code, id, token }`. 400 when full, started or the name is taken, 404 for an unknown code |
| `/api/:CODE/resume` | `{ token }` | `{ code, id, token }` or 403 when the seat is gone |

Codes are 4 capital letters. Tokens are stored hashed on the server. Keep `{ id, token }` per room in `localStorage` (`pandemic-seat-CODE`). Invite link is `/?room=CODE`. Requests with a foreign `Origin` header get 403. Everything outside `/api/` is served from `public/`.

## Socket

`wss://host/api/CODE/socket?token=TOKEN`. Send the text `ping` every 20 s; the server auto-replies `pong` (ignore it). Reconnect with the saved token and you receive the current state at once, so a refresh or a hibernated room resumes.

Server to client:

- `{ type: 'events', events: GameEvent[], seq }` once per accepted `act`, always immediately before the `state` frame that carries the same `seq`. Events are the engine log entries the action produced (`{ n, text, tag?, data? }`; see `docs/engine-events.md`). The animation director sequences from these and holds visible changes until it releases them.
- `{ type: 'state', state }` after every change.
- `{ type: 'error', message }` for a rejected request. Show it as a toast.
- Close codes: 4001 seat opened in another tab, 4002 removed from the table or left, 4003 table closed (12 h idle or last seat left).

## State

```
state = {
  code, phase: 'lobby' | 'game',
  you: seatIndex (-1 if not seated), host: seatIndex,
  players: [{ name, online, seat, role: RoleId | null }],   // role: lobby pick, or the real role once the game runs
  opts: { difficulty: 'introductory' | 'standard' | 'heroic', roleMode: 'random' | 'draft' | 'choose', touchMove: boolean },
  draft: { turn: seatIndex | null, taken: RoleId[] },        // turn is set only in draft mode before start
  limits: { min: 2, max: 4 },
  canStart: null | string,          // why the host cannot start yet, null when start is allowed
  waiting: seatIndex | null,        // the seat the game is waiting on (nudge target); null in lobby or after the game
  game: GameView | null,            // viewFor(game, you). Decks hidden, discards public; game.log keeps the last 80 events
  log: [{ id, text }],              // table messages (joins, leaves, host changes, start), last 40
  nudge: { id, from: seat, to: seat, count } | null,
  cheer: { id, from: seat, count } | null,
  seq,                              // accepted game actions so far; matches the last `events` frame
  canUndo: boolean,                 // you may send `undo` right now (see Undo and Confirm turn)
  undoLabel: string | null,         // label of the action an undo takes back ("Drive to Chicago"); null when canUndo is false
  undone: { id, from: seat, label } | null,   // the last undo; diff by id like nudge (toast "Ana undid a move")
  serverNow
}
```

`id` fields only ever increase: diff by id to trigger a nudge or cheer effect exactly once, and ignore the value present on your first frame. `nudge.count` and `cheer.count` are shared press streaks (a press within 2 s of the last of the same kind adds one, otherwise 1), shown as the red xN badge from the confetti-celebrate skill.

Player ids inside `game` are `p0` to `p3` and equal the seat index (`players[i]` is `p<i>`). `game.viewer` is your own id.

## Client to server

| Message | Who and when |
| --- | --- |
| `{ type: 'sync' }` | anyone; resend the current state |
| `{ type: 'opts', difficulty?, roleMode?, touchMove? }` | host, lobby. Changing `roleMode` clears all picks. `touchMove` is a boolean, default `false` |
| `{ type: 'pickRole', role }` | lobby. `choose`: anyone, any time, unique, `role: null` clears. `draft`: only the seat whose turn it is (`draft.turn`), no take-backs. `random`: rejected |
| `{ type: 'start' }` | host, lobby. Needs 2-4 seats, and a role per seat in `draft` and `choose`. The server draws the seed |
| `{ type: 'act', action }` | game. `action` is an engine `Action` sent as the viewer; the engine decides legality (turn player, pending responder or discarder, events by any holder) |
| `{ type: 'undo' }` | game, the turn player, while `state.canUndo`. Takes back the last undoable action. No `events` frame, `seq` unchanged |
| `{ type: 'nudge' }` | game. Targets `state.waiting`. Error when it is your move or nobody is waited on. Min gap 250 ms per sender |
| `{ type: 'cheer' }` | game (use it on the game-over screen). Min gap 150 ms per sender |
| `{ type: 'leave' }` | lobby only. Leaving a draft restarts it; the host passes to the next online seat |
| `{ type: 'remove', seat }` | host, lobby, another seat |
| `{ type: 'makeHost', seat }` | host |
| `{ type: 'lobby' }` | host, after the game is won or lost: back to the lobby with the same seats and cleared roles |

If the host stays offline for 45 s, the host role moves to an online seat.

## Undo and Confirm turn

Rules live in `src/room/room.ts` (`nextUndo`, `undoBlocker`, `undo`, `autoConfirm`). The engine is unchanged: it already keeps the turn in the actions phase at 0 actions left until the turn player sends `endActions`.

**Touch move off (default).** Before each undoable action the room stores a snapshot of the game (at most 8, oldest dropped). Snapshots live in the room record, so they survive a refresh and Durable Object hibernation. An action is undoable when the turn player takes it in the actions phase with no decision open and it is not `playEvent` or `endActions`. That covers `drive`, `directFlight`, `charterFlight`, `shuttleFlight`, `buildStation`, `treat`, `share`, `cure`, `dispatcherMove`, `opsMove` and `contingencyTake`.

`undo` is accepted only when touch move is off, the sender is the turn player, the phase is `actions`, no decision is pending (a consent request waiting on an answer blocks it) and the stack is not empty. It restores the last snapshot, leaves `seq` alone, sets `undone`, and adds the table message "Ann undid Drive to Chicago.". A client mid-animation simply shows the restored state.

Two follow-ups keep the stack because they finish the turn player's own action:

- the responder's `respond` to the turn player's consent request for a turn action (Share Knowledge, Dispatcher moving another pawn). `accept: true` keeps the entry, so undo takes back the whole share. `accept: false` drops the request's entry, since nothing changed.
- the turn player's own `discard` for the hand limit.

Everything else clears the stack, so nothing that revealed information, used randomness or was another player's choice can be taken back:

- any event card played by anyone (Forecast's peek included), and any consent request for an event;
- any other action by a player other than the turn player (a hand-limit discard after receiving a card, for example);
- `endActions` (Confirm turn or End turn early), and with it the draw and infect phases;
- a change of turn player, the game ending, or any step that advanced the engine's rng;
- a new game or a return to the lobby.

At 0 actions left the turn waits on the turn player's `endActions`. The table shows "4 of 4 actions used. Undo or Confirm turn." with Undo beside Confirm turn. "End turn early" (actions remain) asks "You have 2 actions left. End your turn?" first.

**Touch move on.** No snapshots are kept and `undo` is refused. When an accepted action leaves the turn player at 0 actions in the actions phase with no decision open, the room applies `endActions` for them at once. Both results go out in one `events` frame and `seq` rises by 2. "End turn early" sends `endActions` with no dialog. Because the draw follows the last action immediately, an event card meant for the gap between the last action and the draw step must be played before the last action.

## Deltas from BUILD-SPEC

- Added `makeHost` and `lobby` messages, and the `canStart`, `waiting` and `seq` state fields (plus `events.seq`).
- `remove` replaces the spec's "`leave`/remove" pair as `leave` (self) and `remove {seat}` (host).
- `state.log` holds table messages. The game log is `state.game.log` (last 80 events).
- Nudge and cheer carry seat indexes, like azul.
- Only the game phase accepts `cheer`; there is no chat.
- Added `undo`, `opts.touchMove` and the `canUndo`, `undoLabel` and `undone` state fields (Undo and Confirm turn).
