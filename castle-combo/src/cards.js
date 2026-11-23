// Castle Combo: the 78 published characters (names, costs, shields, messenger icons, abilities and
// scoring), transcribed from https://listium.com/@Marc/143495/castle-combo-card-list and checked against
// the card images there. Shield colours: blue noble, purple faith, green scholar, red military,
// orange craft, yellow peasant. A Castle card's messenger icon sends the messenger to the Village and
// a Village card's sends it to the Castle (every icon on the card images reads that way).
//
// Card    { id, name, loc, cost, shields, move, ability: Effect[], alt: Effect[] | null, score }
//         `alt` is the other half of an "A OR B" ability; the buyer picks one.
// Count   { t: "shield", s: Shield[] }   shields of any listed colour, summed
//         | { t: "banner", loc }          face-up cards from that location
//         | { t: "distinct" } | { t: "missing" }   shield types present / absent (of 6)
//         | { t: "triples" }              sets of 3 matching shields, summed over colours
//         | { t: "facedown" } | { t: "cost", n } | { t: "nshields", n } | { t: "discounts" } | { t: "purses" }
//         | { t: "empty" } | { t: "full" }   empty / occupied spaces of the 3×3 grid
//         | { t: "keys" } | { t: "stored" } | { t: "richPurses", min }   player-level counts
// Effect  { k: "gain" | "all" | "opp", gold, keys }
//         | { k: "per", res: "gold" | "keys", n, per: Count, from: "you" | "neighbor" }
//         | { k: "discount", loc: "castle" | "village" | "both" }
//         | { k: "purses", n }            put n gold from the supply on each of your purses
//         | { k: "fill", count }          fill `count` of your purses to the top
//         | { k: "discard", loc }         discard a card from that display, gain its cost in gold
// Score   { k: "per", n, per: Count, scope: "all" | "row" | "col" | "line" }   line = row or column
//         | { k: "set", n, of: Count[] }  n per complete set (min over the counts)
//         | { k: "group", n, per: Count, size }   n per `size` of the count
//         | { k: "if", n, when: Count, test: "none" | "some" }
//         | { k: "spot", n, where: "corner" | "edge" | "center" | "top" | "bottom" | "mid" | "left" | "right" | "midcol" }
//         | { k: "purse", n, cap }        n per gold stored on this card, at most `cap` gold

export const SHIELDS = ["noble", "faith", "scholar", "military", "craft", "peasant"];
const [B, P, G, R, O, Y] = SHIELDS;

const sh = (...s) => ({ t: "shield", s });
const ban = (loc) => ({ t: "banner", loc });
const C = (t, extra = {}) => ({ t, ...extra });
const DISTINCT = C("distinct"), MISSING = C("missing"), TRIPLES = C("triples"), FACEDOWN = C("facedown"), DISCOUNTS = C("discounts"),
  PURSES = C("purses"), EMPTY = C("empty"), FULL = C("full"), KEYS = C("keys"), STORED = C("stored");
const cost = (n) => C("cost", { n }), nsh = (n) => C("nshields", { n }), rich = (min) => C("richPurses", { min });

const gain = (gold = 0, keys = 0) => ({ k: "gain", gold, keys });
const opp = (gold = 0, keys = 0) => ({ k: "opp", gold, keys });
const all = (gold = 0, keys = 0) => ({ k: "all", gold, keys });
const gold = (n, per, from = "you") => ({ k: "per", res: "gold", n, per, from });
const keys = (n, per, from = "you") => ({ k: "per", res: "keys", n, per, from });
const disc = (loc) => ({ k: "discount", loc });
const purses = (n) => ({ k: "purses", n });
const fill = (count) => ({ k: "fill", count });
const discard = (loc) => ({ k: "discard", loc });

const pts = (n, per, scope = "all") => ({ k: "per", n, per, scope });
const set = (n, ...of) => ({ k: "set", n, of });
const group = (n, per, size) => ({ k: "group", n, per, size });
const none = (n, when) => ({ k: "if", n, when, test: "none" });
const some = (n, when) => ({ k: "if", n, when, test: "some" });
const spot = (n, where) => ({ k: "spot", n, where });
const purse = (n, cap) => ({ k: "purse", n, cap });

// [name, cost, shields, messenger icon, ability, score, alt]
const CASTLE = [
  ["Lookout", 6, [R], false, [keys(1, sh(R))], pts(4, DISTINCT, "col")],
  ["Knight", 5, [R], false, [gold(1, ban("castle"))], pts(3, sh(B), "line")],
  ["General", 7, [R], false, [keys(1, DISTINCT)], pts(6, TRIPLES)],
  ["Chaplain", 5, [R, R], true, [disc("village")], spot(8, "right")],
  ["Officer", 5, [R], false, [gold(1, sh(B, R))], set(4, sh(B), sh(R))],
  ["Guildmaster", 5, [O, O], true, [discard("village")], spot(5, "bottom")],
  ["Glassblower", 5, [O], true, [gold(1, sh(P, O))], set(4, sh(P), sh(O))],
  ["Pawnbroker", 4, [O], true, [gold(1, cost(4))], pts(3, cost(4))],
  ["Banker", 7, [O], true, [purses(2)], pts(1, STORED), [gain(0, 3)]],
  ["Chatelaine", 2, [B, O], false, [disc("castle")], pts(2, DISTINCT, "row")],
  ["Duchess", 5, [B, B], false, [gain(0, 2)], spot(8, "top")],
  ["His Majesty", 6, [B, P], true, [opp(1, 0)], pts(4, sh(B), "col")],
  ["Queen Mother", 3, [B, B], false, [purses(2)], purse(2, 5)],
  ["Jester", 3, [B], true, [gold(2, sh(B))], pts(2, sh(B), "line")],
  ["Chancellor", 6, [B, G], false, [keys(1, sh(G))], pts(2, ban("castle"))],
  ["Princess", 3, [B], true, [disc("castle")], pts(3, sh(B), "row")],
  ["Prince", 6, [B], false, [gold(1, sh(B))], pts(4, sh(B), "row")],
  ["Her Majesty the Queen", 7, [B], false, [keys(1, sh(B))], set(10, sh(B), sh(G), sh(O))],
  ["Baron", 3, [B], false, [disc("both")], none(10, sh(Y))],
  ["Steward", 0, [B], false, [fill(2)], purse(2, 3)],
  ["Royal Guard", 4, [B, R], true, [all(0, 1)], pts(3, sh(B), "col")],
  ["Nun", 3, [P], true, [gold(1, ban("castle"))], pts(3, sh(P), "col")],
  ["Devout", 4, [P], false, [gold(1, EMPTY)], none(10, sh(O))],
  ["His Holiness", 7, [P], false, [gain(0, 3), opp(0, 1)], pts(6, MISSING)],
  ["Cardinal", 4, [P], false, [keys(1, ban("castle"))], pts(3, sh(P), "row")],
  ["Templar", 5, [P, R], true, [gold(1, sh(P), "neighbor")], pts(1, KEYS), [keys(1, sh(R))]],
  ["Pilgrim", 6, [P], true, [disc("village")], pts(4, ban("village"), "row")],
  ["Chaplain", 5, [P], true, [gold(1, nsh(1))], pts(2, ban("village"))],
  ["Gravedigger", 4, [P, G], false, [discard("village")], purse(2, 8)],
  ["Scribe", 4, [P], true, [gold(1, sh(P))], pts(3, sh(G), "line")],
  ["Mother Superior", 5, [P, P], false, [gain(0, 4)], spot(5, "top")],
  ["Astronomer", 5, [G, G], false, [disc("castle")], spot(8, "left")],
  ["Alchemist", 6, [G], false, [disc("both")], pts(4, DISCOUNTS)],
  ["Professor", 4, [G], true, [gold(1, DISTINCT)], pts(3, sh(G), "row")],
  ["Apothecary", 3, [G], true, [disc("castle")], pts(3, sh(G), "col")],
  ["Goldsmith", 4, [G, O], true, [keys(1, nsh(2))], spot(6, "left")],
  ["Architect", 4, [G], true, [disc("village")], pts(2, DISTINCT)],
  ["Patron", 7, [G], false, [opp(2, 0)], pts(5, rich(5))],
  ["Judge", 4, [G], true, [gain(0, 2)], set(3, ban("castle"), ban("village"))],
];

const VILLAGE = [
  ["Mercenary", 6, [R, Y], false, [gold(1, DISTINCT)], set(7, sh(P), sh(R), sh(Y))],
  ["Master-at-arms", 2, [R, R], false, [gold(1, sh(R))], purse(2, 4)],
  ["Blacksmith", 5, [R, O], false, [gold(1, sh(B), "neighbor")], pts(2, nsh(2)), [gain(0, 2)]],
  ["Squire", 0, [R], false, [disc("both")], pts(2, sh(O), "line")],
  ["Bombardier", 2, [R], false, [gold(1, sh(O), "neighbor")], pts(3, sh(R), "col"), [gain(0, 2)]],
  ["Militiaman", 2, [R], true, [gold(1, sh(Y), "neighbor")], pts(3, sh(R), "row"), [gain(0, 2)]],
  ["Barbarian", 2, [R], true, [gold(1, sh(G), "neighbor")], none(10, sh(G)), [gain(0, 2)]],
  ["Executioner", 0, [R], true, [discard("castle")], pts(1, ban("castle"))],
  ["Potter", 2, [O, O], true, [purses(2)], purse(2, 4)],
  ["Carpenter", 0, [O], true, [gold(1, MISSING)], some(8, FACEDOWN)],
  ["Locksmith", 4, [O, Y], true, [keys(1, sh(O))], pts(1, KEYS)],
  ["Stonemason", 3, [O], true, [disc("village")], pts(3, sh(O), "col")],
  ["Armorer", 3, [O], false, [disc("both")], pts(3, sh(R), "line")],
  ["Spice Merchant", 0, [O], false, [gold(2, sh(O))], spot(5, "mid")],
  ["Clockmaker", 3, [O], true, [gold(1, sh(O))], pts(3, sh(O), "row")],
  ["Innkeeper", 0, [O], false, [purses(2), opp(2, 0)], purse(2, 6)],
  ["Stable Boy", 4, [B, Y], false, [keys(1, sh(B))], pts(3, sh(Y), "col")],
  ["Monk", 4, [P, Y], true, [keys(1, sh(P))], pts(2, sh(Y), "row")],
  ["Sculptor", 3, [P, O], true, [keys(1, sh(P))], purse(2, 7)],
  ["Miraculously cured!", 2, [P, P], true, [keys(1, PURSES)], purse(2, 4)],
  ["Vicar", 0, [P], true, [gold(1, ban("village"))], purse(2, 5)],
  ["Winemaker", 2, [G, Y], false, [gold(1, ban("village"))], pts(2, DISTINCT, "col")],
  ["Spy", 4, [G, R], false, [gold(1, sh(G), "neighbor"), keys(1, sh(R), "neighbor")], spot(6, "midcol")],
  ["Inventor", 2, [G, G], false, [gold(1, sh(G))], pts(1, ban("village"))],
  ["Doctor", 5, [G], true, [gold(1, sh(G, Y))], set(4, sh(G), sh(Y))],
  ["Philosopher", 2, [G], false, [disc("castle")], none(10, sh(R))],
  ["Brigand", 7, [Y], false, [keys(1, ban("castle"), "neighbor")], group(7, ban("village"), 3)],
  ["Beggar", 0, [Y], false, [gold(1, FULL)], pts(2, sh(P), "line")],
  ["Shepherd", 5, [Y], true, [gold(1, EMPTY)], pts(3, sh(Y), "row")],
  ["Farmer", 5, [Y, Y], true, [keys(1, sh(Y))], spot(7, "bottom")],
  ["Woodcutter", 0, [Y], false, [gold(1, FULL)], spot(5, "right")],
  ["Witch", 4, [Y], true, [gold(1, sh(Y))], none(9, sh(P)), [keys(1, sh(P), "neighbor")]],
  ["Farmhand", 0, [Y], true, [disc("village")], purse(2, 5)],
  ["Traveler", 0, [Y], false, [gold(3, cost(0))], pts(2, cost(0))],
  ["Usurper", 5, [Y], true, [keys(1, nsh(1))], pts(2, ban("castle"))],
  ["Fisherman", 2, [Y, Y], false, [disc("castle")], spot(4, "corner")],
  ["Revolutionary", 4, [Y], true, [keys(1, ban("village"))], none(9, sh(B))],
  ["Baker", 0, [Y], false, [gold(1, sh(Y)), keys(1, ban("village"))], spot(3, "edge")],
  ["Beekeeper", 2, [Y], false, [purses(2)], purse(2, 9)],
];

const other = { castle: "village", village: "castle" };
const build = (rows, loc, base) =>
  rows.map(([name, cost, shields, icon, ability, score, alt = null], i) =>
    ({ id: base + i, name, loc, cost, shields, move: icon ? other[loc] : null, ability, alt, score }));

export const CARDS = [...build(CASTLE, "castle", 1), ...build(VILLAGE, "village", 101)];
export const CARD = Object.fromEntries(CARDS.map((c) => [c.id, c]));
