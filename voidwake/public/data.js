// Voidwake content: the board, setup cards, action deck, dice, and every Council card, Leader and Legacy.
// Names and wording are our own. Each card carries an `effect` id that src/engine.js implements.
// Resource ids: alloy, fuel, arms, artifact, psi.

export const RESOURCES = ["alloy", "fuel", "arms", "artifact", "psi"];
export const RESOURCE_NAMES = { alloy: "Alloy", fuel: "Fuel", arms: "Arms", artifact: "Artifact", psi: "Psi" };
// What a resource does when spent in your prelude.
export const RESOURCE_PRELUDE = {
  alloy: "Build or Repair",
  fuel: "Move",
  arms: "Your played card may also Battle this turn",
  artifact: "Secure",
  psi: "One action of the lead card",
};

export const SUITS = {
  governance: { name: "Governance", actions: ["tax", "repair", "influence"] },
  warfare: { name: "Warfare", actions: ["battle", "move", "secure"] },
  industry: { name: "Industry", actions: ["build", "repair"] },
  transit: { name: "Transit", actions: ["move", "influence"] },
};
// Action pips by card number. 1 and 7 are used with 4 players only.
export const PIPS = {
  governance: [0, 4, 4, 3, 3, 2, 2, 1],
  warfare: [0, 3, 3, 2, 2, 2, 2, 1],
  industry: [0, 4, 4, 3, 3, 2, 2, 1],
  transit: [0, 4, 4, 3, 3, 2, 2, 1],
};
// Card number -> ambition it lets the initiative holder declare. 1 = none, 7 = any.
export const NUMBER_AMBITION = { 2: "magnate", 3: "despot", 4: "conqueror", 5: "curator", 6: "seer" };

export const AMBITIONS = {
  magnate: { name: "Magnate", counts: "Alloy and Fuel (resources and Syndicate cards)" },
  despot: { name: "Despot", counts: "Captives" },
  conqueror: { name: "Conqueror", counts: "Trophies" },
  curator: { name: "Curator", counts: "Artifacts (resources and Syndicate cards)" },
  seer: { name: "Seer", counts: "Psi (resources and Syndicate cards)" },
};
// Ambition markers: [first place, second place] on the starting side, then on the flipped side.
export const MARKERS = [
  { front: [5, 3], back: [9, 4] },
  { front: [3, 2], back: [6, 3] },
  { front: [2, 0], back: [4, 2] },
];
export const WIN_AT = { 2: 33, 3: 30, 4: 27 };
export const MAX_CHAPTERS = 5;

// Battle dice. Symbols: hit (ships, then buildings), self (hit one of your attacking ships),
// intercept (defender's fresh ships hit you, once per battle), bhit (hit a building), key (raid point).
export const DICE = {
  skirmish: [["hit"], ["hit"], ["hit"], [], [], []],
  assault: [["hit", "hit"], ["hit", "hit", "self"], ["hit", "intercept"], ["hit", "self"], ["hit", "self"], []],
  raid: [["key", "key", "intercept"], ["key", "self"], ["bhit", "key"], ["bhit", "self"], ["bhit", "self"], ["intercept"]],
};

// Player board. Resource slots 1-2 are always open. Building cities (leftmost first) uncovers the next space:
// city 1 -> slot 3, city 2 -> slot 4, city 3 -> slots 5 and 6, city 4 -> +2 renown on won ambitions, city 5 -> +3 more.
// The first city is built in setup, so players start with 3 open slots.
export const SLOT_RAID_COST = [3, 1, 1, 2, 1, 3];
export const CITY_UNCOVERS = [{ slots: [2] }, { slots: [3] }, { slots: [4, 5] }, { bonus: 2 }, { bonus: 3 }];
export const PIECES = { cities: 5, starports: 5, ships: 15, envoys: 10 };

// ---- Map -------------------------------------------------------------------------------------------------
// Six sectors in a ring, numbered clockwise from the top. Each has a gate (on the inner ring) and three planets,
// a/b/c in clockwise order. Planets in a sector touch their neighbours; across sector lines they touch unless a
// rift separates them (rifts lie on the 6|1, 1|2, 3|4 and 4|5 lines).
const PLANETS = {
  1: [["arms", 2], ["fuel", 1], ["alloy", 2]],
  2: [["psi", 1], ["arms", 1], ["artifact", 2]],
  3: [["alloy", 1], ["fuel", 1], ["arms", 2]],
  4: [["artifact", 2], ["fuel", 2], ["alloy", 1]],
  5: [["arms", 1], ["artifact", 1], ["psi", 2]],
  6: [["alloy", 1], ["fuel", 2], ["psi", 1]],
};
export const RIFTS = [[6, 1], [1, 2], [3, 4], [4, 5]];

export function buildMap() {
  const systems = {};
  for (let s = 1; s <= 6; s++) {
    systems[`g${s}`] = { id: `g${s}`, kind: "gate", sector: s, slots: 0, adj: [] };
    PLANETS[s].forEach(([type, slots], i) => {
      const id = `${s}${"abc"[i]}`;
      systems[id] = { id, kind: "planet", sector: s, index: i, type, slots, adj: [] };
    });
  }
  const link = (a, b) => { systems[a].adj.push(b); systems[b].adj.push(a); };
  for (let s = 1; s <= 6; s++) {
    const n = (s % 6) + 1;
    link(`g${s}`, `g${n}`);
    for (const L of "abc") link(`g${s}`, `${s}${L}`);
    link(`${s}a`, `${s}b`);
    link(`${s}b`, `${s}c`);
    if (!RIFTS.some(([x, y]) => x === s && y === n)) link(`${s}c`, `${n}a`);
  }
  return systems;
}

// ---- Setup cards -------------------------------------------------------------------------------------------
// For each seat in turn order (seat 1 holds initiative): A gets 3 ships + a city, B gets 3 ships + a starport,
// C gets 2 ships (with 2 players, C is two systems). `out` sectors are covered for the whole game; their gates
// are joined by a path so the neighbouring gates touch.
export const SETUPS = [
  { id: "2-mix-1", players: 2, name: "Crossing", out: [2, 5], seats: [{ A: "4b", B: "3b", C: ["g1", "6a"] }, { A: "6c", B: "3c", C: ["1b", "g4"] }] },
  { id: "2-mix-2", players: 2, name: "Scatter", out: [1, 4], seats: [{ A: "5c", B: "2a", C: ["g3", "6b"] }, { A: "2b", B: "6a", C: ["g5", "3c"] }] },
  { id: "2-home", players: 2, name: "Home Shores", out: [1, 4], seats: [{ A: "5b", B: "6a", C: ["5c", "g5"] }, { A: "3b", B: "3a", C: ["2a", "g3"] }] },
  { id: "2-front", players: 2, name: "Borderlands", expert: true, out: [6, 1], seats: [{ A: "5c", B: "4c", C: ["g3", "3c"] }, { A: "3a", B: "5a", C: ["g5", "4a"] }] },
  { id: "3-mix", players: 3, name: "Scatter", out: [1, 4], seats: [{ A: "3b", B: "5b", C: ["g2"] }, { A: "5c", B: "2a", C: ["g3"] }, { A: "2c", B: "3a", C: ["g5"] }] },
  { id: "3-home", players: 3, name: "Home Shores", out: [5, 6], seats: [{ A: "2c", B: "3b", C: ["g3"] }, { A: "1c", B: "2a", C: ["g2"] }, { A: "1a", B: "4c", C: ["g4"] }] },
  { id: "3-front", players: 3, name: "Borderlands", out: [2, 3], seats: [{ A: "1c", B: "4c", C: ["g6"] }, { A: "5c", B: "1b", C: ["g5"] }, { A: "4b", B: "6a", C: ["g1"] }] },
  { id: "3-core", players: 3, name: "Core Clash", expert: true, out: [6, 3], seats: [{ A: "1c", B: "2b", C: ["g1"] }, { A: "2c", B: "1b", C: ["g2"] }, { A: "1a", B: "2a", C: ["g4"] }] },
  { id: "4-mix-1", players: 4, name: "Scatter I", out: [3], seats: [{ A: "4a", B: "6c", C: ["g1"] }, { A: "4c", B: "5c", C: ["g6"] }, { A: "5a", B: "1c", C: ["g4"] }, { A: "6a", B: "1a", C: ["g5"] }] },
  { id: "4-mix-2", players: 4, name: "Scatter II", out: [4], seats: [{ A: "5c", B: "3a", C: ["g2"] }, { A: "3c", B: "5b", C: ["g1"] }, { A: "2c", B: "1c", C: ["g3"] }, { A: "1a", B: "2a", C: ["g5"] }] },
  { id: "4-mix-3", players: 4, name: "Scatter III", out: [6], seats: [{ A: "3c", B: "5b", C: ["g1"] }, { A: "1a", B: "3a", C: ["g2"] }, { A: "1c", B: "4c", C: ["g3"] }, { A: "4a", B: "2b", C: ["g5"] }] },
  { id: "4-front", players: 4, name: "Borderlands", out: [5], seats: [{ A: "1c", B: "3b", C: ["g2"] }, { A: "2c", B: "6c", C: ["g3"] }, { A: "4b", B: "2a", C: ["g6"] }, { A: "1a", B: "6a", C: ["g4"] }] },
];

// ---- Council deck: 25 Syndicate cards + 6 Signal cards -----------------------------------------------------
// Syndicate cards have a resource suit (counts toward ambitions like a resource; Arms count toward none) and a
// raid cost in keys. "Prelude:" abilities may be used after you play an action card and before spending a pip.
export const SYNDICATES = [
  { id: "s01", name: "Sworn Smiths", suit: "alloy", raid: 3, effect: "loyal", text: "You may spend any resource as Alloy, and Infamy never stops you spending Alloy in your prelude. If you take Infamy, keep this card." },
  { id: "s02", name: "Ore Combine", suit: "alloy", raid: 2, effect: "interest", text: "Smelt (Build): gain 1 Alloy. Prelude: discard this to fill your empty resource slots with Alloy, stealing it from rivals once the supply runs out." },
  { id: "s03", name: "Alloy Monopoly", suit: "alloy", raid: 2, effect: "cartel", text: "The Alloy supply sits on this card: it counts toward Magnate for you but can't be spent. After scoring, rivals discard all their Alloy. Prelude: discard this to steal 1 Alloy." },
  { id: "s04", name: "Registry Union", suit: "alloy", raid: 2, effect: "union", unionSuit: "governance", text: "Prelude: tuck this beside a face-up Governance card played this round. At round end, take that card into your hand and discard this." },
  { id: "s05", name: "Builders' Union", suit: "alloy", raid: 2, effect: "union", unionSuit: "industry", text: "Prelude: tuck this beside a face-up Industry card played this round. At round end, take that card into your hand and discard this." },
  { id: "s06", name: "Fuel Monopoly", suit: "fuel", raid: 2, effect: "cartel", text: "The Fuel supply sits on this card: it counts toward Magnate for you but can't be spent. After scoring, rivals discard all their Fuel. Prelude: discard this to steal 1 Fuel." },
  { id: "s07", name: "Sworn Pilots", suit: "fuel", raid: 3, effect: "loyal", text: "You may spend any resource as Fuel, and Infamy never stops you spending Fuel in your prelude. If you take Infamy, keep this card." },
  { id: "s08", name: "Gate Wardens", suit: "fuel", raid: 2, effect: "gate-wardens", text: "When you battle in a gate, roll up to 2 extra dice. Prelude: discard this to place 1 ship in every gate in play." },
  { id: "s09", name: "Tanker Combine", suit: "fuel", raid: 2, effect: "interest", text: "Siphon (Build): gain 1 Fuel. Prelude: discard this to fill your empty resource slots with Fuel, stealing it from rivals once the supply runs out." },
  { id: "s10", name: "Transit Union", suit: "fuel", raid: 2, effect: "union", unionSuit: "transit", text: "Prelude: tuck this beside a face-up Transit card played this round. At round end, take that card into your hand and discard this." },
  { id: "s11", name: "Warfare Union", suit: "arms", raid: 2, effect: "union", unionSuit: "warfare", text: "Prelude: tuck this beside a face-up Warfare card played this round. At round end, take that card into your hand and discard this." },
  { id: "s12", name: "Brig Jailers", suit: "arms", raid: 2, effect: "brig-jailers", text: "Ransom (Build): release any number of your captives to gain 1 resource of your choice for each. Sentence (Influence): turn any number of your captives into trophies. Prelude: discard this to place 3 ships in a system you control." },
  { id: "s13", name: "Outriders", suit: "arms", raid: 2, effect: "outriders", text: "After you roll in battle, reroll up to one skirmish die per Arms you hold (resources and cards). Prelude: discard this to place 3 ships in a system you control." },
  { id: "s14", name: "Council Marshals", suit: "arms", raid: 2, effect: "marshals", text: "Detain (Battle): capture every rival envoy on one Council card where rivals have fewer envoys than you hold Arms. Prelude: discard this to place 3 ships in a system you control." },
  { id: "s15", name: "Sworn Marines", suit: "arms", raid: 3, effect: "loyal", text: "You may spend any resource as Arms, and Infamy never stops you spending Arms in your prelude. If you take Infamy, keep this card. Prelude: discard this to place 3 ships in a system you control." },
  { id: "s16", name: "Web Agents", suit: "psi", raid: 2, effect: "web-agents", text: "Prelude: before anything else, discard this to seize the initiative (normal seizing limits apply)." },
  { id: "s17", name: "Far-Listeners", suit: "psi", raid: 2, effect: "far-listeners", text: "When you declare an ambition, look at one rival's hand and you may trade one card with them. Prelude: discard this and any cards from your hand, then draw that many cards from the bottom of the action discard." },
  { id: "s18", name: "Hidden Circle", suit: "psi", raid: 2, effect: "hidden-circle", text: "When you declare Curator or Seer, leave your card's number uncovered." },
  { id: "s19", name: "Sworn Psychics", suit: "psi", raid: 3, effect: "loyal", text: "You may spend any resource as Psi, and Infamy never stops you spending Psi in your prelude. If you take Infamy, keep this card." },
  { id: "s20", name: "Smooth Talkers", suit: "psi", raid: 2, effect: "smooth-talkers", text: "Prelude: discard this to steal one Syndicate card or resource from a rival." },
  { id: "s21", name: "Sworn Archivists", suit: "artifact", raid: 3, effect: "loyal", text: "You may spend any resource as Artifacts, and Infamy never stops you spending Artifacts in your prelude. If you take Infamy, keep this card." },
  { id: "s22", name: "Oathbound Guard", suit: "artifact", raid: 1, effect: "oathbound", text: "Rivals can't steal your resources or other Syndicate cards (raiders may take this card first, then keep raiding). If this card is stolen, put it on the bottom of the Council deck." },
  { id: "s23", name: "Old Trader", suit: "artifact", raid: 2, effect: "old-trader", text: "Barter (Tax): pick a rival city you control; take 1 resource of its type from that rival and give them 1 resource they don't hold. Prelude: discard this to gain 1 Alloy, 1 Fuel and 1 Arms." },
  { id: "s24", name: "Artifact Dealer", suit: "artifact", raid: 2, effect: "artifact-dealer", text: "Prelude: once per turn, discard 1 resource to gain 1 Artifact." },
  { id: "s25", name: "Star Minstrels", suit: "artifact", raid: 1, effect: "minstrels", text: "When you Surpass or Pivot and nobody has declared an ambition this round, you may declare the one on your card before acting. Leave its number uncovered." },
];
// The four "loyal" cards: which resource they stand in for.
export const LOYAL_AS = { s01: "alloy", s07: "fuel", s15: "arms", s19: "psi", s21: "artifact" };
export const INTEREST_RES = { s02: "alloy", s09: "fuel" };
export const CARTEL_RES = { s03: "alloy", s06: "fuel" };

export const SIGNALS = [
  { id: "v01", name: "Rising Tide", effect: "rising-tide", text: "When secured: pick a sector in play and place 1 ship in each of its systems. Discard." },
  { id: "v02", name: "Crowd's Will", effect: "crowds-will", text: "When secured: you may declare any ambition, if a marker is available. Discard." },
  { id: "v03", name: "Infamy Spreads", effect: "infamy-spreads", text: "When secured: you may name a resource; every player, you included, takes Infamy for it. Discard." },
  { id: "v04", name: "Freedom Anthem", effect: "freedom-anthem", text: "When secured: you may send one city you control back to its owner's board; if you do, you may seize the initiative. Shuffle this card back into the Council deck." },
  { id: "v05", name: "Syndicate Feud", effect: "syndicate-feud", text: "When secured: you may steal a Syndicate card from a rival. Shuffle all Syndicate cards in the Council discard back into the deck. Discard." },
  { id: "v06", name: "Rallying Cry", effect: "rallying-cry", text: "When secured: take the bottom card of the action discard into your hand. Discard." },
];

// ---- Leaders ---------------------------------------------------------------------------------------------
// res: starting resources (slot 1, slot 2). start: pieces in the setup card's A/B/C systems
// (ships count; building "city" | "starport" | null). The C box always uses the setup card's C system(s).
const L = (id, name, res, A, B, C, abilities) => ({ id, name, res, start: { A, B, C }, abilities });
const box = (ships, building = null) => ({ ships, building });
export const LEADERS = [
  L("l01", "The Old Guard", ["artifact", "alloy"], box(3, "city"), box(3, "starport"), box(2), [
    { key: "cherished", name: "Cherished", text: "After you defend in a battle where the attacker took trophies, you may send one envoy to the Council. Rivals who battle you can't plunder the Council." },
    { key: "fair", name: "Even-Handed", text: "When Despot is scored, you get nothing for second place, but first place pays you only the second-place renown (no city bonus)." },
  ]),
  L("l02", "The Oracle", ["psi", "artifact"], box(3, "city"), box(3, "starport"), box(2), [
    { key: "attuned", name: "Attuned", text: "When you Copy or Pivot and use that action to tax, gain 1 Psi as well." },
    { key: "cryptic", name: "Cryptic", text: "Setup: you start with Infamy for Alloy and Fuel." },
  ]),
  L("l03", "The Furnace", ["fuel", "fuel"], box(3, "city"), box(3, "starport"), box(2), [
    { key: "insatiable", name: "Hungry", text: "When you Copy or Pivot and use that action to tax, gain 1 Fuel as well." },
    { key: "lavish", name: "Wasteful", text: "After a chapter where Magnate was scored, discard all your Fuel." },
  ]),
  L("l04", "The Climber", ["psi", "alloy"], box(4, "city"), box(3, "starport"), box(2), [
    { key: "ambitious", name: "Hungry for More", text: "When you declare an ambition, gain 1 resource of your choice." },
    { key: "callow", name: "Green", text: "You may tax your own cities only where you control the system." },
  ]),
  L("l05", "The Insurgent", ["alloy", "arms"], box(4, "starport"), box(4), box(2), [
    { key: "committed", name: "All In", text: "In battle, roll up to 2 extra dice." },
    { key: "disorganized", name: "Ragtag", text: "Each move carries at most 2 ships." },
  ]),
  L("l06", "The Duelist", ["arms", "alloy"], box(3, "city"), box(3, "starport"), box(2), [
    { key: "tactical", name: "Tactician", text: "When you Copy or Pivot to battle, you may also move once, before or after the battle." },
    { key: "violent", name: "Ruthless Edge", text: "When Seer is scored, you get nothing for second place, but first place pays you only the second-place renown (no city bonus)." },
  ]),
  L("l07", "The Host", ["artifact", "alloy"], box(3, "city"), box(3, "city"), box(3), [
    { key: "charismatic", name: "Charming", text: "When you Copy or Pivot to secure, you may also send one envoy, before or after securing." },
    { key: "generous", name: "Openhanded", text: "To declare an ambition, you must give one of your Syndicate cards to the rival with the least renown." },
  ]),
  L("l08", "The Orator", ["psi", "arms"], box(3, "city"), box(3, "starport"), box(2), [
    { key: "bold", name: "Rousing", text: "When you declare an ambition, you may send one envoy to each Council card." },
    { key: "paranoid", name: "Suspicious", text: "You can't secure a Syndicate card while you have only one envoy on it (Signals are fine, and plundering ignores this)." },
  ]),
  L("l09", "The Librarian", ["artifact", "artifact"], box(3, "city"), box(3, "city"), box(2), [
    { key: "learned", name: "Well Read", text: "After setup, draw 5 Legacies, keep 2 more and return the rest." },
    { key: "academic", name: "Scholarly", text: "When Magnate is scored, you get nothing for second place, but first place pays you only the second-place renown (no city bonus)." },
  ]),
  L("l10", "The Taskmaster", ["fuel", "alloy"], box(3, "city"), box(3, "starport"), box(2), [
    { key: "ruthless", name: "Driven", text: "Once per turn, after you tax a city or build a ship at a starport, you may damage that building to do it again. Destroying a city this way brings Infamy (and plunder if it was a rival's)." },
    { key: "hated", name: "Hated", text: "Setup: remove 2 of your ships and 3 of your envoys from the game." },
  ]),
  L("l11", "The Privateer", ["fuel", "arms"], box(4, "starport"), box(3), box(2), [
    { key: "tricky", name: "Sly", text: "When attacking, reroll up to one raid die for each different resource type you hold." },
    { key: "wary", name: "Cautious", text: "When attacking, you can't roll more assault dice than skirmish dice." },
  ]),
  L("l12", "The Aristocrat", ["psi", "psi"], box(3, "city"), box(3, "starport"), box(2), [
    { key: "connected", name: "Well Connected", text: "When you declare an ambition nobody has declared yet, secure the top card of the Council deck (its prelude waits for a later turn)." },
    { key: "influential", name: "Persuasive", text: "When you Copy or Pivot to send an envoy, send two." },
    { key: "proud", name: "Proud", text: "You only earn renown from ambitions you win outright." },
  ]),
  L("l13", "The Iconoclast", ["artifact", "arms"], box(4), box(3), box(2), [
    { key: "decentralized", name: "Scattered", text: "Setup: remove your 2 leftmost cities from the game." },
    { key: "inspiring", name: "Stirring", text: "Where you have ships, you may tax rival cities without controlling the system, and tax empty building slots as if they held your city." },
    { key: "principled", name: "Principled", text: "You can't tax your own cities." },
  ]),
  L("l14", "The Terraformer", ["artifact", "alloy"], box(3, "city"), box(3), box(3), [
    { key: "mythic", name: "Reshaper", text: "After you tax a city, you may pay 1 resource to permanently change that planet to the paid resource's type (once per planet)." },
    { key: "ancient", name: "Old Ways", text: "You can't Slipstream from starports, but you can Slipstream from gates." },
  ]),
  L("l15", "The Instigator", ["fuel", "alloy"], box(3, "city"), box(4, "starport"), box(2), [
    { key: "firebrand", name: "Agitator", text: "When you Copy or Pivot and use that action to tax, gain 1 Arms as well." },
    { key: "irregular", name: "Irregular", text: "When a rival attacks you and rolls an intercept, your fresh ships don't hit back. Instead they take 1 hit per Arms you hold, then you discard 1 Arms." },
  ]),
  L("l16", "The Steward", ["fuel", "arms"], box(4, "starport"), box(3), box(2), [
    { key: "resilient", name: "Resilient", text: "After any battle involving you, repair 1 of your ships there for each starport you control on the map." },
    { key: "greedy", name: "Greedy", text: "Setup: you start with Infamy for Alloy." },
  ]),
];

// ---- Legacies --------------------------------------------------------------------------------------------
export const LEGACIES = [
  { id: "x01", name: "Forge Cantors", effect: "forge-cantors", text: "Summon (Build): once per turn, build a ship at any city you control, even a rival's." },
  { id: "x02", name: "Longshot Batteries", effect: "longshot", text: "Volley (Battle): count your fresh ships in one system, roll that many skirmish dice at a rival in an adjacent system, and deal the hits there (ships first). This isn't a battle for other effects." },
  { id: "x03", name: "Surge Engines", effect: "surge-engines", text: "When you move fresh ships, any of them may make one extra move afterward (after any Slipstream)." },
  { id: "x04", name: "Prism Hulls", effect: "prism-hulls", text: "When you defend, if the attacker rolled any assault dice, add one intercept to their roll." },
  { id: "x05", name: "Shrouded Docks", effect: "shrouded-docks", text: "Ships you build are always fresh. When you defend with a fresh starport present, the attacker can't roll raid dice." },
  { id: "x06", name: "Jammer Array", effect: "jammer", text: "When you attack with only fresh ships, ignore one intercept you roll." },
  { id: "x07", name: "Mender Swarm", effect: "mender-swarm", text: "After you attack, repair one of your attacking ships." },
  { id: "x08", name: "Gate Docks", effect: "gate-docks", text: "You may build starports in gates (one per gate). When rival ships move into a gate you control with a fresh starport of yours, capture one of their envoys." },
  { id: "x09", name: "Sky Habitats", effect: "sky-habitats", text: "You may build a city on a planet with no free slot (one extra per planet) by paying 1 resource of that planet's type." },
  { id: "x10", name: "Grown Towers", effect: "grown-towers", text: "Cultivate (Build): tax one of your cities. Regrow (Repair): swap one of your starports for a city of yours, or a city for a starport." },
  { id: "x11", name: "Gate Colonies", effect: "gate-colonies", text: "You may build cities in gates (one per gate). A gate city counts as every city type in its sector: tax it for any of them, and losing it brings Infamy for all of them." },
  { id: "x12", name: "Coil Batteries", effect: "coil-batteries", text: "When you defend with any fresh ships, the attacker takes 1 hit before rolling." },
  { id: "x13", name: "Old Vault", effect: "old-vault", text: "This card holds one resource (raid cost 4 keys). It counts toward ambitions and can be spent." },
  { id: "x14", name: "Homing Lances", effect: "homing-lances", text: "When attacking, after rolling, reroll up to one assault die per fresh attacking ship." },
  { id: "x15", name: "Foresight Grid", effect: "foresight", text: "When you defend, before dice are chosen, you may move any of your fresh ships from adjacent systems into the battle." },
  { id: "x16", name: "Tractor Lattice", effect: "tractor", text: "Haul (Move): move any ships, yours or not, from a system with your fresh starport to an adjacent system, or the other way, ignoring move modifiers." },
  { id: "x17", name: "Boarding Rigs", effect: "boarding-rigs", text: "When attacking a system with no defending buildings, you may still roll one raid die (it counts toward your dice)." },
  { id: "x18", name: "Last Protocol", effect: "last-protocol", text: "Sacrifice (Move): destroy one of your fresh ships to destroy one rival ship in the same system, taking it as a trophy (yours is not a trophy)." },
  { id: "x19", name: "Seer's Insight", effect: "seers-insight", text: "While Seer is declared, whenever you roll dice you may reroll any of them once. Prelude: discard this to clear your Psi Infamy." },
  { id: "x20", name: "Seer's Communion", effect: "seers-communion", text: "While Seer is declared, you may tax any city and build ships or Slipstream from any starport as if they were yours (no captives; ships built where a rival controls arrive damaged)." },
  { id: "x21", name: "Curator's Seal", effect: "curators-seal", text: "While Curator is declared, rivals can't steal a resource from you if they already hold that type. Prelude: discard this to clear your Artifact Infamy." },
  { id: "x22", name: "Curator's Pact", effect: "curators-pact", text: "While Curator is declared, rivals can't steal a Syndicate card from you while you hold a resource of its suit." },
  { id: "x23", name: "Conqueror's Greed", effect: "conquerors-greed", text: "While Conqueror is declared, you may tax a city more than once per turn. Prelude: discard this to clear your Arms Infamy." },
  { id: "x24", name: "Conqueror's Dread", effect: "conquerors-dread", text: "While Conqueror is declared, in your prelude you may return trophies to send one envoy each." },
  { id: "x25", name: "Despot's Pride", effect: "despots-pride", text: "While Despot is declared, in your prelude you may release captives to secure once each. Prelude: discard this to clear your Arms Infamy." },
  { id: "x26", name: "Despot's Decree", effect: "despots-decree", text: "Annex (Build): while Despot is declared, replace a city or starport you control with one of your own of the same kind." },
  { id: "x27", name: "Magnate's Gambit", effect: "magnates-gambit", text: "Prelude: while Magnate is declared and before anything else, discard all your Alloy and Fuel to declare one undeclared ambition (number stays uncovered)." },
  { id: "x28", name: "Magnate's Bargain", effect: "magnates-bargain", text: "Prelude: while Magnate is declared, discard any Alloy and Fuel to gain 1 resource of your choice for each. Prelude: discard this to clear your Alloy and Fuel Infamy." },
];
// Base box vs expansion pack, for the lobby toggles.
export const BASE_LEADERS = LEADERS.slice(0, 8).map((l) => l.id);
export const PACK_LEADERS = LEADERS.slice(8).map((l) => l.id);
export const BASE_LEGACIES = LEGACIES.slice(0, 14).map((l) => l.id);
export const PACK_LEGACIES = LEGACIES.slice(14).map((l) => l.id);
