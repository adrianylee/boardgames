// The "How to play" dialog shared by the online table and practice mode.
const RULES = `
<form method="dialog" class="rules-body">
  <h2>HOW TO PLAY</h2>
  <p class="sub">The Gang is cooperative. Everyone wins or loses together.</p>
  <h3>THE GOAL</h3>
  <p>Crack 3 vaults (5 with Extra Vaults) before you trip 3 alarms. Each heist is one hand of Texas Hold'em: two private pocket cards each and five community cards that arrive over the rounds.</p>
  <h3>THE KEYCARDS</h3>
  <p>Each heist has four keycard rounds, white, yellow, orange and red, with 0, 3, 4 and 5 community cards showing. There is one star keycard per player. Take the one that says how your hand ranks against the crew: 1★ for the weakest, the most stars for the strongest. You can take a keycard from the floor or steal one from another player, and you can return your own. A round ends when every keycard has a holder.</p>
  <h3>THE SHOWDOWN</h3>
  <p>Hands are revealed in red-keycard order, fewest stars first. If every hand is at least as strong as the one before, the vault opens. One weaker hand after a stronger one trips the alarm. Equal hands may come out in either order.</p>
  <h3>NO TALKING ABOUT CARDS</h3>
  <p>Never say, hint at or show what you hold. The keycards are your only signal. That is why this table has no chat.</p>
  <h3>BIG CREWS AND MODULES</h3>
  <p>Seven to ten players need More Players: extra star values and red EXIT keycards. Exit holders sit out the showdown. The host can add Jokers, Tools of the Trade, Extra Vaults, the Deluxe difficulty modes, the Dealer and the poker variants in the lobby. The poker key and the best-hand readout on your desk show exactly how hands compare.</p>
  <div class="foot"><button class="btn" value="close">GOT IT</button></div>
</form>`;

export function mountRules(button) {
  const dialog = document.createElement('dialog');
  dialog.id = 'rules';
  dialog.className = 'console-dialog';
  dialog.setAttribute('aria-label', 'How to play');
  dialog.innerHTML = RULES;
  document.body.append(dialog);
  button.addEventListener('click', () => dialog.showModal());
}
