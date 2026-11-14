// Static mock used by the three Cryptid design prototypes: a 12 x 9 hex map mid-game.
(() => {
  const S = 30, W = 1.5 * S, H = Math.sqrt(3) * S, COLS = 12, ROWS = 9;
  const TERRAIN = ["water", "mountain", "forest", "swamp", "desert"];
  // Smooth, deterministic terrain blobs (the real game builds the map from six tiles).
  const terrain = (c, r) => TERRAIN[Math.floor((Math.sin(c * 0.9 + r * 0.35) + Math.cos(r * 0.8 - c * 0.3) + Math.sin((c + r) * 0.45) + 3) / 6 * 5) % 5];
  const key = (c, r) => `${c},${r}`;
  const structures = { "2,1": ["stone", "white"], "9,2": ["shack", "green"], "5,4": ["stone", "blue"], "1,6": ["shack", "black"], "8,7": ["stone", "green"], "10,5": ["shack", "white"] };
  const bear = new Set(["3,2", "4,2", "3,3", "8,5", "9,5", "9,6"]), cougar = new Set(["6,0", "7,0", "7,1", "1,7", "2,7", "2,8"]);
  const players = [["You", "#e5484d"], ["Mara", "#2f9e6e"], ["Dev", "#3b82f6"], ["Odile", "#f0a020"]];
  const pieces = { "4,3": [["disc", 0], ["disc", 2]], "5,3": [["cube", 1]], "6,4": [["disc", 1], ["disc", 0], ["disc", 3]], "7,2": [["cube", 3]], "3,5": [["cube", 0]], "8,4": [["disc", 2]], "10,6": [["cube", 2]], "2,3": [["disc", 3]] };
  const pawn = "6,4";
  const corner = (k) => `${(S * Math.cos(Math.PI / 3 * k)).toFixed(1)},${(S * Math.sin(Math.PI / 3 * k)).toFixed(1)}`;
  const HEX = [0, 1, 2, 3, 4, 5].map(corner).join(" ");
  const GLYPH = {
    water: '<path d="M-12 -2q4-5 8 0t8 0 8 0M-12 7q4-5 8 0t8 0 8 0"/>', mountain: '<path d="M-14 9 -3-9 4 2 8-4 15 9z"/>', forest: '<path d="M-7 10V4M-7 4l-7 0 7-13 7 13zM8 10V6M8 6l-5 0 5-10 5 10z"/>',
    swamp: '<path d="M-10 9V-4M-4 9V-9M3 9V-5M9 9V-1M-13 9h26"/>', desert: '<path d="M-14 8q7-12 14 0q5-8 14 0z"/><circle cx="8" cy="-8" r="3.5"/>',
  };
  let hexes = "";
  for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
    const x = S + c * W, y = H / 2 + r * H + (c % 2 ? H / 2 : 0), k = key(c, r), t = terrain(c, r), st = structures[k];
    const terr = bear.has(k) ? '<polygon class="terr bear" points="' + HEX + '" transform="scale(.82)"/>' : cougar.has(k) ? '<polygon class="terr cougar" points="' + HEX + '" transform="scale(.82)"/>' : "";
    const struct = st ? (st[0] === "stone" ? `<polygon class="st s-${st[1]}" points="-4,-12 4,-12 10,-6 10,4 4,10 -4,10 -10,4 -10,-6"/>` : `<polygon class="st s-${st[1]}" points="0,-13 12,9 -12,9"/>`) : "";
    const ps = (pieces[k] ?? []).map(([kind, p], i, all) => {
      const dx = (i - (all.length - 1) / 2) * 11;
      return kind === "cube" ? `<rect class="pc cube" x="${dx - 6}" y="5" width="12" height="12" rx="2" fill="${players[p][1]}"/>` : `<circle class="pc disc" cx="${dx}" cy="${12 - i * 2}" r="7" fill="${players[p][1]}"/>`;
    }).join("");
    hexes += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><g class="hx t-${t} ${k === pawn ? "asked" : ""}" style="--d:${(c + r) * 18}ms" tabindex="0"><polygon class="cell" points="${HEX}"/><g class="glyph">${GLYPH[t]}</g>${terr}${struct}${ps}${k === pawn ? '<g class="pawn"><circle cy="-14" r="5"/><path d="M-6 2q6-18 12 0z"/></g>' : ""}</g></g>`;
  }
  const vbW = S * 2 + (COLS - 1) * W, vbH = H * (ROWS + 0.5);
  document.getElementById("app").innerHTML = `
  <header class="hud"><div class="logo">CRYPTID</div><span class="chip">Room HWLD · normal mode · 4 players</span><div class="hud-r"><button class="ib" aria-label="Sound">♪</button><button class="ib" aria-label="Rules">?</button></div></header>
  <main class="mapwrap"><div class="map"><svg viewBox="-6 -6 ${(vbW + 12).toFixed(0)} ${(vbH + 12).toFixed(0)}" role="img" aria-label="The map: 108 spaces of water, mountain, forest, swamp and desert">${hexes}</svg></div>
    <div class="legend">${TERRAIN.map((t) => `<span><i class="sw t-${t}"></i>${t}</span>`).join("")}<span><i class="sw terr bear"></i>bear territory</span><span><i class="sw terr cougar"></i>cougar territory</span><span>▲ shack</span><span>⯃ standing stone</span></div></main>
  <aside class="panel">
    <div class="clue"><small>Your clue · keep it secret</small><b>The habitat is within one space of water.</b></div>
    <div class="now"><small>Your turn</small><p>Choose a space, then <b>question</b> one player about it, or <b>search</b> it yourself.</p>
      <div class="acts"><button class="act on">Question</button><button class="act">Search</button></div>
      <div class="ask"><span>Ask</span>${players.slice(1).map(([n, c], i) => `<button class="who ${i === 0 ? "sel" : ""}" style="--c:${c}">${n}</button>`).join("")}</div></div>
    <ul class="players">${players.map(([n, c], i) => `<li style="--c:${c}" class="${i === 0 ? "turn" : ""}"><i class="dot"></i><b>${n}</b><span>${[2, 1, 1, 1][i]} cubes · ${[2, 2, 2, 2][i]} discs</span></li>`).join("")}</ul>
    <ul class="log"><li style="--c:#3b82f6"><b>Dev</b> asked Mara about a swamp — Mara placed a <i>cube</i>: not there.</li><li style="--c:#2f9e6e"><b>Mara</b> placed a cube of her own.</li><li style="--c:#f0a020"><b>Odile</b> searched — You and Mara placed discs, Dev placed a cube.</li><li>A cube means <i>cannot be</i>. A disc means <i>could be</i>.</li></ul>
  </aside>`;
  document.addEventListener("click", (e) => {
    const h = e.target.closest(".hx"); if (h) { document.querySelectorAll(".hx.sel").forEach((x) => x.classList.remove("sel")); h.classList.add("sel"); }
    const w = e.target.closest(".who"); if (w) { document.querySelectorAll(".who.sel").forEach((x) => x.classList.remove("sel")); w.classList.add("sel"); }
  });
})();
