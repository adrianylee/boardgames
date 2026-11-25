// Shared mock for the five Finspan table prototypes: a 3-player game in round 2,
// a small sample of creature cards, a procedural creature painter, and a tiny
// state machine so every prototype can play the four actions the same way.

export const FOODS = {
  insect:   { name: "Insect",   color: "#6f8a2e" },
  algae:    { name: "Algae",    color: "#3f9a6b" },
  shrimp:   { name: "Shrimp",   color: "#e0733f" },
  snail:    { name: "Snail",    color: "#b07a3c" },
  fry:      { name: "Fry",      color: "#7d97ad" },
  plankton: { name: "Plankton", color: "#c55aa8", wild: true },
  any:      { name: "Any food", color: "#8a8a8a" },
};

export const FOOD_SVG = {
  insect: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="13.5" rx="5" ry="6.5" fill="#6f8a2e" stroke="#2b3a0c" stroke-width="1.3"/><circle cx="12" cy="6" r="2.6" fill="#2b3a0c"/><path d="M12 7.5v12.5M7 10 3 8m4 4H2.5M7 15l-4 2.5M17 10l4-2m-4 4h4.5M17 15l4 2.5" stroke="#2b3a0c" stroke-width="1.2" stroke-linecap="round"/></svg>',
  algae: '<svg viewBox="0 0 24 24"><path d="M7 22C4 16 9 13 6 7s2-4 2-4M12 22c-2-6 3-8 0-13s1-6 1-6M17 22c-3-5 3-8 1-12s1-5 1-5" fill="none" stroke="#3f9a6b" stroke-width="2.6" stroke-linecap="round"/><path d="M7 22C4 16 9 13 6 7M12 22c-2-6 3-8 0-13M17 22c-3-5 3-8 1-12" fill="none" stroke="#1b4a31" stroke-width=".8"/></svg>',
  shrimp: '<svg viewBox="0 0 24 24"><path d="M19 6c-6-2-13 2-13 8 0 3 2 5 5 5l-3 3h5l1-3c4-1 7-5 6-9" fill="#e0733f" stroke="#6b2a0d" stroke-width="1.3" stroke-linejoin="round"/><path d="M10 9l2 4m1-6 1.5 5m2.5-5 .5 5" stroke="#6b2a0d" stroke-width="1"/><path d="M19 6l3-3m-3 3 3 .5" stroke="#6b2a0d" stroke-width="1" stroke-linecap="round"/><circle cx="18" cy="8" r="1" fill="#2a1104"/></svg>',
  snail: '<svg viewBox="0 0 24 24"><path d="M2 20h17c2 0 3-1 3-3l-3 1" fill="#d9b98a" stroke="#4d3214" stroke-width="1.2" stroke-linejoin="round"/><circle cx="11" cy="13" r="6.5" fill="#b07a3c" stroke="#4d3214" stroke-width="1.3"/><path d="M11 13m-1 0a1 1 0 1 1 2 0 2.5 2.5 0 1 1-5 0 4 4 0 1 1 8 0" fill="none" stroke="#4d3214" stroke-width="1.2"/><path d="M19 18l1-5m1 5 2-4" stroke="#4d3214" stroke-width="1" stroke-linecap="round"/></svg>',
  fry: '<svg viewBox="0 0 24 24"><path d="M3 12c4-5 10-5 14 0-4 5-10 5-14 0z" fill="#9fb4c6" stroke="#2e4253" stroke-width="1.3"/><path d="M17 12l5-4v8z" fill="#7d97ad" stroke="#2e4253" stroke-width="1.3" stroke-linejoin="round"/><circle cx="7" cy="11" r="1.2" fill="#13202b"/></svg>',
  plankton: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="5" fill="#e48fcf" stroke="#6d1f5a" stroke-width="1.3"/><circle cx="12" cy="12" r="2" fill="#6d1f5a"/><g stroke="#6d1f5a" stroke-width="1.2" stroke-linecap="round"><path d="M12 7V2m0 20v-5M7 12H2m20 0h-5M8.5 8.5 5 5m14 14-3.5-3.5M15.5 8.5 19 5M5 19l3.5-3.5"/></g></svg>',
  any: '<svg viewBox="0 0 24 24"><path d="M12 2l2.6 6.4L21 9l-5 4.3L17.5 20 12 16.5 6.5 20 8 13.3 3 9l6.4-.6z" fill="#f2d16b" stroke="#6b5310" stroke-width="1.3" stroke-linejoin="round"/></svg>',
  egg: '<svg viewBox="0 0 24 24"><path d="M12 2.5c4 0 7 6.5 7 11a7 7 0 0 1-14 0c0-4.5 3-11 7-11z" fill="#f4eee0" stroke="#7b6f57" stroke-width="1.4"/></svg>',
  card: '<svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="2" fill="#dfe8ef" stroke="#3b5163" stroke-width="1.4"/><path d="M8 15c2-3 6-3 8 0-2 3-6 3-8 0z" fill="#3b5163"/></svg>',
};

export const NESTS = {
  bubble:  { name: "Bubble nest", glyph: "◌" },
  burrow:  { name: "Burrow", glyph: "◒" },
  gravel:  { name: "Gravel bed", glyph: "⁘" },
  floating:{ name: "Floating mass", glyph: "≈" },
  any:     { name: "Any spawning site", glyph: "✱" },
};

export const NEST_SVG = {
  bubble: '<svg viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="8" cy="14" r="4"/><circle cx="15" cy="10" r="5"/><circle cx="17" cy="18" r="2.5"/></g></svg>',
  burrow: '<svg viewBox="0 0 24 24"><path d="M2 18h20" stroke="currentColor" stroke-width="1.6"/><path d="M5 18a7 7 0 0 1 14 0" fill="currentColor" opacity=".9"/></svg>',
  gravel: '<svg viewBox="0 0 24 24" fill="currentColor"><ellipse cx="6" cy="16" rx="3.5" ry="2.5"/><ellipse cx="13" cy="17" rx="3" ry="2.2"/><ellipse cx="19" cy="15.5" rx="3" ry="2.4"/><ellipse cx="10" cy="12" rx="2.6" ry="2"/><ellipse cx="16" cy="11" rx="2.4" ry="1.8"/></svg>',
  floating: '<svg viewBox="0 0 24 24"><path d="M2 9c3-2 5 2 8 0s5 2 8 0 4 0 4 0" fill="none" stroke="currentColor" stroke-width="1.6"/><g fill="currentColor"><circle cx="7" cy="15" r="2"/><circle cx="12" cy="17" r="2"/><circle cx="17" cy="15" r="2"/><circle cx="10" cy="13" r="1.6"/><circle cx="14.5" cy="13" r="1.6"/></g></svg>',
  any: '<svg viewBox="0 0 24 24"><path d="M12 3l2.3 5.7 6.2.5-4.7 4 1.5 6L12 16l-5.3 3.2 1.5-6-4.7-4 6.2-.5z" fill="currentColor"/></svg>',
};

// Habitat rows. Reef gains food, Marsh lays eggs, River draws cards.
export const HABITATS = {
  reef:  { name: "Reef",  action: "Gain food",  verb: "food", gains: [1, 1, 2, 2, 3, 3], color: "#d9735a", icon: "fry" },
  marsh: { name: "Marsh", action: "Lay eggs",   verb: "eggs", gains: [2, 2, 3, 3, 4, 4], color: "#8a9a3a", icon: "egg" },
  river: { name: "River", action: "Draw cards", verb: "cards", gains: [1, 1, 2, 2, 3, 3], color: "#3f7fb5", icon: "card" },
};
export const EGG_COST = [0, 1, 1, 2, 2];
export const POWER_COLORS = {
  brown: { label: "When activated", bg: "#7a5536", fg: "#fff" },
  white: { label: "When played", bg: "#f3efe6", fg: "#2c2620" },
  pink:  { label: "Once between turns", bg: "#d77ea4", fg: "#fff" },
  teal:  { label: "Round end", bg: "#3c9a96", fg: "#fff" },
  yellow:{ label: "Game end", bg: "#e5b93a", fg: "#2c2310" },
};

// A sample of the deck. Shapes feed the painter below.
export const CARDS = {
  axolotl:  { name: "Axolotl", latin: "Ambystoma mexicanum", hab: ["marsh"], cost: ["insect", "snail"], pts: 5, eggs: 3, nest: "burrow", len: 25,
    power: { c: "brown", t: "Lay 1 egg on any creature." }, fact: "Keeps its feathery gills for life and can regrow lost limbs.",
    art: { shape: "newt", c: ["#f2b3bd", "#fbe2e2", "#d9607a"], gills: true } },
  salmon:   { name: "Atlantic Salmon", latin: "Salmo salar", hab: ["river"], cost: ["shrimp", "insect", "fry"], pts: 6, eggs: 2, nest: "gravel", len: 120,
    power: { c: "white", t: "Draw 2 creature cards." }, fact: "Returns from the sea to the gravel stream where it hatched.",
    art: { shape: "fish", h: 22, tail: "fork", dorsal: "low", pattern: "spots", c: ["#8fa3ad", "#e9ece6", "#2b3a44"] } },
  clown:    { name: "Clownfish", latin: "Amphiprion ocellaris", hab: ["reef"], cost: ["plankton", "algae"], pts: 3, eggs: 4, nest: "gravel", len: 11,
    power: { c: "brown", t: "Gain 1 Plankton from the supply." }, fact: "Lives safely among the stinging tentacles of sea anemones.",
    art: { shape: "fish", h: 30, tail: "round", dorsal: "low", pattern: "bands", c: ["#ef7a22", "#f6a050", "#ffffff"], edge: "#1d1d1d" } },
  betta:    { name: "Siamese Fighting Fish", latin: "Betta splendens", hab: ["marsh"], cost: ["insect"], pts: 2, eggs: 2, nest: "bubble", len: 7,
    power: { c: "pink", t: "When another player lays eggs, lay 1 egg on a creature with a bubble nest." }, fact: "The male blows a raft of bubbles to hold the eggs.",
    art: { shape: "fish", h: 18, tail: "veil", dorsal: "sail", pattern: "plain", c: ["#3b3fb8", "#6e58d6", "#c0284a"] } },
  pike:     { name: "Northern Pike", latin: "Esox lucius", hab: ["river", "marsh"], cost: ["fry", "fry"], pts: 7, eggs: 1, nest: "floating", len: 130, predator: true,
    power: { c: "brown", t: "Predator. Roll the dice not in the pool. If any is a Fry, cache 1 Fry here." }, fact: "Waits motionless in weed beds, then strikes in a burst.",
    art: { shape: "fish", h: 14, tail: "fork", dorsal: "rear", pattern: "spots", c: ["#6c7f3e", "#d8d9a4", "#e3e6b0"], snout: "long" } },
  dartfrog: { name: "Blue Poison Dart Frog", latin: "Dendrobates tinctorius", hab: ["marsh", "reef"], cost: ["insect", "insect"], pts: 4, eggs: 2, nest: "burrow", len: 5,
    power: { c: "teal", t: "At round end, gain 1 Insect from the supply." }, fact: "Its colours warn predators of the toxins in its skin.",
    art: { shape: "frog", c: ["#2c6fd1", "#173a7a", "#0d1a33"], pattern: "spots" } },
  sardine:  { name: "European Pilchard", latin: "Sardina pilchardus", hab: ["reef", "river"], cost: ["plankton"], pts: 2, eggs: 3, nest: "floating", len: 25, school: true,
    power: { c: "brown", t: "Schooling. Tuck 1 card from your hand behind this creature. If you do, draw 1 card." }, fact: "Shoals of millions turn together like a single animal.",
    art: { shape: "fish", h: 15, tail: "fork", dorsal: "low", pattern: "line", c: ["#8fb1c9", "#edf3f6", "#2d5f88"] } },
  barracuda:{ name: "Great Barracuda", latin: "Sphyraena barracuda", hab: ["reef"], cost: ["fry", "any"], pts: 6, eggs: 1, nest: "floating", len: 170, predator: true,
    power: { c: "brown", t: "Predator. Look at a card from the deck. If it is under 75 cm, tuck it here. If not, discard it." }, fact: "Hunts by sight, darting in from long range.",
    art: { shape: "fish", h: 12, tail: "fork", dorsal: "split", pattern: "bars", c: ["#9aa9b3", "#e6ebee", "#4a5761"], snout: "long" } },
  commonfrog:{ name: "Common Frog", latin: "Rana temporaria", hab: ["marsh"], cost: ["insect"], pts: 1, eggs: 5, nest: "floating", len: 9,
    power: { c: "brown", t: "Lay 1 egg on this creature." }, fact: "Gathers in early spring ponds and leaves great clumps of spawn.",
    art: { shape: "frog", c: ["#a08a46", "#d8c98d", "#4f3f1a"], pattern: "spots" } },
  seahorse: { name: "Lined Seahorse", latin: "Hippocampus erectus", hab: ["reef"], cost: ["shrimp"], pts: 3, eggs: 2, nest: "any", len: 17,
    power: { c: "yellow", t: "Game end: lay 1 egg on each of your creatures with an Any spawning site." }, fact: "The male carries the eggs in a pouch until they hatch.",
    art: { shape: "seahorse", c: ["#e0a83a", "#f3cf7b", "#8a5a12"] } },
  hellbender:{ name: "Hellbender", latin: "Cryptobranchus alleganiensis", hab: ["river"], cost: ["shrimp", "snail"], pts: 6, eggs: 2, nest: "burrow", len: 60,
    power: { c: "brown", t: "Gain 1 Shrimp from the pool, if there is one. You may cache it here." }, fact: "Breathes almost entirely through the folds of its wrinkled skin.",
    art: { shape: "newt", c: ["#6b5a3e", "#9a8664", "#3c3020"], wide: true } },
  eel:      { name: "European Eel", latin: "Anguilla anguilla", hab: ["river", "reef"], cost: ["fry", "insect"], pts: 4, eggs: 2, nest: "any", len: 100,
    power: { c: "white", t: "Play a second creature in your River. Pay its normal cost." }, fact: "Crosses the Atlantic to spawn in the Sargasso Sea.",
    art: { shape: "eel", c: ["#5d6b38", "#c6c08a", "#2c3318"] } },
  koi:      { name: "Common Carp", latin: "Cyprinus carpio", hab: ["marsh", "river"], cost: ["algae", "insect"], pts: 3, eggs: 3, nest: "floating", len: 80,
    power: { c: "brown", t: "Gain 1 Algae from the supply." }, fact: "Roots through soft mud with its barbels for food.",
    art: { shape: "fish", h: 25, tail: "fork", dorsal: "long", pattern: "scales", c: ["#e59a3a", "#f6dcb0", "#9c3c12"] } },
  newt:     { name: "Great Crested Newt", latin: "Triturus cristatus", hab: ["marsh"], cost: ["insect", "snail"], pts: 4, eggs: 3, nest: "floating", len: 15,
    power: { c: "brown", t: "All players gain 1 Insect from the supply. You gain 1 more." }, fact: "In spring the male grows a jagged crest along its back.",
    art: { shape: "newt", c: ["#3c3a30", "#e8932b", "#15140f"], crest: true } },
};

export const BONUS = { name: "Pond Keeper", text: "Creatures that live only in the Marsh", tiers: "2–3: 3 pts · 4+: 7 pts" };
export const GOALS = [
  { text: "Creatures in Reef", scores: [4, 1, 0] },
  { text: "Eggs in Burrows", scores: [5, 2, 1] },
  { text: "Sets of eggs in each habitat", scores: [5, 2, 1] },
  { text: "Total creatures", scores: [6, 3, 1] },
];

/* ------------------------------------------------------------------ */
/* Creature painter                                                    */
/* ------------------------------------------------------------------ */
let uid = 0;
function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function hash(str) { let h = 7; for (const ch of str) h = (h * 31 + ch.charCodeAt(0)) % 2147483646; return h + 1; }

function fishParts(a) {
  const h = a.h ?? 20, nx = a.snout === "long" ? 12 : 22, tx = 150, cy = 60;
  const body = `M${nx},${cy} C${nx + 22},${cy - h * 1.08} ${tx - 40},${cy - h * 0.9} ${tx},${cy - h * 0.2} L${tx},${cy + h * 0.2} C${tx - 40},${cy + h * 0.8} ${nx + 22},${cy + h * 0.98} ${nx},${cy} Z`;
  const tails = {
    fork: `M${tx - 2},${cy - h * 0.2} L${tx + 34},${cy - h * 1.05} Q${tx + 20},${cy} ${tx + 34},${cy + h * 1.05} L${tx - 2},${cy + h * 0.2} Z`,
    round: `M${tx - 2},${cy - h * 0.25} C${tx + 34},${cy - h * 1.1} ${tx + 34},${cy + h * 1.1} ${tx - 2},${cy + h * 0.25} Z`,
    veil: `M${tx - 4},${cy - h * 0.3} C${tx + 40},${cy - h * 2.4} ${tx + 52},${cy + h * 0.4} ${tx + 30},${cy + h * 2.6} C${tx + 10},${cy + h * 1.6} ${tx},${cy + h * 0.6} ${tx - 4},${cy + h * 0.3} Z`,
  };
  const dorsals = {
    low: `M${nx + 55},${cy - h * 0.92} Q${nx + 75},${cy - h * 1.55} ${nx + 92},${cy - h * 0.82} Z`,
    long: `M${nx + 40},${cy - h * 0.98} Q${nx + 70},${cy - h * 1.5} ${tx - 18},${cy - h * 0.55} Z`,
    sail: `M${nx + 30},${cy - h * 0.95} C${nx + 60},${cy - h * 3} ${tx + 10},${cy - h * 2.4} ${tx - 10},${cy - h * 0.4} Z`,
    rear: `M${tx - 38},${cy - h * 0.62} Q${tx - 24},${cy - h * 1.7} ${tx - 10},${cy - h * 0.35} Z`,
    split: `M${nx + 60},${cy - h * 0.92} L${nx + 68},${cy - h * 1.9} L${nx + 78},${cy - h * 0.9} Z M${tx - 36},${cy - h * 0.6} L${tx - 28},${cy - h * 1.6} L${tx - 20},${cy - h * 0.4} Z`,
  };
  const anal = a.tail === "veil"
    ? `M${nx + 50},${cy + h * 0.9} C${nx + 70},${cy + h * 3} ${tx + 5},${cy + h * 2.6} ${tx - 8},${cy + h * 0.4} Z`
    : `M${tx - 40},${cy + h * 0.68} Q${tx - 28},${cy + h * 1.4} ${tx - 14},${cy + h * 0.4} Z`;
  const pect = `M${nx + 34},${cy + h * 0.15} Q${nx + 50},${cy + h * 0.9} ${nx + 56},${cy + h * 0.45} Z`;
  const eye = { x: nx + (a.snout === "long" ? 22 : 14), y: cy - h * 0.25, r: Math.max(2.6, h * 0.14) };
  const gill = `M${nx + 30},${cy - h * 0.6} Q${nx + 22},${cy} ${nx + 30},${cy + h * 0.6}`;
  return { body, tail: tails[a.tail] ?? tails.fork, dorsal: dorsals[a.dorsal] ?? dorsals.low, anal, pect, eye, gill, h, nx, tx, cy };
}

function patternMarks(a, P, rand) {
  const [, belly, acc] = a.c; const m = [];
  if (a.pattern === "bands") {
    for (const x of [P.nx + 30, P.nx + 72, P.tx - 8]) m.push(`<path d="M${x - 6},${P.cy - P.h * 1.2} q10,${P.h * 1.2} 0,${P.h * 2.4} h12 q-10,-${P.h * 1.2} 0,-${P.h * 2.4} z" fill="${acc}" stroke="${a.edge ?? "#222"}" stroke-width="2"/>`);
  } else if (a.pattern === "spots") {
    for (let i = 0; i < 18; i++) m.push(`<circle cx="${P.nx + 30 + rand() * 105}" cy="${P.cy - P.h * 0.75 + rand() * P.h * 1.2}" r="${1.4 + rand() * 2.2}" fill="${acc}" opacity=".9"/>`);
  } else if (a.pattern === "bars") {
    for (let i = 0; i < 9; i++) { const x = P.nx + 34 + i * 12; m.push(`<path d="M${x},${P.cy - P.h * 0.9} l-4,${P.h * 0.9}" stroke="${acc}" stroke-width="3" opacity=".7"/>`); }
  } else if (a.pattern === "line") {
    m.push(`<path d="M${P.nx + 20},${P.cy - P.h * 0.15} C${P.nx + 60},${P.cy - P.h * 0.4} ${P.tx - 30},${P.cy - P.h * 0.2} ${P.tx},${P.cy}" stroke="${acc}" stroke-width="3" fill="none"/>`);
    for (let i = 0; i < 5; i++) m.push(`<circle cx="${P.nx + 34 + i * 9}" cy="${P.cy - P.h * 0.4}" r="1.8" fill="${acc}"/>`);
  } else if (a.pattern === "scales") {
    for (let r = -2; r <= 2; r++) for (let i = 0; i < 9; i++) m.push(`<path d="M${P.nx + 36 + i * 11 + (r & 1) * 5},${P.cy + r * P.h * 0.32} a5,5 0 0 1 10,0" fill="none" stroke="${acc}" stroke-width="1.2" opacity=".6"/>`);
  }
  m.push(`<path d="${P.body}" fill="none"/>`);
  // belly wash
  m.unshift(`<path d="M${P.nx + 8},${P.cy + 2} C${P.nx + 40},${P.cy + P.h * 0.9} ${P.tx - 30},${P.cy + P.h * 0.7} ${P.tx},${P.cy + P.h * 0.1} L${P.tx},${P.cy + P.h} L${P.nx},${P.cy + P.h} Z" fill="${belly}" opacity=".85"/>`);
  return m.join("");
}

function shapeSVG(a, ink, rand, clip) {
  const [c1, belly, acc] = a.c;
  const S = `stroke="${ink}" stroke-width="2" stroke-linejoin="round"`;
  if (a.shape === "fish") {
    const P = fishParts(a);
    const finFill = a.tail === "veil" ? acc : c1;
    return `<defs><clipPath id="${clip}"><path d="${P.body}"/></clipPath></defs>
      <path d="${P.tail}" fill="${finFill}" ${S} opacity=".95"/><path d="${P.dorsal}" fill="${finFill}" ${S}/><path d="${P.anal}" fill="${finFill}" ${S}/>
      <path d="${P.body}" fill="${c1}" ${S}/><g clip-path="url(#${clip})">${patternMarks(a, P, rand)}</g><path d="${P.body}" fill="none" ${S}/>
      <path d="${P.pect}" fill="${finFill}" ${S} opacity=".9"/><path d="${P.gill}" fill="none" stroke="${ink}" stroke-width="1.5"/>
      <circle cx="${P.eye.x}" cy="${P.eye.y}" r="${P.eye.r}" fill="#fff" stroke="${ink}" stroke-width="1.5"/><circle cx="${P.eye.x - 0.6}" cy="${P.eye.y}" r="${P.eye.r * 0.55}" fill="${ink}"/>`;
  }
  if (a.shape === "frog") {
    const spots = Array.from({ length: 9 }, () => `<circle cx="${90 + rand() * 60}" cy="${52 + rand() * 30}" r="${2 + rand() * 4}" fill="${acc}" opacity=".85"/>`).join("");
    const body = "M52,88 C46,62 72,38 108,40 C144,42 166,62 162,92 C140,98 80,98 52,88 Z";
    return `<defs><clipPath id="${clip}"><path d="${body}"/></clipPath></defs>
      <path d="M140,86 C176,78 184,104 158,106 L112,106 C128,101 132,94 140,86 Z" fill="${c1}" ${S}/>
      <path d="${body}" fill="${c1}" ${S}/><g clip-path="url(#${clip})"><path d="M40,82 C80,100 140,100 170,84 L170,110 L40,110Z" fill="${belly}" opacity=".7"/>${spots}</g><path d="${body}" fill="none" ${S}/>
      <path d="M84,80 L76,104 L94,104 L92,96" fill="${c1}" ${S}/><path d="M146,92 C160,96 154,104 140,104" fill="none" ${S}/>
      <path d="M54,70 Q70,76 84,68" fill="none" stroke="${ink}" stroke-width="1.5"/>
      <circle cx="74" cy="48" r="9" fill="${c1}" ${S}/><circle cx="74" cy="48" r="5.2" fill="#1b1b1b"/><circle cx="72" cy="46" r="1.6" fill="#fff"/>`;
  }
  if (a.shape === "newt") {
    const w = a.wide ? 17 : 12;
    const body = `M28,60 C28,${60 - w} 50,${60 - w} 70,${60 - w * 0.8} C110,${60 - w} 140,${60 - w * 0.6} 192,56 C150,${60 + w * 0.5} 110,${60 + w * 0.9} 70,${60 + w * 0.8} C50,${60 + w} 28,${60 + w} 28,60 Z`;
    const legs = [[60, 1], [60, -1], [118, 1], [118, -1]].map(([x, s]) => `<path d="M${x},${60 + s * w * 0.6} l${s > 0 ? -8 : 8},${s * 18} l-6,${s * 2} m6,${-s * 2} l2,${s * 6} m-2,${-s * 6} l8,${s * 3}" fill="none" stroke="${c1}" stroke-width="5" stroke-linecap="round"/><path d="M${x},${60 + s * w * 0.6} l${s > 0 ? -8 : 8},${s * 18}" fill="none" stroke="${ink}" stroke-width="1"/>`).join("");
    const gills = a.gills ? [-1, 1].map((s) => [0, 1, 2].map((i) => `<path d="M${40 + i * 4},${60 + s * (w - 2)} q${-10 + i * 4},${s * (14 + i * 3)} ${-2 + i * 6},${s * (22 + i * 2)}" fill="none" stroke="${acc}" stroke-width="3.5" stroke-linecap="round"/>`).join("")).join("") : "";
    const crest = a.crest ? `<path d="M64,${60 - w * 0.8} ${Array.from({ length: 12 }, (_, i) => `l4,-7 l4,7`).join(" ")} L160,${60 - w * 0.4}" fill="${c1}" ${S}/>` : "";
    const spots = Array.from({ length: 14 }, () => `<circle cx="${50 + rand() * 120}" cy="${60 + (rand() - 0.5) * w * 1.4}" r="${1.2 + rand() * 2.4}" fill="${acc}" opacity=".7"/>`).join("");
    return `<defs><clipPath id="${clip}"><path d="${body}"/></clipPath></defs>${legs}${crest}<path d="${body}" fill="${c1}" ${S}/>
      <g clip-path="url(#${clip})"><path d="M20,${60 + w * 0.2} H200 V100 H20Z" fill="${belly}" opacity=".8"/>${spots}</g><path d="${body}" fill="none" ${S}/>${gills}
      <circle cx="38" cy="${60 - w * 0.45}" r="3" fill="#1b1b1b"/><path d="M28,62 q8,3 16,1" fill="none" stroke="${ink}" stroke-width="1.3"/>`;
  }
  if (a.shape === "eel") {
    const p = "M24,62 C52,26 82,96 112,60 S166,30 192,64";
    return `<path d="${p}" fill="none" stroke="${ink}" stroke-width="20" stroke-linecap="round"/><path d="${p}" fill="none" stroke="${c1}" stroke-width="16" stroke-linecap="round"/>
      <path d="M26,66 C54,32 84,102 114,66 S166,36 190,68" fill="none" stroke="${belly}" stroke-width="5" stroke-linecap="round" opacity=".8"/>
      <path d="M70,52 C90,72 100,62 120,50 S160,38 186,58" fill="none" stroke="${acc}" stroke-width="2" opacity=".6"/>
      <circle cx="26" cy="56" r="2.6" fill="#fff" stroke="${ink}"/><circle cx="26" cy="56" r="1.3" fill="${ink}"/>`;
  }
  if (a.shape === "bird") {
    // Side profile facing left. c = [back, belly, accent/cap]; beak: cone|thin|hook|bill|long; legs: perch|wade
    const [back, bel, cap] = a.c, neck = a.neck ?? 0, wade = a.legs === "wade";
    const by = wade ? 52 : 60, hx = 62 - neck * 4, hy = by - 22 - neck * 10, tail = a.tail ?? 1;
    const body = `M${hx + 8},${hy + 14} C${hx + 30},${by - 22} 128,${by - 18} 140,${by + 2} C132,${by + 24} 100,${by + 30} 80,${by + 26} C64,${by + 22} 56,${by + 8} ${hx + 2},${hy + 18} Z`;
    const tailP = `M134,${by - 2} L${150 + tail * 26},${by + 6 + tail * 4} L${148 + tail * 22},${by + 16 + tail * 4} L130,${by + 14} Z`;
    const wing = `M84,${by - 10} C108,${by - 16} 132,${by - 6} 146,${by + 8} C124,${by + 16} 98,${by + 14} 84,${by + 4} Z`;
    const beaks = { cone: `M${hx - 9},${hy - 2} L${hx - 22},${hy + 2} L${hx - 9},${hy + 6} Z`, thin: `M${hx - 9},${hy - 1} L${hx - 30},${hy + 2} L${hx - 9},${hy + 4} Z`,
      hook: `M${hx - 9},${hy - 4} C${hx - 22},${hy - 4} ${hx - 24},${hy + 4} ${hx - 20},${hy + 9} L${hx - 9},${hy + 5} Z`, bill: `M${hx - 9},${hy - 1} C${hx - 26},${hy - 3} ${hx - 30},${hy + 6} ${hx - 9},${hy + 6} Z`,
      long: `M${hx - 9},${hy - 1} L${hx - 46},${hy + 6} L${hx - 9},${hy + 5} Z` };
    const legs = wade ? `<path d="M88,${by + 26} L84,112 M100,${by + 27} L104,112 M84,112 l-8,2 M104,112 l8,2" stroke="${acc ?? ink}" stroke-width="2.5" fill="none" stroke-linecap="round"/>`
      : `<path d="M30,98 C80,94 140,100 196,96" stroke="#7a5a3a" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M92,${by + 27} L90,96 M102,${by + 27} L104,96" stroke="${ink}" stroke-width="2" fill="none"/>`;
    const neckP = neck ? `<path d="M${hx + 4},${hy + 6} C${hx + 6},${hy + 20} ${hx + 14},${by - 10} ${hx + 24},${by - 12}" stroke="${bel}" stroke-width="13" fill="none" stroke-linecap="round"/>` : "";
    return `<defs><clipPath id="${clip}"><path d="${body}"/></clipPath></defs>${legs}
      <path d="${tailP}" fill="${back}" ${S}/>${neckP}<path d="${body}" fill="${back}" ${S}/>
      <g clip-path="url(#${clip})"><path d="M40,${by + 4} C80,${by - 2} 120,${by + 6} 150,${by + 14} L150,130 L40,130 Z" fill="${bel}" opacity=".95"/></g><path d="${body}" fill="none" ${S}/>
      <path d="${wing}" fill="${cap === back ? bel : back}" ${S} opacity=".95"/><path d="M96,${by - 2} q16,-2 34,6 M100,${by + 4} q14,0 28,6" stroke="${ink}" stroke-width="1" fill="none" opacity=".6"/>
      <circle cx="${hx}" cy="${hy}" r="12" fill="${back}" ${S}/><path d="M${hx - 12},${hy - 2} A12,12 0 0 1 ${hx + 11},${hy - 4} Q${hx},${hy - 6} ${hx - 12},${hy - 2}Z" fill="${cap}"/>
      <path d="M${hx - 11},${hy + 3} A12,12 0 0 0 ${hx + 6},${hy + 11} Q${hx - 2},${hy + 4} ${hx - 11},${hy + 3}Z" fill="${bel}"/>
      <path d="${beaks[a.beak ?? "cone"]}" fill="${a.beakC ?? "#e0a43a"}" ${S}/>
      <circle cx="${hx - 4}" cy="${hy - 2}" r="2.6" fill="${ink}"/><circle cx="${hx - 4.8}" cy="${hy - 2.8}" r=".8" fill="#fff"/>`;
  }
  if (a.shape === "seahorse") {
    const p = "M104,22 C126,20 132,42 118,56 C104,70 108,84 122,92 C136,100 130,114 114,110 C104,108 104,98 112,98";
    const rings = Array.from({ length: 9 }, (_, i) => `<path d="M${112 + Math.sin(i) * 6},${40 + i * 8} l10,2" stroke="${acc}" stroke-width="1.5"/>`).join("");
    return `<path d="${p}" fill="none" stroke="${ink}" stroke-width="20" stroke-linecap="round"/><path d="${p}" fill="none" stroke="${c1}" stroke-width="16" stroke-linecap="round"/>${rings}
      <path d="M100,24 L74,32 L76,38 L100,32 Z" fill="${c1}" ${S}/><path d="M128,52 q14,4 8,18 q-8,-4 -12,-10z" fill="${belly}" ${S}/>
      <path d="M102,14 l4,-8 l3,8 l4,-6 l1,9" fill="${c1}" ${S}/><circle cx="106" cy="27" r="3.4" fill="#fff" stroke="${ink}"/><circle cx="105.5" cy="27" r="1.8" fill="${ink}"/>`;
  }
  return "";
}

// style: flat | water | ink | engrave | glow
export function creatureSVG(cardId, style = "flat", extra = "") {
  const c = CARDS[cardId]; const a = c.art; const n = ++uid; const rand = rng(hash(cardId));
  const ink = { flat: "#1f2a30", water: "#3a3328", ink: "#111", engrave: "#4a3420", glow: "#000" }[style];
  let art = a;
  if (style === "ink") art = { ...a, c: ["#151515", "#2a2a2a", "#e9e2d0"], edge: "#111" };
  if (style === "engrave") art = { ...a, c: [`url(#hat${n})`, `url(#hatl${n})`, "#4a3420"], edge: "#4a3420" };
  const inner = shapeSVG(art, ink, rand, `clip${n}`);
  const defs = {
    flat: "",
    water: `<filter id="wc${n}" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="3" seed="${n % 50}"/><feDisplacementMap in="SourceGraphic" scale="7"/><feGaussianBlur stdDeviation="0.5"/></filter>
            <filter id="wb${n}" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="2" seed="${(n * 7) % 50}"/><feDisplacementMap in="SourceGraphic" scale="14"/><feGaussianBlur stdDeviation="3.5"/></filter>`,
    ink: `<filter id="ik${n}"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="${n % 30}" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.3 1.45" result="m"/><feComposite in="SourceGraphic" in2="m" operator="in"/></filter>`,
    engrave: `<pattern id="hat${n}" width="3.2" height="3.2" patternUnits="userSpaceOnUse" patternTransform="rotate(28)"><rect width="3.2" height="3.2" fill="#efe4cc"/><path d="M0,0 V3.2" stroke="#4a3420" stroke-width="1.1"/></pattern>
              <pattern id="hatl${n}" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(-20)"><rect width="4" height="4" fill="#f4ecd8"/><path d="M0,0 V4" stroke="#4a3420" stroke-width=".5"/></pattern>`,
    glow: `<filter id="gl${n}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`,
  }[style];
  let body;
  if (style === "water") body = `<g filter="url(#wb${n})" opacity=".35">${inner.replace(/<defs>.*?<\/defs>/s, "")}</g><g filter="url(#wc${n})" opacity=".9" style="mix-blend-mode:multiply">${inner}</g>`;
  else if (style === "ink") body = `<g filter="url(#ik${n})">${inner}</g>`;
  else if (style === "glow") body = `<g filter="url(#gl${n})" style="mix-blend-mode:screen">${inner.replaceAll(`stroke="#000"`, `stroke="${a.c[0]}"`)}</g>`;
  else body = inner;
  return `<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg" ${extra}><defs>${defs}</defs>${body}</svg>`;
}

/* ------------------------------------------------------------------ */
/* Mock table                                                          */
/* ------------------------------------------------------------------ */
export const DIE_FACES = ["insect", "algae", "shrimp", "snail", "fry", "insect/algae"];
export const DIE_FACES_OCEANIA = ["insect/plankton", "algae/plankton", "shrimp", "snail/plankton", "fry", "insect/algae"];

export function createTable(onChange) {
  const S = {
    round: 2, cubesLeft: 5, cubesTotal: 7,
    food: { insect: 2, algae: 1, shrimp: 1, snail: 1, fry: 0, plankton: 1 },
    hand: ["axolotl", "pike", "seahorse", "eel", "newt"],
    tray: ["salmon", "betta", "barracuda"],
    deck: ["koi", "hellbender", "sardine", "commonfrog", "clown", "dartfrog"],
    pool: ["fry", "shrimp", "insect/algae"],
    board: {
      reef: [{ id: "clown", eggs: 2, cache: 0, tucked: 0 }, { id: "sardine", eggs: 1, cache: 0, tucked: 2 }],
      marsh: [{ id: "commonfrog", eggs: 3, cache: 0, tucked: 0 }, { id: "dartfrog", eggs: 0, cache: 0, tucked: 0 }],
      river: [{ id: "koi", eggs: 1, cache: 0, tucked: 0 }],
    },
    cubes: { reef: 1, marsh: 1, river: 0, play: 0 },
    pending: null, selected: null,
    rivals: [
      { name: "Mara", color: "#3f7fb5", score: 31, eggs: 9, cards: 6, food: 3, board: { reef: ["salmon"], marsh: ["betta", "newt"], river: ["hellbender", "eel", "koi"] } },
      { name: "Teo", color: "#b8564a", score: 24, eggs: 5, cards: 4, food: 6, board: { reef: ["barracuda", "clown", "seahorse"], marsh: ["axolotl"], river: [] } },
    ],
    goals: GOALS, bonus: BONUS,
    goalMarks: [[{ who: "Mara", place: 1 }, { who: "You", place: 2 }, { who: "Teo", place: 3 }], [], [], []],
    log: [
      ["Teo", "#b8564a", "played <b>Lined Seahorse</b> in the Reef."],
      ["Mara", "#3f7fb5", "drew 2 cards from the River. <b>Hellbender</b> tucked 1."],
      [null, null, "<b>Round 2</b>. 7 actions each."],
    ],
    toast: "",
  };
  const emit = () => onChange(S);
  const log = (t, who = "You") => { S.log.unshift([who, "#c0884a", t]); if (S.log.length > 30) S.log.pop(); };
  const say = (t) => { S.toast = t; emit(); };
  const roll = () => DIE_FACES[Math.floor(Math.random() * 6)];
  const useCube = (row) => { S.cubes[row]++; S.cubesLeft--; };

  function payFor(card) {
    const need = [...card.cost], food = { ...S.food };
    for (let i = need.length - 1; i >= 0; i--) { const f = need[i]; if (f !== "any" && food[f] > 0) { food[f]--; need.splice(i, 1); } }
    for (let i = need.length - 1; i >= 0; i--) { const k = Object.keys(food).find((k) => food[k] > 0 && (need[i] === "any" || k === "plankton")); if (k) { food[k]--; need.splice(i, 1); } }
    while (need.length) { const pair = Object.keys(food).filter((k) => food[k] > 0); const tot = pair.reduce((s, k) => s + food[k], 0); if (tot < 2) return null; let t = 2; for (const k of pair) while (t && food[k]) { food[k]--; t--; } need.pop(); }
    return food;
  }
  function eggsAvailable() { return Object.values(S.board).flat().reduce((s, b) => s + b.eggs, 0); }
  function takeEggs(n) { while (n--) { const all = Object.values(S.board).flat().filter((b) => b.eggs).sort((a, b) => b.eggs - a.eggs); all[0].eggs--; } }
  function activateRow(row) {
    const brown = [...S.board[row]].reverse().filter((b) => CARDS[b.id].power.c === "brown");
    for (const b of brown) {
      const c = CARDS[b.id];
      if (b.id === "commonfrog" && b.eggs < c.eggs) { b.eggs++; log(`<b>${c.name}</b> laid 1 egg on itself.`, null); }
      else if (b.id === "clown") { S.food.plankton++; log(`<b>${c.name}</b> gained 1 Plankton.`, null); }
      else if (b.id === "koi") { S.food.algae++; log(`<b>${c.name}</b> gained 1 Algae.`, null); }
      else if (b.id === "sardine" && S.hand.length) { S.hand.pop(); b.tucked++; S.hand.push(S.deck.shift() ?? "koi"); log(`<b>${c.name}</b> tucked a card and drew 1.`, null); }
      else if (b.id === "axolotl") { const t = Object.values(S.board).flat().find((x) => x.eggs < CARDS[x.id].eggs); if (t) { t.eggs++; log(`<b>Axolotl</b> laid an egg on ${CARDS[t.id].name}.`, null); } }
    }
  }
  function finish() { const row = S.pending.row; S.pending = null; activateRow(row); S.toast = ""; if (S.cubesLeft <= 0) { log("ran out of actions. <b>Round 2</b> scored."); S.cubesLeft = 6; S.round = 3; } emit(); }

  const api = {
    state: S,
    score(b = S.board) { let t = 0; for (const r of Object.values(b)) for (const x of r) t += CARDS[x.id].pts + x.eggs + x.cache + x.tucked; return t; },
    canAfford(id) { return !!payFor(CARDS[id]); },
    select(id) {
      if (S.pending) return say("Finish your current action first.");
      if (S.selected === id) { S.selected = null; return emit(); }
      if (!payFor(CARDS[id])) { S.selected = null; return say(`Not enough food for ${CARDS[id].name}.`); }
      S.selected = id; say(`Choose a ${CARDS[id].hab.map((h) => HABITATS[h].name).join(" or ")} space for ${CARDS[id].name}.`);
    },
    playTo(row) {
      const id = S.selected; if (!id) return;
      const c = CARDS[id]; if (!c.hab.includes(row)) return say(`${c.name} cannot live in the ${HABITATS[row].name}.`);
      const col = S.board[row].length; if (col >= 5) return say(`Your ${HABITATS[row].name} is full.`);
      if (eggsAvailable() < EGG_COST[col]) return say(`That space costs ${EGG_COST[col]} egg${EGG_COST[col] > 1 ? "s" : ""}.`);
      S.food = payFor(c); takeEggs(EGG_COST[col]);
      S.board[row].push({ id, eggs: 0, cache: 0, tucked: 0 }); S.hand.splice(S.hand.indexOf(id), 1); S.selected = null; useCube("play");
      log(`played <b>${c.name}</b> in the ${HABITATS[row].name}.`);
      if (c.power.c === "white" && id === "salmon") { S.hand.push(S.deck.shift() ?? "koi", S.deck.shift() ?? "newt"); log(`<b>${c.name}</b> drew 2 cards.`, null); }
      S.toast = ""; emit();
    },
    action(row) {
      if (S.pending) return say("Finish your current action first.");
      if (S.selected) return api.playTo(row);
      const n = HABITATS[row].gains[S.board[row].length];
      useCube(row); S.pending = { row, left: n };
      say({ reef: `Take ${n} food from the pool.`, marsh: `Lay ${n} eggs on your creatures.`, river: `Draw ${n} card${n > 1 ? "s" : ""} from the tray or deck.` }[row]);
    },
    takeDie(i) {
      if (S.pending?.row !== "reef") return say("Choose Gain food first.");
      const face = S.pool[i]; const f = face.includes("/") ? face.split("/")[0] : face;
      S.food[f]++; S.pool.splice(i, 1); log(`took 1 ${FOODS[f].name}.`);
      if (!S.pool.length || new Set(S.pool).size === 1) { S.pool = Array.from({ length: 5 }, roll); log("rerolled the pool."); }
      if (--S.pending.left <= 0) return finish(); emit();
    },
    reroll() { S.pool = Array.from({ length: 5 }, roll); emit(); },
    layEgg(row, i) {
      if (S.pending?.row !== "marsh") return say("Choose Lay eggs first.");
      const b = S.board[row][i]; if (b.eggs >= CARDS[b.id].eggs) return say(`${CARDS[b.id].name} is full.`);
      b.eggs++; if (--S.pending.left <= 0) { log("laid eggs."); return finish(); } emit();
    },
    draw(i) {
      if (S.pending?.row !== "river") return say("Choose Draw cards first.");
      const id = i === "deck" ? S.deck.shift() ?? "koi" : S.tray.splice(i, 1)[0];
      S.hand.push(id); if (i !== "deck") S.tray.push(S.deck.shift() ?? "newt");
      log(`drew <b>${i === "deck" ? "a card" : CARDS[id].name}</b>.`);
      if (--S.pending.left <= 0) return finish(); emit();
    },
  };
  return api;
}

export function costHTML(card, cls = "fd") {
  const sep = card.costOr ? "/" : "";
  return card.cost.map((f) => `<i class="${cls}" title="${FOODS[f].name}">${FOOD_SVG[f]}</i>`).join(sep);
}
export function poolFaceHTML(face, cls = "fd") {
  return face.split("/").map((f) => `<i class="${cls}">${FOOD_SVG[f]}</i>`).join("");
}
