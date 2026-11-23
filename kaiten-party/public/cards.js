// Kaiten Party card catalog, shared by the engine (src/engine.js) and the table client.
// Each dish type lists its variants; every variant becomes `count` physical cards with ids like "nigiri.salmon#2".
// `num` orders bonus actions within a turn (lowest first), as printed on those cards.

export const CATEGORIES = {
  nigiri: { name: "Nigiri", pick: 1, always: true },
  roll: { name: "Rolls", pick: 1 },
  appetizer: { name: "Appetizers", pick: 3 },
  special: { name: "Specials", pick: 2 },
  dessert: { name: "Dessert", pick: 1 },
};

const V = (key, count, extra = {}) => ({ key, count, ...extra });
export const TYPES = {
  nigiri: { name: "Nigiri", cat: "nigiri", color: "gold", rule: "Egg 1 · Salmon 2 · Squid 3, tripled on wasabi",
    variants: [V("egg", 4, { name: "Egg nigiri", pts: 1 }), V("salmon", 5, { name: "Salmon nigiri", pts: 2 }), V("squid", 3, { name: "Squid nigiri", pts: 3 })] },
  maki: { name: "Maki", cat: "roll", color: "red", rule: "Most icons 6 · second 3 (6+ players: 6 / 4 / 2)",
    variants: [V("1", 4, { name: "Maki ×1", icons: 1 }), V("2", 5, { name: "Maki ×2", icons: 2 }), V("3", 3, { name: "Maki ×3", icons: 3 })] },
  temaki: { name: "Temaki", cat: "roll", color: "plum", rule: "Most 4 · fewest −4 (no loss with 2 players)", variants: [V("", 12)] },
  uramaki: { name: "Uramaki", cat: "roll", color: "lime", rule: "First to 10 icons scores 8, then 5, then 2",
    variants: [V("3", 4, { name: "Uramaki ×3", icons: 3 }), V("4", 4, { name: "Uramaki ×4", icons: 4 }), V("5", 4, { name: "Uramaki ×5", icons: 5 })] },
  dumpling: { name: "Dumpling", cat: "appetizer", color: "sky", rule: "1 / 3 / 6 / 10 / 15", variants: [V("", 8)] },
  edamame: { name: "Edamame", cat: "appetizer", color: "violet", rule: "1 per opponent with edamame (max 4)", minPlayers: 3, variants: [V("", 8)] },
  eel: { name: "Eel", cat: "appetizer", color: "indigo", rule: "1 eel −3 · 2+ eel 7", variants: [V("", 8)] },
  onigiri: { name: "Onigiri", cat: "appetizer", color: "pink", rule: "Sets of unique shapes 1 / 4 / 9 / 16",
    variants: [V("circle", 2, { name: "Circle onigiri" }), V("triangle", 2, { name: "Triangle onigiri" }), V("square", 2, { name: "Square onigiri" }), V("rectangle", 2, { name: "Rectangle onigiri" })] },
  miso: { name: "Miso Soup", cat: "appetizer", color: "teal", rule: "3, but every miso played on a crowded turn is discarded", variants: [V("", 8)] },
  sashimi: { name: "Sashimi", cat: "appetizer", color: "leaf", rule: "Each set of 3 scores 10", variants: [V("", 8)] },
  tempura: { name: "Tempura", cat: "appetizer", color: "lavender", rule: "Each pair scores 5", variants: [V("", 8)] },
  tofu: { name: "Tofu", cat: "appetizer", color: "green", rule: "1 tofu 2 · 2 tofu 6 · 3+ tofu 0", variants: [V("", 8)] },
  chopsticks: { name: "Chopsticks", cat: "special", color: "mint", rule: "Later: take 2 cards in one turn", bonus: true,
    variants: [V("1", 1, { num: 1 }), V("2", 1, { num: 2 }), V("3", 1, { num: 3 })] },
  spoon: { name: "Spoon", cat: "special", color: "slate", rule: "Later: name a card and take it from a hand", bonus: true, minPlayers: 3,
    variants: [V("4", 1, { num: 4 }), V("5", 1, { num: 5 }), V("6", 1, { num: 6 })] },
  menu: { name: "Menu", cat: "special", color: "butter", rule: "Draw 4, play 1 of them", maxPlayers: 6,
    variants: [V("7", 1, { num: 7 }), V("8", 1, { num: 8 }), V("9", 1, { num: 9 })] },
  takeout: { name: "Takeout Box", cat: "special", color: "brown", rule: "Flip earlier cards face down: 2 each",
    variants: [V("10", 1, { num: 10 }), V("11", 1, { num: 11 }), V("12", 1, { num: 12 })] },
  tea: { name: "Tea", cat: "special", color: "crimson", rule: "1 per card in your biggest colour set", variants: [V("", 3)] },
  wasabi: { name: "Wasabi", cat: "special", color: "gold", rule: "Your next nigiri scores triple", variants: [V("", 3)] },
  soy: { name: "Soy Sauce", cat: "special", color: "orange", rule: "Most different colours: 4", variants: [V("", 3)] },
  special: { name: "Special Order", cat: "special", color: "rainbow", rule: "Copies a card you played this round", maxPlayers: 6, variants: [V("", 3)] },
  pudding: { name: "Pudding", cat: "dessert", color: "rose", rule: "Game end: most 6 · fewest −6", variants: [V("", 15)] },
  greentea: { name: "Green Tea Ice Cream", cat: "dessert", color: "jade", rule: "Game end: each set of 4 scores 12", variants: [V("", 15)] },
  fruit: { name: "Fruit", cat: "dessert", color: "coral", rule: "Game end, per fruit: 0 −2 · 1 0 · 2 1 · 3 3 · 4 6 · 5+ 10",
    variants: [V("ww", 2, { fruit: ["watermelon", "watermelon"] }), V("pp", 2, { fruit: ["pineapple", "pineapple"] }), V("oo", 2, { fruit: ["orange", "orange"] }),
      V("wp", 3, { fruit: ["watermelon", "pineapple"] }), V("wo", 3, { fruit: ["watermelon", "orange"] }), V("po", 3, { fruit: ["pineapple", "orange"] })] },
};

export const COLORS = {
  gold: "#ffcf48", red: "#e8504a", plum: "#7b3f8c", lime: "#b5d334", sky: "#5aa9e6", violet: "#9b6fd1", indigo: "#4b5ea8", pink: "#f27fae",
  teal: "#3bb3a6", leaf: "#6cc46a", lavender: "#c4a3e8", green: "#4c9a5e", mint: "#8fdcc7", slate: "#5d6b78", butter: "#f3df8a", brown: "#a8754d",
  crimson: "#b8323f", orange: "#f39a3d", rainbow: "#f6f0e6", rose: "#f29bb0", jade: "#59c2a5", coral: "#ff8a6e",
};

// Every physical card: "type.variant#n" → { id, type, v, ...variant fields }.
export const CARDS = {};
for (const [type, t] of Object.entries(TYPES)) {
  for (const v of t.variants) {
    for (let n = 1; n <= v.count; n++) {
      const id = `${type}${v.key ? "." + v.key : ""}#${n}`;
      CARDS[id] = { id, type, v: v.key, name: v.name ?? t.name, ...(v.pts && { pts: v.pts }), ...(v.icons && { icons: v.icons }), ...(v.num && { num: v.num }), ...(v.fruit && { fruit: v.fruit }) };
    }
  }
}
export const art = (id) => (CARDS[id].type === "fruit" ? null : CARDS[id].type === "nigiri" || CARDS[id].type === "onigiri" ? `${CARDS[id].type}-${CARDS[id].v}` : CARDS[id].type);

// The menus suggested in the rulebook, plus the player counts they suit.
export const PRESETS = {
  first: { name: "My First Meal", blurb: "A mellow menu for first-time diners.", types: ["nigiri", "maki", "tempura", "sashimi", "miso", "wasabi", "tea", "greentea"] },
  classic: { name: "The Classic", blurb: "The original pick-and-pass line-up.", types: ["nigiri", "maki", "tempura", "sashimi", "dumpling", "chopsticks", "wasabi", "pudding"] },
  sampler: { name: "Party Sampler", blurb: "Taste the newer dishes.", types: ["nigiri", "temaki", "tempura", "dumpling", "tofu", "wasabi", "menu", "greentea"] },
  master: { name: "Master Menu", blurb: "For seasoned diners who like to think.", types: ["nigiri", "temaki", "onigiri", "tofu", "sashimi", "spoon", "takeout", "fruit"] },
  points: { name: "Points Platter", blurb: "Score big.", types: ["nigiri", "uramaki", "onigiri", "dumpling", "edamame", "special", "tea", "greentea"] },
  cutthroat: { name: "Cutthroat Combo", blurb: "Interactive and in your face.", types: ["nigiri", "temaki", "eel", "tofu", "miso", "spoon", "soy", "pudding"] },
  banquet: { name: "Big Banquet", blurb: "Works well with 6 to 8 diners.", types: ["nigiri", "maki", "tempura", "dumpling", "eel", "spoon", "chopsticks", "greentea"] },
  dinner: { name: "Dinner for Two", blurb: "Works well with 2 diners.", types: ["nigiri", "uramaki", "onigiri", "tofu", "miso", "menu", "special", "fruit"] },
};

// Why a menu cannot be served at this table, or null when it can.
export function menuProblem(types, players, anyCount = false) {
  const picked = (cat) => types.filter((k) => TYPES[k]?.cat === cat).length;
  for (const [cat, c] of Object.entries(CATEGORIES)) if (picked(cat) !== c.pick) return `Pick ${c.pick} ${c.name.toLowerCase()} (${picked(cat)} chosen).`;
  if (types.some((k) => !TYPES[k])) return "That menu has an unknown dish.";
  if (anyCount) return null;
  const bad = types.find((k) => players < (TYPES[k].minPlayers ?? 0) || players > (TYPES[k].maxPlayers ?? 8));
  return bad ? `${TYPES[bad].name} needs ${TYPES[bad].minPlayers ? TYPES[bad].minPlayers + "+" : "at most " + TYPES[bad].maxPlayers} diners.` : null;
}

// What each card face shows: a corner label for how it scores, and a formula drawn with symbols.
// f: { set: [n, pts] } n of the dish = pts · { ladder: [...] } points by count · { steps: [[count, pts]...] }
//    { most: [...places], fewest } majority · { text } a short phrase · { nigiri } the variant's own points.
export const FACES = {
  nigiri: { tag: "Points", f: { nigiri: true } },
  maki: { tag: "Majority", f: { most: [6, 3] } },
  temaki: { tag: "Most & fewest", f: { most: [4], fewest: -4 } },
  uramaki: { tag: "Race to 10", f: { text: "10 icons first: 8 · 5 · 2" } },
  dumpling: { tag: "Collect", f: { ladder: [1, 3, 6, 10, 15] } },
  edamame: { tag: "Share", f: { text: "+1 per rival who has one (max 4)" } },
  eel: { tag: "Need two", f: { steps: [["1", -3], ["2+", 7]] } },
  onigiri: { tag: "Unique shapes", f: { ladder: [1, 4, 9, 16] } },
  miso: { tag: "Solo", f: { text: "3 if no one else serves miso this turn" } },
  sashimi: { tag: "Set of 3", f: { set: [3, 10] } },
  tempura: { tag: "Pair", f: { set: [2, 5] } },
  tofu: { tag: "Not too many", f: { steps: [["1", 2], ["2", 6], ["3+", 0]] } },
  chopsticks: { tag: "Use later", f: { text: "Serve 2 dishes on a later turn" } },
  spoon: { tag: "Use later", f: { text: "Ask for any dish on a later turn" } },
  menu: { tag: "When served", f: { text: "Draw 4 from the kitchen, play 1" } },
  takeout: { tag: "When served", f: { text: "Box earlier dishes: 2 each" } },
  tea: { tag: "End of round", f: { text: "+1 per card in your biggest colour" } },
  wasabi: { tag: "Booster", f: { text: "Your next nigiri ×3" } },
  soy: { tag: "Colours", f: { text: "Most colours on your belt: 4" } },
  special: { tag: "When served", f: { text: "Copies a dish you already have" } },
  pudding: { tag: "Dessert", f: { most: [6], fewest: -6 } },
  greentea: { tag: "Dessert", f: { set: [4, 12] } },
  fruit: { tag: "Dessert", f: { ladder: [-2, 0, 1, 3, 6, 10], from: 0, unit: "per fruit" } },
};
