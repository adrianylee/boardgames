# Magical Athlete online: rules as implemented

This file records how the online game reads the two rulebooks, and every place where the books are silent, unclear or changed on purpose. Page numbers are the printed page numbers. MA is the *Magical Athlete* rulebook and SW is the *Second Wind* rulebook, both published by CMYK. The earlier design notes are in `prototypes/styles/RULES.md`.

## Game shape

- One combined draft deck of 72 racers: 36 from the base game and 36 from Second Wind.
- 4 to 8 players (and 3 by default) draft 4 racers each and send 1 per race. 2 players draft 8 each and send 2 per race. 3 players can choose that too (MA p.12, p.28).
- Each draft round lays out two more racers than it has picks: players × 2 + 2 with one racer per race, and 10 for two players, whose rounds have 8 picks. The two racers nobody takes leave the game, so a later round never offers them. This is a house rule; the books flip exactly as many racers as there are picks (MA p.12). 7 and 8 players are a house extension of the 6-player game.
- Four races, one per board, in the combined-box order: Mild Mile, Wild Wilds, Twisty Twirl, Whirly World (MA p.20). The host can change the board for any race in the lobby.
- A race ends the moment a second racer finishes (MA p.14). Most points after race four wins. Ties stay tied (MA p.19).
- One-point chips are unlimited.

## Engine order

The engine follows MA p.15 and the fiddly details on MA p.23.

1. Racetrack spaces resolve first, then the racer whose turn it is, then the other racers clockwise.
2. A triggered power resolves completely, including anything it triggers, before the next simultaneous power starts.
3. A turn is: start-of-turn powers, the main move, end-of-turn powers.
4. Each special square fires at most once per racer per turn.

## Decisions and ambiguities

Each entry gives the question, the ruling the game uses, and the source.

### Boards and scoring

| # | Question | Ruling | Source |
|---|---|---|---|
| 1 | What are the gold and silver chips worth? | Gold 3, 4, 5, 6 and silver 1, 2, 3, 4 for races one to four. The setup art shows a 3 on the top gold chip and a 1 on the top silver chip. The step of one point per race is an inference, because the books print no values in text. Change `GOLD` and `SILVER` in `src/race.js` if the physical chips differ. | MA p.10-11, p.18 |
| 2 | Where are the "first corner" and "second corner" on boards that are not rectangles? | Squares 12 and 15 on every board, marked with flags 1 and 2. The printed track bends at 12 and 15. Blimp, Gloth and Nepo Baby use them. | MA p.10-11; Blimp MA p.24; Gloth SW p.24; Nepo Baby SW p.26 |
| 3 | Which twist cards exist? | Four original cards that play off the Twister dots: Red Means Stop, Blue Bounce, Spinner Says, All Tangled Up. The 13 printed cards are not used. One card is drawn at random per race, on Twisty Twirl only, when the first racer passes or stops on square 15. | SW p.23, p.28-29; user's board spec |
| 4 | What does a whirl do? | It is a portal. Stop on one end and you come out of the other at once, and your turn ends there. Nothing else you had queued this turn happens (a follow-up move, the rest of your main move). The exit does not fire. A racer pushed onto a portal on someone else's turn is moved, and the current turn carries on. | SW p.23; user's board spec |
| 5 | Wild Wilds layout | 3 roots (trip), sunbeams +2, +2, +1, +1, living trees -2 and -3, placed at random each race with the anti-loop rules in `src/boards.js`. The printed stars are not used (see row 5a for our bonus stars). | MA p.23; user's board spec |
| 5a | Bonus stars | Every board but Mild Mile gets 2 or 3 stars each race, at random on plain squares (not Start, the finish, a marker, the twist square or a special square, and never side by side). The first racer to stop on one scores 1 point for its player, and the star is gone for the rest of the race. Passing over a star does nothing. | user's board spec |
| 6 | All Tangled Up with a tie for the lead or for last | The first tied racer in turn order from the current racer is used. | Twist card (original) |
| 7 | Spinner Says | The spin happens before every main move, including Long Legs, Mole and Cheatah moves. | Twist card (original) |
| 8 | Who starts the next race? | The player whose racer was eliminated first. If nobody was eliminated, the player whose racer is farthest behind among those still on the track. With two racers each, the player who earned fewer points in the race, with a random pick on a tie. | MA p.18, p.28 |

### Rolling and main moves

| # | Question | Ruling | Source |
|---|---|---|---|
| 9 | When do number powers see a roll that might be rerolled? | After all rerolls. Party Pooper's forced rerolls come first, then the roller's own choice (Magician, Dicemonger), then Critic. Inchworm, Skipper, Lackey and the rest only see the final number. | MA p.23 #1 |
| 10 | Multipliers and plus or minus modifiers | Rocket Scientist, Blunderdog and Penguin multiply the roll. Coach, Gunk, Hare and the rest change the move. A move cannot go below 0. "Move N instead" powers (Alchemist 4, Long Legs 5, Mole 6, Magical Athlete 7, 4 and 6) replace the roll, are not multiplied, and still take modifiers. | MA p.23 #7; Gunk MA p.25; Legs MA p.26 |
| 11 | Who goes next when several powers grant a turn? | The latest trigger decides. Genius predicting a 1 loses the extra turn to Skipper, as printed. Hopfrog's end-of-turn extra turn beats a Skipper trigger from the roll. | Genius MA p.25; Skipper MA p.27 |
| 12 | Cheatah's guesser | The nearest different player to the right in turn order. Setting the die is not a roll, so number powers, rerolls and Stunner ignore it. | SW p.24 |
| 13 | Mr. Dice Guy and other racers | All six dice count as rolled. Inchworm stops the move if any die shows a 1, Lackey moves once if any die shows a 6, Le Saboteur reverses the move if any die shows a 3, and Stunner turns all six into 1s. | SW p.25 |
| 14 | Show-Off's extra rolls | "The same or lower" compares each roll with the one before it. Other racers' number powers see every extra roll. Show-Off stops automatically after rolling a 6. | SW p.25-26 |
| 15 | Nemesis says "I can roll too" | Nemesis always rolls. The game does not ask each time. | SW p.26 |
| 16 | Mush draws a racer on a 1 or 2 | The new power works from that moment, but its own number power does not apply to the roll that drew it. "Before my race" powers on the drawn card do nothing. | SW p.25 |
| 17 | Magical Athlete's table | Results 1, 4 and 6 are main moves and take modifiers. On a 5 every racer tied for the lead moves back 5, Magical Athlete included. On a 2 or 3 it does not move, so Le Saboteur ignores the 3. | SW p.25 |
| 18 | Penguin recovering | Penguin stands up right after its doubled move, as printed. A trip it picks up during that move (a root, a Baba Yaga) is cleared with it. | SW p.26 |

### Moving, stopping and passing

| # | Question | Ruling | Source |
|---|---|---|---|
| 19 | Big Baby's push | A racer that would share Baby's space is put one space behind and counts as stopping there, so that square and powers there apply. When Baby arrives on other racers, they are all put back one space and Baby counts as passing them. Start can be shared. | MA p.25 |
| 20 | Leaptoad at the ends of the track | Leaptoad does not skip Start or the finish square, even with racers on Start. | MA p.26 |
| 21 | Suckerfish | The game asks every time a racer starts any move on its space, forwards or backwards. Suckerfish and its ride arrive together, so Romantic and M.O.U.T.H. ignore the pair. | MA p.27; Romantic MA p.27 |
| 22 | Duelist's timing | A duel is offered when a racer stops on Duelist's space, when Duelist stops on theirs, and at the start of Duelist's turn for racers already there. One offer per arrival. | MA p.25 |
| 23 | Heckler's own turn | "A racer" includes Heckler, so Heckler moves 2 when its own turn ends within 1 space of where it started. | MA p.25 |
| 24 | Hog Knight's hog | A racer that stops on the rider's space takes the hog. The hog stays on its square if the rider is eliminated, and leaves the track with a rider that finishes. Racers that arrive together do not take it from each other. The hog is a piece, not a power, so <NULL> does not blank its +2 and Scoocher ignores it. | SW p.24 |
| 25 | Hotel and a player's own racers | No rent is charged between two racers of the same player. | SW p.25 |
| 26 | Kraken | Racers already on Kraken's space are tripped too. The warp is simultaneous, so stopping powers do not trigger. | SW p.25 |
| 27 | Diva with everyone on her space | Nothing happens. A swap needs a racer on a different space. | SW p.24 |
| 27a | Passing on a map square | A map square that carries a racer on (a trampoline bounce, a sun or tree square, the Blue Bounce twist) passes everyone it leaves behind on that square, as well as everyone between. So Centaur bouncing off a trampoline someone stands on whacks them, and bouncing off Banana trips the bouncer. Landing on a racer is still not passing them, and a warp (portal, mystery trampoline, canyon hole) never passes anyone. A gulch shove is the shoving racer's doing, so the shoved racer's own powers stay quiet. | user ruling |

### Copying and blanking

| # | Question | Ruling | Source |
|---|---|---|---|
| 28 | Copy Cat with a tied lead | The player picks at the start of Copy Cat's own turn. Between turns it keeps its current target while that racer is still tied for the lead. If not, it takes the first leader to its left. It never copies "before my race" powers or the powers Mush has added. | MA p.24; Mush SW p.25 |
| 29 | Copy Cat copying <NULL> | The copy never blanks the racer it was copied from, because the copied racer's power takes priority. | MA p.24; SW p.26 |
| 30 | <NULL> during a move | Blanking is checked at every step. A racer loses its powers the moment it is ahead of <NULL>, so a Leaptoad stops skipping and the W.E.R.E.M.O.U.T.H. eliminates nobody on that move. The -1 only applies to racers that start their move ahead of <NULL>. | SW p.26 |
| 31 | Understudy | It copies the powers the chosen racer holds at that moment and may pick any other racer in the race. If the copy has a "before my race" power, Understudy uses it too (its own Egg draw, its own hog). | SW p.27 |
| 32 | Egg and Twin | Egg draws 3 from the undrafted deck. Twin picks among the racers that won earlier races in this game. Both then use that racer's "before my race" power. | MA p.25, p.27 |
| 33 | Doppelgängster | Only the first racer across the line is eliminated, once per race. Doppelgängster gains that racer's printed power, without any "before my race" part. If it crosses first itself, it is eliminated. | SW p.24 |
| 34 | Re-Runner | It rejoins in every later race and takes its turn right after its player's chosen racers. If Switcharoo trades it away, it follows the new player. | SW p.26 |
| 35 | Switcharoo | The two racers swap players and turn slots. Tokens stay where they are. | SW p.27 |
| 36 | Stepdad's stepkid | The next racing racer to the left that belongs to another player, if there is one. Stepdad picks up a new stepkid when the old one is eliminated or finishes. | SW p.27 |
| 37 | Scoocher: what counts as a power happening? | Every triggered effect and every modifier that changes a move. A "can" power counts only when it is used. | MA p.27 |
| 38 | Mastermind | The prediction is public. Predicting itself and winning gives both the gold and the silver chip. | MA p.26 |
| 39 | Speed Demon | It counts all the points its player has at that moment, including points won earlier in the same race. | SW p.27 |

### Loops and stalemates (MA p.23 #5)

| # | Situation | Ruling |
|---|---|---|
| 40 | A power triggers itself again in exactly the same position (Scoocher walking into Big Baby) | The loop is completed once and then stops. A racer that is already moving or stopping always finishes that step. |
| 41 | An extra turn starts from the same position for the fifth time in one run of extra turns (Hopfrog parked behind Stunner while Inchworm cancels its 1s) | The extra turn is not taken and play passes on. Bad luck alone does not repeat a position that often. |
| 42 | Nobody rolls a die or makes a choice and the same position comes up three times (Diva and another racer swapping between two roots) | Nobody can move, so the race ends at once. Racers already home keep their chips. |
| 43 | Racers keep moving but go in circles (two Stunners pinning each other in front of a living tree) | The rulebook leaves this to the table. Online, the host can call the race off from turn 150, and it ends by itself at turn 600. Both end it like ruling 42. These are online safeguards, not printed rules. The mean race in testing is 26 turns. |

## Checked by

- `npm test`: one behaviour test per racer, the rulebooks' worked examples and notes, the boards, the game flow, and a quick interaction sweep.
- `npm run sweep`: every pair of racers (2,556 pairs) and every triple among 40 racers whose powers chain off other powers, on all four boards. The last full run played 70,192 races with 0 failures. Its closing lines are in the summary printed by the command.
