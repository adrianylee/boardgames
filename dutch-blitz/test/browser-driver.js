// Paste into a seated browser tab (devtools or an automation tool) to play that seat through the real UI:
// it presses Ready, clicks any card that can go to the middle, turns cards, and uses the gridlock shift now and then.
// Stop it with clearInterval(window.__drive).
(async () => {
  const R = await import("/rules.js");
  const tap = (el) => {
    const r = el.getBoundingClientRect(), o = { bubbles: true, button: 0, clientX: r.left + 5, clientY: r.top + 5 };
    el.dispatchEvent(new PointerEvent("pointerdown", o));
    document.dispatchEvent(new PointerEvent("pointerup", o));
  };
  let turns = 0;
  window.__plays = 0;
  clearInterval(window.__drive);
  window.__drive = setInterval(() => {
    const S = window.__db.S();
    if (!S) return;
    if (S.phase !== "play") {
      if ((S.phase === "lobby" || S.phase === "scored") && !S.players[S.you].ready) document.querySelector("#readyRound, #readyBtn")?.click();
      return;
    }
    if (window.__db.pending().length) return;
    const piles = window.__db.drawn().piles.filter((p) => p.id > 0);
    for (const el of document.querySelectorAll("#mine .card.live")) {
      if (R.dutchTarget(+el.dataset.card, piles)) { tap(el); window.__plays++; turns = 0; return; }
    }
    if (document.querySelector("#shiftBtn") && ++turns > 12) { turns = 0; document.querySelector("#shiftBtn").click(); return; }
    document.querySelector("#flipBtn:not(:disabled)")?.click();
  }, +(window.__pace ?? 160));
})();
