// Terrain data, shared by the rules engine and the client.
// Coordinates are on a 1000 × 600 board with Blue's H.Q. on the left.
// kind: "base" | "sp" (special base) | "hq". An H.Q. belongs to side "B" or "R"; a side may have several.
// `allow` limits a spot to the listed toy strengths. `troopEffects: false` makes special bases cancel toy effects.
// A region lists the nodes around it; only its bases count for control. `at` places its medals when the centre would be covered.
//

export const TROOPS = {
  J: { name: "Dabble", art: "duck", text: "No effect. A joker: Dabble can cover any enemy toy, and any enemy toy can cover Dabble." },
  1: { name: "Rattlebones", art: "skeleton", text: "You may draw 2 toys from your reserve onto your rack (only 1 if your rack already holds 7)." },
  2: { name: "Sarge", art: "soldier", text: "You may place 1 extra toy on the Terrain and apply its effect. Toy effects resolve before special base effects." },
  3: { name: "Clank", art: "robot", text: "You may discard 1 visible enemy toy adjacent to Clank, face up." },
  4: { name: "Swashy", art: "monkey", text: "You may ignore the connection rule and place Swashy on any base. Reaching the enemy H.Q. still needs a connection." },
  5: { name: "Zorp", art: "alien", text: "You may take 1 random toy from your opponent's rack and discard it face up." },
  6: { name: "Glimmer", art: "unicorn", text: "You may draw 1 toy from your reserve onto your rack." },
  7: { name: "Chomp", art: "dino", text: "No effect." },
};
export const STRENGTHS = ["J", 1, 2, 3, 4, 5, 6, 7];
export const COPIES = 3;
export const RACK_MAX = 8;

// Special-base effects. `troopEffects: false` marks a Terrain whose special bases cancel toy effects.
export const BASE_EFFECTS = {
  retreat: "You may return 1 of your other visible toys from anywhere on the Terrain to your rack.",
  draw: "You may draw 1 toy from your reserve onto your rack.",
  erupt: "You may move 1 visible enemy toy adjacent to this special base to a base adjacent to its own, ignoring the placement rules.",
  revive: "You may take 1 of your toys from the discard back onto your rack.",
  snipe: "Point at 1 toy on your opponent's rack. They cannot place it on their next turn.",
  none: "",
};

// Builds a point-symmetric Terrain from Blue's (left) half. Mirrored ids swap their "b" prefix for "r";
// ids starting with "c" sit on the centre line and map through `flip`.
function symmetric({ nodes, edges, regions, center }) {
  const m = (id) => (id === "HB" ? "HR" : id === "HR" ? "HB" : id[0] === "c" ? center.flip[id] ?? id : (id[0] === "r" ? "b" : "r") + id.slice(1));
  const out = { nodes: { ...center.nodes }, edges: [...center.edges], regions: [...(center.regions ?? [])] };
  for (const [id, n] of Object.entries(nodes)) {
    out.nodes[id] = { ...n, ...(n.kind === "hq" ? { side: "B" } : {}) };
    out.nodes[m(id)] = { ...n, x: 1000 - n.x, y: 600 - n.y, ...(n.kind === "hq" ? { side: "R" } : {}) };
  }
  for (const [a, b] of edges) out.edges.push([a, b], [m(a), m(b)]);
  for (const r of regions) out.regions.push(r, { ...r, ring: r.ring.map(m), ...(r.at ? { at: { x: 1000 - r.at.x, y: 600 - r.at.y } } : {}) });
  return out;
}

export const TERRAINS = [
  {
    // Traced from a top-down photo of the first-game Terrain. 15 bases, 4 of them special, 14 medals.
    id: "meadow", name: "Moat Meadow", effect: "retreat", objective: { B: 7, R: 7 },
    blurb: "The drums sound the retreat.",
    ...symmetric({
      nodes: {
        HB: { x: 70, y: 300, kind: "hq" },
        bA: { x: 95, y: 75, kind: "base" }, bE: { x: 95, y: 525, kind: "base" },
        bB: { x: 290, y: 62, kind: "sp" }, bF: { x: 305, y: 540, kind: "sp" },
        bC: { x: 222, y: 212, kind: "base" }, bD: { x: 228, y: 392, kind: "base" },
      },
      edges: [["HB", "bA"], ["HB", "bE"], ["HB", "bC"], ["HB", "bD"], ["bA", "bC"], ["bB", "bC"], ["bB", "c1"], ["bC", "c1"],
        ["bC", "c2"], ["bD", "c2"], ["bD", "c3"], ["bD", "bE"], ["bD", "bF"], ["bF", "c3"]],
      regions: [
        { ring: ["bB", "c1", "bC"], medals: 1 }, { ring: ["HB", "bC", "c2", "bD"], medals: 3 }, { ring: ["bD", "c3", "bF"], medals: 1 },
      ],
      center: {
        nodes: { c1: { x: 500, y: 85, kind: "base" }, c2: { x: 500, y: 300, kind: "base" }, c3: { x: 500, y: 515, kind: "base" } },
        edges: [], flip: { c1: "c3", c3: "c1" },
        regions: [{ ring: ["bC", "c1", "rD", "c2"], medals: 2 }, { ring: ["bD", "c2", "rC", "c3"], medals: 2 }],
      },
    }),
  },
  {
    // Traced from a top-down photo. Lava craters hold the special bases on their bridges.
    id: "jungle", name: "Lava Jungle", effect: "erupt", objective: { B: 7, R: 7 },
    blurb: "Eruptiooooon!",
    ...symmetric({
      nodes: {
        HB: { x: 85, y: 90, kind: "hq" },
        ba1: { x: 300, y: 90, kind: "base" }, ba2: { x: 505, y: 90, kind: "base" }, ba3: { x: 705, y: 90, kind: "sp" }, ba4: { x: 895, y: 90, kind: "base" },
        bb0: { x: 85, y: 290, kind: "base" }, bb1: { x: 295, y: 290, kind: "base" },
      },
      edges: [["HB", "ba1"], ["HB", "bb0"], ["ba1", "ba2"], ["ba1", "bb0"], ["ba2", "ba3"], ["ba3", "ba4"], ["ba2", "cm"],
        ["bb0", "bb1"], ["bb1", "cm"], ["bb0", "ra4"], ["bb1", "ra3"]],
      regions: [
        { ring: ["ba1", "ba2", "cm", "bb1", "bb0"], medals: 3 },
        { ring: ["ba2", "ba3", "rb1", "cm"], medals: 2 }, { ring: ["ba3", "ba4", "rb0", "rb1"], medals: 2 },
      ],
      center: { nodes: { cm: { x: 500, y: 300, kind: "base" } }, edges: [], flip: {} },
    }),
  },
  {
    // Traced from the top-down photo. Four pumpkin special bases, three bases on the centre line.
    id: "graveyard", name: "Spooky Graveyard", effect: "revive", objective: { B: 7, R: 7 },
    blurb: "They're back… eek!",
    ...symmetric({
      nodes: {
        HB: { x: 68, y: 93, kind: "hq" },
        bA: { x: 84, y: 425, kind: "base" }, bB: { x: 221, y: 285, kind: "base" }, bC: { x: 353, y: 413, kind: "base" }, bD: { x: 353, y: 191, kind: "base" },
        bL: { x: 221, y: 523, kind: "sp" }, bR: { x: 221, y: 93, kind: "sp" },
      },
      edges: [["HB", "bA"], ["HB", "bB"], ["bA", "bB"], ["bA", "bC"], ["bA", "bL"], ["bL", "bC"], ["bB", "bR"], ["bR", "bD"], ["bB", "bD"], ["bC", "bD"],
        ["bC", "c1"], ["bC", "c2"], ["bD", "c3"], ["bD", "c2"]],
      regions: [
        { ring: ["bA", "bL", "bC"], medals: 1 }, { ring: ["bA", "bB", "bD", "bC"], medals: 2 }, { ring: ["bB", "bR", "bD"], medals: 1 }, { ring: ["bC", "bD", "c2"], medals: 1 },
      ],
      center: {
        nodes: { c1: { x: 500, y: 523, kind: "base" }, c2: { x: 500, y: 300, kind: "base" }, c3: { x: 500, y: 77, kind: "base" } },
        edges: [], flip: { c1: "c3", c3: "c1" },
        regions: [{ ring: ["bC", "c1", "rD", "c2"], medals: 2 }, { ring: ["bD", "c3", "rC", "c2"], medals: 2 }],
      },
    }),
  },
  {
    // Traced from a top-down photo. Arched bridges over a rainbow; the four rainbow bases are special.
    id: "clouds", name: "Candy Clouds", effect: "draw", objective: { B: 8, R: 8 },
    blurb: "How can we resist its splendor…",
    ...(() => {
      const nodes = { HB: { x: 60, y: 300, kind: "hq", side: "B" }, HR: { x: 940, y: 300, kind: "hq", side: "R" } };
      const X = [150, 330, 500, 670, 850], CX = [240, 415, 585, 760];
      X.forEach((x, j) => { nodes["t" + j] = { x, y: 80, kind: "base" }; nodes["d" + j] = { x, y: 520, kind: "base" }; });
      CX.forEach((x, i) => { nodes["m" + i] = { x, y: 300, kind: "sp" }; });
      const edges = [["HB", "t0"], ["HB", "d0"], ["HR", "t4"], ["HR", "d4"]], regions = [];
      for (let j = 0; j < 4; j++) edges.push(["t" + j, "t" + (j + 1)], ["d" + j, "d" + (j + 1)]);
      for (let i = 0; i < 4; i++) {
        edges.push(["m" + i, "t" + i], ["m" + i, "t" + (i + 1)], ["m" + i, "d" + i], ["m" + i, "d" + (i + 1)]);
        regions.push({ ring: ["t" + i, "m" + i, "t" + (i + 1)], medals: 1 }, { ring: ["d" + i, "m" + i, "d" + (i + 1)], medals: 1 });
      }
      for (let i = 0; i < 3; i++) regions.push({ ring: ["m" + i, "t" + (i + 1), "m" + (i + 1), "d" + (i + 1)], medals: 2 });
      regions.push({ ring: ["HB", "t0", "m0", "d0"], medals: 1 }, { ring: ["HR", "t4", "m3", "d4"], medals: 1 });
      return { nodes, edges, regions };
    })(),
  },
  {
    // Traced from a top-down photo. Green bunkers are the special bases.
    id: "beach", name: "Sandbox Front", effect: "snipe", objective: { B: 8, R: 8 },
    blurb: "Snipers sighted, find cover!",
    ...symmetric({
      nodes: {
        HB: { x: 60, y: 300, kind: "hq" },
        b1: { x: 75, y: 140, kind: "base" }, b2: { x: 75, y: 460, kind: "base" }, b3: { x: 210, y: 140, kind: "base" },
        b4: { x: 200, y: 300, kind: "sp" }, b5: { x: 210, y: 460, kind: "base" }, b6: { x: 430, y: 80, kind: "sp" }, b7: { x: 500, y: 220, kind: "base" },
      },
      edges: [["HB", "b1"], ["HB", "b2"], ["b1", "b3"], ["b2", "b5"], ["b3", "b4"], ["b4", "b5"], ["b3", "b6"], ["b3", "b7"],
        ["b4", "b7"], ["b4", "r7"], ["b5", "r7"], ["b5", "r6"]],
      regions: [
        { ring: ["HB", "b1", "b3", "b4", "b5", "b2"], medals: 3, at: { x: 125, y: 215 } }, { ring: ["b3", "b4", "b7"], medals: 1 }, { ring: ["b4", "b5", "r7"], medals: 1 },
        { ring: ["b3", "b6", "r5", "b7"], medals: 2 },
      ],
      center: { nodes: {}, edges: [], flip: {}, regions: [{ ring: ["b4", "b7", "r4", "r7"], medals: 2 }] },
    }),
  },
  {
    // Traced from an app screenshot of the board (tools/specs/pool.json). Buoy bases and the flagged H.Q.s only take the toys printed on their flags. 12 medals, point-symmetric.
    id: "pool", name: "Paddling Pool", effect: "none", objective: { B: 6, R: 6 },
    blurb: "Get to your buoy!",
    rule: "Buoy bases and flagged forts only take the toys printed on their flags.",
    nodes: {
      hqTL: {x: 941, y: 75, kind: "hq", side: "R", allow: [6, 7]},
      hqTR: {x: 941, y: 514, kind: "hq", side: "R"},
      hqBL: {x: 61, y: 86, kind: "hq", side: "B"},
      hqBR: {x: 61, y: 525, kind: "hq", side: "B", allow: [6, 7]},
      A: {x: 930, y: 309, kind: "base"},
      B: {x: 756, y: 86, kind: "base"},
      C: {x: 740, y: 304, kind: "base"},
      D: {x: 756, y: 510, kind: "sp", allow: [1, 2]},
      E: {x: 597, y: 506, kind: "base"},
      F: {x: 571, y: 86, kind: "sp", allow: [3, 4, 5]},
      X: {x: 496, y: 296, kind: "sp", allow: [6, 7]},
      E2: {x: 405, y: 94, kind: "base"},
      F2: {x: 431, y: 514, kind: "sp", allow: [3, 4, 5]},
      C2: {x: 258, y: 296, kind: "base"},
      B2: {x: 246, y: 514, kind: "base"},
      D2: {x: 246, y: 90, kind: "sp", allow: [1, 2]},
      A2: {x: 73, y: 296, kind: "base"},
    },
    edges: [["hqTL", "B"],["hqBR", "B2"],["hqTL", "C"],["hqBR", "C2"],["hqTR", "A"],["hqBL", "A2"],["hqTR", "D"],["hqBL", "D2"],["A", "C"],["A2", "C2"],["A", "D"],["A2", "D2"],["B", "C"],["B2", "C2"],["C", "D"],["C2", "D2"],["B", "F"],["B2", "F2"],["B", "X"],["B2", "X"],["C", "X"],["C2", "X"],["D", "E"],["D2", "E2"],["E", "X"],["E2", "X"],["F2", "E"],["F", "E2"]],
    regions: [
      { ring: ["C", "A", "D"], medals: 1 },
      { ring: ["C2", "A2", "D2"], medals: 1 },
      { ring: ["B", "C", "X"], medals: 1 },
      { ring: ["B2", "C2", "X"], medals: 1 },
      { ring: ["C", "D", "E", "X"], medals: 2 },
      { ring: ["C2", "D2", "E2", "X"], medals: 2 },
      { ring: ["F", "B", "X", "E2"], medals: 2 },
      { ring: ["F2", "B2", "X", "E"], medals: 2 },
    ],
  },
  {
    // Traced from a top-down screenshot (tools/specs/caribbean.json). No special bases. Two Blue H.Q.s and one Red H.Q.: capturing either Blue fort wins for Red.
    id: "caribbean", name: "Pirate Plank Sea", effect: "none", objective: { B: 5, R: 5 },
    blurb: "Give no quarter!",
    rule: "No special bases. Blue has two forts and Red has one: storming either Blue fort wins for Red.",
    nodes: {
      HR: {x: 902, y: 296, kind: "hq", side: "R"},
      HB: {x: 88, y: 101, kind: "hq", side: "B"},
      HB2: {x: 88, y: 515, kind: "hq", side: "B"},
      i0: {x: 881, y: 98, kind: "base"},
      i1: {x: 707, y: 98, kind: "base"},
      i2: {x: 800, y: 460, kind: "base"},
      i3: {x: 500, y: 98, kind: "base"},
      i4: {x: 317, y: 98, kind: "base"},
      i5: {x: 317, y: 248, kind: "base"},
      i6: {x: 605, y: 515, kind: "base"},
      i7: {x: 380, y: 515, kind: "base"},
      a: {x: 698, y: 296, kind: "base"},
      b: {x: 500, y: 301, kind: "base"},
      c: {x: 263, y: 392, kind: "base"},
      d: {x: 100, y: 296, kind: "base"},
    },
    edges: [["HR", "i0"],["HR", "a"],["i0", "i1"],["i1", "a"],["i1", "i3"],["a", "b"],["a", "i2"],["i3", "b"],["i3", "i5"],["i4", "i5"],["i4", "HB"],["i5", "d"],["HB", "d"],["b", "c"],["c", "d"],["c", "i7"],["i7", "HB2"],["i2", "c"],["i2", "i6"],["i6", "i7"]],
    regions: [
      { ring: ["i0", "HR", "a", "i1"], medals: 1 },
      { ring: ["i1", "a", "b", "i3"], medals: 2 },
      { ring: ["b", "a", "i2", "c"], medals: 2 },
      { ring: ["i3", "b", "c", "d", "i5"], medals: 3 },
      { ring: ["i4", "i5", "d", "HB"], medals: 1 },
      { ring: ["i7", "c", "i2", "i6"], medals: 2 },
    ],
  },
  {
    // Traced from a top-down photo (tools/specs/metalx.json). The three glowing bases on the beam are special bases that cancel toy effects.
    id: "metalx", name: "Gadget Station", effect: "none", objective: { B: 7, R: 7 }, troopEffects: false,
    blurb: "Anti-effect shield activated!",
    rule: "Toy abilities do nothing on the three glowing special bases.",
    nodes: {
      HB: {x: 72, y: 75, kind: "hq", side: "B"},
      HR: {x: 920, y: 544, kind: "hq", side: "R"},
      p1: {x: 72, y: 539, kind: "base"},
      p2: {x: 290, y: 542, kind: "base"},
      p3: {x: 290, y: 64, kind: "base"},
      p4: {x: 702, y: 72, kind: "base"},
      p5: {x: 920, y: 75, kind: "base"},
      p6: {x: 704, y: 550, kind: "base"},
      t1: {x: 166, y: 269, kind: "base"},
      t2: {x: 351, y: 308, kind: "base"},
      t3: {x: 633, y: 308, kind: "base"},
      t4: {x: 826, y: 339, kind: "base"},
      s1: {x: 483, y: 433, kind: "sp"},
      s2: {x: 483, y: 308, kind: "sp"},
      s3: {x: 483, y: 181, kind: "sp"},
    },
    edges: [["HB", "p1"],["HB", "t1"],["HB", "p3"],["t1", "p3"],["t1", "t2"],["p1", "p2"],["p1", "t2"],["p2", "t2"],["p3", "t2"],["p2", "s1"],["p3", "s3"],["t2", "s1"],["t2", "s2"],["t2", "s3"],["s1", "s2"],["s2", "s3"],["HR", "p5"],["HR", "t4"],["HR", "p6"],["t4", "p6"],["t4", "t3"],["p5", "p4"],["p5", "t3"],["p4", "t3"],["p6", "t3"],["p4", "s3"],["p6", "s1"],["t3", "s1"],["t3", "s2"],["t3", "s3"]],
    regions: [
      { ring: ["p1", "HB", "t1", "t2"], medals: 1 },
      { ring: ["t1", "p3", "t2"], medals: 1 },
      { ring: ["p2", "p1", "t2"], medals: 1 },
      { ring: ["p2", "t2", "s1"], medals: 1 },
      { ring: ["t2", "p3", "s3"], medals: 1 },
      { ring: ["s1", "t2", "s2"], medals: 1 },
      { ring: ["s2", "t2", "s3"], medals: 1 },
      { ring: ["s1", "s2", "t3"], medals: 1 },
      { ring: ["s2", "s3", "t3"], medals: 1 },
      { ring: ["p5", "HR", "t4", "t3"], medals: 1 },
      { ring: ["t4", "p6", "t3"], medals: 1 },
      { ring: ["p4", "p5", "t3"], medals: 1 },
      { ring: ["p4", "t3", "s3"], medals: 1 },
      { ring: ["t3", "p6", "s1"], medals: 1 },
    ],
  },
];

export const ruleText = (t) => t.rule ?? BASE_EFFECTS[t.effect] ?? "";
// Hover text for a board spot: what it is, what it does, and which toys it takes.
export function spotTip(t, n, baseEffects = true) {
  const sideName = { B: "Blue", R: "Red" };
  const only = n.allow && baseEffects ? ` Only toys ${n.allow.map((v) => (v === "J" ? "★" : v)).join(", ")} can be placed here.` : "";
  if (n.kind === "hq") return { title: `${sideName[n.side]} fort`, text: `Place a toy here to win the game. You can only reach it through bases you hold.${only}` };
  if (n.kind !== "sp") return null;
  const parts = [];
  if (t.troopEffects === false) parts.push(baseEffects ? "Shield: toy abilities do nothing when placed here." : "No effect this game.");
  else if (t.effect !== "none") parts.push(baseEffects ? BASE_EFFECTS[t.effect] : "No effect this game.");
  return { title: "Special base", text: (parts.join(" ") + only).trim() || "A plain base with no effect." };
}
export const terrainById = (id) => TERRAINS.find((t) => t.id === id) ?? TERRAINS[0];
export const isBase = (n) => n && n.kind !== "hq";
export function adjacency(t) {
  const adj = Object.fromEntries(Object.keys(t.nodes).map((k) => [k, []]));
  for (const [a, b] of t.edges) { adj[a].push(b); adj[b].push(a); }
  return adj;
}
