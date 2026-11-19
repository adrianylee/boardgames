# Custom Racer Stats

Win rates for the 31 custom racers in Magical Athlete. The first 28 were measured before the custom set shipped; Big J, Mike and Trini were added later.
The target band is 15% to 35% of races won.

## How each racer was tested

Every number in the main tables comes from the same simulation unless a row says otherwise.

- **Field.** 4 racers per race: the racer being measured plus 3 opponents drawn at random from every racer in the game (99 racers across the base game, Second Wind and the custom set; 103 for Big J, Mike and Trini).
- **Maps.** The board cycles through all ten maps, so each map gets an equal share of races.
- **Races.** 4,000 races per racer (final numbers). A win means finishing first in that race.
- **Seats.** The measured racer's seat rotates, so it races first, second, third and fourth equally often.
- **Choices.** The measured racer makes sensible choices for its own power (for example Mirrorball flips a 1 or 2, Scammer swaps only when more racers are ahead of it than behind). Every other racer answers its prompts at random.
- **Calibration.** In this field a racer with no race power (Re-Runner) wins 13.4%, Banana 23.5% and Coach 27.8%. With 4 racers an even share is 25%.
- **Precision.** At 4,000 races a win rate is accurate to about plus or minus 0.7 points (one standard error).

An earlier test put each racer against 3 racers with no powers on Mild Mile only. It is listed at the end for completeness. It cannot measure powers that react to trips, warps or pushes, because nothing on Mild Mile ever causes them, so no balance decision used it.

## Current versions

The rule each racer has now, and its win rate.

| Racer | Current rule (short) | Win rate |
|---|---|---|
| ~~Adrian~~ Scammer | Once per race, at the start of its turn and at or past halfway, may swap the Start and the Finish | 24.2% |
| Procrastinator | Skips its first 3 main moves, then +3 to every main move | 28.6% |
| Ghost | Unaffected by other racers' powers and map effects | 30.1% |
| Jonathan, M.D. | May remove another racer's trip, then moves 3 | 21.6% |
| Shadow | May warp to the space another racer warped to | 18.4% |
| The Closer | +2 to its main move once a rival is 10 or fewer spaces from the finish | 27.2% |
| Auctioneer | Each other player may move a racer 1; Auctioneer moves 1 per yes | 29.6% |
| Rubber Bandit | Moves 2 whenever another racer moves backward | 30.1% |
| Conductor | After its main move, every racer on its colour moves 1 | 26.5% |
| Professor | Any two consecutive main moves with the same final die: moves 1 | 25.2% |
| Trapper | Before its main move, may move its trap to 4 ahead of the leader; trips every other racer that stops on it | 20.0% |
| Snowball | Starts at -6, gains +2 after each main move, capped at +4 | 30.4% |
| Mirrorball | May use the opposite die face; every other racer then moves 1 | 29.3% |
| Anchor | May drag a racer whose power moved it the same distance; +1 to its main move | 30.6% |
| Bingo Caller | Picks a number; moves 1 whenever anyone's main move rolls it | 24.9% |
| Melara | May build a rocket instead of moving (+3, then +7); the launch trips racers it passes | 20.0% |
| Gambler | After its main move, may roll again: evens forward, odds backward | 33.6% |
| Grandfather Clock | Main moves alternate +3 and -2, starting with +3 | 25.4% |
| Jackpot | Once per race, may roll 3 dice: all different moves their sum, otherwise back 3 | 20.7% |
| Chauffeur | Once per race, it and a racer up to 3 behind both move 5 | 19.3% |
| Crash-Test Dummy | Never trips; moves 3 instead | 22.6% |
| Toll Troll | A racer that passes it moves back 2 or lets it move 2 | 30.5% |
| Tax Collector | A lone leader starting its turn gives it a free point or moves back 2 | 17.4% |
| Swap Meet | At the start of every turn, may swap any two other racers | 18.1% |
| Retail Pharmacist | Skips every third main move, pushing all others back 3; +1 to its main move | 23.3% |
| Derrick | Ignores harmful board effects | 20.9% |
| Sofia | +1 when the racer ending its turn is alone in last; -1 when that is Sofia | 23.6% |
| Richard, J.D. | When passed during a main move, may force a reroll; a lower reroll trips the passer | 20.2% |
| Big J | Three 6s on its main moves in one race: jumps to the finish | 21.4% |
| Mike | +3 when another racer moves into the lead; -3 instead if the +3 would make Mike the leader | 26.7% |
| Trini | May give up 1 of a main-move roll to collect an object (up to 3); with all 3 at the start of its own turn, may spend them to move 5 | 23.9% |

Most of these final numbers were measured in one batch. Scammer, Professor, Swap Meet, Retail Pharmacist and Trapper were measured again after their last change. Big J, Mike and Trini were measured separately when they were added. Every table uses the racers' current names. The field of opponents shifts slightly whenever another racer changes, so a racer's number can drift by about a point.

## Before the balance pass

The first realistic measurement, before any balance change. The 2,000-race column used random choices for every racer. The sensible column is 4,000 races with sensible choices, measured only for racers whose power involves a choice.

| Racer | Random choices (2,000 races) | Random choices (4,000 races) | Sensible choices (4,000 races) |
|---|---|---|---|
| Scammer (swap on any turn) | 67.7% | 68.4% | 88.3% |
| Procrastinator (+5) | 43.3% | 43.3% | |
| Ghost (-1 to main move) | 10.1% | 9.6% | |
| Jonathan, M.D. | 17.6% | 17.9% | 21.2% |
| Shadow (warp to the space left) | 12.4% | 12.8% | 18.0% |
| The Closer (+5 when the first racer finishes) | 12.7% | 13.4% | |
| Auctioneer | 29.4% | 30.1% | |
| Rubber Bandit | 29.2% | 29.4% | |
| Conductor | 25.9% | 26.4% | |
| Professor (any pair, +3) | 52.8% | 52.5% | |
| Trapper (trap on its own space) | 15.7% | 15.8% | 18.0% |
| Snowball (cap +6) | 34.6% | 34.2% | |
| Mirrorball | 9.3% | 8.9% | 28.7% |
| Anchor (drag only) | 12.8% | 13.2% | 12.8% |
| Bingo Caller | 24.3% | 25.2% | |
| Melara | 17.8% | 17.2% | 20.3% |
| Gambler | 23.7% | 23.6% | 32.5% |
| Grandfather Clock (first version, +4 / -2) | 34.8% | 35.0% | |
| Jackpot | 20.6% | 20.9% | 20.4% |
| Chauffeur | 19.6% | 18.9% | 19.1% |
| Crash-Test Dummy (once per race, choice) | 15.4% | 15.8% | 18.1% |
| Toll Troll | 30.0% | 30.4% | |
| Tax Collector | 16.7% | 16.7% | |
| Swap Meet (once per race, two other racers) | 14.2% | 14.2% | 14.0% |
| Retail Pharmacist (every other move, others back 3) | 9.8% | 10.0% | |
| Derrick | 20.3% | 20.7% | |
| Sofia | 22.6% | 22.9% | |
| Richard, J.D. | 15.9% | 16.1% | 20.1% |

Retail Pharmacist's first version also stalled: 29 of 2,000 races hit the turn cap.

## Every variant tested

All 4,000 races with sensible choices, in the field described above. In band means 15% to 35%.

### Scammer

| Variant | Win rate | In band |
|---|---|---|
| Swap on any turn (live at first) | 88.3% | No |
| Swap once any racer has reached halfway | 45.7% (48.4% with a rank-based policy) | No |
| Once any racer reaches halfway, and the swap costs the main move | 28.6% | Yes |
| Swap only once Scammer itself is at or past halfway (sensible policy, first run) | 25.4% | Yes |
| Swap only once Scammer itself is at or past halfway (**current**) | 24.2% (14.2% with random choices) | Yes |

### Procrastinator

| Variant | Win rate | In band |
|---|---|---|
| +5 after skipping 3 | 43.3% | No |
| +4 | 36.5% | No |
| +3 (first run) | 28.2% | Yes |
| +3 (**current**) | 28.6% | Yes |

### Ghost

| Variant | Win rate | In band |
|---|---|---|
| -1 to main move | 9.6% | No |
| No penalty (first run) | 29.0% | Yes |
| No penalty (**current**) | 30.1% | Yes |

### Professor

| Variant | Win rate | In band |
|---|---|---|
| Any consecutive pair, +3 | 52.5% | No |
| Any consecutive pair, +2 | 39.5% | No |
| Any consecutive pair, +1 (first run) | 25.6% | Yes |
| Any consecutive pair, +1 (**current**) | 25.2% | Yes |
| Own move only, +3 | 23.2% to 23.7% | Yes |

### The Closer

| Variant | Win rate | In band |
|---|---|---|
| +5 when the first racer crosses the finish | 13.4% | No |
| +8 or +10 at that moment | 13.4% | No |
| +2 once a rival is 10 or fewer from the finish (first run) | 26.5% | Yes |
| +2 once a rival is 10 or fewer from the finish (**current**) | 27.2% | Yes |
| +3 once a rival is 10 or fewer from the finish | 34.5% | Yes |
| One-shot +8 when a rival first reaches square 20 | 35.4% | No |

The original power could never help The Closer win, because it only fired after first place was taken.

### Retail Pharmacist

| Variant | Win rate | Mean race length | Stuck races per 4,000 | In band |
|---|---|---|---|---|
| Every other move, others back 3 | 10.0% | 74.7 turns (2,000-race run) | 29 per 2,000 | No |
| Every third move, others back 2 | 8.8% | | | No |
| Every third move, others back 3 | 11.0% | | | No |
| Every third move, others back 4 | 14.1% | | 17 | No |
| Every third move, others back 5 | 18.4% | 67.5 turns | 34 | Yes |
| Every third move, others back 5, shove ignores board squares | 17.6% | | 24 | Yes |
| Every third move, others back 6 | 23.7% | | 50 | Yes |
| Every other move, others back 3, +2 to main move | 28.5% | | 24 | Yes |
| Every other move, others back 3, +3 to main move | 38.5% | | | No |
| Every third move, others back 3, +2 to main move | 36.9% | | | No |
| Every third move, others back 3, +1 to main move (first run) | 23.1% to 23.4% | 48 turns | 3 | Yes |
| Every third move, others back 3, +1 to main move (**current**) | 23.3% | 48.1 turns | 2 | Yes |

A normal race lasts about 35 turns.

### Anchor

| Variant | Win rate | In band |
|---|---|---|
| Drag only | 12.8% | No |
| Drag plus +2 | 15.8% | Yes |
| Drag plus +4 | 18.0% | Yes |
| Drag plus +1 to main move (first run) | 29.7% | Yes |
| Drag plus +1 to main move (**current**) | 30.6% | Yes |
| A: chain to a racer, move half its moves, plus own roll | 39.9% | No |
| A without its own roll | 2.5% | No |
| A at one third instead of half | 26.4% | Yes |
| B: no roll, copy one racer's next turn | 12.6% (12.4% random picks) | No |
| B2: move 2, then copy one racer's next turn | 55.7% (56.4% random picks) | No |
| B2 moving 1 instead of 2 | 33.9% | Yes |

### Snowball

| Variant | Win rate | In band |
|---|---|---|
| Start -6, +2 per move, cap +6 | 34.2% to 35.6% | Borderline |
| Cap +5 | 33.2% | Yes |
| Start -7, cap +6 | 28.6% | Yes |
| Cap +4 (**current**) | 30.4% | Yes |

### Shadow

| Variant | Win rate | In band |
|---|---|---|
| Warp to the space the warper left | 18.0% | Yes |
| Warp to where the warper landed (**current**) | 18.4% | Yes |

### Grandfather Clock

| Variant | Win rate | In band |
|---|---|---|
| +4 / -2 (first version) | 35.0% | Borderline |
| +4 / -3 | 30.1% | Yes |
| +3 / -2 (**current**) | 25.4% | Yes |

### Crash-Test Dummy

| Variant | Win rate | In band |
|---|---|---|
| Once per race, may ignore a trip and move 4 | 18.1% | Yes |
| Passive: never trips, moves 3 instead (**current**) | 22.6% | Yes |

### Swap Meet

| Variant | Win rate | In band |
|---|---|---|
| Once per race, two other racers | 14.0% | No |
| Once per race, any two racers including itself | 25.0% | Yes |
| Every other turn | 16.4% | Yes |
| Every turn, two other racers (**current**) | 18.1% | Yes |

### Trapper

| Variant | Win rate | In band |
|---|---|---|
| Trap on its own space (original) | 18.0% | Yes |
| Trap on any space, trips itself too, aimed 4 ahead of the leader | 13.9% | No |
| Trap on any space, trips itself too, aimed 4 ahead of the best rival | 17.1% | Yes |
| Auto 4 ahead of the leader, trips the next other racer to stop on it | 17.6% | Yes |
| Same, aimed 4 ahead of the leading other racer | 18.9% | Yes |
| Auto 4 ahead of the leader, one trip per race | 16.3% | Yes |
| Auto 4 ahead of the leader, trips any racer that passes or lands on it, itself too | 14.3% | No |
| Same, one trip per race | 13.6% | No |
| Auto 4 ahead of the leader, trips any other racer that passes or lands on it | 20.5% | Yes |
| Same, one trip per race | 16.0% | Yes |
| Auto 4 ahead of the leading other racer, stop trigger, one trip per race | 17.0% | Yes |
| Auto 4 ahead of the leading other racer, trips any other racer that passes or lands on it | 25.2% | Yes |
| Chooses before its main move to move the trap 4 ahead of the leader; the trap stays and trips every other racer that stops on it (**current**) | 20.0% (18.6% random choices) | Yes |

### Trini

Every row uses sensible choices: Trini collects unless the whole roll would finish, and spends when it can.

| Variant | Realistic field (4 racers, 4,000 races) | In band |
|---|---|---|
| Holds up to 2; may spend them at the start of any turn for 2 each | 38.0% | No |
| Same, objects worth 1 each | 17.2% | Yes |
| Same (2 each), only collects from a roll of 4 or more | 27.6% | Yes |
| Same (2 each), a racer that passes it takes one object | 27.7% | Yes |
| Same (2 each), spends only at the start of its own turn | 31.6% | Yes |
| Passer takes one, and spends only on its own turn | 18.6% | Yes |
| Holds up to 3, passer takes one | 27.0% | Yes |
| Holds up to 3; only a full set of 3 can be spent, at the start of its own turn, to move 5 (**current**) | 23.9% (15.7% random choices) | Yes |

### Sofia

| Variant | Realistic field (4 racers, 4,000 races) | In band |
|---|---|---|
| Triggers at the end of every turn, on whoever is alone in last | 55.6% | No |
| Triggers on the racer whose turn just ended (**current**) | 23.6% | Yes |

The same two versions were first measured against 3 racers with no powers on Mild Mile (1,500 races), before the realistic test existed:

| Variant | 2 racers | 4 racers | 6 racers |
|---|---|---|---|
| Triggers at the end of every turn, on whoever is alone in last | | 86.0% | 93.3% |
| Triggers on the racer whose turn just ended (**current**) | 49.6% | 39.9% | 30.6% |

## Earlier neutral-opponent test (not used for decisions)

Each racer against 3 racers with no powers, on Mild Mile only, 2,000 races, random choices. Six reactive racers score exactly the no-power baseline of 24.4%, because nothing on Mild Mile ever trips, warps or pushes anyone.

| Racer | Win rate | | Racer | Win rate |
|---|---|---|---|---|
| Scammer (swap on any turn) | 79.0% | | Gambler | 46.0% |
| Procrastinator (+5) | 76.5% | | Grandfather Clock (first version) | 79.5% |
| Ghost (-1) | 2.5% | | Jackpot | 41.0% |
| Jonathan, M.D. | 24.4% | | Chauffeur | 38.3% |
| Shadow | 24.4% | | Crash-Test Dummy | 24.4% |
| The Closer | 24.4% | | Toll Troll | 68.3% |
| Rubber Bandit | 24.4% | | Tax Collector | 29.3% |
| Conductor | 57.8% | | Swap Meet | 24.6% |
| Professor (+3) | 87.3% | | Derrick | 24.4% |
| Trapper (own space) | 27.4% | | Auctioneer | 61.9% |
| Snowball | 53.4% | | Melara | 31.1% |
| Mirrorball | 9.4% | | Retail Pharmacist (first version) | 8.9% |
| Anchor | 24.4% | | Sofia (first version) | 39.9% |
| Bingo Caller | 53.4% | | Richard | 35.7% |

The last five in the right-hand column were measured earlier, in the engine build round, with the same neutral setup (Sofia over 1,500 races).
