// Sandcastle Open: names, set names, art hints and rules text for every card.
// Rules text is generated from each card's effect code, so it always matches the engine.
export const GAME = 'Sandcastle Open';
export const TERMS = { flag: 'pennant', bench: 'beach chairs', seat: 'chair', exhaust: 'cooler', deck: 'tote', trophy: 'shell trophy', fans: 'fans' };

// key: [name, colour, short icon text]
export const SETS = {
  R: ['Sunburst', '#f4b63b', 'every set'],
  Y: ['Boardwalk', '#5fb7d4', 'boardwalk'],
  U: ['Surf School', '#3f7fd9', 'surf school'],
  B: ['Smugglers’ Cove', '#5b5f8a', 'cove'],
  C: ['Cabana Club', '#e98bb1', 'cabana'],
  M: ['Dune Peak', '#c98d53', 'dune'],
  T: ['Arcade Pier', '#ef6a3a', 'arcade'],
  F: ['Kelp Forest', '#3a9b6a', 'kelp'],
  K: ['Sandcastle Keep', '#2f6fb8', 'keep'],
  V: ['Seaside Cinema', '#4f9a3c', 'cinema'],
  P: ['Pier Carnival', '#f2a22c', 'carnival'],
  H: ['Ghost Lighthouse', '#d9653b', 'lighthouse'],
  O: ['Comet Cove', '#c53d4c', 'comet'],
  W: ['Sunken Galleon', '#7d4fa8', 'galleon'],
  S: ['Starter', '#9fb3bf', 'starter'],
  X: ['Robo-Crab', '#8d99ae', 'robot'],
};
export const SET_GROUPS = { beach: ['U', 'B', 'C', 'M', 'T', 'F'], base: ['K', 'V', 'P', 'H', 'O', 'W'] };

// id: 'Name|species|hat'
const N = {
  'R-A1': 'Beach Bum|otter|bucket', 'R-A2': 'DJ Shellshock|crab|headset', 'R-B1': 'Copycat Cuttlefish|squid|none', 'R-B2': 'Livestream Lobster|crab|cap', 'R-C1': 'Skimboarder|otter|helmet',
  'U-A1': 'Captain Kickboard|kid|helmet', 'U-A2': 'Pep Squid|squid|bow', 'U-A3': 'Smoothie Bar|robot|cherry', 'U-A4': 'Class Hamster|pup|none', 'U-B1': 'Professor Pelican|gull|tophat', 'U-B2': 'Coach Walrus|walrus|whistle', 'U-B3': 'Sweeper Sandpiper|bird|cap', 'U-B4': 'Night Owl|owl|none', 'U-C1': 'Pop Quiz|blob|none', 'U-C2': 'Tutor Turtle|turtle|tophat', 'U-C3': 'Stone Grouper|fish|none',
  'B-A1': 'Pickpocket Gull|gull|bandana', 'B-A2': 'Drowsy Crab|crab|bandana', 'B-A3': 'Dock Rat|raccoon|none', 'B-B1': 'Lockpick Lobster|crab|beanie', 'B-B2': 'Getaway Raft|robot|none', 'B-B3': 'Sonar Hacker|kid|headset', 'B-B4': 'Sea Snake|fish|none', 'B-C1': 'Seaweed Wad|blob|leaf', 'B-C2': 'Marine Biologist|kid|lamp', 'B-C3': 'Mole Crab|mole|helmet',
  'C-A1': 'Sandbox Kid|kid|bucket', 'C-A2': 'Fresh Arrival|kid|lei', 'C-A3': 'Party Host|kid|visor', 'C-A4': 'Seagull|gull|none', 'C-B1': 'Ice Cream Cart|robot|cherry', 'C-B2': 'Lap Swimmer|otter|helmet', 'C-B3': 'Surf Instructor|kid|visor', 'C-B4': 'Palm Monkey|lemur|none', 'C-C1': 'Sand Squall|ghost|none', 'C-C2': 'Deep Diver|kid|helmet', 'C-C3': 'Lagoon Croc|dragon|none',
  'M-A1': 'Dune Yodeler|kid|ranger', 'M-A2': 'Cliff Climber|kid|helmet', 'M-A3': 'Sand Skier|kid|beanie', 'M-A4': 'Dune Goat|moose|none', 'M-B1': 'Sandman|blob|bucket', 'M-B2': 'Beach Medic|kid|cap', 'M-B3': 'Sled Crab|crab|helmet', 'M-B4': 'Sea Eagle|gull|none', 'M-C1': 'Sandsquatch|yeti|none', 'M-C2': 'Woolly Walrus|walrus|scarf', 'M-C3': 'Big Blimp|whale|captain',
  'T-A1': 'Pier Train|robot|captain', 'T-A2': 'Claw Prize|blob|bow', 'T-A3': 'Sock Puppet|fox|none', 'T-A4': 'Carousel Pony|pony|none', 'T-B1': 'Ticket Clerk|kid|visor', 'T-B2': 'Wind-Up Boat|robot|none', 'T-B3': 'Karaoke Booth|robot|headset', 'T-B4': 'Plush Bunny|pup|bow', 'T-C1': 'High Score Champ|kid|headset', 'T-C2': 'Nesting Shells|clam|none', 'T-C3': 'Giraffe Kite|camel|none',
  'F-A1': 'Sea Sprite|moth|none', 'F-A2': 'Seven Shrimp|blob|beanie', 'F-A3': 'Reef Frog|frog|none', 'F-A4': 'Grandma Grouper|fish|scarf', 'F-B1': 'Gingerbread Crab|crab|none', 'F-B2': 'Tide Mirror|clam|none', 'F-B3': 'Reef Troll|goblin|none', 'F-B4': 'Sea Deer|moose|leaf', 'F-C1': 'Shell Carriage|clam|crown', 'F-C2': 'Narwhal|whale|horn', 'F-C3': 'Bubbling Kettle|robot|none',
  'Y-A1': 'Gossip Gull|gull|cap', 'Y-A2': 'Street Busker|kid|beanie', 'Y-B1': 'Boardwalk Mascot|bear|cap', 'Y-B2': 'Beach Dog|pup|bandana', 'Y-C1': 'Party Trolley|robot|lei', 'Y-C2': 'Lifeguard Legend|kid|visor',
  'K-A1': 'Hermit Sage|crab|shell', 'K-A2': 'Jester Puffin|bird|bow', 'K-A3': 'Stable Otter|otter|cap', 'K-A4': 'Moat Hog|bear|none', 'K-B1': 'Sand Smith|walrus|bandana', 'K-B2': 'Tide Wizard|kid|hood', 'K-B3': 'Shell Knight|crab|helmet', 'K-B4': 'Seahorse Steed|pony|none', 'K-C1': 'Prince Prawn|squid|crown', 'K-C2': 'Bard Gull|gull|cap', 'K-C3': 'Sand Dragon|dragon|crown',
  'V-A1': 'Glam Squad|kid|bow', 'V-A2': 'Matinee Idol|kid|tophat', 'V-A3': 'Gangster Grouper|fish|tophat', 'V-A4': 'Studio Cat|fox|none', 'V-B1': 'Director Pelican|gull|cap', 'V-B2': 'Sea Cowpoke|kid|ranger', 'V-B3': 'Comic Blowfish|fish|none', 'V-B4': 'Sea Lion|walrus|none', 'V-C1': 'Super Swimmer|kid|hood', 'V-C2': 'Villain Eel|squid|tophat', 'V-C3': 'Tidal Rex|dragon|none',
  'P-A1': 'Clownfish Clown|fish|cherry', 'P-A2': 'Juggling Seal|walrus|cap', 'P-A3': 'Snack Vendor|kid|chef', 'P-A4': 'Pony Ride|pony|none', 'P-B1': 'Firework Crab|crab|none', 'P-B2': 'Fortune Teller|kid|turban', 'P-B3': 'Mime Mussel|clam|none', 'P-B4': 'Bath Duck|bird|none', 'P-C1': 'Illusionist Octo|squid|tophat', 'P-C2': 'Bumper Car|robot|cap', 'P-C3': 'Giant Plush|bear|bow',
  'H-A1': 'Bone Crab|crab|none', 'H-A2': 'Ghostly Butler|ghost|tophat', 'H-A3': 'Lamp Spider|moth|none', 'H-B1': 'Tide Necromancer|kid|hood', 'H-B2': 'Sea Ghost|ghost|none', 'H-B3': 'Night Teen|kid|beanie', 'H-B4': 'Fruit Bat|moth|none', 'H-C1': 'Vampire Squid|squid|none', 'H-C2': 'Wreck Vacuum|robot|none', 'H-C3': 'Were-Seal|walrus|none',
  'O-A1': 'Escape Pod|robot|antenna', 'O-A2': 'Shape Shifter|blob|none', 'O-A3': 'Beach Bot|robot|antenna', 'O-A4': 'Space Calf|pup|antenna', 'O-B1': 'Comet Band|kid|helmet', 'O-B2': 'Clone Crabs|crab|antenna', 'O-B3': 'Saucer|robot|none', 'O-B4': 'Star Visitor|goblin|antenna', 'O-C1': 'Hologram Ray|ray|antenna', 'O-C2': 'Star Gazer|kid|helmet', 'O-C3': 'Goo Blob|blob|antenna',
  'W-A1': 'Treasure Chest|clam|crown', 'W-A2': 'Reef Merfolk|fish|crown', 'W-A3': 'Deckhand|kid|bandana', 'W-A4': 'Parrot|bird|captain', 'W-B1': 'Galley Cook|walrus|chef', 'W-B2': 'Shore Lifeguard|kid|visor', 'W-B3': 'Navigator|kid|captain', 'W-B4': 'Reef Shark|fish|none', 'W-C1': 'Siren|squid|bow', 'W-C2': 'Brass Submarine|robot|captain', 'W-C3': 'Kraken|squid|crown',
  'S-1': 'Newbie Tourist|kid|bucket', 'S-2': 'Amateur Tourist|kid|sunhat', 'S-3': 'Beach Pup|pup|bandana', 'S-4': 'Sandcastle Champion|kid|crown',
  'X-1': 'Robo-Crab Alpha|robot|antenna', 'X-2': 'Robo-Crab Beta|robot|antenna', 'X-3': 'Helper Bot|robot|cap', 'X-4': 'Champ Bot|robot|crown', 'X-5': 'Crab Drone|robot|none',
  'X-R1': 'Rust Bucket|robot|bucket', 'X-R2': 'Tin Gull|robot|cap', 'X-R3': 'Servo Shark|robot|none', 'X-R4': 'Dredger|robot|helmet', 'X-R5': 'Mega Claw|robot|crown', 'X-R6': 'Tide Engine|robot|captain',
};
export function cardName(id) { return (N[id] || id).split('|')[0]; }
export function cardArt(id) { const [, species = 'blob', hat = 'none'] = (N[id] || '').split('|'); return { species, hat }; }
const setName = (k) => SETS[k]?.[0] ?? k;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

// Rules text for a card: { when, text } or null for a plain card.
export function cardText(d) {
  const f = d?.fx; if (!f) return null;
  const S = setName(f.set), L = f.lvl, pile = f.pile;
  const T = (when, text) => ({ when, text });
  switch (f.k) {
    case 'toExhaustNotBench': return T('Special', 'Never sits in a beach chair. When it would, it goes in your cooler instead.');
    case 'peekTopKeepOrBottom': return T('', 'Look at the top card of your tote. Leave it on top or slide it to the bottom.');
    case 'peekBottomTopOrBottom': return T('', 'Look at the bottom card of your tote. Move it to the top or leave it at the bottom.');
    case 'plusPerDistinctBenchPower': return T('', `+${f.v} for each different base power among your chairs.`);
    case 'doubleBonuses': return T('Special', 'Every bonus this card gets counts twice.');
    case 'fansIfLostPrevious': return T('', `Lost your last match? Take ${plural(f.v, 'fan')}.`);
    case 'atkPlusPerFanToken': return T('During the attack', `+${f.v} for each fan token you have (trophies don't count).`);
    case 'whenPickedFans': return T('When picked', `Take ${plural(f.v, 'fan')}.`);
    case 'benchSetAtk': return T('From the chairs', `Your ${S} cards get +${f.v} while attacking.`);
    case 'fansIfSetOnBench': return T('', `If a ${S} card sits in your chairs, take ${plural(f.v, 'fan')}.`);
    case 'plusPerFiveFans': return T('', `+${f.v} for every 5 fan tokens you have.`);
    case 'mayExhaustLowestBench': return T('', 'You may move one of the lowest-power cards in your chairs to your cooler.');
    case 'plusPerBenchCardPowerMax': return T('', `+${f.v} for each card with base power ${f.max} or less in your chairs.`);
    case 'searchDeckToTop': return T('', 'Search your tote for any card and put it on top.');
    case 'searchDeckToBottom': return T('', 'Search your tote for any card and put it on the bottom.');
    case 'pileTopToOwnExhaust': return T('', `Put the top card of pile ${pile} into your cooler. It joins your deck.`);
    case 'atkPlusPerExhaust': return T('During the attack', `+${f.v} for each card in your cooler.`);
    case 'exhaustToDeckBottom': return T('', 'Slide a card from your cooler under your tote.');
    case 'exhaustSetFromBench': return T('', `Move up to ${f.n} ${S} cards from your chairs to your cooler.`);
    case 'top3SplitBottomTopExhaust': return T('', 'Look at your top 3 cards: one goes on top, one on the bottom, one in your cooler.');
    case 'benchLevelToDeckTop': return T('', `Put a level ${L} card from your chairs back on top of your tote.`);
    case 'plusIfNoBenchPowerAtLeast': return T('', `+${f.v} if no card in your chairs has base power ${f.min} or more.`);
    case 'sharesSeatWithSame': return T('Special', 'Shares a chair with every Newbie Tourist and Fresh Arrival.');
    case 'benchBuffsCard': return T('From the chairs', `Your Newbie Tourists and Fresh Arrivals get +${f.v}.`);
    case 'benchSetAll': return T('From the chairs', `Your ${S} cards get +${f.v}.`);
    case 'plusPerCardOnChosenSeat': return T('', 'Pick one of your chairs. +1 for each card on it.');
    case 'whenPickedExtraFromA': return T('When picked', `Draw ${f.draw} cards from pile A and keep one as a bonus pick.`);
    case 'pileTopToDeckTop': return T('', `Put the top card of pile ${pile} on top of your tote, unseen. It joins your deck.`);
    case 'noFlagWinFans': return T('No pennant', `Take ${plural(f.v, 'fan')}.`);
    case 'plusIfOppExhaust': return T('', `+${f.v} if your rival's cooler has a card in it.`);
    case 'oppBenchCardToExhaust': return T('', "Move a card from your rival's chairs to their cooler.");
    case 'mayOppBenchCardToExhaust': return T('', "You may move a card from your rival's chairs to their cooler.");
    case 'flagPlus': return T('Holding the pennant', `+${f.v}.`);
    case 'benchPowerAtk': return T('From the chairs', `Your cards with base power ${f.pow} get +${f.v} while attacking.`);
    case 'benchSetFlag': return T('From the chairs', `Your ${S} card holding the pennant gets +${f.v}.`);
    case 'flagFansPerAttacker': return T('Holding the pennant', `Take ${plural(f.v, 'fan')} for each card your rival reveals against it.`);
    case 'loseIfBenchLevel': return T('', `If a level ${L} card sits in your chairs, you lose the match at once.`);
    case 'noFlagWinBenchLevelToTop': return T('No pennant', `Put a level ${L} card from your chairs on top of your tote.`);
    case 'noFlagWinNextPlus': return T('No pennant', `Your next card gets +${f.v}.`);
    case 'plusIfCardBelow': return T('', `+${f.v} if another card of this attack sits under it.`);
    case 'oppMillIfSetOnBench': return T('', `If a ${S} card sits in your chairs, your rival moves their top tote card to their cooler.`);
    case 'mayRemoveBenchForPlus': return T('', `You may send a card from your chairs home for good. If you do, +${f.v}.`);
    case 'noFlagWinPileUnderDeck': return T('No pennant', `Slide the top card of pile ${pile} under your tote, unseen. It joins your deck.`);
    case 'whenPickedRemoveForExtra': return T('When picked', 'You may send a card from your deck home for good to keep one more drawn card.');
    case 'exhaustChosenSeat': return T('', 'Pick one of your chairs and move every card on it to your cooler.');
    case 'exhaustGoesToDeckTop': return T('Special', 'When it would go in your cooler, put it on top of your tote instead.');
    case 'whenPickedMustRemovePowerMin': return T('When picked', `Send a card with base power ${f.min} or more from your deck home for good.`);
    case 'benchPowerFlag': return T('From the chairs', `Your cards with base power ${f.pow} get +${f.v} while holding the pennant.`);
    case 'noFlagWinBenchSetToTop': return T('No pennant', `Put a ${S} card from your chairs on top of your tote.`);
    case 'takesTwoSeats': return T('Special', 'Needs two chairs side by side, or a chair with another Reef Troll. With neither, you lose the match.');
    case 'removeBenchLevel': return T('', `Send a level ${L} card from your chairs home for good.`);
    case 'top2SplitTopBottom': return T('', 'Look at your top 2 cards. Put one on top and one on the bottom.');
    case 'plusPerDistinctBenchSet': return T('', `+${f.v} for each different set among your chairs.`);
    case 'fansIfTrophiesAtMost': return T('', `If you have ${f.max} or fewer trophies, take ${plural(f.v, 'fan')}.`);
    case 'plusIfNoBenchSet': return T('', `+${f.v} if no ${S} card sits in your chairs.`);
    case 'plusIfBenchPowerExact': return T('', `+${f.v} if a card with base power ${f.pow} sits in your chairs.`);
    case 'plusPerBenchPowerExact': return T('', `+${f.v} for each card with base power ${f.pow} in your chairs.`);
    case 'mayExhaustBenchPowerMax': return T('', `You may move a card with base power ${f.max} or less from your chairs to your cooler.`);
    case 'atkPlusPerOppTrophy': return T('During the attack', `+${f.v} for each trophy your rival has.`);
    case 'flagLossSelfExhaust': return T('Pennant lost', 'Goes to your cooler instead of a chair.');
    case 'benchAllAtk': return T('From the chairs', `All your cards get +${f.v} while attacking.`);
    case 'benchCardsToTop': return T('', `Put up to ${f.n} Newbie Tourists or Fresh Arrivals from your chairs on top of your tote.`);
    case 'atkPlus': return T('During the attack', `+${f.v}.`);
    case 'onFlagOppMillToBench': return T('', 'When this takes the pennant, your rival puts their top tote card in a chair.');
    case 'flagLossNextPlus': return T('Pennant lost', `Your next card gets +${f.v} while attacking.`);
    case 'onFlagFans': return T('', `When this takes the pennant, take ${plural(f.v, 'fan')}.`);
    case 'reorderTop': return T('', `Look at your top ${f.n} cards and put them back in any order.`);
    case 'fansIfDeckAtMost': return T('', `If your tote has ${f.max} or fewer cards left, take ${plural(f.v, 'fan')}.`);
    case 'flagLossSearchToTop': return T('Pennant lost', 'Search your tote for any card and put it on top.');
    case 'plusPerEmptySeat': return T('', `+${f.v} for each empty chair you have.`);
    case 'flagPlusPerBenchSet': return T('Holding the pennant', `+${f.v} for each ${S} card in your chairs.`);
    case 'selfMillTop': return T('', `Move the top ${f.n} cards of your tote to your cooler.`);
    case 'flagPlusPerEmptySeat': return T('Holding the pennant', `+${f.v} for each empty chair you have.`);
    case 'mayExhaustBenchCards': return T('', `Move up to ${f.n} cards from your chairs to your cooler.`);
    case 'benchPowerToTop': return T('', `Put a card with base power ${f.pow} from your chairs on top of your tote.`);
    case 'oppMill': return T('', 'Your rival moves their top tote card to their cooler.');
    case 'plusPerBenchSet': return T('', `+${f.v} for each ${S} card in your chairs.`);
    case 'flagLossRemoveSelfPileToExhaust': return T('Pennant lost', `Send this card home for good, then put the top card of pile ${pile} in your cooler.`);
    case 'benchPowerAll': return T('From the chairs', `Your cards with base power ${f.pow} get +${f.v}.`);
    case 'pileTopNUnderDeck': return T('', `Slide the top ${f.n} cards of pile ${pile} under your tote, unseen. They join your deck.`);
    case 'pileTopToOppDeckTop': return T('', `Your rival puts the top card of pile ${pile} on their tote, unseen. It joins their deck.`);
    case 'whenPickedRemoveSetForExtra': return T('When picked', `You may send ${f.n} ${S} cards from your deck home for good to keep one more drawn card.`);
    case 'plusIfSetOnBench': return T('', `+${f.v} if a ${S} card sits in your chairs.`);
    case 'benchFlagAll': return T('From the chairs', `Your card holding the pennant gets +${f.v}.`);
    case 'plusIfDeckAtMost': return T('', `+${f.v} if your tote has ${f.max} or fewer cards left.`);
    case 'flagLossTop2SplitTopBottom': return T('Pennant lost', 'Look at your top 2 cards. Put one on top and one on the bottom.');
    case 'deckBottomToExhaust': return T('', 'Move the bottom card of your tote to your cooler.');
    default: return null;
  }
}

// ---------- trainers ----------
// id: 'Name|species|hat'. The names are this beach's own coaches.
const TN = {
  changer: 'Shell Swapper|crab|shell', chiller: 'Hammock Coach|walrus|sunhat', clearer: 'Tide Sweeper|bird|whistle', collector: 'Shell Collector|otter|bucket',
  defender: 'Castle Keeper|turtle|helmet', earlybird: 'Dawn Patrol|gull|visor', fighter: 'Splash Sergeant|frog|bandana', logistician: 'Chair Wrangler|bear|cap',
  motivator: 'Pep Talker|pup|headset', planner: 'Tide Charter|owl|captain', revitalizer: 'Smoothie Medic|lemur|cherry', strategist: 'Scout Master|fox|ranger',
  tactician: 'Playbook Pelican|gull|tophat', transformer: 'Makeover Mole|mole|bow', uplifter: 'Kite Lifter|moose|lei', urbanist: 'Boardwalk Boss|raccoon|cap',
};
export const TRAINER_COLOR = '#2fa7b8';
export function trainerName(id) { return (TN[id] || id).split('|')[0]; }
export function trainerArt(id) { const [, species = 'blob', hat = 'none'] = (TN[id] || '').split('|'); return { species, hat }; }

const RULE_TEXT = {
  matchStartPileToBench: (r) => `At the start of every match, put the top card of pile ${r.pile} in one of your chairs. It joins your deck.`,
  chillSeat: (r) => `Your closest chair holds cards with different names, up to a combined base power of ${r.max}. Cards there are out of the match. Nothing counts them and nothing can pick them.`,
  collectSeat: (r) => `Your closest chair holds one card only, never a ${r.not.map(setName).join(' or ')} card. While a card sits there, your cards from the same set get +${r.v}.`,
  powerPlus: (r) => `Your ${r.set ? `${setName(r.set)} cards` : `cards with base power ${r.pow}`} get +${r.v} while ${r.role === 'flag' ? 'holding the pennant' : 'attacking'}.`,
  benchShape: (r) => `You have ${r.seats} beach chairs. Each chair holds at most ${r.cap} cards, so further copies need another chair.`,
  round1Remove: (r) => `In round 1, your ${cardName(r.card)} goes home for good.`,
  round1Fans: (r) => `In round 1, take ${plural(r.v, 'fan')}.`,
  matchStartMill: (r) => `At the start of every match, move the top ${r.n === 1 ? 'card' : `${r.n} cards`} of your tote to your cooler.`,
  drawSize: (r) => `Draw ${r.n} cards instead of 5 when you build your deck.`,
  roundFansIfLostPrevious: (r) => `Lost your last match? Take ${plural(r.v, 'fan')} when the next round begins.`,
  matchStartReorder: (r) => `At the start of every match, look at your top ${r.n} cards and put them back in any order.`,
};
const FLIP_TEXT = {
  benchToTop: (f) => `Put a ${f.lvl ? `level ${f.lvl} card` : `card with base power ${f.powMax} or less`} from your chairs on top of your tote.`,
  benchToExhaust: (f) => `Move a card with base power ${f.powMax} or less from your chairs to your cooler.`,
  searchDeck: (f) => `Search your tote for any card and put it on ${f.to === 'top' ? 'top' : 'the bottom'}.`,
  exhaustToTop: () => 'Put a card from your cooler on top of your tote.',
  reorderTop: (f) => `Look at your top ${f.n} cards and put them back in any order.`,
  removeBenchForPile: (f) => `Send a card with base power ${f.powMin} or more from your chairs home for good, then put the top card of pile ${f.pile} in your cooler.`,
  lastCardPlus: (f) => `The card you revealed last gets +${f.v} while attacking.`,
};
// Rules text for a trainer, generated from its definition: { always: [lines], flip: line or null }.
export function trainerText(t) {
  return { always: t.rules.map((r) => RULE_TEXT[r.k](r)), flip: t.flip ? FLIP_TEXT[t.flip.k](t.flip) : null };
}
