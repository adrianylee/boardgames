// Castle Combo: an original 78-character set (names, abilities and scrolls are ours). It is built
// from the rulebook's ability vocabulary and matches its shield distribution table:
//   Castle  noble 14, faith 12, scholar 11, military 8, craft 7, peasant 0
//   Village noble 1,  faith 5,  scholar 6,  military 10, craft 11, peasant 20
//
// Card      { id, name, loc, cost, shields, move, ability, score }
// Count     { t: "shield", s } | { t: "banner", loc } | { t: "distinct" } | { t: "missing" }
//           | { t: "facedown" } | { t: "moves" }  (cards whose banner shows a messenger icon)
// Ability   { k: "gain", gold, keys } | { k: "all", gold, keys } | { k: "opp", gold, keys }
//           | { k: "per", res, n, per: Count, from: "you" | "neighbor" | "opponents" }
//           | { k: "discount", loc: "castle" | "village" | "both" }
// Score     { k: "per", n, per: Count, scope: "all" | "row" | "col" | "adj" }
//           | { k: "set", n, of: [Count, Count] } | { k: "purse", n, cap }
//           | { k: "spot", n, where: "corner" | "center" | "edge" | "top" | "bottom" | "left" | "right" | "mid" }
//           | { k: "flat", n }

export const SHIELDS = ["noble", "faith", "scholar", "military", "craft", "peasant"];

const sh = (s) => ({ t: "shield", s });
const ban = (loc) => ({ t: "banner", loc });
const DISTINCT = { t: "distinct" }, MISSING = { t: "missing" }, FACEDOWN = { t: "facedown" }, MOVES = { t: "moves" };

const gain = (gold = 0, keys = 0) => ({ k: "gain", gold, keys });
const all = (gold = 0, keys = 0) => ({ k: "all", gold, keys });
const opp = (gold = 0, keys = 0) => ({ k: "opp", gold, keys });
const per = (res, n, count, from = "you") => ({ k: "per", res, n, per: count, from });
const disc = (loc) => ({ k: "discount", loc });

const pts = (n, count, scope = "all") => ({ k: "per", n, per: count, scope });
const set = (n, a, b) => ({ k: "set", n, of: [a, b] });
const purse = (n, cap) => ({ k: "purse", n, cap });
const spot = (n, where) => ({ k: "spot", n, where });
const flat = (n) => ({ k: "flat", n });

const [N, F, S, M, C, P] = SHIELDS;

// [name, cost, shields, move, ability, score]
const CASTLE = [
  ["Queen Marigold", 7, [N, N], null, gain(0, 2), pts(2, sh(N))],
  ["King Barnaby", 7, [N, M], null, all(2, 0), set(4, ban("castle"), ban("village"))],
  ["Crown Prince Tobin", 6, [N], "village", gain(3, 0), pts(3, sh(N), "row")],
  ["Duchess Pomme", 5, [N], null, per("gold", 1, sh(N)), pts(2, DISTINCT)],
  ["Baron Bumbleby", 4, [N], "castle", gain(0, 1), purse(1, 6)],
  ["Lady Fennimore", 5, [F], null, disc("castle"), pts(1, ban("castle"))],
  ["Count Crumpet", 6, [N], null, per("keys", 1, sh(N)), spot(6, "center")],
  ["Marquis Muffle", 4, [N], "village", gain(2, 1), pts(3, sh(S), "adj")],
  ["Princess Petal", 5, [N, S], null, gain(0, 2), pts(2, sh(F))],
  ["Earl of Pudding", 3, [N], null, gain(1, 0), purse(2, 3)],
  ["Royal Taster", 3, [N], "castle", per("gold", 1, ban("village")), pts(2, sh(P), "row")],
  ["Lord Chancellor Quill", 6, [N, S], null, per("keys", 1, sh(S)), pts(2, sh(S))],
  ["Jester Jinglepot", 2, [N], "village", opp(1, 0), pts(4, MISSING)],
  ["High Priestess Ivy", 6, [F, F], null, gain(0, 2), pts(3, sh(F), "col")],
  ["Bishop Bramble", 5, [F], null, per("gold", 1, sh(F)), pts(2, sh(F))],
  ["Sister Clementine", 3, [F], "village", gain(0, 1), pts(1, sh(P))],
  ["Brother Barley", 2, [F], null, gain(2, 0), spot(4, "corner")],
  ["Abbess Honeydew", 4, [F], null, disc("village"), pts(2, sh(N), "adj")],
  ["Choir Boy Pip", 2, [F], "castle", all(0, 1), pts(2, FACEDOWN)],
  ["Pilgrim Wendell", 3, [F], null, per("gold", 2, sh(F), "neighbor"), flat(3)],
  ["Relic Keeper Odo", 4, [F, C], null, gain(0, 2), purse(1, 5)],
  ["Bell Ringer Nell", 3, [F], "village", per("keys", 1, ban("village")), pts(3, sh(C), "row")],
  ["Hermit Hollis", 1, [F], null, gain(0, 0), pts(5, MISSING)],
  ["Grand Astronomer", 7, [S, S], null, gain(0, 3), pts(2, sh(S))],
  ["Court Alchemist", 5, [S], "castle", per("gold", 2, sh(S)), purse(2, 4)],
  ["Royal Cartographer", 4, [S, M], null, gain(2, 1), spot(3, "edge")],
  ["Librarian Lupin", 3, [S], null, per("keys", 1, sh(S)), pts(2, sh(S), "row")],
  ["Tutor Wimbley", 3, [S], "village", disc("both"), pts(1, sh(S))],
  ["Scribe Inkwell", 2, [S], null, gain(1, 1), pts(2, sh(N), "col")],
  ["Herbalist Thyme", 4, [S, C], null, per("gold", 1, DISTINCT), pts(1, DISTINCT)],
  ["Inventor Sprocket", 5, [S, C], "castle", gain(0, 2), pts(2, sh(C))],
  ["Royal Guard Brick", 4, [M, N], null, all(0, 1), pts(3, sh(N), "row")],
  ["Captain Valor", 6, [M, M], "village", gain(2, 0), pts(2, sh(M))],
  ["Knight Errant Lance", 5, [M], null, per("gold", 1, sh(M), "opponents"), spot(5, "mid")],
  ["Archer Willa", 3, [M], "castle", gain(1, 1), pts(3, sh(M), "col")],
  ["Castle Smith Hammond", 4, [C, M], null, disc("castle"), pts(1, sh(C))],
  ["Master Mason Grout", 5, [C], null, gain(0, 2), pts(2, ban("castle"), "row")],
  ["Royal Baker Brioche", 3, [C], "village", per("gold", 1, sh(C)), purse(1, 4)],
  ["Tapestry Weaver Lark", 4, [C], null, gain(2, 0), pts(2, sh(N))],
];

const VILLAGE = [
  ["Mayor Plumpton", 4, [N, P], "castle", gain(1, 1), pts(2, sh(P))],
  ["Friar Tuckaway", 2, [F], null, gain(0, 1), pts(1, sh(F))],
  ["Wandering Nun Maud", 2, [F], "castle", per("gold", 1, sh(F)), spot(3, "corner")],
  ["Village Priest Abel", 3, [F], null, all(1, 0), pts(2, sh(F), "row")],
  ["Candlemaker Wick", 2, [C], null, disc("village"), pts(1, sh(C))],
  ["Apothecary Sage", 3, [S, F], null, per("keys", 1, sh(S)), pts(2, sh(S))],
  ["Storyteller Gran", 1, [S], "castle", gain(0, 1), pts(2, sh(P), "adj")],
  ["Clockmaker Tick", 3, [S, C], null, gain(2, 0), pts(2, sh(C), "row")],
  ["Map Seller Fen", 2, [S], null, per("gold", 1, sh(S), "neighbor"), spot(3, "edge")],
  ["Schoolmarm Pruett", 2, [S, P], "castle", disc("castle"), pts(1, sh(P))],
  ["Sheriff Grizzle", 4, [M], null, opp(0, 1), pts(2, sh(M))],
  ["Watchman Bert", 2, [M], "castle", gain(1, 1), pts(3, sh(M), "row")],
  ["Militia Maid Dot", 2, [M, P], null, per("gold", 1, sh(M)), pts(2, sh(P), "col")],
  ["Bowyer Twang", 3, [M, C], null, gain(0, 1), pts(2, sh(M), "adj")],
  ["Retired Knight Rusty", 3, [M], "castle", gain(3, 0), pts(1, ban("village"))],
  ["Pikeman Pike", 2, [M], null, per("keys", 1, sh(M)), flat(2)],
  ["Mercenary Grim", 4, [M, M], null, per("gold", 1, ban("castle"), "neighbor"), pts(2, sh(M))],
  ["Town Crier Holler", 1, [M], "castle", all(0, 1), pts(1, MOVES)],
  ["Blacksmith Anvil", 3, [C, M], null, disc("village"), pts(2, sh(C))],
  ["Carpenter Chip", 2, [C], null, gain(1, 1), pts(2, sh(C), "row")],
  ["Potter Clay", 2, [C], "castle", per("gold", 1, sh(C)), purse(1, 4)],
  ["Tailor Thimble", 3, [C, P], null, gain(0, 1), pts(2, sh(N))],
  ["Cobbler Tack", 1, [C], null, gain(2, 0), pts(1, sh(C))],
  ["Glassblower Bubbles", 3, [C], "castle", gain(0, 2), purse(2, 3)],
  ["Brewer Hops", 2, [C, P], null, all(2, 0), pts(2, sh(P), "row")],
  ["Farmer Turnip", 1, [P], null, gain(2, 0), pts(1, sh(P))],
  ["Shepherdess Fleece", 1, [P, P], "castle", gain(0, 1), pts(2, sh(P), "adj")],
  ["Miller Dusty", 2, [P], null, per("gold", 1, sh(P)), purse(1, 5)],
  ["Swineherd Snuffle", 0, [P], null, gain(1, 0), pts(3, MISSING)],
  ["Goose Girl Gertie", 1, [P], "castle", per("keys", 1, ban("village")), spot(4, "center")],
  ["Beekeeper Buzz", 2, [P], null, gain(0, 1), pts(2, sh(P), "col")],
  ["Fisherman Finn", 1, [P], null, per("gold", 2, sh(P), "neighbor"), flat(2)],
  ["Woodcutter Timber", 2, [P, C], null, disc("both"), pts(1, ban("village"))],
  ["Milkmaid Bessie", 0, [P], "castle", gain(1, 1), pts(2, FACEDOWN)],
  ["Pig Racer Trotter", 1, [P], null, opp(1, 0), pts(2, DISTINCT)],
  ["Ratcatcher Whisk", 0, [P], null, gain(0, 0), pts(4, MISSING)],
  ["Gardener Bloom", 2, [P], "castle", gain(2, 0), spot(3, "bottom")],
  ["Innkeeper Hearth", 3, [P, F], null, per("gold", 1, ban("castle")), set(3, sh(N), sh(P))],
  ["Peddler Trinket", 2, [P, S], null, gain(1, 1), pts(1, DISTINCT)],
];

const build = (rows, loc, base) =>
  rows.map(([name, cost, shields, move, ability, score], i) => ({ id: base + i, name, loc, cost, shields, move, ability, score }));

export const CARDS = [...build(CASTLE, "castle", 1), ...build(VILLAGE, "village", 101)];
export const CARD = Object.fromEntries(CARDS.map((c) => [c.id, c]));
