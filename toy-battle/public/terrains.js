// Terrain data, shared by the rules engine and the client.
// Coordinates are on a 1000 × 600 board with Blue's H.Q. on the left.
// kind: "base" | "sp" (special base) | "hq". An H.Q. belongs to side "B" or "R".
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
        { ring: ["HB", "bA", "bC"], medals: 0 }, { ring: ["HB", "bD", "bE"], medals: 0 },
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
        { ring: ["HB", "ba1", "bb0"], medals: 0 }, { ring: ["ba1", "ba2", "cm", "bb1", "bb0"], medals: 3 },
        { ring: ["ba2", "ba3", "rb1", "cm"], medals: 2 }, { ring: ["ba3", "ba4", "rb0", "rb1"], medals: 2 },
      ],
      center: { nodes: { cm: { x: 500, y: 300, kind: "base" } }, edges: [], flip: {} },
    }),
  },
  {
    // Traced from an angled photo (perspective corrected by eye). Four pumpkin special bases.
    id: "graveyard", name: "Spooky Graveyard", effect: "revive", objective: { B: 7, R: 7 },
    blurb: "They're back… eek!",
    ...symmetric({
      nodes: {
        HB: { x: 60, y: 90, kind: "hq" },
        bP1: { x: 225, y: 55, kind: "sp" }, bB1: { x: 80, y: 385, kind: "base" }, bSd: { x: 195, y: 255, kind: "base" },
        bU: { x: 320, y: 205, kind: "base" }, bN: { x: 300, y: 400, kind: "base" }, bM: { x: 420, y: 75, kind: "base" }, bP2: { x: 190, y: 525, kind: "sp" },
      },
      edges: [["HB", "bB1"], ["HB", "bSd"], ["bB1", "bP2"], ["bB1", "bN"], ["bB1", "bSd"], ["bSd", "bU"], ["bSd", "bP1"], ["bU", "bP1"],
        ["bU", "bN"], ["bU", "cm"], ["bN", "cm"], ["bN", "bP2"], ["bM", "bU"], ["bM", "rN"]],
      regions: [
        { ring: ["bB1", "bP2", "bN"], medals: 1 }, { ring: ["bB1", "bSd", "bU", "bN"], medals: 2 }, { ring: ["bSd", "bP1", "bU"], medals: 1 },
        { ring: ["bN", "bU", "cm"], medals: 1 }, { ring: ["rN", "cm", "bU", "bM"], medals: 2 }, { ring: ["HB", "bSd", "bB1"], medals: 0 },
      ],
      center: { nodes: { cm: { x: 500, y: 300, kind: "base" } }, edges: [], flip: {} },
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
        b4: { x: 200, y: 300, kind: "sp" }, b5: { x: 210, y: 460, kind: "base" }, b6: { x: 430, y: 80, kind: "sp" }, b7: { x: 440, y: 220, kind: "base" },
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
];

export const terrainById = (id) => TERRAINS.find((t) => t.id === id) ?? TERRAINS[0];
export const isBase = (n) => n && n.kind !== "hq";
export function adjacency(t) {
  const adj = Object.fromEntries(Object.keys(t.nodes).map((k) => [k, []]));
  for (const [a, b] of t.edges) { adj[a].push(b); adj[b].push(a); }
  return adj;
}
