# Long Shot: The Dice Game

Online Long Shot: The Dice Game for 2 to 8 players on a sunlit toy racecourse. Roll the horse die and the movement
die, watch the horses gallop, then everyone takes one action for the rolled number: mark a concession, take a helmet or
a jersey, bet, or buy the horse. Most money after three horses finish wins. The host picks which of nine sets of horse
cards runs each race, and can add one of six track events from the expansion. One Cloudflare Worker with a Durable
Object per room, plain JS, no build step. The 3D scene is three.js from a pinned CDN.

```
npm install
npm run dev      # wrangler dev on :8937 (run from a Windows path, not the WSL UNC path)
npm test         # every rule, one test per horse card and track event, and 308 random races per set (about 2 minutes)
npm run e2e      # socket bots and server bots play whole races over real sockets, with a reconnect and rematches
```

`JOIN=ABCD BOTS=2 npm run e2e` seats socket bots at a table you opened in the browser and plays until the race ends.
`NUDGE=1` makes one of them nudge a player who stalls. They congratulate the winner at the end.

- `public/horses.js` is the source of truth for the horse cards and track events: every card's printed text, cost,
  trigger, where the text came from, and how we read it. The engine and the browser both import it. Change a card
  there and nowhere else.
- `src/engine.js` holds the rules as pure functions over a plain state object. Randomness comes in as `rng`. `legal`
  says what a seat can do and `botMove` picks from it. Both read a seat's `view` as well as the state, so the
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
jersey marks, the bonus for a completed line, the horses a bonus moves, a choice a horse card gives its owner. The
seat answers the head of the queue with `choose`, and new choices go to the front, so one bonus finishes before the
next is picked. A choice with nothing to choose from is dropped.

Horse abilities are a table in the engine, `ABILITY`, keyed by card name. Each entry names the moment it fires at
(`roll`, `concession`, `helmet`, `jersey`, `bet`, `line`, `set`, `bought`), a `when` test and a `run` step. Cards that
change what an action is, such as Scatter Shot or Tollbooth Tina, are read where that action is offered and resolved.
"At scoring" cards are a second table, `SCORE`. A test fails if a card in `horses.js` has no ability in the engine or
no test of its own.

## Horse sets

Before each race, in the lobby and again before a rematch, the host picks one of the nine sets, **Random set** (one
whole set drawn at the start), or **Random mix** (for each horse number, a card drawn from any set). Everyone sees the
choice, and the set's name stays in the top bar during the race.

Each card in `horses.js` carries a `source`. The table never shows it: the server strips it from the state it sends, and the
screen shows only names and texts. The file itself is a static asset the browser loads, so the notes stay in it. The sources are a photo of the printed card, the owner's written list ("owner list"), that list
checked against the card pictured in the rulebook, and **generated**. A generated card is not a real card. It was
written to fill a gap in sets 2, 3 and 4, in the style of the cards around it. 12 of the 72 cards are generated.
The last column records how a wording was interpreted. `horses.js` holds the same notes.

Every photographed set prints the same X marks and odds on each horse number, and the same costs except Pie in the
Sky. Cards whose bar or cost was hidden in a photo use that pattern.

| # | Odds | Printed X marks |
|---|------|-----------------|
| 1 | 5·4·3 | 6 |
| 2 | 5·4·3 | 5 |
| 3 | 6·5·4 | 1 |
| 4 | 6·5·4 | 2 |
| 5 | 7·6·5 | 1, 4 |
| 6 | 7·6·5 | 2, 3 |
| 7 | 9·8·7 | 1, 3 |
| 8 | 9·8·7 | 2, 4 |

### Apple Core

All eight are real cards.

| # | Cost | Card | Ability | Source | How we read it |
|---|------|------|---------|--------|----------------|
| 1 | $10 | Chain Reaction | When you complete a vertical concession column, mark any concession coin. | owner list |  |
| 2 | $10 | Too Lucky | Earn $2 whenever she's rolled. | owner list |  |
| 3 | $8 | Scatter Shot | When you take the Concession action, you may mark a coin one number off the horse rolled. | owner list |  |
| 4 | $8 | Early Bird Special | Your bet is free when placed on a horse you have no bet on. | owner list, checked against the rulebook | The user's list says 'your first bet on the rolled horse is free'; the printed card in the rulebook says the same thing this way. |
| 5 | $6 | Charley Horse | When you complete a horizontal concession row, move any horse back 1 space. | owner list |  |
| 6 | $6 | Miracle Worker | When bought: mark any single concession coin, helmet or jersey. | owner list, checked against the rulebook |  |
| 7 | $4 | Better Safe Than Sorry | At scoring: gain $2 for each horse you have a bet on. | owner list, checked against the rulebook |  |
| 8 | $4 | Nitro Nellie | When you mark her helmet, move any horse forward 1 space. | owner list | 'When you buy her helmet' read as taking the Helmet action on horse 8. |

### Gate

Horses 7, 8 are generated, not real cards.

| # | Cost | Card | Ability | Source | How we read it |
|---|------|------|---------|--------|----------------|
| 1 | $10 | Row Your Boat | Earn $2 when you complete a horizontal concession row. | owner list |  |
| 2 | $10 | Make It Rain | When bought: place a free $1 bet on every even-numbered horse, or on every odd-numbered horse. | owner list | Horses that cannot take a bet (finished, or past the No Bet line without your helmet) are skipped. |
| 3 | $8 | Cook the Books | When you take the Bet action, also place a free $1 bet on any horse. | owner list |  |
| 4 | $8 | Mint Condition | When you mark a helmet, you may also bet up to $2 of your own money on the rolled horse. | owner list |  |
| 5 | $6 | Bottom Dollar | At scoring: get back the money you bet on horses that did not pass the No Bet line. | owner list |  |
| 6 | $6 | Dirty Laundry | When you take the Jersey action, you may mark the jersey of any horse you have bet on instead of the rolled horse. | owner list |  |
| 7 | $4 | Penny Saved | Earn $2 when you complete a vertical concession column. | **generated** | the column twin of Row Your Boat. |
| 8 | $4 | Double Down | When you take the Bet action on a horse you already have a bet on, add a free $1 to that bet. | **generated** | a small free-bet bonus in the style of Cook the Books, gated on an existing bet. |

### Set 3

Horses 1, 2, 3, 4, 5, 6 are generated, not real cards.

| # | Cost | Card | Ability | Source | How we read it |
|---|------|------|---------|--------|----------------|
| 1 | $10 | Slow and Steady | When you mark the helmet of a horse in last place (or tied for last), move it ahead 2 spaces. | **generated** | the helmet version of Cheer Up Buttercup, at a smaller move because it needs no bet. |
| 2 | $10 | Kick Start | When you take the Jersey action, you may also move the rolled horse forward 1 if it has not passed the No Bet line. | **generated** | a one-space nudge like Rocket Boots, on the jersey. |
| 3 | $8 | Mud Lark | When you take the Concession action and the rolled horse is in last place (or tied for last), move it ahead 1. | **generated** | a catch-up move on the concession, smaller than Cheer Up Buttercup. |
| 4 | $8 | Hold Your Horses | When you complete a vertical concession column, move any horse back 2 spaces. | **generated** | the column counterpart of Charley Horse, one space stronger for a less common trigger. |
| 5 | $6 | Catch Up Kate | When you bet on a horse that is not in the lead (or tied for the lead), you may move it forward 1. | **generated** | Cheer Up Buttercup's idea at a wider trigger and a smaller move. |
| 6 | $6 | Second Wind | Whenever this horse is rolled while in last place (or tied for last), it moves 1 additional space. | **generated** | the owner-only version of the Comeback Kid track event, for this horse alone. |
| 7 | $4 | Cheer Up Buttercup | When you bet on the rolled horse and it is in last place (or tied for last), move it ahead 3 spaces. | owner list |  |
| 8 | $4 | Donut Dollie | Whenever you use a concession bonus that moves one or two horses, each of those horses moves 1 extra space. | owner list |  |

### Boot

Horses 3, 4, 5, 6 are generated, not real cards.

| # | Cost | Card | Ability | Source | How we read it |
|---|------|------|---------|--------|----------------|
| 1 | $10 | Rocket Boots | If you mark a helmet on a horse before the No Bet line, move that horse +1. | photo |  |
| 2 | $10 | Lemonade Stan | Instead of marking, you may erase a marked coin of the rolled number. | photo | Printed as 'Instead, you may erase the [horse die] mark.' Read as erasing one of your marked coins that shows the rolled number, so the line can be completed again. |
| 3 | $8 | Polished Spurs | If you mark a jersey on a horse before the No Bet line, move that horse +1. | **generated** | the jersey twin of Rocket Boots. |
| 4 | $8 | Lucky Horseshoe | When rolled: erase the mark on one of your used wild horseshoes. | **generated** | a die-roll trigger like Fair Play and Magic Hate Ball, with the effect of Five Leaf Clover. |
| 5 | $6 | Muddy Hooves | When rolled: you may move any one horse back 1 space. | **generated** | a die-roll trigger, half the size of Fair Play's push and pointed backwards. |
| 6 | $6 | Saddle Up | If you mark a helmet on a horse you have a bet on, gain $2. | **generated** | same size as Photo Finish's $2, on a different condition. |
| 7 | $4 | Fair Play | When rolled: move a horse that is not in the lead (or tied for the lead) +2 spaces. | photo |  |
| 8 | $4 | Magic Hate Ball | When rolled: all other players lose $2. | photo |  |

### Market

All eight are real cards.

| # | Cost | Card | Ability | Source | How we read it |
|---|------|------|---------|--------|----------------|
| 1 | $10 | Numbers Game | When bought: at the end of this round, set the horse die to 1. Do not roll the horse die next round. | photo | Next round only the movement die is rolled; horse 1 moves. |
| 2 | $10 | Half Off Sale | When bought: you may buy an additional horse for half price. | photo |  |
| 3 | $8 | Loosey Goosey | When bought: erase up to two marks on your wild horseshoes. | photo |  |
| 4 | $8 | Clip 'n Save | When bought: receive a refund of $2 for each horse you own, including this one. | photo |  |
| 5 | $6 | Tollbooth Tina | When an opponent buys a second horse, they must first pay you $2. | photo | Applies when the purchase would give that opponent their second horse. |
| 6 | $6 | Kick the Tires | Alternate action: you may sell this horse back to the bank for its cost if no horse has finished the race. | photo |  |
| 7 | $4 | Inventory Check | When bought: mark any 2 jerseys. Do not perform the Jersey actions. | photo |  |
| 8 | $4 | Capital Gains | When rolled: gain $1 for each horse you own. | photo |  |

### At Scoring

All eight are real cards.

| # | Cost | Card | Ability | Source | How we read it |
|---|------|------|---------|--------|----------------|
| 1 | $10 | Golden Corral | At scoring: if you own 3 horses, gain $10. | photo | Read as 3 or more horses. |
| 2 | $4 | Pie in the Sky | At scoring: if this horse did not pass the finish line, lose $10. | photo |  |
| 3 | $8 | Show Me the Money | At scoring: if you own a horse that finishes in 3rd place, earn an additional $10. | photo |  |
| 4 | $8 | Dance Card | At scoring: all horse owners gain $4 for each owned horse that is marked off on this horse's card. | photo |  |
| 5 | $6 | Marks the Spot | At scoring: gain $1 for each horse that is marked off on this card. | photo |  |
| 6 | $6 | Lone Ranger | At scoring: gain $2 for each horse you only have a helmet or a jersey for. | photo |  |
| 7 | $4 | Bread Line | At scoring: gain an additional $3 for each filled horizontal row in your concession grid. | photo |  |
| 8 | $4 | Great Appreciation | If this horse finishes the race, all three purses are increased by $10. | photo | Printed as 'all three winnings'. Read as the 1st, 2nd and 3rd purses, paid to whoever owns those finishers. |

### Jockey

All eight are real cards.

| # | Cost | Card | Ability | Source | How we read it |
|---|------|------|---------|--------|----------------|
| 1 | $10 | Rocket Boots | If you mark a helmet on a horse before the No Bet line, move that horse +1. | photo |  |
| 2 | $10 | Favorite Snack | When you complete a helmet + jersey set, erase a mark on your concession bonuses. | photo | The erased bonus can be marked again later. |
| 3 | $8 | Spur of the Moment | When you complete a helmet + jersey set, advance that horse +2. | photo |  |
| 4 | $8 | Into Thin Air | Instead of marking, you may erase any mark on the rolled horse's card. | photo | Pre-printed X marks can be erased too; the card does not say otherwise. |
| 5 | $6 | Laundry Day | At scoring: if you have no helmet + jersey sets, gain $10. | photo |  |
| 6 | $6 | Photo Finish | If you mark a horse that is past the No Bet line but not finished, gain $2. | photo |  |
| 7 | $4 | Sticky Fingers | Steal $2 from the owner of the horse card you marked. | photo | Nothing happens if that card is unowned or is yours. |
| 8 | $4 | Product Placement | When you complete a helmet + jersey set, place a free bet on that horse. | photo | The printed bet icon shows no amount. Read as a free bet of up to $3, the Bet action's limit. |

### Concession

All eight are real cards.

| # | Cost | Card | Ability | Source | How we read it |
|---|------|------|---------|--------|----------------|
| 1 | $10 | Out of Alignment | When you complete a row or column, gain $1. | photo |  |
| 2 | $10 | Silver Spoon | When you mark a $7 bonus, gain $9 instead. | photo |  |
| 3 | $8 | Receding Mare Line | When you mark a bonus to move a horse back, you may move that horse back 1 additional space. | photo |  |
| 4 | $8 | Three Four Five | When you mark the free $3 bet bonus, place a free $5 bet instead. | photo |  |
| 5 | $6 | Five Leaf Clover | When you complete a horizontal row, erase a used wild horseshoe. | photo |  |
| 6 | $6 | Equestrian Inception | If you marked the free horse bonus to own this horse, gain $6. | photo |  |
| 7 | $4 | Jack Pot | When you mark all three $7 bonuses, gain $7. | photo |  |
| 8 | $4 | You Bettor, You Bet | When you complete a row or column, remove your bet from any horse to gain that money. | photo |  |

### Mixed Bag

All eight are real cards.

| # | Cost | Card | Ability | Source | How we read it |
|---|------|------|---------|--------|----------------|
| 1 | $10 | Bettor Butter | Instead, you may bet on the horse numbered one below the rolled horse. | photo | Printed as 'bet on [horse die] -1'. No effect when horse 1 is rolled. |
| 2 | $10 | Lemonade Stan | Instead of marking, you may erase a marked coin of the rolled number. | photo | Same card as Boot 2. Printed as 'Instead, you may erase the [horse die] mark.' |
| 3 | $8 | Triple Scoop | Instead, place a $1 bet on each of 2 other horses. | photo | Paid from your money, like a normal bet. |
| 4 | $8 | Double Crosser | Mark an additional X on the same horse card. | photo |  |
| 5 | $6 | Fancy Hat | After betting on a horse you have a helmet for, gain $1. | photo |  |
| 6 | $6 | Partner in Crime | When bought: move this horse and another horse +2 spaces each. | photo |  |
| 7 | $4 | Fair Play | When rolled: move a horse that is not in the lead (or tied for the lead) +2 spaces. | photo |  |
| 8 | $4 | Magic Hate Ball | When rolled: all other players lose $2. | photo |  |

## Track events

The host sets track events to Off, Random, or one named event. With an event on, its card is shown to everyone when
the race starts and stays on a tag in the top bar. **One event per race is our assumption** about how the expansion is
played. The photo shows the event cards and not the rule for how many to use.

| Event | Text |
|-------|------|
| Bank Grand Opening | Alternate action: gain money equal to the number showing on the movement die. |
| Muddy Track | Event: the first player puts a mud pit on a track space at least 3 spaces ahead of the starting line and before the No Bet line. New rule: a horse that would move through the mud pit must end its move there. |
| Jockey Convention | New rule: when you complete a helmet + jersey set, you may gain $5 at once, or circle it. At scoring only circled sets score, but they are worth $7. |
| Lucky Number | Event: every player secretly picks a number from 1 to 8. New rule: each time your number is rolled on the horse die, you gain $1. |
| Narrow Track | New rule: if a horse ends its move on a space that already holds 2 horses, it moves 1 more space. Horses can cross the finish line this way. |
| The Comeback Kid | New rule: whenever the horse furthest from the finish (or tied for furthest) is rolled on the horse die, it moves 1 additional space. Horses can cross the finish line this way. |

Two more event cards were in the photo but could not be read, so they are not in the game:

- Off the Menu (track event): the two bonus icons all players must mark off are too small to read.
- New Concession (track event): the ten replacement bonuses printed on the card are too small to read.

## Rules decisions

The rulebook does not print the track, the starting cards or the bonus box layout in full, and several cards leave
room for more than one reading, so these are choices.

### The board

- **Track.** 20 spaces, with the No Bet line before space 15. Space 0 is the start box just past the finish line and
  a horse finishes by moving past space 19. Bot races run about 25 rounds, which matches the 25 or so marks on the
  rulebook's scoring example.
- **Movement die.** 1, 1, 2, 2, 3, 3, read from the solo board's three columns.
- **Printed X marks, costs and odds** are the ones in the photos (see the table above).
- **Concession grid** is the one printed on the player board. The eight **starting cards** each mark four circles, one
  in every row and column, and give two free bets worth $6 in total, as the sample card does.
- **Concession bonuses.** Eleven boxes: $7 three times and one each of the other eight. When a concession number has
  two open circles you pick which to mark.
- **Wilds** are for a number other than the one rolled. An action that fails does not spend the wild.
- **Getting stuck.** Erasing a wild mark is only offered when the rolled number gives no action. Passing is only
  offered when no number gives an action, no wild is marked and no alternate action is open.
- **Jersey X.** Any horse without an X on that card may be marked, including the card's own horse.
- **Free horse bonus** cannot take a horse that has finished, the same as buying. Taking a horse free still triggers
  its "when bought" ability.
- **Bonus actions.** A helmet or jersey taken through a bonus counts as that action for abilities. A free bet is not
  the Bet action. "Move any two horses" means two different horses.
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

### Horse cards

- **Owned only.** An ability works only while someone owns the horse, and only for that owner, as the rulebook says.
  A horse sold back with Kick the Tires stops working and is for sale again.
- **"When rolled"** abilities fire at the start of the owner's turn in a round where the die shows that number. A
  wild does not count as the number being rolled.
- **Abilities are optional,** as the rulebook says. Every ability that moves a horse, marks something or asks for a
  pick is offered with a "No thanks" button, and a move on one named horse (Rocket Boots, Spur of the Moment and the
  like) is offered for that horse alone. An ability that can only help its owner is applied without asking: money
  (Too Lucky, Photo Finish and the other cash cards, Sticky Fingers), free bets (Double Down, Product Placement, and
  Make It Rain, which still asks even or odd), erased wild marks, and Numbers Game's die. Second Wind is applied too,
  because its extra space is part of the die's move and its owner may not be the player rolling. Costs and penalties
  (Tollbooth Tina's toll, Pie in the Sky, Magic Hate Ball's loss for the others) and scoring cards always apply.
- **"Instead" abilities** (Lemonade Stan, Into Thin Air, Bettor Butter, Triple Scoop) are optional replacements for
  the normal action. They are offered even when the action they replace is not open, for example erasing a mark on
  a card whose jersey you already hold.
- **Lemonade Stan.** Erasing a coin reopens every row and column through it. Completing one again earns another
  bonus, but a used bonus stays used. An erase is not the Concession action, so it triggers no concession ability.
- **The rolled horse.** When a wild changes the number, "the rolled horse" in a card's text is the number acted on.
- **Scatter Shot** reaches one number up or down and does not wrap from 8 to 1.
- **Miracle Worker.** The helmet or jersey it marks counts as that action, so a jersey marks its X. **Inventory
  Check** says not to perform the Jersey action, so its two jerseys mark no X and trigger no jersey abilities.
  Both can complete a set.
- **Mint Condition's** bet is paid for and is not the Bet action, so it triggers no bet abilities.
- **Early Bird Special** makes the Bet action free on a horse you hold no bet on, including each Triple Scoop bet.
- **Free bets** obey the No Bet line and never go on a finished horse. Make It Rain skips horses that cannot take one.
- **Tollbooth Tina** is paid on any paid purchase that gives an opponent a second horse, Half Off Sale included. A
  player who cannot pay the cost and the toll cannot buy. The free horse bonus pays no toll.
- **Numbers Game.** Next round only the movement die is thrown. The horse die counts as showing 1.
- **Last place and the lead** are judged among the horses still running, and ties count, as the rulebook defines
  them. After a horse finishes, the furthest running horse leads.
- **Player moves stop at the line.** Abilities and bonuses that move a horse stop on space 19, as the rulebook
  says. Second Wind adds to the die's own move, so it can carry the horse over.
- **Money never goes below $0.** Magic Hate Ball and Sticky Fingers take what a player has.
- **Dance Card** pays while it is owned: the owner of each horse marked on its bar gets $4 for that horse.
- **Great Appreciation** raises the three purses by $10 if it is owned and finishes in the top three.
- **Pie in the Sky's** $10 comes off last and cannot take a total below $0.
- **Bottom Dollar's** refund is shown with the card bonuses, not with the bets.

### Track events

- **Muddy Track.** The first roller picks a space from 3 to 14 before the first roll. A horse moving through the pit
  in either direction stops in it. A horse that lands on it exactly, or starts its move in it, moves as usual.
- **Lucky Number.** Everyone picks at once and the race waits for all picks. The $1 for each hit goes into a sealed
  pot paid at scoring, not into spendable money. Money is public, so paying it at once would give the number away.
  The server sends a seat's number and pot to that seat alone until the race is scored.
- **Jockey Convention.** The choice comes on every completed set, including one completed through a bonus or a
  horse card. A set that took $5 scores nothing at the end.
- **Narrow Track.** The extra space is in the direction the horse was moving, and repeats while the new space also
  holds two others. The start box never counts as crowded. With three horses home, a horse on a crowded space 19
  stays there.
- **The Comeback Kid** adds 1 to the die's move, so it also counts for the mud pit and can cross the line.
- **Bank Grand Opening** is an alternate action: it takes the whole turn and ignores the rolled number.

### Rooms from before the real sets

A room stored with the two invented sets goes back to the lobby the next time it wakes, with the new options.
