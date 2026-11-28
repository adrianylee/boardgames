// Titles mirror src/missions.js. The server only sends the current mission, and the lobby needs all 32.
export const TITLES = ["First Dive Drill", "Tablets from the Deep", "Habitat Systems", "Underwater Baptism", "Tour of the Kench", "Porthole Panic",
  "Mapping the Surroundings", "Chocolate Rationing", "The Shipwreck", "The Stone Tablet", "Rapture of the Deep", "Fragile Rosetta Stone",
  "Mapping the Ocean", "Emergency Drill", "Jellyfish Swarm", "Leak in the Infirmary", "Strange Sculptures", "Coordinates", "Into the Cave",
  "The Labyrinth", "Sharp Edges", "Jerry the Computer", "Single File", "Astronaut Food", "Pitch Black", "The Giant Squid", "The Yellow Glow",
  "The Sunken Street", "The Lost Continent", "Ruins of Mu", "Panic in the Dark", "The Way Back"];
export const titleOf = (n) => (n <= 32 ? TITLES[n - 1] : `Beyond Mu ${n - 32}`);
export const REALTIME = new Set([14, 15, 16, 26]);

export const COMM = {
  normal: { label: "Sonar", short: "Normal communication", desc: "Before any trick, each diver may once show a colour card that is their highest, lowest or only one of that colour, with the sonar token on top, middle or bottom." },
  currents: { label: "Strong currents", short: "Card only, no token position", desc: "Show a card as usual, but the token goes on its red side: nobody learns whether it is your highest, lowest or only card." },
  rapture: { label: "Rapture of the Deep", short: "Shared token pool", desc: "The crew shares a pool of sonar tokens (two fewer than divers). Anyone may use one, even several times, until the pool is empty." },
  none: { label: "Radio silence", short: "No communication", desc: "Nobody may communicate during this attempt." },
  unfamiliar: { label: "Unfamiliar terrain", short: "A random card decides", desc: "A colour card is drawn each attempt. 1 to 3: normal sonar. 4 to 6: strong currents. 7 to 9: rapture of the deep." },
};

export const ASSIGN = {
  none: "No tasks. The mission rule is the whole challenge.",
  clockwise: "Starting with the captain, divers take one task at a time, going clockwise. Passing is allowed in the first round when there are fewer tasks than divers.",
  captainSkipped: "Tasks are taken clockwise, but the captain never takes one.",
  captainHardest: "Tasks are taken clockwise. The captain must start with the hardest task on display.",
  allToOne: "Talk it over without revealing a single card. One diver carries every task. The host records the crew's choice.",
  captainOrPass: "The captain looks at their hand, then either keeps every task or hands them all to another diver. If handed on, all communication happens before the first trick.",
  free: "Talk freely about who takes which task (no card details). Anyone can assign tasks, then everyone presses Ready.",
  volunteer: "Going clockwise from the captain's left, each diver answers yes or no to volunteering. Volunteers carry the tasks.",
  fixed: "These four tasks are fixed. Divers take them clockwise from the captain.",
  split: "Two volunteers split the tasks between them. Each needs at least one, then both press Ready.",
};

export const RULE = {
  nineBalance: "Nobody may ever hold two more 9s in won tricks than any other diver.",
  oneBalance: "Nobody may ever hold two more 1s in won tricks than any other diver.",
  noOpenPinkSub: "No trick may be opened with a pink card or a submarine. Doing so fails the mission at once.",
  leader: "Whoever wins trick 1 must always have the most tricks. No communication until just before trick 2.",
  yellow5Last: "The yellow 5 must be played in the final trick, not before.",
};

export const FALLBACK = { currents: "strong currents (card only, no token position)", rapture: "rapture of the deep (shared tokens)", none: "no communication at all" };

export const RULES_SUMMARY = `
<h3>The dive</h3>
<p>3 to 5 divers play cooperatively. All 40 cards are dealt: four colours (pink jellyfish, blue manta, green turtle, yellow starfish) valued 1 to 9, and four submarines valued 1 to 4. The holder of submarine 4 is the captain and leads the first trick.</p>
<h3>Tricks</h3>
<p>Follow the colour that was led if you can. Otherwise play anything. Submarines are trumps: the highest submarine wins, else the highest card of the led colour. The winner leads the next trick.</p>
<h3>Tasks</h3>
<p>Each mission deals task cards with a combined difficulty. Divers take them as the mission says. Every task must be completed for the mission to succeed. One broken task fails the attempt.</p>
<h3>Sonar communication</h3>
<p>Before a trick (never during one) a diver may once per attempt show a colour card that is their highest, lowest or only card of that colour, placing the sonar token on top, middle or bottom. Submarines can never be shown. Strong currents hide the position; rapture of the deep shares a small pool of tokens; some attempts forbid it entirely.</p>
<h3>Distress signal</h3>
<p>Before the first trick the crew may send a distress signal: every diver passes one colour card to a neighbour in the same direction. It adds one to the mission's logged attempts when you succeed.</p>
<h3>Logbook</h3>
<p>Each failed or successful attempt counts. A cleared mission logs its attempts, plus one if the distress signal was used. Skipping a mission logs 10.</p>
<h3>Talking</h3>
<p>You may not reveal anything about your hand except through sonar. Discuss tasks only in free selection missions, and never card details.</p>`;
