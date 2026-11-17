// Shared data + cover renderer for the three hub prototypes.
window.GAMES = [
  {
    id: "beananza", name: "Beananza", tagline: "Plant a little, bargain a lot.",
    blurb: "Trade, plant and harvest beans around a private table.",
    players: "3–7", time: "45 min", kind: "Trading",
    url: "https://bean-table.beancryptomogul.workers.dev/",
    accent: "#c8643c", bg: "linear-gradient(160deg,#f6efdc,#e3d6b4)", ink: "#2f3d2c",
    cover: { type: "fan", images: ["beananza-sailor.jpg", "beananza-flower.jpg", "beananza-chili.jpg"], card: "#fbf5e6" }
  },
  {
    id: "decrypto", name: "Decrypto", tagline: "Your team gets it. Theirs shouldn't.",
    blurb: "Send three clues, crack the code, keep your words secret.",
    players: "3–12", time: "30 min", kind: "Team deduction",
    url: "https://decrypto.beancryptomogul.workers.dev/",
    accent: "#e2473f", bg: "#202122", ink: "#f1ead9",
    cover: { type: "image", src: "decrypto.svg" }
  },
  {
    id: "machi-koro-2", name: "Machi Koro 2", tagline: "Roll the dice. Build a city.",
    blurb: "Earn coins on every roll and race to three landmarks.",
    players: "2–5", time: "45 min", kind: "City building",
    url: "https://machikoro2.beancryptomogul.workers.dev/",
    accent: "#58b4f0", bg: "linear-gradient(160deg,#bfe8ff,#7cc4f2)", ink: "#10263a",
    cover: { type: "fan", images: ["machi-wheat-field.webp", "machi-radio-tower.webp", "machi-cafe.webp"], card: "#fff7ea" }
  },
  {
    id: "quacks", name: "Quacks All In", tagline: "Push your luck. Mind the cauldron.",
    blurb: "Pull ingredients from your bag and brew without blowing up.",
    players: "2–8", time: "45 min", kind: "Push your luck",
    url: "https://quacks.beancryptomogul.workers.dev/",
    accent: "#b46bff", bg: "#2a1745", ink: "#f6f0ff",
    cover: { type: "image", src: "quacks.svg" }
  },
  {
    id: "wits-and-wagers", name: "Wits & Wagers", tagline: "Guess a number. Bet on the best guess.",
    blurb: "Trivia where you don't need to know the answer — just who does.",
    players: "2–20", time: "25 min", kind: "Party trivia",
    url: "https://wits-and-wagers.beancryptomogul.workers.dev/",
    accent: "#ffd84a", bg: "#15382c", ink: "#fff8dc",
    cover: { type: "image", src: "wits.svg" }
  }
];

window.coverHTML = function (g) {
  const base = "../public/art/";
  if (g.cover.type === "image") {
    return `<div class="cover" style="background:${g.bg}"><img class="cover-full" src="${base}${g.cover.src}" alt="" loading="lazy"></div>`;
  }
  const imgs = g.cover.images
    .map((src, i) => `<span class="fan-card fan-${i}" style="background:${g.cover.card}"><img src="${base}${src}" alt="" loading="lazy"></span>`)
    .join("");
  return `<div class="cover" style="background:${g.bg}"><div class="fan">${imgs}</div></div>`;
};
