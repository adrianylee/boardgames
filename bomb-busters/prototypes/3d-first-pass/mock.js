// Static mock table shared by the three Bomb Busters design prototypes.
// Each prototype page supplies only a skin (CSS) — the scene below is the same mission state.
(() => {
  const cut = (v) => ({ cut: v }), info = (v) => ({ info: v }), H = 0;
  const mates = [
    { name: "Juno", kind: "fox", color: "#ff7a3d", seat: "left", tiles: [cut(1), H, H, info(4), H, cut(6), H, H, H, cut(12)] },
    { name: "Bram", kind: "bear", color: "#4aa3ff", seat: "top", tiles: [H, cut(2), H, H, cut(6), H, info("Y"), H, cut(11), H] },
    { name: "Pip", kind: "hare", color: "#b06cff", seat: "right", tiles: [H, H, cut(3), H, H, H, cut(9), cut(9), H, H] },
  ];
  const mine = [cut(1), 2, "Y", 3, 4, 4, cut(6), 7, 9, 9, 11, "R"];
  const equipment = [["Label ≠", 1, "used"], ["Walkie-talkies", 4, "ready"], ["Triple detector", 6, "ready"], ["Post-it", 9, "locked"], ["Stabilizer", 11, "locked"]];
  const charHTML = (p, me) => `<div class="char up ${p.kind} ${me ? "me" : ""}" style="--c:${p.color}">
    <i class="ear l"></i><i class="ear r"></i><div class="head"><i class="visor"></i><i class="snout"></i></div>
    <div class="torso"><i class="badge"></i></div><i class="arm l"></i><i class="arm r"></i><i class="shadow"></i><b class="nm">${p.name}</b></div>`;
  const wire = (t, i, open) => {
    if (t && t.cut != null) return `<span class="w cut" style="--i:${i}"><b>${t.cut}</b></span>`;
    const v = open ? t : null, cls = v === "Y" ? "yel" : v === "R" ? "red" : "";
    return `<span class="w up ${open ? "open " + cls : ""} ${t && t.info != null ? "tagged" : ""}" style="--i:${i}" ${open ? 'tabindex="0"' : ""}>${open ? `<b>${v === "Y" ? "" : v === "R" ? "" : v}</b>` : ""}${t && t.info != null ? `<em class="tag ${t.info === "Y" ? "yel" : ""}">${t.info === "Y" ? "" : t.info}</em>` : ""}</span>`;
  };
  const seat = (p) => `<div class="seat s-${p.seat}">${charHTML(p)}<div class="stand">${p.tiles.map((t, i) => wire(t, i, false)).join("")}</div></div>`;
  const dial = `<div class="dial" role="img" aria-label="Detonator: 2 of 5 mistakes"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" class="d-rim"/>
    ${[0, 1, 2, 3, 4, 5].map((k) => `<path class="d-seg ${k < 2 ? "hit" : k === 5 ? "boom" : ""}" d="M50 50 L${50 + 44 * Math.cos((k * 60 - 90) * Math.PI / 180)} ${50 + 44 * Math.sin((k * 60 - 90) * Math.PI / 180)} A44 44 0 0 1 ${50 + 44 * Math.cos(((k + 1) * 60 - 90) * Math.PI / 180)} ${50 + 44 * Math.sin(((k + 1) * 60 - 90) * Math.PI / 180)}Z"/>`).join("")}
    <circle cx="50" cy="50" r="15" class="d-hub"/><path class="d-hand" d="M50 50 L50 12" transform="rotate(120 50 50)"/><text x="50" y="18" class="d-skull" text-anchor="middle" transform="rotate(-30 50 50)">☠</text></svg><small>2 / 5 mistakes</small></div>`;
  document.getElementById("app").innerHTML = `
  <header class="hud"><div class="logo">BOMB<b>BUSTERS</b></div><div class="mission"><small>Mission 9</small><b>A Sense of Priorities</b></div>
    <div class="hud-r"><span class="chip">4 experts</span><span class="chip">Room KBZT</span><button class="ib" aria-label="Music">♪</button><button class="ib" aria-label="Settings">⚙</button></div></header>
  <div class="stage"><div class="scene"><div class="table">
    ${mates.map(seat).join("")}
    <div class="board">
      <div class="equip">${equipment.map(([n, v, s]) => `<div class="eq ${s}"><i>${v}</i><b>${n}</b><small>${s === "used" ? "used" : s === "ready" ? "ready" : `unlocks at two ${v}s`}</small></div>`).join("")}</div>
      <div class="track">${Array.from({ length: 12 }, (_, k) => `<span class="n ${[6].includes(k + 1) ? "done" : ""}">${k + 1}${k === 1 || k === 2 ? '<i class="mk yel"></i>' : ""}${k === 4 ? '<i class="mk red"></i>' : ""}</span>`).join("")}</div>
      <div class="bomb"><i class="fuse"></i><i class="spark"></i></div>${dial}
    </div>
    <div class="seat s-me">${charHTML({ name: "You", kind: "owl", color: "#ff4d5e" }, true)}</div>
  </div></div></div>
  <section class="hand"><div class="hand-h"><b>Your stand</b><span>Captain · sorted low to high · only you can see these</span></div>
    <div class="stand mine">${mine.map((t, i) => wire(t, i, true)).join("")}</div></section>
  <aside class="panel">
    <div class="now"><small>Your turn</small><b>Pick one of your wires, then point at a teammate's wire.</b></div>
    <div class="acts"><button class="act on"><b>Dual cut</b><small>your wire + a teammate's</small></button><button class="act"><b>Solo cut</b><small>last 2 or 4 of a value</small></button><button class="act" disabled><b>Reveal reds</b><small>only reds left</small></button></div>
    <div class="guess"><small>Juno's 5th wire is a…</small><div class="nums">${Array.from({ length: 12 }, (_, k) => `<button class="${k === 3 ? "sel" : ""}">${k + 1}</button>`).join("")}<button class="yel" aria-label="Yellow"></button></div><button class="cta">Cut the 4s</button></div>
    <ul class="log"><li style="--c:#b06cff"><b>Pip</b> solo-cut the last two 9s.</li><li style="--c:#4aa3ff"><b>Bram</b> pointed at Juno's 4 — it was not a 5. Dial +1.</li><li style="--c:#ff7a3d"><b>Juno</b> used Label ≠.</li><li>Equipment 6 is ready.</li></ul>
  </aside>`;
  // Tiny interactions so the prototype feels alive.
  document.addEventListener("click", (e) => {
    const w = e.target.closest(".w.open"); if (w) { document.querySelectorAll(".w.sel").forEach((x) => x.classList.remove("sel")); w.classList.add("sel"); }
    const n = e.target.closest(".nums button"); if (n) { document.querySelectorAll(".nums .sel").forEach((x) => x.classList.remove("sel")); n.classList.add("sel"); }
  });
})();
