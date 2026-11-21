# Long Shot: The Dice Game

Online Long Shot: The Dice Game for 2 to 8 players on a sunlit toy racecourse. Roll the horse die and the movement
die, watch the horses gallop, then everyone takes one action for the rolled number: mark a concession, take a helmet or
a jersey, bet, or buy the horse. Most money after three horses finish wins. One Cloudflare Worker with a Durable Object
per room, plain JS, no build step. The 3D scene is three.js from a pinned CDN.

```
npm install
npm run dev      # wrangler dev on :8937 (run from a Windows path, not the WSL UNC path)
npm test         # every rule, every horse ability, and 300 random races, node --test
npm run e2e      # socket bots and server bots play whole races over real sockets, with a reconnect and rematches
```

`JOIN=ABCD BOTS=2 npm run e2e` seats socket bots at a table you opened in the browser and plays until the race ends.
`NUDGE=1` makes one of them nudge a player who stalls. They congratulate the winner at the end.

- `src/engine.js` holds the rules as pure functions over a plain state object. Randomness comes in as `rng`. `legal`
  says what the seat to move can do and `botMove` picks from it. Both read a seat's `view` as well as the state, so the
  server bots, the e2e bots and the UI all go through the same moves.
- `src/worker.js` is the shared room plumbing (seats, hashed tokens, reconnect, nudge, cleanup alarm, the congratulate
  relay) plus server bots. A bot moves from the room's alarm, after the last move has had time to play on screen, and
  only while someone is connected.
- `public/app.js` keeps two states: `S`, the server's latest word, and `D`, what is drawn. Events play one at a time
  from `D` toward `S`: the dice tumble, each horse gallops, finishers walk to the winner's circle, marks stamp onto
  boards and chips fly to horse cards. A hidden tab, reduced motion or a long backlog skips the animations so the queue
  never stalls.
- `public/scene.js` is the racecourse. It knows nothing about rules. If WebGL or the CDN is missing the table still
  plays from the HUD alone.
- `prototypes/` holds the five look prototypes. `3d-racecourse.html` was picked.

## Turn structure

A turn is one action plus whatever choices it opens. The engine keeps those choices in a queue (`pending`): the X a
jersey marks, the bonus for a completed line, the horses a bonus moves, an optional horse ability. The seat answers the
head of the queue with `choose`, and new choices go to the front, so one bonus finishes before the next is picked. A
choice with nothing to choose from is dropped.

## Horses

Two sets of eight, with original names and abilities. The host picks First Light (A), Twilight (B) or a mix with one
card per number. An ability only works for the horse's owner.

| # | Cost | Odds | First Light | Twilight |
|---|------|------|-------------|----------|
| 1 | $10 | 5·4·3 | Biscuit Thunder. Die 1: gain $2. | Copper Kettle. At scoring: $5 with bets on 4 or more horses. |
| 2 | $10 | 5·4·3 | Lady Longshot. Bet: your $3 bets cost $2. | Sunday Driver. Die 2: you may mark any concession circle. |
| 3 | $8 | 6·5·4 | Blue Bayou Betty. Jersey: you may move any horse forward 1. | Paper Tiger. When bought: a jersey action for any horse. |
| 4 | $8 | 6·5·4 | Pink Lemonade. Concession: gain $1. | Midnight Snack. Concession: $3 for each line you complete. |
| 5 | $6 | 7·6·5 | Clover Comet. When bought: a free $3 bet. | Gravy Train. Bet: you may move that horse forward 1. |
| 6 | $6 | 7·6·5 | Tidal Tuesday. Helmet: a free $1 bet on that horse. | Second Wind. Helmet: gain $2. |
| 7 | $4 | 9·8·7 | Marmalade Express. At scoring: $1 for each helmet. | Loose Change. Die 7: a free $2 bet. |
| 8 | $4 | 9·8·7 | Velvet Rumor. Die 8: you may move any horse back 2. | Dark Horse Dan. Jersey: a second X on that card. |

## Rules decisions

The rulebook does not print the track, the horse cards, the starting cards or the bonus box layout in full, so these
are choices.

- **Track.** 20 spaces, with the No Bet line before space 15. The start is space 0 behind the line and a horse
  finishes by moving past space 19. Bot races run about 25 rounds, which matches the 25 or so marks on the rulebook's
  scoring example.
- **Movement die.** 1, 1, 2, 2, 3, 3, read from the solo board's three columns.
- **Printed X marks.** Each card's movement bar starts with two: horses 1 and 2 are on three cards, 3 to 6 on two,
  7 and 8 on one. That is what makes the low numbers favourites and the odds worth their price.
- **Costs** $10, $10, $8, $8, $6, $6, $4, $4, in line with the three cards the rulebook shows ($8 for 4, $6 for 6,
  $4 for 7). **Odds** are the ones printed on the player board.
- **Concession grid** is the one printed on the player board. The eight **starting cards** each mark four circles, one
  in every row and column, and give two free bets worth $6 in total, as the sample card does.
- **Concession bonuses.** Eleven boxes: $7 three times and one each of the other eight. When a concession number has
  two open circles you pick which to mark.
- **Wilds** are for a number other than the one rolled. An action that fails does not spend the wild.
- **Getting stuck.** Erasing a wild mark is only offered when the rolled number gives no action. Passing is only
  offered when no number gives an action and no wild is marked.
- **Jersey X.** Any horse without an X on that card may be marked, including the card's own horse.
- **Free horse bonus** cannot take a horse that has finished, the same as buying. Taking a horse free still triggers
  its "when bought" ability.
- **Bonus actions and abilities.** A helmet or jersey taken through a bonus counts as that action for abilities. A free
  bet is not the Bet action. "Move any two horses" means two different horses.
- **Finish.** Only the dice and the movement bars cross the line. With the bar, lower numbers cross first, so they
  take the earlier places. After three finishers every other move stops on space 19.
- **Scoring.** A bet on a horse past the No Bet line that did not finish pays 1×. Ties share the win.
- **Who starts.** The rulebook has whoever last made a bet start. Online the first race picks at random and each
  rematch moves one seat left.
- **Boards are public**, as in the rulebook. Tap a player to see their board.
- **Solo mode** against Roland is not included. Add bots instead.
- **Absent players.** The race waits for a player who drops out. The host can let a bot play that seat, and the seat
  is theirs again the moment they reconnect.
- **Joining** is open in the lobby and between races. The host can remove a player there.
