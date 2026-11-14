// Static mock used by the three Azul design prototypes: a 3-player round in progress.
(() => {
  const C = ["blue", "yellow", "red", "black", "teal"];
  // Original tile motifs (not the published artwork): one simple geometric pattern per colour.
  const MOTIF = {
    blue: '<path d="M12 3l2.6 6.4L21 12l-6.400 2.600L12 21l-2.600-6.400L3 12l6.400-2.600z"/>', yellow: '<circle cx="12" cy="12" r="3.200"/><path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.600 5.600l2.800 2.800M15.600 15.600l2.800 2.800M18.400 5.600l-2.800 2.800M8.400 15.600l-2.800 2.800"/>',
    red: '<path d="M5 5h14v14H5z"/><path d="M5 5l14 14M19 5L5 19"/>', black: '<path d="M12 4v16M4 12h16"/><circle cx="12" cy="12" r="7"/>', teal: '<path d="M12 3l9 9-9 9-9-9z"/><path d="M12 8l4 4-4 4-4-4z"/>',
  };
  const tile = (c, cls = "") => `<span class="tl c-${c} ${cls}" title="${c}"><svg viewBox="0 0 24 24" aria-hidden="true">${MOTIF[c]}</svg></span>`;
  const factories = [["blue", "blue", "red", "teal"], ["yellow", "black", "black", "red"], [], ["teal", "teal", "yellow", "blue"], ["red", "red", "red", "black"], [], ["blue", "yellow", "yellow", "teal"]];
  const centre = ["black", "yellow", "teal", "teal", "red"];
  const wallColor = (r, c) => C[(c - r + 5) % 5];
  function board(p, big) {
    const lines = p.lines.map((ln, r) => `<div class="line">${Array.from({ length: r + 1 }, (_, k) => { const filled = k >= r + 1 - ln[1]; return filled ? tile(ln[0]) : '<span class="tl empty"></span>'; }).join("")}</div>`).join("");
    const wall = Array.from({ length: 5 }, (_, r) => `<div class="wrow">${Array.from({ length: 5 }, (_, c) => { const col = wallColor(r, c); return p.wall.includes(r * 5 + c) ? tile(col) : `<span class="tl ghost c-${col}"><svg viewBox="0 0 24 24" aria-hidden="true">${MOTIF[col]}</svg></span>`; }).join("")}</div>`).join("");
    const floor = [-1, -1, -2, -2, -2, -3, -3].map((v, k) => `<span class="fl">${p.floor[k] ? (p.floor[k] === "first" ? '<span class="tl first">1</span>' : tile(p.floor[k])) : ""}<i>${v}</i></span>`).join("");
    return `<section class="pb ${big ? "mine" : "mini"} ${p.turn ? "turn" : ""}" style="--pc:${p.color}"><header><i class="dot"></i><b>${p.name}</b>${p.turn ? '<em>choosing</em>' : ""}<span class="score">${p.score}<small>pts</small></span></header>
      <div class="pbody"><div class="lines">${lines}</div><div class="arrow" aria-hidden="true"></div><div class="wall">${wall}</div></div><div class="floor">${floor}</div></section>`;
  }
  const me = { name: "You", color: "#2f6df6", score: 23, turn: true, lines: [["red", 1], ["blue", 1], ["yellow", 3], ["", 0], ["teal", 2]], wall: [0, 6, 7, 12, 13, 18, 4], floor: ["red"] };
  const opp = [{ name: "Inês", color: "#e5484d", score: 31, lines: [["", 0], ["black", 2], ["", 0], ["blue", 3], ["red", 4]], wall: [0, 1, 5, 6, 11, 12, 17, 22, 23], floor: [] },
    { name: "Tomás", color: "#f0a020", score: 18, lines: [["teal", 1], ["", 0], ["red", 2], ["yellow", 1], ["", 0]], wall: [2, 8, 14, 20, 21], floor: ["first", "black"] }];
  const fac = factories.map((f, i) => { const a = (i / factories.length) * Math.PI * 2 - Math.PI / 2; return `<div class="fac ${f.length ? "" : "spent"}" style="--x:${(Math.cos(a) * 39).toFixed(1)}%;--y:${(Math.sin(a) * 39).toFixed(1)}%;--i:${i}">${f.map((c) => tile(c, i === 0 && c === "blue" ? "pick" : "")).join("")}</div>`; }).join("");
  document.getElementById("app").innerHTML = `
  <header class="hud"><div class="logo">AZUL</div><span class="chip">Room PTLK · Round 3 · 3 players</span><div class="hud-r"><span class="chip">Bag 41</span><button class="ib" aria-label="Sound">♪</button><button class="ib" aria-label="Rules">?</button></div></header>
  <main class="market"><div class="ring">${fac}<div class="centre"><span class="tl first">1</span>${centre.map((c) => tile(c)).join("")}</div></div>
    <p class="hint"><b>Your turn.</b> Take every tile of one colour from a factory or the centre, then choose a pattern line.</p></main>
  <aside class="side">${opp.map((p) => board(p, false)).join("")}
    <ul class="log"><li style="--c:#f0a020"><b>Tomás</b> took 2 black from the centre and the first-player tile.</li><li style="--c:#e5484d"><b>Inês</b> took 3 blue to her fourth line.</li><li>Round 3 began — 7 factories filled.</li></ul></aside>
  <div class="mewrap">${board(me, true)}</div>`;
  document.addEventListener("click", (e) => {
    const t = e.target.closest(".fac .tl, .centre .tl"); if (!t) return;
    document.querySelectorAll(".tl.pick").forEach((x) => x.classList.remove("pick"));
    const col = [...t.classList].find((c) => c.startsWith("c-")); if (col) t.parentElement.querySelectorAll("." + col).forEach((x) => x.classList.add("pick"));
  });
})();
