// Long Shot horse card sets and track events. Shared by the server engine and the browser.
//
// SOURCES. Each card says where its text came from:
//   "photo"     read from a photo of the printed card the user supplied (cost, odds and bar visible).
//   "user"      the user's written list (sets 1 to 4). Cost and bar not shown, so they follow the
//               printed pattern below.
//   "rulebook"  the user's list, cross-checked against the card pictured in the official rulebook.
//   "generated" NOT a real card. Invented to fill a gap the user asked us to fill (sets 2, 3 and 4),
//               written to match the style and strength of the other cards in that set.
// `note` records any wording we had to interpret. Nothing that was unreadable in a photo was filled in:
// see UNREADABLE at the bottom.
//
// PRINTED PATTERN. Every clearly photographed set (Market, Scoring, Jockey, Concession, Mixed Bag) prints the
// same X marks on each horse number's secondary movement bar, and the same cost for each number except Pie in
// the Sky. Cards whose bar or cost was hidden or not photographed use this pattern.
export const BARS = [[6], [5], [1], [2], [1, 4], [2, 3], [1, 3], [2, 4]];
export const COSTS = [10, 10, 8, 8, 6, 6, 4, 4];
export const ODDS = [[5, 4, 3], [5, 4, 3], [6, 5, 4], [6, 5, 4], [7, 6, 5], [7, 6, 5], [9, 8, 7], [9, 8, 7]];

// `on` is when the ability can fire, as the rulebook's trigger icons name them:
//   roll (with `die`), concession, helmet, jersey, bet, bought, scoring, alt (an alternate action),
//   set (completing a helmet + jersey pair), row / column (completing a concession line), passive.
const card = (set, n, name, on, text, source, extra = {}) => ({ id: `${set}${n}`, set, n, name, on, text, source, cost: COSTS[n - 1], ...extra });

export const SETS = [
  { id: "apple", name: "Apple Core", from: "user" },
  { id: "gate", name: "Gate", from: "user" },
  { id: "set3", name: "Set 3", from: "user" },
  { id: "boot", name: "Boot", from: "user" },
  { id: "market", name: "Market", from: "photo" },
  { id: "scoring", name: "At Scoring", from: "photo" },
  { id: "jockey", name: "Jockey", from: "photo" },
  { id: "concession", name: "Concession", from: "photo" },
  { id: "mixed", name: "Mixed Bag", from: "photo" },
];

export const CARDS = [
  // Set 1, Apple Core: the user's list.
  card("apple", 1, "Chain Reaction", "column", "When you complete a vertical concession column, mark any concession coin.", "user"),
  card("apple", 2, "Too Lucky", "roll", "Earn $2 whenever she's rolled.", "user", { die: 2 }),
  card("apple", 3, "Scatter Shot", "concession", "When you take the Concession action, you may mark a coin one number off the horse rolled.", "user"),
  card("apple", 4, "Early Bird Special", "bet", "Your bet is free when placed on a horse you have no bet on.", "rulebook",
    { note: "The user's list says 'your first bet on the rolled horse is free'; the printed card in the rulebook says the same thing this way." }),
  card("apple", 5, "Charley Horse", "row", "When you complete a horizontal concession row, move any horse back 1 space.", "user"),
  card("apple", 6, "Miracle Worker", "bought", "When bought: mark any single concession coin, helmet or jersey.", "rulebook"),
  card("apple", 7, "Better Safe Than Sorry", "scoring", "At scoring: gain $2 for each horse you have a bet on.", "rulebook"),
  card("apple", 8, "Nitro Nellie", "helmet", "When you mark her helmet, move any horse forward 1 space.", "user",
    { note: "'When you buy her helmet' read as taking the Helmet action on horse 8." }),

  // Set 2, Gate: 1 to 6 from the user's list, 7 and 8 generated.
  card("gate", 1, "Row Your Boat", "row", "Earn $2 when you complete a horizontal concession row.", "user"),
  card("gate", 2, "Make It Rain", "bought", "When bought: place a free $1 bet on every even-numbered horse, or on every odd-numbered horse.", "user",
    { note: "Horses that cannot take a bet (finished, or past the No Bet line without your helmet) are skipped." }),
  card("gate", 3, "Cook the Books", "bet", "When you take the Bet action, also place a free $1 bet on any horse.", "user"),
  card("gate", 4, "Mint Condition", "helmet", "When you mark a helmet, you may also bet up to $2 of your own money on the rolled horse.", "user"),
  card("gate", 5, "Bottom Dollar", "scoring", "At scoring: get back the money you bet on horses that did not pass the No Bet line.", "user"),
  card("gate", 6, "Dirty Laundry", "jersey", "When you take the Jersey action, you may mark the jersey of any horse you have bet on instead of the rolled horse.", "user"),
  card("gate", 7, "Penny Saved", "column", "Earn $2 when you complete a vertical concession column.", "generated",
    { note: "Generated: the column twin of Row Your Boat." }),
  card("gate", 8, "Double Down", "bet", "When you take the Bet action on a horse you already have a bet on, add a free $1 to that bet.", "generated",
    { note: "Generated: a small free-bet bonus in the style of Cook the Books, gated on an existing bet." }),

  // Set 3: 7 and 8 from the user's list, 1 to 6 generated. The set is about moving horses.
  card("set3", 1, "Slow and Steady", "helmet", "When you mark the helmet of a horse in last place (or tied for last), move it ahead 2 spaces.", "generated",
    { note: "Generated: the helmet version of Cheer Up Buttercup, at a smaller move because it needs no bet." }),
  card("set3", 2, "Kick Start", "jersey", "When you take the Jersey action, you may also move the rolled horse forward 1 if it has not passed the No Bet line.", "generated",
    { note: "Generated: a one-space nudge like Rocket Boots, on the jersey." }),
  card("set3", 3, "Mud Lark", "concession", "When you take the Concession action and the rolled horse is in last place (or tied for last), move it ahead 1.", "generated",
    { note: "Generated: a catch-up move on the concession, smaller than Cheer Up Buttercup." }),
  card("set3", 4, "Hold Your Horses", "column", "When you complete a vertical concession column, move any horse back 2 spaces.", "generated",
    { note: "Generated: the column counterpart of Charley Horse, one space stronger for a less common trigger." }),
  card("set3", 5, "Catch Up Kate", "bet", "When you bet on a horse that is not in the lead (or tied for the lead), you may move it forward 1.", "generated",
    { note: "Generated: Cheer Up Buttercup's idea at a wider trigger and a smaller move." }),
  card("set3", 6, "Second Wind", "passive", "Whenever this horse is rolled while in last place (or tied for last), it moves 1 additional space.", "generated",
    { note: "Generated: the owner-only version of the Comeback Kid track event, for this horse alone." }),
  card("set3", 7, "Cheer Up Buttercup", "bet", "When you bet on the rolled horse and it is in last place (or tied for last), move it ahead 3 spaces.", "user"),
  card("set3", 8, "Donut Dollie", "passive", "Whenever you use a concession bonus that moves one or two horses, each of those horses moves 1 extra space.", "user"),

  // Set 4, Boot: 1, 2, 7 and 8 from the user's list (they match the Jockey and Mixed Bag photos), 3 to 6 generated.
  card("boot", 1, "Rocket Boots", "helmet", "If you mark a helmet on a horse before the No Bet line, move that horse +1.", "photo"),
  card("boot", 2, "Lemonade Stan", "concession", "Instead of marking, you may erase a marked coin of the rolled number.", "photo",
    { note: "Printed as 'Instead, you may erase the [horse die] mark.' Read as erasing one of your marked coins that shows the rolled number, so the line can be completed again." }),
  card("boot", 3, "Polished Spurs", "jersey", "If you mark a jersey on a horse before the No Bet line, move that horse +1.", "generated",
    { note: "Generated: the jersey twin of Rocket Boots." }),
  card("boot", 4, "Lucky Horseshoe", "roll", "When rolled: erase the mark on one of your used wild horseshoes.", "generated",
    { die: 4, note: "Generated: a die-roll trigger like Fair Play and Magic Hate Ball, with the effect of Five Leaf Clover." }),
  card("boot", 5, "Muddy Hooves", "roll", "When rolled: you may move any one horse back 1 space.", "generated",
    { die: 5, note: "Generated: a die-roll trigger, half the size of Fair Play's push and pointed backwards." }),
  card("boot", 6, "Saddle Up", "helmet", "If you mark a helmet on a horse you have a bet on, gain $2.", "generated",
    { note: "Generated: same size as Photo Finish's $2, on a different condition." }),
  card("boot", 7, "Fair Play", "roll", "When rolled: move a horse that is not in the lead (or tied for the lead) +2 spaces.", "photo", { die: 7 }),
  card("boot", 8, "Magic Hate Ball", "roll", "When rolled: all other players lose $2.", "photo", { die: 8 }),

  // Market: photo 1. Bars on 2, 3, 4, 6, 7 and 8, and costs on 2, 3, 4, 6 and 7, were hidden under other cards
  // and follow the printed pattern; every visible one matched it.
  card("market", 1, "Numbers Game", "bought", "When bought: at the end of this round, set the horse die to 1. Do not roll the horse die next round.", "photo",
    { note: "Next round only the movement die is rolled; horse 1 moves." }),
  card("market", 2, "Half Off Sale", "bought", "When bought: you may buy an additional horse for half price.", "photo"),
  card("market", 3, "Loosey Goosey", "bought", "When bought: erase up to two marks on your wild horseshoes.", "photo"),
  card("market", 4, "Clip 'n Save", "bought", "When bought: receive a refund of $2 for each horse you own, including this one.", "photo"),
  card("market", 5, "Tollbooth Tina", "passive", "When an opponent buys a second horse, they must first pay you $2.", "photo",
    { note: "Applies when the purchase would give that opponent their second horse." }),
  card("market", 6, "Kick the Tires", "alt", "Alternate action: you may sell this horse back to the bank for its cost if no horse has finished the race.", "photo"),
  card("market", 7, "Inventory Check", "bought", "When bought: mark any 2 jerseys. Do not perform the Jersey actions.", "photo"),
  card("market", 8, "Capital Gains", "roll", "When rolled: gain $1 for each horse you own.", "photo", { die: 8 }),

  // At Scoring: photo 2.
  card("scoring", 1, "Golden Corral", "scoring", "At scoring: if you own 3 horses, gain $10.", "photo", { note: "Read as 3 or more horses." }),
  card("scoring", 2, "Pie in the Sky", "scoring", "At scoring: if this horse did not pass the finish line, lose $10.", "photo", { cost: 4 }),
  card("scoring", 3, "Show Me the Money", "scoring", "At scoring: if you own a horse that finishes in 3rd place, earn an additional $10.", "photo"),
  card("scoring", 4, "Dance Card", "scoring", "At scoring: all horse owners gain $4 for each owned horse that is marked off on this horse's card.", "photo"),
  card("scoring", 5, "Marks the Spot", "scoring", "At scoring: gain $1 for each horse that is marked off on this card.", "photo"),
  card("scoring", 6, "Lone Ranger", "scoring", "At scoring: gain $2 for each horse you only have a helmet or a jersey for.", "photo"),
  card("scoring", 7, "Bread Line", "scoring", "At scoring: gain an additional $3 for each filled horizontal row in your concession grid.", "photo"),
  card("scoring", 8, "Great Appreciation", "scoring", "If this horse finishes the race, all three purses are increased by $10.", "photo",
    { note: "Printed as 'all three winnings'. Read as the 1st, 2nd and 3rd purses, paid to whoever owns those finishers." }),

  // Jockey: photo 3. The card back reads 'This set of Horse Cards focuses on the Jockey Actions.'
  card("jockey", 1, "Rocket Boots", "helmet", "If you mark a helmet on a horse before the No Bet line, move that horse +1.", "photo"),
  card("jockey", 2, "Favorite Snack", "set", "When you complete a helmet + jersey set, erase a mark on your concession bonuses.", "photo",
    { note: "The erased bonus can be marked again later." }),
  card("jockey", 3, "Spur of the Moment", "set", "When you complete a helmet + jersey set, advance that horse +2.", "photo"),
  card("jockey", 4, "Into Thin Air", "jersey", "Instead of marking, you may erase any mark on the rolled horse's card.", "photo",
    { note: "Pre-printed X marks can be erased too; the card does not say otherwise." }),
  card("jockey", 5, "Laundry Day", "scoring", "At scoring: if you have no helmet + jersey sets, gain $10.", "photo"),
  card("jockey", 6, "Photo Finish", "helmet", "If you mark a horse that is past the No Bet line but not finished, gain $2.", "photo"),
  card("jockey", 7, "Sticky Fingers", "jersey", "Steal $2 from the owner of the horse card you marked.", "photo",
    { note: "Nothing happens if that card is unowned or is yours." }),
  card("jockey", 8, "Product Placement", "set", "When you complete a helmet + jersey set, place a free bet on that horse.", "photo",
    { note: "The printed bet icon shows no amount. Read as a free bet of up to $3, the Bet action's limit." }),

  // Concession: photo 4. Every ability here triggers from the Concession action.
  card("concession", 1, "Out of Alignment", "concession", "When you complete a row or column, gain $1.", "photo"),
  card("concession", 2, "Silver Spoon", "concession", "When you mark a $7 bonus, gain $9 instead.", "photo"),
  card("concession", 3, "Receding Mare Line", "concession", "When you mark a bonus to move a horse back, you may move that horse back 1 additional space.", "photo"),
  card("concession", 4, "Three Four Five", "concession", "When you mark the free $3 bet bonus, place a free $5 bet instead.", "photo"),
  card("concession", 5, "Five Leaf Clover", "concession", "When you complete a horizontal row, erase a used wild horseshoe.", "photo"),
  card("concession", 6, "Equestrian Inception", "concession", "If you marked the free horse bonus to own this horse, gain $6.", "photo"),
  card("concession", 7, "Jack Pot", "concession", "When you mark all three $7 bonuses, gain $7.", "photo"),
  card("concession", 8, "You Bettor, You Bet", "concession", "When you complete a row or column, remove your bet from any horse to gain that money.", "photo"),

  // Mixed Bag: photo 5. The cards carry an 'L' set mark; 'Mixed Bag' is our label, not a printed name.
  card("mixed", 1, "Bettor Butter", "bet", "Instead, you may bet on the horse numbered one below the rolled horse.", "photo",
    { note: "Printed as 'bet on [horse die] -1'. No effect when horse 1 is rolled." }),
  card("mixed", 2, "Lemonade Stan", "concession", "Instead of marking, you may erase a marked coin of the rolled number.", "photo",
    { note: "Same card as Boot 2. Printed as 'Instead, you may erase the [horse die] mark.'" }),
  card("mixed", 3, "Triple Scoop", "bet", "Instead, place a $1 bet on each of 2 other horses.", "photo",
    { note: "Paid from your money, like a normal bet." }),
  card("mixed", 4, "Double Crosser", "jersey", "Mark an additional X on the same horse card.", "photo"),
  card("mixed", 5, "Fancy Hat", "bet", "After betting on a horse you have a helmet for, gain $1.", "photo"),
  card("mixed", 6, "Partner in Crime", "bought", "When bought: move this horse and another horse +2 spaces each.", "photo"),
  card("mixed", 7, "Fair Play", "roll", "When rolled: move a horse that is not in the lead (or tied for the lead) +2 spaces.", "photo", { die: 7 }),
  card("mixed", 8, "Magic Hate Ball", "roll", "When rolled: all other players lose $2.", "photo", { die: 8 }),
];

// Track events from the expansion photo (photo 6). With events on, one is revealed at the start of each race.
// `kind`: "event" happens once at the start of the race, "rule" changes the rules all race, "alt" adds an action.
export const EVENTS = [
  { id: "bank", name: "Bank Grand Opening", kinds: ["alt"],
    text: "Alternate action: gain money equal to the number showing on the movement die." },
  { id: "mud", name: "Muddy Track", kinds: ["event", "rule"],
    text: "Event: the first player puts a mud pit on a track space at least 3 spaces ahead of the starting line and before the No Bet line. New rule: a horse that would move through the mud pit must end its move there." },
  { id: "convention", name: "Jockey Convention", kinds: ["rule"],
    text: "New rule: when you complete a helmet + jersey set, you may gain $5 at once, or circle it. At scoring only circled sets score, but they are worth $7." },
  { id: "lucky", name: "Lucky Number", kinds: ["event", "rule"],
    text: "Event: every player secretly picks a number from 1 to 8. New rule: each time your number is rolled on the horse die, you gain $1." },
  { id: "narrow", name: "Narrow Track", kinds: ["rule"],
    text: "New rule: if a horse ends its move on a space that already holds 2 horses, it moves 1 more space. Horses can cross the finish line this way." },
  { id: "comeback", name: "The Comeback Kid", kinds: ["rule"],
    text: "New rule: whenever the horse furthest from the finish (or tied for furthest) is rolled on the horse die, it moves 1 additional space. Horses can cross the finish line this way." },
];

// Things in the photos we could not read and so did not build. Tell the user; never fill these in by guessing.
export const UNREADABLE = [
  "Off the Menu (track event): the two bonus icons all players must mark off are too small to read.",
  "New Concession (track event): the ten replacement bonuses printed on the card are too small to read.",
];
