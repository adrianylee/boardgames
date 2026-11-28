// assign: clockwise | captainSkipped | captainHardest | allToOne | captainOrPass | free | volunteer | fixed | none
// comm: normal | currents | rapture | none | unfamiliar
// rule: mission-wide restriction checked by the engine (see engine.js `ruleStatus`)
const M = (n, title, blurb, o = {}) => ({
  n, title, blurb, diff: null, assign: "none", comm: "normal", rule: null, rt: null, ...o,
});

export const MISSIONS = [
  M(1, "First Dive Drill", "A training exercise on the research ship Pyke.", { diff: 1, assign: "clockwise" }),
  M(2, "Tablets from the Deep", "Two stone tablets with strange symbols need studying.", { diff: 2, assign: "clockwise" }),
  M(3, "Habitat Systems", "Air, power and heat: check the three vital systems.", { diff: 3, assign: "clockwise" }),
  M(4, "Underwater Baptism", "Pilot the submarine down to the habitat yourselves.", { diff: 4, assign: "clockwise" }),
  M(5, "Tour of the Kench", "Walk the five areas of the new habitat.", { diff: 5, assign: "clockwise" }),
  M(6, "Porthole Panic", "Someone opened a porthole too early. One diver must carry every task, so choose without revealing a single card.", { diff: 5, assign: "allToOne" }),
  M(7, "Mapping the Surroundings", "Heavy suits, slow steps. Explore the area around the habitat.", { diff: 6, assign: "clockwise" }),
  M(8, "Chocolate Rationing", "Nobody may ever hold two more 9s than any other crew member.", { rule: "nineBalance" }),
  M(9, "The Shipwreck", "Strong currents disturb sonar. Communicate with a card but no token.", { diff: 7, assign: "clockwise", comm: "currents" }),
  M(10, "The Stone Tablet", "The captain takes every task or hands them all to a volunteer. If handed on, all communication happens before the first trick.", { diff: 4, assign: "captainOrPass" }),
  M(11, "Rapture of the Deep", "Paranoia sets in. Only two fewer sonar tokens than crew, shared by all.", { diff: 8, assign: "clockwise", comm: "rapture" }),
  M(12, "Fragile Rosetta Stone", "No trick may be opened with a pink card or a submarine.", { rule: "noOpenPinkSub" }),
  M(13, "Mapping the Ocean", "The captain takes every task or hands them all to a volunteer. If handed on, all communication happens before the first trick.", { diff: 5, assign: "captainOrPass" }),
  M(14, "Emergency Drill", "Real time: one volunteer takes every task, then the clock starts.", { diff: 6, assign: "volunteer", volunteers: 1, rt: { secs: 210, fallback: "currents" } }),
  M(15, "Jellyfish Swarm", "Real time: one volunteer rescues the stranded diver.", { diff: 6, assign: "volunteer", volunteers: 1, rt: { secs: 180, fallback: "rapture" } }),
  M(16, "Leak in the Infirmary", "Real time: one volunteer treats the injuries before the leak wins.", { diff: 6, assign: "volunteer", volunteers: 1, rt: { secs: 150, fallback: "none" } }),
  M(17, "Strange Sculptures", "Talk freely about who takes which task.", { diff: 9, assign: "free" }),
  M(18, "Coordinates", "The inscriptions are coordinates. Something feels off.", { diff: 9, assign: "clockwise" }),
  M(19, "Into the Cave", "The captain must pick the hardest displayed task first.", { diff: 9, assign: "captainHardest" }),
  M(20, "The Labyrinth", "Narrow passages. Unfamiliar terrain: a random card sets the communication.", { diff: 10, assign: "clockwise", comm: "unfamiliar" }),
  M(21, "Sharp Edges", "Nobody may ever hold two more 1s than any other crew member. Unfamiliar terrain.", { rule: "oneBalance", comm: "unfamiliar" }),
  M(22, "Jerry the Computer", "An old computer wakes up and names itself. Unfamiliar terrain.", { diff: 11, assign: "clockwise", comm: "unfamiliar" }),
  M(23, "Single File", "Whoever wins trick one must always lead in tricks. No communication until just before trick two. Unfamiliar terrain.", { rule: "leader", comm: "unfamiliar" }),
  M(24, "Astronaut Food", "Back to the habitat, hungry. Unfamiliar terrain.", { diff: 12, assign: "clockwise", comm: "unfamiliar" }),
  M(25, "Pitch Black", "The captain never picks a task. Unfamiliar terrain.", { diff: 12, assign: "captainSkipped", comm: "unfamiliar" }),
  M(26, "The Giant Squid", "Real time: two volunteers take the tasks. Unfamiliar terrain.", { diff: 10, assign: "volunteer", volunteers: 2, comm: "unfamiliar", rt: { secs: 300, fallback: null, fallbackDiff: 12 } }),
  M(27, "The Yellow Glow", "The yellow 5 must be in the final trick of the mission. Unfamiliar terrain.", { rule: "yellow5Last", comm: "unfamiliar" }),
  M(28, "The Sunken Street", "A paved ocean floor. Talk freely about who takes which task.", { diff: 14, assign: "free" }),
  M(29, "The Lost Continent", "Mu was real. Talk freely about who takes which task.", { diff: 15, assign: "free" }),
  M(30, "Ruins of Mu", "Great ruined buildings under a shadow. Talk freely about tasks.", { diff: 16, assign: "free" }),
  M(31, "Panic in the Dark", "Fear rises. Talk freely about who takes which task.", { diff: 17, assign: "free" }),
  M(32, "The Way Back", "These four tasks are fixed. Select them clockwise.", { assign: "fixed", fixed: ["noTricks", "threeRow", "twoRow", "firstLast"] }),
];

export const ENDLESS_START = 33;
export const missionFor = (n) =>
  n <= 32
    ? MISSIONS[n - 1]
    : M(n, `Beyond Mu ${n - 32}`, "Difficulty keeps climbing. Free task selection.", { diff: 18 + (n - ENDLESS_START), assign: "free" });
