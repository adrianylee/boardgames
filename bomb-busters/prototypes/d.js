// Prototype D — C's layout with A's drafting-sheet visuals. Static mock of one mission in progress.
(() => {
  const cut = (v) => ({ cut: v }), info = (v) => ({ info: v }), H = 0;
  const ICON = {
    fox: '<path d="M4 5l4 4h8l4-4v8l-8 7-8-7z"/>', bear: '<circle cx="6.5" cy="6.5" r="3"/><circle cx="17.5" cy="6.5" r="3"/><circle cx="12" cy="13" r="7"/>',
    hare: '<path d="M8 11V3.5a2 2 0 0 1 4 0V11M12 11V3.5a2 2 0 0 1 4 0V11"/><circle cx="12" cy="15" r="6"/>', owl: '<path d="M5 6l3 2h8l3-2v9a7 7 0 0 1-14 0z"/><circle cx="9.5" cy="12" r="1.8"/><circle cx="14.5" cy="12" r="1.8"/>',
  };
  const mates = [
    { name: "Juno", kind: "fox", color: "#e8590c", tiles: [cut(1), H, H, info(4), H, cut(6), H, H, H, cut(12)] },
    { name: "Bram", kind: "bear", color: "#2f6df6", tiles: [H, cut(2), H, H, cut(6), H, info("Y"), H, cut(11), H] },
    { name: "Pip", kind: "hare", color: "#8b5cf6", tiles: [H, H, cut(3), H, H, H, cut(9), cut(9), H, H] },
  ];
  const mine = [cut(1), 2, "Y", 3, 4, 4, cut(6), 7, 9, 9, 11, "R"];
  const equipment = [["Label ≠", 1, "used", "Put a ≠ token between two adjacent wires of different values."], ["Walkie-talkies", 4, "ready", "Swap one of your wires with a teammate's."], ["Triple detector", 6, "ready", "Point at three wires; true if any matches."], ["Post-it", 9, "locked", "Place an info token on one of your wires."], ["Stabilizer", 11, "locked", "Your next failed cut does not move the dial."]];
  const MISTAKES = 5; let left = 3; // the dial counts down remaining mistakes
  const avatar = (p, cls = "") => `<span class="av ${cls}" style="--c:${p.color}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[p.kind]}</svg></span>`;
  const wire = (t, open) => {
    if (t && t.cut != null) return `<span class="w cut" title="Cut"><b>${t.cut === "Y" ? "" : t.cut}</b></span>`;
    const v = open ? t : null, cls = v === "Y" ? "yel" : v === "R" ? "red" : "";
    const tag = t && t.info != null ? `<em class="tag">${t.info === "Y" ? '<i class="ydot"></i>' : t.info}</em>` : "";
    return `<span class="w ${open ? "open " + cls : "back"}" ${open || !t ? 'tabindex="0"' : ""}>${open && !cls ? `<b>${v}</b>` : ""}${cls ? "<i class='core'></i>" : ""}${tag}</span>`;
  };
  const lane = (p) => `<div class="mate" style="--c:${p.color}">${avatar(p)}<div class="mh"><b>${p.name}</b><small>${p.tiles.filter((t) => !t || t.cut == null).length} wires left</small></div><div class="stand">${p.tiles.map((t) => wire(t, false)).join("")}</div></div>`;

  // Gauge: a semicircle from MISTAKES (left) down to 0 (right, the skull). The needle points at mistakes left.
  const R = 70, CX = 90, CY = 86;
  const pt = (a, r = R) => [CX + r * Math.cos(a), CY - r * Math.sin(a)];
  const angle = (n) => Math.PI - (Math.PI * (MISTAKES - n)) / MISTAKES;
  function gauge() {
    const ticks = Array.from({ length: MISTAKES + 1 }, (_, n) => {
      const a = angle(n), [x1, y1] = pt(a, R - 4), [x2, y2] = pt(a, R - 16), [lx, ly] = pt(a, R - 28);
      return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="tick"/><text x="${lx}" y="${ly + 4}" class="tl ${n === 0 ? "zero" : ""}">${n === 0 ? "☠" : n}</text>`;
    }).join("");
    const arc = (n0, n1, cls) => { const [x0, y0] = pt(angle(n0)), [x1, y1] = pt(angle(n1)); return `<path class="${cls}" d="M${x0} ${y0} A${R} ${R} 0 0 1 ${x1} ${y1}"/>`; };
    return `<svg viewBox="0 0 180 104" class="gauge-svg" aria-hidden="true">
      ${arc(MISTAKES, 2, "band ok")}${arc(2, 1, "band warn")}${arc(1, 0, "band hot")}${ticks}
      <g class="needle" style="transform:rotate(${(Math.PI - angle(left)) * 180 / Math.PI}deg)"><path d="M${CX} ${CY - 4} L${CX - R + 18} ${CY} L${CX} ${CY + 4}z"/></g>
      <circle cx="${CX}" cy="${CY}" r="9" class="hub"/></svg>`;
  }
  const dial = () => `<div class="gauge ${left <= 1 ? "danger" : ""}" id="gauge" role="img" aria-label="Detonator: ${left} mistakes left">${gauge()}
    <div class="g-read"><b id="gLeft">${left}</b><span>mistake${left === 1 ? "" : "s"} left</span></div>
    <button class="mini" id="tickBtn" type="button">Demo: wrong cut</button></div>`;

  const track = Array.from({ length: 12 }, (_, k) => {
    const n = k + 1, done = n === 6, mk = n === 2 || n === 3 || n === 9 ? '<i class="mk" title="A yellow wire may be here"><i class="yd"></i></i>' : n === 5 ? '<i class="mk" title="A red wire is here"><i class="rd"></i></i>' : "";
    return `<span class="n ${done ? "done" : ""}">${n}${mk}</span>`;
  }).join("");

  document.getElementById("app").innerHTML = `
  <header class="hud"><div class="logo">BOMB <b>BUSTERS</b></div><span class="chip">Room KBZT</span>
    <div class="hud-r"><button class="ib" aria-label="Music">♪</button><button class="ib" aria-label="Settings">⚙</button></div></header>
  <aside class="panel">
    <div class="now"><small>Your turn</small><b>Pick one of your wires, then point at a teammate's wire.</b></div>
    <div class="acts"><button class="act on"><b>Dual cut</b><small>your wire + a teammate's</small></button><button class="act"><b>Solo cut</b><small>last 2 or 4 of a value</small></button><button class="act" disabled><b>Reveal reds</b><small>only reds left</small></button></div>
    <div class="guess"><small>Juno's 5th wire is a…</small><div class="nums">${Array.from({ length: 12 }, (_, k) => `<button class="${k === 3 ? "sel" : ""}">${k + 1}</button>`).join("")}<button class="yb" aria-label="Yellow"></button></div><button class="cta">Cut the 4s</button></div>
    <ul class="log"><li style="--c:#8b5cf6"><b>Pip</b> solo-cut the last two 9s.</li><li style="--c:#2f6df6"><b>Bram</b> guessed 5 on Juno's wire. It was a 4. Detonator −1.</li><li style="--c:#e8590c"><b>Juno</b> used Label ≠.</li><li>Equipment 6 is ready.</li></ul>
  </aside>
  <main class="sheet">
    <section class="board">
      <div class="mission">
        <small>Mission 8 · Final Exam</small>
        <div class="reqs">
          <span class="req"><i class="rw blue"></i><b>48</b> blue <em>1–12, four of each</em></span>
          <span class="req"><i class="rw red"></i><b>1</b> red <em>known</em></span>
          <span class="req"><i class="rw yel"></i><b>2 of 3</b> yellow <em>one set aside unseen</em></span>
          <span class="req total"><b>51</b> wires dealt · <b>${MISTAKES}</b> mistakes allowed</span>
        </div>
      </div>
      ${dial()}
      <div class="track-wrap"><small>Wire tracker</small><div class="track">${track}</div></div>
      <div class="equip-wrap"><small>Equipment</small><div class="equip">${equipment.map(([n, v, s, d]) => `<div class="eq ${s}" title="${d}"><i>${v}</i><b>${n}</b><small>${s === "used" ? "used" : s === "ready" ? "ready to use" : `after two ${v}s`}</small></div>`).join("")}</div></div>
    </section>
    <section class="mates">${mates.map(lane).join("")}</section>
    <section class="hand"><div class="hand-h">${avatar({ kind: "owl", color: "#e5484d" })}<b>Your stand</b><span>Captain · only you can see these</span></div><div class="stand mine">${mine.map((t) => wire(t, true)).join("")}</div></section>
  </main>`;

  // Ticking: each failed cut drops the needle one step with a jolt, a flash and a beep.
  let audio;
  function beep() { try { audio ??= new AudioContext(); const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime; o.type = "square"; o.frequency.setValueAtTime(880, t); o.frequency.exponentialRampToValueAtTime(220, t + 0.25); g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.32); } catch {} }
  function tick() {
    left = left > 0 ? left - 1 : MISTAKES;
    const g = document.getElementById("gauge");
    g.querySelector(".needle").style.transform = `rotate(${(Math.PI - angle(left)) * 180 / Math.PI}deg)`;
    document.getElementById("gLeft").textContent = left;
    g.querySelector(".g-read span").textContent = `mistake${left === 1 ? "" : "s"} left`;
    g.setAttribute("aria-label", `Detonator: ${left} mistakes left`);
    g.classList.toggle("danger", left <= 1);
    g.classList.remove("ticked"); void g.offsetWidth; g.classList.add("ticked");
    beep();
  }
  document.getElementById("tickBtn").onclick = tick;
  // Idle tremor so the needle feels alive.
  document.addEventListener("click", (e) => {
    const w = e.target.closest(".w.open, .w.back"); if (w) { const grp = w.classList.contains("open") ? ".w.open" : ".w.back"; document.querySelectorAll(grp + ".sel").forEach((x) => x.classList.remove("sel")); w.classList.add("sel"); }
    const n = e.target.closest(".nums button"); if (n) { document.querySelectorAll(".nums .sel").forEach((x) => x.classList.remove("sel")); n.classList.add("sel"); }
  });
})();
