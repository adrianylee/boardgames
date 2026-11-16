// Bomb Busters — mission cards, equipment, characters, constraints and challenges.
// Transcribed from the owner's photos of the cards. Anything marked `provisional` could not be read
// fully and follows the closest reading; edit the data here — the engine reads only these fields.
//
// Mission fields
//   blue [lo, hi]        blue values in play (four of each)
//   red / yel [play, of] "play" wires are dealt; "of" values are marked (play < of = "x out of y")
//   two { red, yel }     overrides for 2 players
//   eq                   equipment cards are dealt (one per expert); ex = equipment numbers to replace
//   info                 setup token: normal | evenodd | count | none | random | negative | hidden | false2
//   chars                basic (everyone a Double Detector) | new (the new characters) | none
//   min                  fewest experts the mission allows
//   special keys         see engine.js (seq, timer, asRed, tape, nano, oxygen, constraints, challenges…)
const R = (play, of = play) => [play, of];
const m = (n, name, o) => ({ n, name, blue: [1, 12], red: R(0), yel: R(0), eq: true, info: "normal", chars: n >= 31 ? "new" : "basic", rules: [], ...o,
  level: n <= 8 ? "Training" : n <= 19 ? "Missions 9–19" : n <= 30 ? "Missions 20–30" : n <= 42 ? "Missions 31–42" : n <= 54 ? "Missions 43–54" : "Missions 55–66" });

export const MISSIONS = [
  m(1, "Training, Day 1", { blue: [1, 6], eq: false, brief: "Lesson 1: how to cut a wire. Only blue wires 1 to 6." }),
  m(2, "Training, Day 2", { blue: [1, 8], yel: R(2), eq: false, brief: "Lesson 2: how to cut a yellow wire. All yellows share the value \"yellow\"." }),
  m(3, "Training, Day 3", { blue: [1, 10], red: R(1), ex: [2, 12], brief: "Lesson 3: how NOT to cut a red wire. Equipment joins the game." }),
  m(4, "Training: First Day in the Field", { red: R(1), yel: R(2), two: { yel: R(4) }, ex: [2, 12], brief: "All 48 blue wires, one red and two yellow." }),
  m(5, "Training: Second Day in the Field", { red: R(1), yel: R(2, 3), two: { red: R(2), yel: R(2, 3) }, ex: [2, 12], brief: "This is a minefield: 2 out of 3 marked yellow values are real." }),
  m(6, "Training: Third Day in the Field", { red: R(1), yel: R(4), two: { red: R(2), yel: R(4) }, ex: [2, 12], brief: "4 yellow wires that must be cut." }),
  m(7, "Training: Last Day of Class", { red: R(1, 2), two: { red: R(1, 3) }, ex: [2, 12], brief: "Seeing double? 1 out of 2 marked red values is real." }),
  m(8, "Final Exam", { red: R(1, 2), yel: R(2, 3), two: { red: R(1, 3), yel: R(4) }, ex: [2, 12], brief: "Everything you have learned. Pass to open Missions 9–19." }),

  m(9, "A Sense of Priorities", { red: R(1), yel: R(2), two: { red: R(2), yel: R(4) }, seq: "A", brief: "Three numbers must be cut in order (2 of each before the next).",
    rules: ["You cannot cut any b wires until at least 2 a wires are cut.", "You cannot cut c wires until at least 2 a and 2 b wires are cut.", "Other values can be cut in any order."] }),
  m(10, "A Rough Patch", { red: R(1), yel: R(4), timer: 15, two: { timer: 12 }, freeOrder: true, ex: [11], brief: "15-minute timer. No turn order: say \"Snip!\" to take a turn.",
    rules: ["Anyone may take the next turn by pressing Snip!", "The same expert cannot take 2 turns in a row (except with 2 players).", "If the timer runs out, the bomb explodes."] }),
  m(11, "Blue on Red, Looks Like We Are Dead", { yel: R(2), two: { yel: R(4), noCaptainInfo: true }, asRed: true, brief: "A random number's 4 blue wires act like red wires.",
    rules: ["Cutting a wire of the drawn value detonates the bomb.", "Reveal them like red wires, when they (and reds) are all you have left."] }),
  m(12, "Wrapped in Red Tape", { red: R(1), yel: R(4), two: { red: R(2), yel: R(4) }, tape: true, brief: "Each equipment card is covered by a number card.",
    rules: ["Equipment unlocks only after 2 wires of its own value AND 2 wires of the number card on it are cut."] }),
  m(13, "Red Alert!", { red: R(3), info: "random", dealRed: true, two: { noCaptainInfo: true }, redSpecial: true, brief: "3 red wires, one dealt to each expert. Cut all 3 at once.",
    rules: ["Special action: point at the 3 red wires among all uncut wires. If any is not red, the bomb explodes.", "With 4–5 experts you may do it even with no red wire in hand.", "If you hold only red wires you must do the special action (no Reveal)."] }),
  m(14, "High-Risk Bomb Disposal Expert (aka NOOB)", { red: R(2), yel: R(2, 3), two: { red: R(3), yel: R(4) }, rookie: true, brief: "One random expert is the rookie.",
    rules: ["If the rookie fails a Dual Cut, the bomb explodes.", "The rookie cannot use equipment 9 (Stabilizer)."] }),
  m(15, "Mission in Novosibirsk", { red: R(1, 3), two: { red: R(2, 3) }, novo: true, brief: "Equipment is face down. Cutting all 4 wires of the visible number flips one.",
    rules: ["When all 4 wires of the visible number card are cut, one face-down equipment card flips and is usable at once.", "Then the next number card is revealed."] }),
  m(16, "Time to Reprioritize (Is this déjà vu?)", { red: R(1), yel: R(2, 3), two: { red: R(2), yel: R(4) }, seq: "B", brief: "Three numbers in order — all 4 of each before the next.",
    rules: ["You cannot cut b wires until all 4 a wires are cut.", "You cannot cut c wires until all 4 a and all 4 b wires are cut."] }),
  m(17, "Rhett Herrings", { red: R(2, 3), two: { red: R(3) }, rhett: true, brief: "One expert, Rhett Herrings, only ever gives false information.",
    rules: ["Rhett places 2 FAKE info tokens at setup: each means \"this wire is NOT this value\".", "When a Dual Cut in Rhett's hand fails, Rhett's token shows the stated value (also false).", "Rhett cannot use equipment cards (but joins Walkie-talkies and General Radar)."] }),
  m(18, "BAT-Helping-Hand", { red: R(2), two: { red: R(3) }, info: "none", bat: true, brief: "The General Radar is always on. Each turn a number decides who cuts.",
    rules: ["The active expert reveals the top number card and runs the General Radar on it.", "They choose who (maybe themselves) must cut that value.", "If the chosen expert has no wire of that value, they reveal one wire and the dial advances."] }),
  m(19, "In the Belly of the Beast", { red: R(1), yel: R(2, 3), two: { red: R(2) }, brief: "The mad scientist's secret base. No special rules — play carefully." }),

  m(20, "The Big Bad Wolf", { red: R(2), yel: R(2), two: { red: R(2, 3), yel: R(4) }, xLast: true, ex: [2], brief: "The last wire dealt to each stand is unsorted at the far right (X).",
    rules: ["X wires are not in order.", "Equipment and personal equipment cannot be used on X wires; the General Radar ignores them."] }),
  m(21, "Death by Haggis", { red: R(1, 2), two: { red: R(2) }, info: "evenodd", brief: "Info tokens only say whether a wire is even or odd." }),
  m(22, "Negative Impressions", { red: R(1), yel: R(4), info: "negative", brief: "At setup, show 2 values you do NOT have.",
    rules: ["Each expert places 2 tokens beside their stand for values they do not hold (yellow allowed)."] }),
  m(23, "Defusing in Fordwich", { red: R(1, 3), two: { red: R(2, 3) }, eq: false, fordwich: true, brief: "No equipment yet: a deck of 7 waits. Cut the 4 wires of the number card together.",
    rules: ["The 4 wires of the number card must be cut at the same time (special action). If it fails, the bomb explodes.", "Until then, one equipment card is discarded at the end of every round.", "Once done, every remaining equipment card is usable at once."] }),
  m(24, "Tally Ho!", { red: R(2), two: { red: R(3) }, info: "count", brief: "Info tokens are ×1 / ×2 / ×3: how often that value is on the stand." }),
  m(25, "The Better to Hear You with...", { red: R(2), two: { red: R(3) }, noSpeak: true, brief: "No numbers in chat! Typing one advances the dial.",
    rules: ["Do not type any wire number in chat (digits or words). Each slip advances the detonator 1 space."] }),
  m(26, "Speaking of the Wolf...", { red: R(2), two: { red: R(3) }, pickNumber: true, ex: [10], brief: "Each turn, flip a visible number card down and cut that value.",
    rules: ["Choose one face-up number card, flip it down, and cut that value.", "If no cards are face up, they all flip back.", "If you hold none of the visible values, skip your turn (the dial does not move)."] }),
  m(27, "Playing with Wire", { red: R(1), yel: R(4), two: { noCaptainInfo: true }, chars: "none", yellowDraft: true, ex: [7], brief: "No Double Detectors. After 2 yellows are cut, draft extra info tokens.",
    rules: ["Everyone's character is face down: no Double Detectors.", "As soon as the first 2 yellow wires are cut, info tokens equal to the team size are drafted, captain first."] }),
  m(28, "Captain Careless", { red: R(2), yel: R(4), two: { red: R(3), yel: R(4) }, careless: true, brief: "The captain forgot their tools.",
    rules: ["Captain Careless has no Double Detector and cannot use equipment.", "If Captain Careless fails a Dual Cut, the bomb explodes."] }),
  m(29, "Guessing Game", { red: R(3), two: { noCaptainInfo: true }, guessing: true, brief: "Number cards in hand. The player on your right hides one each turn.",
    rules: ["Before your turn, the player on your right puts one of their number cards face down.", "After your turn it is revealed: if you just cut that value, the dial advances. You take the card."] }),
  m(30, "Speed Mission!", { red: R(1, 2), yel: R(4), timer: 10, provisional: true, unavailable: "Temporarily locked: this mission needs the card's sound file.", brief: "Race the clock: 10 minutes (the card plays a sound file)." }),

  m(31, "With One Hand Tied Behind My Back", { red: R(2, 3), constraints: "choose", brief: "Starting with the captain, everyone picks a constraint (A–E).",
    rules: ["Apply your constraint on every turn.", "If you cannot at the start of your turn, it flips face down and you play normally."] }),
  m(32, "Pranks-A-Plenty", { red: R(2), two: { red: R(3) }, constraints: "captain", brief: "One visible constraint for everyone. The captain may change it.",
    rules: ["Everyone applies the visible constraint.", "At the start of each turn, the captain may replace it with the next card.", "If you cannot play, skip (the dial does not move)."] }),
  m(33, "What Happens in Vegas...", { red: R(2, 3), two: { red: R(3) }, info: "evenodd", brief: "Even/odd info tokens only." }),
  m(34, "The Weakest Link", { red: R(1), min: 3, constraints: "weakest", brief: "A secret weakest link has a secret constraint.",
    rules: ["Only the weakest link applies their constraint. If they cannot play, the dial advances 2.", "At the start of your turn you may accuse: name the weakest link and their constraint. Wrong: dial +1. Right: everything is revealed and personal equipment works again.", "Personal equipment is off until the weakest link is found."] }),
  m(35, "No Link, Single Wire", { red: R(2, 3), yel: R(4), two: { red: R(3), yel: R(4) }, xFirst: true, ex: [2], brief: "One unsorted blue X wire per stand — cut only after all 4 yellows.",
    rules: ["X wires can be cut only after all 4 yellow wires are cut.", "Equipment cannot be used on X wires; the General Radar ignores them."] }),
  m(36, "Panic under the Palm Trees", { red: R(1, 3), yel: R(2), two: { red: R(2, 3), yel: R(4) }, palm: true, brief: "Five numbers in a line, cut in arrow order.",
    rules: ["Values in the line must be cut in order, starting next to the arrow.", "After cutting 2 wires of that number, its card goes and the cutter chooses which end the arrow moves to."] }),
  m(37, "Joker's Gone Wild", { red: R(2), two: { red: R(3) }, constraints: "rotate", brief: "A visible constraint changes every time a value is finished.",
    rules: ["Everyone applies the visible constraint.", "Each time all 4 wires of a value are cut, the next constraint replaces it.", "If nobody can play for a whole round, the dial advances and the constraint changes."] }),
  m(38, "Knit a Wire, Purl a Wire", { red: R(2), two: { red: R(3) }, flip: "captain", brief: "The captain's last wire faces the team, not the captain.",
    rules: ["Only the captain can cut their flipped wire, with a plain cut (no equipment or detectors). If it fails, the bomb explodes.", "If your only option is the captain's flipped wire, skip and the dial advances."] }),
  m(39, "The 4 Noble Wires", { red: R(2, 3), yel: R(4), two: { red: R(3), yel: R(4), noCaptainInfo: true }, eq: false, info: "random", noble: true, brief: "Cut the 4 wires of the number card together before the deck runs out.",
    rules: ["Special action: point at the 4 wires of the number card. If it fails, the bomb explodes.", "Until done, one number card is discarded at the end of every round. If the deck is empty, the bomb explodes.", "Once done, the remaining number cards are dealt out as extra info."] }),
  m(40, "Hard to Die (A Christmas Tale)", { red: R(3), two: { noCaptainInfo: true }, info: "count", brief: "×1 / ×2 / ×3 info tokens." }),
  m(41, "Latin Bombshell", { red: R(1, 3), yel: "players", two: { red: R(2, 3) }, tripwires: true, dialStart: 1, provisional: true, brief: "Yellow TRIPWIRES, one each, cut one by one.",
    rules: ["Yellow wires are not cut normally. Special action: point at a teammate's wire and say \"tripwire\".", "If it is yellow it is cut and the dial moves back 1. If not, it gets an info token and the dial advances.", "If all you have left is your own tripwire (and reds), skip your turn."] }),
  m(42, "Time to Run Away and Join the Circus", { red: R(1, 3), yel: R(4), unavailable: "Temporarily locked: this mission needs the card's sound file.", brief: "The Joker's circus (the card plays a sound file). Play as usual." }),

  m(43, "Nano the Robot", { red: R(3), nano: "robot", ex: [10], noChar: ["xray"], two: { randomCaptainInfo: true }, brief: "Nano holds face-down wires and walks the track.",
    rules: ["After every turn Nano moves 1 space (it bounces at 12 and 1).", "Cutting wires of Nano's current number takes one of Nano's wires into your hand.", "Every wire must be cut, including Nano's."] }),
  m(44, "Underwater Pressure", { red: R(1, 3), oxygen: "round", ex: [10], noChar: ["xray"], brief: "Each cut costs oxygen by depth. The tank refills every round.",
    rules: ["Cost: wires 1–4 = 1 oxygen, 5–8 = 2, 9–12 = 3.", "The reserve refills at the start of each captain's turn.", "Not enough oxygen: skip and the dial advances."] }),
  m(45, "Seeking Volunteers", { red: R(2), two: { red: R(3) }, volunteers: true, ex: [10, 11], brief: "The captain reveals a number; the first to say \"Snip!\" cuts it.",
    rules: ["If the volunteer lacks that value, or backs out, the dial advances.", "If nobody volunteers, the captain chooses someone. If they lack it, they reveal a wire and the dial advances."] }),
  m(46, "Secret Agent", { yel: R(4), yelValues: [5.1, 6.1, 7.1, 8.1], sevens: true, ex: [7], brief: "007: all four 7 wires must be cut last, together.",
    rules: ["You cannot name 7 in a normal cut.", "When you hold only 7s, cut all four 7s at once (special action). If it fails, the bomb explodes."] }),
  m(47, "Calculate the Odds", { red: R(2, 3), two: { red: R(3) }, calc: true, ex: [10], brief: "Add or subtract two number cards to choose which value you cut.",
    rules: ["Pick 2 available number cards; their sum or difference is the value you must cut.", "If you cannot (or will not) play, the dial advances."] }),
  m(48, "Lethal Wires 3", { red: R(2), yel: R(3), two: { red: R(3) }, dealYellow: true, yellowSpecial: true, brief: "3 yellow wires, dealt one each. Cut all 3 together.",
    rules: ["Yellow wires are cut only by the special action: point at the 3 yellow wires.", "If it fails, every pointed wire gets an info token and the dial advances 1."] }),
  m(49, "Message in a Bottle", { red: R(2), two: { red: R(3) }, oxygen: "give", ex: [10], noChar: ["xray"], brief: "To cut a value, give that many oxygen tokens to a teammate.",
    rules: ["Example: to cut 5s, give 5 oxygen to one teammate.", "Not enough oxygen: skip and the dial advances."] }),
  m(50, "The Blackest Sea", { red: R(2), yel: R(2), two: { red: R(3), yel: R(4) }, blackest: true, brief: "No markers, no tracker. Info tokens sit beside the stand.",
    rules: ["The red/yellow markers and validation tracker are hidden.", "Info tokens are placed beside the stand, not in front of a wire. Remember where they pointed!"] }),
  m(51, "It's Your (Un)Lucky Day!", { red: R(1), two: { red: R(2), noCaptainInfo: true }, sir: true, dialBonus: 1, ex: [10], brief: "Sir or Ma'am draws a number and picks who cuts it.",
    rules: ["The active expert reveals a number card and chooses who must cut it.", "If the chosen expert has none, they reveal one of their wires and the dial advances.", "The dial starts with one extra space."] }),
  m(52, "Dirty Double-crossers", { red: R(3), info: "false2", fakeAll: true, ex: [1, 12], brief: "Every info token is false.",
    rules: ["At setup each expert places 2 tokens whose values do NOT match their wires.", "When a Dual Cut fails, the token shows the stated value — which is false."] }),
  m(53, "Nano Nano", { red: R(2), two: { red: R(3) }, nano: "dial", ex: [6, 9], brief: "No dial: Nano is the timer. If it reaches 12, kaboom.",
    rules: ["Success: Nano +1. Success on Nano's own number: Nano −1. Failure: Nano +2.", "If Nano reaches 12, the bomb explodes."] }),
  m(54, "The Attack of Rabbit the Red", { red: R(0), oxygen: "spend", ex: [10], noChar: ["xray"], provisional: true, brief: "Each cut spends oxygen by depth; every finished value refills it.",
    rules: ["Cost: wires 1–4 = 1 oxygen, 5–8 = 2, 9–12 = 3, paid to the reserve.", "Each time a value is finished, every expert takes 1 oxygen back.", "Not enough oxygen: skip and the dial advances."] }),

  m(55, "Doctor Nope's Challenge", { red: R(2), two: { red: R(2, 3) }, challenges: true, dialStart: 1, brief: "Complete Doctor Nope's challenges to wind the dial back.",
    rules: ["One challenge card per expert. Completing one discards it and moves the dial back 1."] }),
  m(56, "Tripwires", { red: R(2, 3), two: { red: R(3) }, flip: "one", brief: "Each expert's last wire faces their teammates, not them.",
    rules: ["You must cut your own flipped wire yourself with a plain cut (name a value for it). If it fails, the bomb explodes.", "You may Dual Cut a teammate's flipped wire, but the dial advances 1."] }),
  m(57, "An Impossible Mission", { red: R(1), two: { red: R(2) }, constraints: "paired", ex: [10], brief: "Each number hides a constraint that activates when it is finished.",
    rules: ["When all 4 wires of a value are cut, its paired constraint becomes the active one.", "If nobody can play for a whole round, the bomb explodes."] }),
  m(58, "Double and/or Nothing", { red: R(2), two: { red: R(3) }, info: "none", chars: "basic", doubleNothing: true, ex: [4, 7], brief: "No info tokens at all — but Double Detectors never run out.",
    rules: ["Failed cuts give no information.", "Everyone may use their Double Detector every turn."] }),
  m(59, "Nano to the Rescue", { red: R(2, 3), two: { red: R(3) }, nano: "line", ex: [10], noChar: ["xray"], brief: "Nano walks a line of number cards; cut the value it stands on.",
    rules: ["Move Nano forward to a card whose value you hold (or stay), cut that value, then choose Nano's facing.", "If you cannot, skip: the dial advances and Nano turns around.", "When a value is finished, its card flips down."] }),
  m(60, "Yep, it's Doctor Nope!", { red: R(2, 3), two: { red: R(3) }, challenges: true, dialStart: 1, brief: "More of Doctor Nope's challenges." }),
  m(61, "Sharing is Caring", { red: R(1), two: { red: R(2) }, constraints: "shift", brief: "Everyone has a constraint; the team can pass them around.",
    rules: ["Before each captain's turn the team may shift constraints one seat clockwise or counter-clockwise.", "You may swap yours for a random one from F–L at any time (dial +1).", "If you cannot play, skip. If nobody can play for a whole round, the bomb explodes."] }),
  m(62, "Armageddon Roulette", { red: R(2), two: { red: R(3) }, roulette: true, dialStart: 1, brief: "Finishing a drawn number moves the dial back.",
    rules: ["Each time all 4 wires of a face-up number card are cut, the dial moves back 1."] }),
  m(63, "It is Positively Titanic", { red: R(2), two: { red: R(3) }, oxygen: "titanic", ex: [10], noChar: ["xray"], brief: "One shared oxygen supply travels around the table.",
    rules: ["To cut a value, put that many oxygen tokens in the reserve.", "At the end of your turn, pass all your oxygen to the left.", "The captain collects the reserve at the start of each round."] }),
  m(64, "Return of the Tripwires", { red: R(1), two: { red: R(2) }, flip: "two", brief: "Two flipped wires each: the lower at the far left, the higher at the far right.",
    rules: ["You must cut your own flipped wires with a plain cut. If it fails, the bomb explodes.", "Dual Cutting a teammate's flipped wire advances the dial 1."] }),
  m(65, "Hand-Me-Downs", { red: R(3), min: 3, handme: true, ex: [10], noChar: ["xray"], brief: "You may only cut values on your number cards — and you pass one on each turn.",
    rules: ["Cut a value matching one of your face-up number cards, or skip (dial +1).", "At the end of your turn, give one of your face-up number cards to a teammate."] }),
  m(66, "The Final Countdown", { red: R(2), yel: R(2), unavailable: "Needs the Bunker card — send a clear photo of both sides.", brief: "Storm Doctor Nope's bunker." }),
];

// Equipment: base cards 1–12 unlock after 2 wires of their number are cut. Expansion cards marked
// "×2" on the card (e.g. 9 9) need all 4 wires of that number; False Bottom needs 2 yellow wires.
export const EQUIPMENT = {
  1: { name: "Label ≠", unlock: 1, need: 2, when: "any", text: "Put a ≠ token in front of 2 adjacent wires of different values (one may be cut)." },
  2: { name: "Walkie-Talkies", unlock: 2, need: 2, when: "any", text: "Swap a wire with a teammate: you each choose one of your uncut wires to give." },
  3: { name: "Triple Detector", unlock: 3, need: 2, when: "turn", text: "During a Dual Cut, state a value (not yellow) and point at 3 wires on one teammate's stand." },
  4: { name: "Post-It", unlock: 4, need: 2, when: "any", text: "Put an info token in front of one of your blue wires." },
  5: { name: "Super Detector", unlock: 5, need: 2, when: "turn", text: "During a Dual Cut, state a value (not yellow) and point at a teammate's whole stand." },
  6: { name: "Rewinder", unlock: 6, need: 2, when: "any", text: "Move the detonator dial back 1 space." },
  7: { name: "Emergency Batteries", unlock: 7, need: 2, when: "any", text: "Flip 1 or 2 used character cards face up: usable again this mission." },
  8: { name: "General Radar", unlock: 8, need: 2, when: "any", text: "Name a number 1–12. Everyone says whether they still hold an uncut blue wire of it." },
  9: { name: "Stabilizer", unlock: 9, need: 2, when: "start", text: "Before a Dual Cut this turn: a failure does not move the dial, and a red wire does not explode." },
  10: { name: "X or Y Ray", unlock: 10, need: 2, when: "turn", text: "During a Dual Cut, state 2 values (from your hand) for one wire, yellow included." },
  11: { name: "Coffee Mug", unlock: 11, need: 2, when: "turn", text: "Skip your turn and choose who plays next; play continues clockwise from them." },
  12: { name: "Label =", unlock: 12, need: 2, when: "any", text: "Put an = token in front of 2 adjacent wires of the same value (one may be cut)." },
  FB: { name: "False Bottom", unlock: "Y", need: 2, when: "instant", exp: true, text: "Instant: 2 more equipment cards join the game." },
  SL: { name: "Single Wire Label", unlock: 2, need: 4, when: "any", exp: true, text: "Put a ×1 token in front of one of your blue wires: that value appears once on your stand." },
  GH: { name: "Grappling Hook", unlock: 11, need: 4, when: "any", exp: true, text: "Take a teammate's uncut wire without revealing it and put it in order in your hand." },
  FP: { name: "Fast Pass Card", unlock: 9, need: 4, when: "turn", exp: true, text: "Solo Cut 2 identical wires of yours, even if they are not the last of that value." },
  DI: { name: "Disintegrator", unlock: 10, need: 4, when: "instant", exp: true, text: "Instant: draw a random number; everyone cuts their remaining wires of that value." },
  ED: { name: "Emergency Drop", unlock: 3, need: 4, when: "instant", exp: true, text: "Instant: every used equipment card flips face up and can be used again." },
};

// Character cards (personal equipment, once per mission unless a mission says otherwise).
export const CHARACTERS = {
  double: { name: "Double Detector", text: "During a Dual Cut, state a value and point at 2 wires on one teammate's stand." },
  triple: { name: "Triple Detector", text: "During a Dual Cut, state a value (not yellow) and point at 3 wires on one teammate's stand." },
  walkie: { name: "Walkie-Talkies", text: "Swap a wire with a teammate (you each choose one)." },
  radar: { name: "General Radar", text: "Name a number: everyone says whether they hold an uncut blue wire of it." },
  xray: { name: "X or Y Ray", text: "During a Dual Cut, state 2 values from your hand for one wire." },
};

export const CONSTRAINTS = {
  A: "You must cut only EVEN wires.", B: "You must cut only ODD wires.", C: "You must cut only wires 1 to 6.", D: "You must cut only wires 7 to 12.",
  E: "You must cut only wires 4 to 9.", F: "You CANNOT cut wires 4 to 9.", G: "You CANNOT use equipment cards or your own personal equipment.",
  H: "If your cut or a cut in your hand FAILS, no info token is placed. You CANNOT cut a wire indicated by an info token. (No Post-It.)",
  I: "You CANNOT cut the far-right wire (highest) on your teammates' stands.", J: "You CANNOT cut the far-left wire (lowest) on your teammates' stands.",
  K: "You CANNOT do a Solo Cut.", L: "If the cut FAILS, advance the detonator dial 2 spaces (instead of 1).",
};

export const CHALLENGES = {
  1: "Instead of their action, an expert cuts a teammate's wire saying \"It is RED\". If it is not red, the bomb explodes!",
  2: "4 experts consecutively cut EVEN numbers.",
  3: "The uncut wires on a stand consist only of 2-wire pairs, separated by cut wires.",
  4: "The sum of the first 3 validated values equals 18.",
  5: "2 experts consecutively perform the Solo Cut action.",
  6: "On a single stand, at least 5 uncut wires are isolated (their neighbours are cut).",
  7: "3 experts consecutively cut sequential values (up or down), e.g. 8-9-10 or 5-4-3.",
  8: "The first 2 validated values are these two numbers:",
  9: "A stand has only uncut ODD blue wires (at least 6 of them).",
  10: "On a single stand at least 7 wires are cut, but the 2 wires at each end are not.",
};
