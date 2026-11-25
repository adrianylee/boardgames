// Terrain data, shared by the rules engine and the client.
// Coordinates are on a 1000 × 600 board with Blue's H.Q. on the left.
// kind: "base" | "sp" (special base) | "hq". An H.Q. belongs to side "B" or "R".
// A region lists the nodes around it; only its bases count for control.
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
  const m = (id) => (id === "HB" ? "HR" : id[0] === "c" ? center.flip[id] ?? id : "r" + id.slice(1));
  const out = { nodes: { ...center.nodes }, edges: [...center.edges], regions: [...(center.regions ?? [])] };
  for (const [id, n] of Object.entries(nodes)) {
    out.nodes[id] = { ...n, ...(n.kind === "hq" ? { side: "B" } : {}) };
    out.nodes[m(id)] = { ...n, x: 1000 - n.x, y: 600 - n.y, ...(n.kind === "hq" ? { side: "R" } : {}) };
  }
  for (const [a, b] of edges) out.edges.push([a, b], [m(a), m(b)]);
  for (const r of regions) out.regions.push(r, { ...r, ring: r.ring.map(m) });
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
];

export const terrainById = (id) => TERRAINS.find((t) => t.id === id) ?? TERRAINS[0];
export const isBase = (n) => n && n.kind !== "hq";
export function adjacency(t) {
  const adj = Object.fromEntries(Object.keys(t.nodes).map((k) => [k, []]));
  for (const [a, b] of t.edges) { adj[a].push(b); adj[b].push(a); }
  return adj;
}
