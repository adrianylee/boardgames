// Static table snapshot for the three End-turn placement prototypes. The variant comes from <body data-variant>.
(() => {
  const v = document.body.dataset.variant;
  const C = (id, t, c) => ({ id, t, c });
  const hand = [C(1, "crab", "navy"), C(2, "crab", "sky"), C(3, "shell", "yellow"), C(4, "shell", "green"), C(5, "penguin", "pink"), C(6, "fish", "black"), C(7, "mermaid", "white")];
  const played = [[C(8, "boat", "navy"), C(9, "boat", "sky")]];
  const endBtn = (cls) => `<button class="btn endturn ${cls}" type="button">End turn<small>pass to Maya</small></button>`;
  const others = `<button class="btn" disabled>Stop<small>needs 7 points</small></button><button class="btn" disabled>Last chance<small>needs 7 points</small></button>`;
  const duo = `<button class="btn primary" disabled>Play a duo<small>select two matching cards</small></button>`;
  const piles = `<div class="pile deck"><span class="back big"></span><b aria-hidden="true">38<i>left</i></b><small>Draw pile</small><span class="deckleft">38 cards left</span></div>
    <div class="pile">${cardHTML(C(20, "octopus", "purple"))}<small>Discard · 6</small></div>
    <div class="pile">${cardHTML(C(21, "sailor", "orange"))}<small>Discard · 4</small></div>`;
  const sea = v === "b" ? `${piles}<div class="endslot">${endBtn("tall")}</div>` : v === "c" ? `<div class="endslot">${endBtn("tall")}</div>${piles}` : piles;
  const aside = v === "a" || v === "b" || v === "c" ? `${duo}${others}` : "";
  document.getElementById("game").innerHTML = `
  <aside>
    <div class="note title"><h1>Sea Salt<br>&amp; Paper</h1><p>Room KLMN · round 2 · first to 40</p></div>
    <div class="note"><h2>Scores</h2><div><div class="srow me"><span>You</span><b>12</b><div class="bar"><i style="width:30%"></i></div></div><div class="srow"><span>Maya</span><b>9</b><div class="bar"><i style="width:22%"></i></div></div></div></div>
    <div class="note pulse" id="turnCard"><h2>Your turn</h2><p>Select two cards to play a duo, or end your turn.</p><div>${aside}</div></div>
  </aside>
  <main>
    <section class="opps"><div class="opp" style="--pc:#2f8f8a"><div class="oname"><i>M</i>Maya<b>9</b></div><div class="ohand">${backHTML(6)}</div><small>6 cards in hand · 1 duo</small></div></section>
    <section class="sea">${sea}</section>
    ${v === "a" ? `<div class="endbar">${endBtn("wide")}</div>` : ""}
    <section class="mat"><div class="playedwrap"><h2>Played</h2><div><div class="duo">${played[0].map((c) => cardHTML(c, "mini")).join("")}</div></div></div>
      <div class="handwrap"><h2>Your hand · <b>6</b> points</h2><div class="hand">${hand.map((c) => cardHTML(c, "can")).join("")}</div></div></section>
  </main>`;
})();
