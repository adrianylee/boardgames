# The Gang state model

The room owns one authoritative state. `act(state, id, action, random)` applies a command to a clone, and only a successful transition replaces the stored state, so a rejected action changes nothing. `view(state, id)` projects the state for one seat. Pocket cards, unused tools, specialist options, a dealer's drawn cards, open votes and the shuffled deck never enter another player's projection. `waitingOn(state)` names the player the table is waiting for.

## One machine, modules as tables

Every Deluxe module is a row in a table inside `src/engine.js`. The state machine reads the tables at named points of a heist, so adding a card or a variant means adding a row.

| Table | Keyed by | What a row holds |
| --- | --- | --- |
| `SETTINGS` | setting key | Label, kind, options, default and help for the lobby. `configure` validates against it. |
| `VARIANTS` | `poker` setting | Pocket size, how each round's face-up cards are dealt, which positions a seat may combine with its pocket, and an optional exact pocket and table count (Omaha). |
| `CHALLENGES` | card number | Hooks: `extraPocket`, `roundDealt`, `skipsChips`, `locks`, `hidesHistory`, `guess`. |
| `SPECIALIST_RULES` | card number | The effect, whether it is immediate, whether it names a player, and whether the target discards afterwards. Burner Phones and the mode specialist share these rows. |
| `MODES` | `mode` setting | Alarm limit, opening challenges, how cards turn over between heists, whether specialists exist. |
| `DEALERS` | `dealer` setting | Extra pocket cards, where community cards come from, when the chip passes. |
| `EXIT_CHIPS` | `exitVariant` setting | Exit chips per player count. |
| `ACTIONS`, `WAITING`, `PENDING_VIEW` | action type, phase, pending kind | The handler, who is awaited, and what one seat may see of an open decision. |

A chip is locked to its first owner when any lock rule matches it. The vault card's colour lock and the Noise Sensors and Ventilation Shaft challenges are all lock rules evaluated when a round's chips are laid out.

Community cards, Stud personal cards and Banana Split cards are all arrays of positions. A position is an array of alternatives, with more than one card only after a Joker. A hand uses at most one card from each position. `src/poker.js` holds the pure evaluator.

The room stores only the settings a host has changed. Anything else reads its default from `SETTINGS`, so a room saved before a setting existed still loads.

## Heist lifecycle

1. Mode cards turn over (from the second heist).
2. The dealer chip is offered (Dealer variants 1 and 3).
3. Pocket cards are dealt. Pocket Jokers are replaced.
4. Every player confirms readiness. Immediate specialists are used here.
5. Rounds 1 to 4. Each round deals its face-up cards, which can need a dealer pick or a vote. Then the `roundDealt` challenge hooks run. Then the chips are laid out, unless a challenge skips them, and the round closes when every chip is held.
6. Showdown in ascending red-chip order. A scan challenge asks for its guess before the last reveal.
7. The heist is settled, and the game ends at the gold goal or the alarm limit.

## Phases

`lobby`, `dealer-offer`, `pocket-choice`, `prepare`, `dealer-pick`, `vote`, `chips`, `specialist-choice`, `guess`, `showdown`, `heist-over`, `over`.

## Settings

`configure` takes `{type: 'configure', config}` from the host in the lobby. Unknown values are rejected. `view().config` reports every key.

| Key | Values | Default |
| --- | --- | --- |
| `morePlayers`, `jokers`, `tools`, `vaults` | `true`, `false` | `false` |
| `mode` | `'base'`, `'advanced'`, `'professional'`, `'masterThief'` | `'base'` |
| `stackOrder` | `'ordered'`, `'shuffled'` | `'ordered'` |
| `exitVariant` | `'standard'`, `'mastermind'`, `'megaMastermind'`, `'easier'` | `'standard'` |
| `dealer` | `'off'`, `1`, `2`, `3` (the text `'1'`, `'2'`, `'3'` is accepted and stored as a number) | `'off'` |
| `poker` | `'holdem'`, `'omaha'`, `'stud'`, `'bananaSplit'`, `'voteOfChange'` | `'holdem'` |
| `toolDeck` | ten entries of `goggles`, `lockpick`, `smoke`, `phone` | provisional mix |

`configure` refuses a Dealer variant together with Stud, Banana Split or Vote of Change. `start` refuses a table whose cards could exceed the 52-card deck.

## Actions

Seat numbers are indexes into `view().players`.

| Action JSON | Who | When |
| --- | --- | --- |
| `{type:'configure', config:{...}}` | host | phase `lobby` |
| `{type:'start'}` | host | phase `lobby`, three or more players |
| `{type:'next-heist'}` | host | phase `heist-over` |
| `{type:'restart'}` | host | phase `over` |
| `{type:'dealer-offer', accept:true\|false}` | `pending.seat` | phase `dealer-offer` |
| `{type:'joker-choice', card:id}` or `{type:'joker-choice', redraw:true}` | `pending.seat` | phase `pocket-choice` |
| `{type:'ready'}` | each player once | phase `prepare` |
| `{type:'dealer-pick', cards:[id,...]}` | `pending.seat` (the dealer) | phase `dealer-pick`. Exactly `pending.count` ids from `pending.options`, in table order. |
| `{type:'vote', position:0..4}` | each player once | phase `vote` |
| `{type:'claim', chip:id}` and `{type:'claim', chip:id, exit:true}` | any player | phase `chips` |
| `{type:'release', chip:id}` and with `exit:true` | the chip's owner | phase `chips`, chip not locked |
| `{type:'goggles', card:id}` | owner of unused Goggles | phases `prepare`, `chips` |
| `{type:'specialist', specialist:n, target?, to?, rank?}` | owner of an unused Burner Phone holding `n` | phases `prepare`, `chips`. Immediate specialists (3, 6, 8, 9) only in `prepare`. |
| `{type:'specialist', source:'mode', target?, to?, rank?}` | any player | Same timing. Only while `view().mode.specialist` is unused. |
| `{type:'specialist-choice', card?}` | see pending kinds | phase `specialist-choice` |
| `{type:'guess', value}` | any player except `pending.seat` | phase `guess`. `value` is one of `pending.options`. The first submission is final. |
| `{type:'reveal'}`, `{type:'reveal', tool:'lockpick', card, rank}`, `{type:'reveal', tool:'smoke', cards, suit}` | `showdownSeat` | phase `showdown` |

`target` defaults to the acting player. Informant needs `to` (the viewer) and Mastermind needs `rank` (2 to 14).

## Pending decisions

`view().pending` is `null` or `{kind, seat, choices, responded, ...}`. `seat` is set when one player decides.

| Kind | Phase | Extra fields in the view | Answered with |
| --- | --- | --- | --- |
| `joker` | `pocket-choice` | `choices`: the two drawn cards, for the owner only | `joker-choice` |
| `dealer-offer` | `dealer-offer` | `seat`: the player offered the chip. `declined`: how many have passed it on | `dealer-offer` |
| `dealer-pick` | `dealer-pick` | `count`: cards to play (3, 1, 1). `source`: `'pocket'` or `'draw'`. `options`: the cards to choose from, for the dealer only | `dealer-pick` |
| `vote` | `vote` | `responded`, `myVote` (own position or `null`), `voted` (seats that have voted), `positions` (always 5) | `vote` |
| `guess` | `guess` | `seat`: the scanned player. `challenge`, `name`, `ask` (`'rank'` or `'ranking'`), `options` (`[value, label]` pairs), `mayAnswer` | `guess` |
| `informant` | `specialist-choice` | `seat`: who shows a card. `to`: who sees it | `specialist-choice` with `card` |
| `discard` | `specialist-choice` | `seat`: who discards after Hacker or Jack | `specialist-choice` with `card` |
| `pass` | `specialist-choice` | `responded` | `specialist-choice` with `card`, every player |
| `mix` | `specialist-choice` | `responded` | `specialist-choice`, every player |

## View fields added for Deluxe

| Field | Shape |
| --- | --- |
| `config` | every key of the settings table, plus `toolInventoryReady` and `toolInventorySource` |
| `settings` | the `SETTINGS` array, in phase `lobby` only |
| `best` | `{score, cards, rank}` for the viewer under the active variant, or `null` before they hold cards |
| `players[i].personal` | Stud face-up positions for that seat, public. Empty in other variants |
| `between` | `[{seats:[i, j], cards}]`, the Banana Split positions between neighbours. `cards` is empty in other variants |
| `dealer` | the dealer's seat or `null` |
| `mode.challenges` | `[{number, name, text, permanent}]` active this heist |
| `mode.specialist` | `{number, name, text, immediate, targeted, used}` or `null` |
| `guesses` | `[{challenge, name, seat, by, value, label, correct}]`. `correct` is `null` until the heist is settled |
| `votes` | `[{round, votes, replaced}]` for finished votes this heist. `votes[i]` is seat i's position |
| `alarmLimit` | 3, or 2 in Master Thief mode |
| `history`, `historyHidden` | `history` is empty and `historyHidden` true while Blackout hides earlier rounds |
| `result` | `{correct, ordered, results, exited, guesses}`. `ordered` is the chip check alone. `correct` also needs every guess right |

The engine also exports `SETTINGS`, `VARIANTS`, `CHALLENGES`, `SPECIALIST_RULES` and `SPECIALISTS` for interfaces that want card names and text.
