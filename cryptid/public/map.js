// Draws the hex map as SVG. Odd-q layout to match src/engine.js: odd columns sit half a hex lower.
(() => {
  const COLS = 12, ROWS = 9, S = 30, W = 1.5 * S, H = Math.sqrt(3) * S;
  const corner = (k, r = S) => `${(r * Math.cos(Math.PI / 3 * k)).toFixed(1)},${(r * Math.sin(Math.PI / 3 * k)).toFixed(1)}`;
  const HEX = [0, 1, 2, 3, 4, 5].map((k) => corner(k)).join(" ");
  const HEX_IN = [0, 1, 2, 3, 4, 5].map((k) => corner(k, S * 0.8)).join(" ");
  const GLYPH = {
    water: '<path d="M-12 -2q4-5 8 0t8 0 8 0M-12 7q4-5 8 0t8 0 8 0"/>',
    mountain: '<path d="M-14 9 -3-9 4 2 8-4 15 9z"/>',
    forest: '<path d="M-7 10V4M-7 4l-7 0 7-13 7 13zM8 10V6M8 6l-5 0 5-10 5 10z"/>',
    swamp: '<path d="M-10 9V-4M-4 9V-9M3 9V-5M9 9V-1M-13 9h26"/>',
    desert: '<path d="M-14 8q7-12 14 0q5-8 14 0z"/><circle cx="8" cy="-8" r="3.5"/>',
  };
  const STONE = '-4,-12 4,-12 10,-6 10,4 4,10 -4,10 -10,4 -10,-6', SHACK = '0,-13 12,9 -12,9';
  const center = (i) => { const c = i % COLS, r = Math.floor(i / COLS); return [S + c * W, H / 2 + r * H + (c % 2 ? H / 2 : 0)]; };
  window.MAP_GEO = { COLS, ROWS, S, W, H, center, VB: [-6, -6, Math.round(S * 2 + (COLS - 1) * W + 12), Math.round(H * (ROWS + 0.5) + 12)] };

  // Base layer: terrain, territories and structures. Drawn once per game.
  window.drawMap = (map) => {
    let out = "";
    for (let i = 0; i < COLS * ROWS; i++) {
      const [x, y] = center(i), t = map.terrain[i], a = map.animal[i];
      out += `<g class="hx t-${t}" data-i="${i}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><polygon class="cell" points="${HEX}"/><g class="glyph">${GLYPH[t]}</g>${a ? `<polygon class="terr ${a}" points="${HEX_IN}"/>` : ""}<polygon class="shade" points="${HEX}"/><g class="pcs"></g><polygon class="hit" points="${HEX}"/></g>`;
    }
    for (const s of map.structures) {
      const [x, y] = center(s.at);
      out += `<g class="st s-${s.colour}" transform="translate(${x.toFixed(1)} ${(y - 6).toFixed(1)})"><polygon points="${s.type === "stone" ? STONE : SHACK}"/></g>`;
    }
    return out + '<g id="pawnLayer"></g>';
  };
  // Pieces on one space: cubes along the bottom, discs stacked.
  window.piecesSVG = (list, players) => list.map((p, k) => {
    const c = players[p.p]?.color ?? "#999", dx = (k - (list.length - 1) / 2) * 9;
    return p.k === "cube" ? `<rect class="pc cube" x="${dx - 6}" y="6" width="12" height="12" rx="2" fill="${c}"/>` : `<ellipse class="pc disc" cx="${dx}" cy="${13 - k * 1.5}" rx="7" ry="5" fill="${c}"/>`;
  }).join("");
  window.PAWN = '<g class="pawn"><circle cy="-15" r="5.5"/><path d="M-7 1q7-20 14 0z"/></g>';
})();
