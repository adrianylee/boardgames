// Flat 2D mock shared by the three Bomb Busters blueprint prototypes (same mission state in each).
(() => {
  const cut = (v) => ({ cut: v }), info = (v) => ({ info: v }), H = 0;
  const ICON = {
    fox: '<path d="M4 5l4 4h8l4-4v8l-8 7-8-7z"/>', bear: '<circle cx="6.500" cy="6.500" r="3"/><circle cx="17.500" cy="6.500" r="3"/><circle cx="12" cy="13" r="7"/>',
    hare: '<path d="M8 11V3.500a2 2 0 0 1 4 0V11M12 11V3.500a2 2 0 0 1 4 0V11"/><circle cx="12" cy="15" r="6"/>', owl: '<path d="M5 6l3 2h8l3-2v9a7 7 0 0 1-14 0z"/><circle cx="9.500" cy="12" r="1.800"/><circle cx="14.500" cy="12" r="1.800"/>',
  };
  const mates = [
    { name: "Juno", kind: "fox", color: "#e8590c", tiles: [cut(1), H, H, info(4), H, cut(6), H, H, H, cut(12)] },
    { name: "Bram", kind: "bear", color: "#2f6df6", tiles: [H, cut(2), H, H, cut(6), H, info("Y"), H, cut(11), H] },
    { name: "Pip", kind: "hare", color: "#8b5cf6", tiles: [H, H, cut(3), H, H, H, cut(9), cut(9), H, H] },
  ];
  const mine = [cut(1), 2, "Y", 3, 4, 4, cut(6), 7, 9, 9, 11, "R"];
  const equipment = [["Label ≠", 1, "used"], ["Walkie-talkies", 4, "ready"], ["Triple detector", 6, "ready"], ["Post-it", 9, "locked"], ["Stabilizer", 11, "locked"]];
  const avatar = (p) => `<span class="av" style="--c:${p.color}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[p.kind]}</svg></span>`;
  const wire = (t, open) => {
    if (t && t.cut != null) return `<span class="w cut"><b>${t.cut}</b></span>`;
    const v = open ? t : null, cls = v === "Y" ? "yel" : v === "R" ? "red" : "";
    return `<span class="w ${open ? "open " + cls : "back"}" ${open ? 'tabindex="0"' : ""}>${open && !cls ? `<b>${v}</b>` : ""}${cls ? "<i></i>" : ""}${t && t.info != null ? `<em class="tag ${t.info === "Y" ? "yel" : ""}">${t.info === "Y" ? "" : t.info}</em>` : ""}</span>`;
  };
  const mate = (p, k) => `<div class="mate m${k}" style="--c:${p.color}">${avatar(p)}<div class="mh"><b>${p.name}</b><small>${p.tiles.filter((t) => !t || t.cut == null).length} wires left</small></div><div class="stand">${p.tiles.map((t) => wire(t, false)).join("")}</div></div>`;
  const dial = `<div class="dial" role="img" aria-label="Detonator: 2 of 5 mistakes">${[0, 1, 2, 3, 4].map((k) => `<i class="${k < 2 ? "hit" : ""}"></i>`).join("")}<span class="skull"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 11a7 7 0 0 1 14 0c0 3-1.500 4-2.500 5v3h-9v-3C6.500 15 5 14 5 11z"/><circle cx="9.500" cy="11" r="1.700"/><circle cx="14.500" cy="11" r="1.700"/></svg></span><small>Detonator 2 / 5</small></div>`;
  document.getElementById("app").innerHTML = `
  <header class="hud"><div class="logo">BOMB <b>BUSTERS</b></div><div class="mission"><small>Mission 8 · Final Exam</small><b>1 red wire · 2 of 3 yellow</b></div>
    <div class="hud-r"><span class="chip">Room KBZT</span><button class="ib" aria-label="Music">♪</button><button class="ib" aria-label="Settings">⚙</button></div></header>
  <main class="sheet">
    <div class="mates">${mates.map(mate).join("")}</div>
    <div class="board">
      <div class="equip">${equipment.map(([n, v, s]) => `<div class="eq ${s}"><i>${v}</i><b>${n}</b><small>${s === "used" ? "used" : s === "ready" ? "ready to use" : `after two ${v}s`}</small></div>`).join("")}</div>
      <div class="track">${Array.from({ length: 12 }, (_, k) => `<span class="n ${k + 1 === 6 ? "done" : ""}">${k + 1}${k === 1 || k === 2 || k === 8 ? '<i class="mk yel">?</i>' : ""}${k === 4 ? '<i class="mk red"></i>' : ""}</span>`).join("")}</div>
      <div class="core"><div class="bomb"><svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="22" cy="28" r="15"/><path d="M31 16l5-5M36 11c3-4 6-2 8-5" fill="none"/></svg></div>${dial}</div>
    </div>
    <section class="hand"><div class="hand-h">${avatar({ kind: "owl", color: "#e5484d" })}<b>Your stand</b><span>Captain · only you can see these</span></div><div class="stand mine">${mine.map((t) => wire(t, true)).join("")}</div></section>
  </main>
  <aside class="panel">
    <div class="now"><small>Your turn</small><b>Pick one of your wires, then point at a teammate's wire.</b></div>
    <div class="acts"><button class="act on"><b>Dual cut</b><small>your wire + a teammate's</small></button><button class="act"><b>Solo cut</b><small>last 2 or 4 of a value</small></button><button class="act" disabled><b>Reveal reds</b><small>only reds left</small></button></div>
    <div class="guess"><small>Juno's 5th wire is a…</small><div class="nums">${Array.from({ length: 12 }, (_, k) => `<button class="${k === 3 ? "sel" : ""}">${k + 1}</button>`).join("")}<button class="yb" aria-label="Yellow"></button></div><button class="cta">Cut the 4s</button></div>
    <ul class="log"><li style="--c:#8b5cf6"><b>Pip</b> solo-cut the last two 9s.</li><li style="--c:#2f6df6"><b>Bram</b> guessed 5 on Juno's wire. It was a 4. Detonator +1.</li><li style="--c:#e8590c"><b>Juno</b> used Label ≠.</li><li>Equipment 6 is ready.</li></ul>
  </aside>`;
  document.addEventListener("click", (e) => {
    const w = e.target.closest(".w.open, .w.back"); if (w) { const grp = w.classList.contains("open") ? ".w.open" : ".w.back"; document.querySelectorAll(grp + ".sel").forEach((x) => x.classList.remove("sel")); w.classList.add("sel"); }
    const n = e.target.closest(".nums button"); if (n) { document.querySelectorAll(".nums .sel").forEach((x) => x.classList.remove("sel")); n.classList.add("sel"); }
  });
})();
