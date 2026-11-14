// Shared origami art + mock table for the three Sea Salt & Paper prototypes.
// Each sculpture is a set of flat folded facets on a 100x100 grid. Facet shade 0-3
// runs from lit paper to deep fold; the paper colour comes from --paper.
const P = (pts, s, extra = "") => `<polygon points="${pts}" class="f${s}" ${extra}/>`;
window.ART = {
  boat: P("50,12 50,58 18,58", 0) + P("50,12 82,58 50,58", 1) + P("10,60 90,60 72,82 28,82", 2) + P("10,60 50,60 28,82", 3),
  fish: P("15,50 50,25 80,50", 0) + P("15,50 80,50 50,75", 2) + P("80,50 96,32 96,68", 1) + P("45,50 62,50 52,65", 3) + '<circle cx="30" cy="46" r="2.6" class="ink"/>',
  crab: P("22,50 8,34 16,30", 1) + P("8,34 4,20 16,22 16,30", 0) + P("78,50 92,34 84,30", 1) + P("92,34 96,20 84,22 84,30", 0)
    + P("24,72 10,86 20,68", 3) + P("76,72 90,86 80,68", 3) + P("34,75 26,92 42,76", 3) + P("66,75 74,92 58,76", 3)
    + P("30,45 70,45 80,60 20,60", 0) + P("20,60 80,60 70,76 30,76", 2) + '<circle cx="42" cy="52" r="2.4" class="ink"/><circle cx="58" cy="52" r="2.4" class="ink"/>',
  shark: P("42,39 56,12 62,44", 1) + P("85,50 98,30 92,52 98,72", 1) + P("45,60 52,82 62,62", 3) + P("5,55 40,38 85,50", 0) + P("5,55 85,50 60,67", 2) + '<circle cx="24" cy="50" r="2.4" class="ink"/>',
  shell: P("50,86 10,46 26,22", 0) + P("50,86 26,22 50,12", 2) + P("50,86 50,12 74,22", 0) + P("50,86 74,22 90,46", 2) + P("40,86 60,86 50,96", 3),
  octopus: P("38,56 16,86 30,60", 3) + P("44,58 36,94 52,60", 2) + P("56,58 64,94 48,60", 3) + P("62,56 84,86 70,60", 2)
    + P("30,40 50,12 50,58 38,58", 0) + P("70,40 50,12 50,58 62,58", 1) + '<circle cx="43" cy="42" r="2.6" class="ink"/><circle cx="57" cy="42" r="2.6" class="ink"/>',
  penguin: P("50,10 28,46 34,86 44,86 40,46", 3, 'style="fill:#2b3140"') + P("50,10 72,46 66,86 58,86 62,46", 3, 'style="fill:#1c212c"')
    + P("50,22 62,46 58,86 44,86 40,46", 0, 'style="fill:#fff"') + P("50,24 61,31 50,36", 0, 'style="fill:#f2a23a"') + P("36,86 48,86 40,94", 0, 'style="fill:#f2a23a"') + P("54,86 66,86 60,94", 0, 'style="fill:#f2a23a"'),
  mermaid: P("40,20 60,16 68,46 56,30", 2, 'style="fill:#d9482f"') + '<circle cx="50" cy="22" r="8" style="fill:#f3cfae"/>' + P("42,31 58,31 55,52 45,52", 0, 'style="fill:#f3cfae"')
    + P("45,52 55,52 70,72 50,70", 0) + P("50,70 70,72 60,92 42,82", 2) + P("60,92 80,97 66,80", 1) + P("60,92 46,99 52,84", 3),
  lighthouse: P("50,16 96,4 96,30", 0, 'style="fill:#ffe38a;opacity:.7"') + P("44,30 56,30 50,14", 3) + P("46,30 54,30 55,48 45,48", 0, 'style="fill:#fff"') + P("45,48 55,48 56,66 44,66", 1) + P("44,66 56,66 58,86 42,86", 0, 'style="fill:#fff"') + P("34,86 66,86 70,94 30,94", 2),
};
// name, art, card colour, what it does
const C = (id, name, art, color, pts, kind) => ({ id, name, art, color, pts, kind });
window.COLORS = { navy: "#27457c", sky: "#7cc4e8", black: "#3a3f4b", yellow: "#f1c84b", green: "#9ccf8e", purple: "#a58ad6", grey: "#b9c0cc", orange: "#f3a86a", pink: "#f0a9c0", white: "#f6f3ea" };
window.MOCK = {
  round: 3, target: 35, deck: 31,
  discards: [C(1, "Fish", "fish", "sky", "duo", "duo"), C(2, "Shell", "shell", "yellow", "collect", "collector")],
  hand: [C(3, "Crab", "crab", "navy", "duo", "duo"), C(4, "Crab", "crab", "yellow", "duo", "duo"), C(5, "Shark", "shark", "purple", "duo", "duo"), C(6, "Octopus", "octopus", "green", "collect", "collector"), C(7, "Mermaid", "mermaid", "white", "×color", "mermaid"), C(8, "Lighthouse", "lighthouse", "purple", "×boat", "multiplier")],
  played: [[C(9, "Boat", "boat", "sky", "duo", "duo"), C(10, "Boat", "boat", "black", "duo", "duo")]],
  handPts: 5,
  players: [{ name: "You", score: 22, me: true, turn: true }, { name: "Marina", score: 27, cards: 5, played: 1 }, { name: "Finn", score: 14, cards: 7, played: 2 }],
};
window.cardHTML = (c, extra = "") => `<div class="card ${extra}" style="--c:${COLORS[c.color]};--paper:${c.color === "white" ? "#3bb4a6" : "color-mix(in srgb," + COLORS[c.color] + " 55%, #fff)"}" title="${c.name}">
  <span class="corner">${c.pts}</span><svg viewBox="0 0 100 100" class="orig">${ART[c.art]}</svg><span class="cname">${c.name}</span></div>`;
window.backHTML = (n) => Array.from({ length: n }, (_, i) => `<span class="back" style="--i:${i}"></span>`).join("");
window.tableHTML = () => `<div class="pile deck"><span class="back big"></span><b>${MOCK.deck}</b><small>Deck</small></div>
  <div class="pile">${cardHTML(MOCK.discards[0])}<small>Discard</small></div><div class="pile">${cardHTML(MOCK.discards[1])}<small>Discard</small></div>`;
window.oppHTML = (p) => `<div class="opp"><div class="oname"><i>${p.name[0]}</i>${p.name}<b>${p.score}</b></div><div class="ohand">${backHTML(p.cards)}</div><small>${p.cards} cards · ${p.played} duo${p.played === 1 ? "" : "s"} played</small></div>`;
window.handHTML = () => MOCK.hand.map((c, i) => cardHTML(c, i < 2 ? "pair" : "")).join("");
window.playedHTML = () => MOCK.played.map((d) => `<div class="duo">${d.map((c) => cardHTML(c)).join("")}</div>`).join("");
window.scoreHTML = () => MOCK.players.map((p) => `<div class="srow ${p.me ? "me" : ""}"><span>${p.name}</span><div class="bar"><i style="width:${(p.score / MOCK.target) * 100}%"></i></div><b>${p.score}</b></div>`).join("");
window.actionsHTML = () => `<button class="btn primary">Play crab duo</button><button class="btn">Stop <small>score now</small></button><button class="btn">Last chance <small>bet on it</small></button><button class="btn ghost">End turn</button>`;
