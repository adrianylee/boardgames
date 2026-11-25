// Terrain data, shared by the rules engine and the client.
// Coordinates are on a 1000 × 600 board with Blue's H.Q. on the left.
// kind: "base" | "sp" (special base) | "hq". An H.Q. belongs to side "B" or "R".
// A region lists the nodes around it; only its bases count for control.
//
// PLACEHOLDER: Moat Meadow is a best-effort reconstruction of the first-game Terrain from the
// rulebook's perspective photo. The other seven Terrains are waiting on top-down board photos.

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

function mirror(right, center) {
  // Builds a point-symmetric terrain from its right (Red) half. Ids starting with "c" sit on the centre line.
  const nodes = {}, flip = (id) => (id === "HR" ? "HB" : id[0] === "c" ? center.flip[id] ?? id : "l" + id.slice(1));
  for (const [id, n] of Object.entries(center.nodes)) nodes[id] = n;
  for (const [id, n] of Object.entries(right.nodes)) {
    nodes[id] = { ...n, ...(n.kind === "hq" ? { side: "R" } : {}) };
    nodes[flip(id)] = { ...n, x: 1000 - n.x, y: 600 - n.y, ...(n.kind === "hq" ? { side: "B" } : {}) };
  }
  const edges = [...center.edges];
  for (const [a, b] of right.edges) edges.push([a, b], [flip(a), flip(b)]);
  const regions = [...(center.regions ?? [])];
  for (const r of right.regions) regions.push(r, { ring: r.ring.map(flip), medals: r.medals });
  return { nodes, edges, regions };
}

export const TERRAINS = [
  {
    id: "meadow", name: "Moat Meadow", effect: "retreat", objective: { B: 7, R: 7 }, placeholder: true,
    blurb: "The drums sound the retreat.",
    ...mirror(
      {
        nodes: {
          HR: { x: 920, y: 300, kind: "hq" },
          r1: { x: 870, y: 110, kind: "base" }, r2: { x: 870, y: 490, kind: "base" },
          r3: { x: 700, y: 155, kind: "sp" }, r4: { x: 670, y: 320, kind: "base" }, r5: { x: 700, y: 465, kind: "sp" },
        },
        edges: [["HR", "r1"], ["HR", "r2"], ["HR", "r4"], ["r1", "r3"], ["r3", "c1"], ["r3", "r4"], ["r4", "c2"], ["r4", "r5"], ["r5", "c3"], ["r2", "r5"]],
        regions: [
          { ring: ["HR", "r1", "r3", "r4"], medals: 1 }, { ring: ["r3", "c1", "c2", "r4"], medals: 3 },
          { ring: ["HR", "r4", "r5", "r2"], medals: 1 }, { ring: ["r4", "c2", "c3", "r5"], medals: 2 },
        ],
      },
      {
        nodes: { c1: { x: 500, y: 90, kind: "base" }, c2: { x: 500, y: 300, kind: "base" }, c3: { x: 500, y: 510, kind: "base" } },
        edges: [["c1", "c2"], ["c2", "c3"]],
        flip: { c1: "c3", c3: "c1" },
      },
    ),
  },
];

export const terrainById = (id) => TERRAINS.find((t) => t.id === id) ?? TERRAINS[0];
export const isBase = (n) => n && n.kind !== "hq";
export function adjacency(t) {
  const adj = Object.fromEntries(Object.keys(t.nodes).map((k) => [k, []]));
  for (const [a, b] of t.edges) { adj[a].push(b); adj[b].push(a); }
  return adj;
}
