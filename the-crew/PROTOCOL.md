# The Crew: Mission Deep Sea, wire protocol

Authoritative sources: `src/engine.js` (`view`, `act`), `src/worker.js` (HTTP and socket), `src/missions.js`, `src/tasks.js`.
The server holds all state. The client renders `state` and sends actions. Never compute rules on the client.

## HTTP (all JSON, `POST` unless noted)

| Route | Body | Result |
| --- | --- | --- |
| `GET /api/lobbies` | | `{ max: 3, lobbies: [{ code, name, players: [name], completed, totalAttempts, loggedTotal, highest, inGame, lastPlayed }] }` saved lobbies, newest first |
| `/api/create` | `{ name, save?: { name, pin } }` | `{ code, id, token }`. With `save`, the table is a saved lobby (name 1-28 chars, 4-digit PIN). 409 `{error}` when 3 saved lobbies already exist (`lobbies` is included) or the name is taken |
| `/api/:CODE/join` | `{ name }` | `{ code, id, token }`. 403 for saved lobbies |
| `/api/:CODE/resume` | `{ token }` | `{ code, id, token }` or 403 |
| `/api/:CODE/claim` | `{ pin, seat }` or `{ pin, name }` | saved lobbies only. `seat` is an existing player index to sit in. `name` joins as a new diver (lobby phase, under 5). 403 wrong PIN, 429 after 5 wrong PINs |

Store `{id, token}` per room in `localStorage` (`crew-seat-CODE`). Codes are 4 letters. Invite link is `/?room=CODE` (see the boardgame-site-ui skill).

## Socket

`wss://host/api/CODE/socket?token=TOKEN`. Send the text `ping` every 20s (the server auto-replies `pong`; ignore it).

Server to client:
- `{ type: "state", state }` after every change (see below).
- `{ type: "error", message }` for a rejected action. Show it inline or as a toast.
- Close codes 4001 (seat opened in another tab) and 4002 (removed from the table).

Client to server (JSON text):
- `{ type: "sync" }` ask for the current state.
- Host extras (any phase): `{ type: "save", name, pin }` turn the table into a saved lobby; `{ type: "forget" }` delete the saved lobby (frees a slot, table becomes a normal 30-minute table).
- Everything else is an engine action, listed below.

## State

`state` = `view(...)` plus `serverNow` (ms, use it to correct timer skew) and `waitingOn` (true when it is your move).

```
{ code, phase: "lobby" | "game", you: seatIndex, host: seatIndex,
  lobby: { name, persistent },
  opts: { mode: "sequence" | "random", start: null | 1..32 },
  players: [{ name, online, seat }],
  progress: { missions: { [n]: { attempts, distress, done, skipped, logged } }, totalAttempts, completed, loggedTotal, highest },
  hasGame, nextMission, limits: { min: 3, max: 5 },
  log: [{ id, type, ... }]   // ever-increasing ids, last 80. Diff by id to trigger sounds and animations
  game: null | {
    n, mission: { n, title, blurb, diff, assign, comm, rule, rt, volunteers },
    stage: "briefing" | "assign" | "predict" | "prep" | "pass" | "play" | "result",
    rt, attempt, record, result: null | { outcome: "success" | "fail", reason },
    n_players, T,                       // T = tricks in this mission (13 / 10 / 8)
    // present from "assign" on:
    captain, turn, commMode: "normal" | "currents" | "rapture" | "none", unfamiliar: null | "b7" (the drawn colour card), tokens (rapture pool or null),
    passedOn, redeals, timer: null | { secs, running, deadline },
    tasks: [{ i, id, text, group, kind, d, owner, status: "pending" | "done" | "failed", captainBan, x, hidden }],
    assign: null | { mode, chooser, canPass, ready: [bool], allowed, asking, asked, yes, hardestFirst },
    hand: [cards], counts: [handSizePerSeat], legal: [cards you may play now], commChoices: [cards you may communicate],
    comm: [[{ card, pos: "top" | "only" | "bottom" | null, spent }] per seat],
    cur: { lead, plays: [{ p, card }] }, wins: [tricksWonPerSeat], lastTrick: { lead, plays, winner, idx } | null, trickNo,
    distress: { used, dir: "next" | "prev" | null, active, picked: [bool], mine },
    commOpen: bool,                      // true when anyone may communicate right now
    history: [tricks]                    // only in "result"
  } }
```

Cards are two characters: suit then value. Suits `p` pink, `b` blue, `g` green, `y` yellow, `s` submarine. Values 1-9 (submarine 1-4). Examples `p9`, `s4`.

Mission `assign` values: `none`, `clockwise`, `captainSkipped`, `captainHardest`, `allToOne`, `captainOrPass`, `free`, `volunteer`, `fixed`. Task `group` values (use for icons): `compare`, `trick`, `cards`, `count`, `position`, `tricks`, `avoid`, `lead`, `subs`, `predict`, `balance`.

Log event types: `mission`, `deal`, `redeal`, `reshuffle`, `pick`, `pass`, `replace`, `volunteer`, `predict`, `distress`, `passed`, `go`, `play {p,card}`, `trick {winner,idx}`, `comm {p,card,pos}`, `task {task,status}`, `success {reason}`, `fail {reason}`.

## Actions by stage

Lobby (`phase: "lobby"`): `opts {mode?, start?}` (host), `start {mission?}` (host; resumes an unfinished mission when none given), `remove {seat}` (host), `makeHost {seat}` (host), `leave` (non-host), `rename {name}`.

Game (`phase: "game"`), any stage: `toLobby` (host), `makeHost {seat}` (host), `giveup` (anyone, play/prep/pass stages, costs an attempt), `reshuffle {newTasks}` (host, before the first trick, free).

| Stage | Who | Action |
| --- | --- | --- |
| briefing | host | `begin {realtime}` deals and starts attempt 1; `jump {mission: n or "random"}` |
| assign, mode clockwise / captainSkipped / captainHardest | `assign.chooser` | `pick {task}` (task index `i`) or `pass` (only when `assign.canPass`) |
| assign, mode allToOne | host | `assignAll {to: seat}` |
| assign, mode captainOrPass | captain | `assignAll {to: seat}` (to himself or another diver) |
| assign, mode free or split | anyone | `claim {task, to: seat}`, `unclaim {task}`, `ready` (toggle; all `allowed` must be ready) |
| assign, mode volunteer | `assign.asking` | `volunteer {yes}` |
| assign | anyone | `replaceTask {task}` for an impossible combination (unassigned task only) |
| predict | the task's owner | `predict {task, x}` |
| prep | host | `distress {dir: "next" \| "prev" \| "none"}` once per attempt; `go` starts the trick phase (and the timer in real time) |
| pass | each diver | `passCard {card}` (colour cards only); cards swap when all have chosen |
| play | whoever is `turn` | `play {card}` |
| play | anyone, only while `commOpen` | `comm {card}` (must be in `commChoices`) |
| result | host | `retry {newTasks}` after a fail, `next` (success or skip) or `jump {mission}`, `skip` (log 10 and move on) |
| any | anyone | `tick` (the server also ends a timed attempt on its own) |

Rules the UI must communicate, not enforce: communicate only before a trick, never during; one communication each (rapture of the deep: shared tokens, several each); submarines can never be communicated; a mission-12 opening with pink or a submarine fails at once (warn before playing it).
