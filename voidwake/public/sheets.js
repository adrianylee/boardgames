// Voidwake reference sheets: the one-turn quick guide and the full written rules, both in the game's own words.
import { SUITS, AMBITIONS, DICE, PIPS, MARKERS, WIN_AT, SLOT_RAID_COST, RESOURCE_NAMES, RESOURCE_PRELUDE } from './data.js';
import { IC, AMB_COL, SUIT_COLOR, SUIT_INK, DICE_COL, RES_INFO } from './art.js';

const AK = Object.keys(AMBITIONS);
const suit = (k) => `<span class="suit" style="--s:${SUIT_COLOR[k]};--ink:${SUIT_INK[k]}">${SUITS[k].name}</span>`;
const face = (t, f) => `<span class="dface" style="--d:${DICE_COL[t]}">${f.map((x) => `<svg viewBox="0 0 24 24">${IC[x]}</svg>`).join('')}</span>`;
const diceRow = () => `<div class="dice">${Object.keys(DICE).map((t) => `<span>${t[0].toUpperCase() + t.slice(1)} ${DICE[t].map((f) => face(t, f)).join('')}</span>`).join('')}</div>`;
const amb = (k) => `<b style="color:${AMB_COL[k]}">${AMBITIONS[k].name}</b>`;
const res = (r) => `<b style="color:${RES_INFO[r].color}">${RES_INFO[r].glyph} ${RESOURCE_NAMES[r]}</b>`;

export function guideHTML() {
  return `<section class="wide"><h4>YOUR TURN</h4><ol>
    <li><b>Play one action card.</b> The initiative holder <b>leads</b> any card. Everyone else follows in turn order: <b>Surpass</b> with a higher card of the lead suit (all its pips), <b>Pivot</b> with another suit (1 pip of your card's actions), or <b>Copy</b> face down with any card (1 pip of the lead card's actions).</li>
    <li><b>Seize</b> (followers only): add a second card face down to take the initiative next round.</li>
    <li><b>Prelude (optional).</b> Before your first pip, spend resources for their actions: Alloy builds or repairs, Fuel moves, Arms lets your pips Battle, Artifact secures, Psi takes an action from the lead card. Syndicate cards and Legacies marked Prelude are used now too.</li>
    <li><b>Spend pips</b> on the actions your play allows, in any order, then end your turn.</li></ol></section>
  <section><h4>ACTIONS BY SUIT</h4><p>${suit('governance')} Tax, Repair, Influence<br>${suit('warfare')} Battle, Move, Secure<br>${suit('industry')} Build, Repair<br>${suit('transit')} Move, Influence</p></section>
  <section><h4>DECLARING AN AMBITION</h4><p>When you lead, you may declare the ambition on your card (2 Magnate, 3 Despot, 4 Conqueror, 5 Curator, 6 Seer; a 7 declares any, a 1 none). Take the best marker left. Your lead then counts as 0.</p></section>
  <section><h4>BUILD · REPAIR</h4><p><b>Build</b> a ship at your starport (once per starport per turn), or a city or starport in an open slot of a planet where you have a piece. It arrives damaged if a rival controls the system.<br><b>Repair</b> turns one damaged ship or building of yours fresh.</p></section>
  <section><h4>TAX · MOVE</h4><p><b>Tax</b> your city, or a rival city in a system you control, once per city per turn: gain that planet's resource. Taxing a rival also captures one of their envoys.<br><b>Move</b> any number of your ships to an adjacent system. Leaving your starport you may <b>Slipstream</b>: keep moving gate to gate until you enter a planet or a gate a rival controls.</p></section>
  <section><h4>INFLUENCE · SECURE</h4><p><b>Influence</b> places an envoy on any Council card.<br><b>Secure</b> takes a Council card where you have more envoys than each rival. Your envoys return, rivals' become your captives, and the Council refills.</p></section>
  <section><h4>CONTROL</h4><p>You control a system if you have more fresh ships there than each rival. Ties mean nobody does.</p></section>
  <section class="wide"><h4>BATTLE</h4><p>Pick a system with your ships and a rival there. Take up to one die per attacking ship (at most 6 of a type). Raid dice only if the defender has buildings there, or none anywhere.</p>
    ${diceRow()}
    <p>Resolve in order: <b>1</b> hit your own ships per self-hit · <b>2</b> any intercept: each fresh defending ship hits you once · <b>3</b> hits damage defending ships, then buildings · <b>4</b> building hits · <b>5</b> if a ship of yours survives, spend keys to raid resources and Syndicate cards by raid cost. Fresh pieces become damaged, damaged pieces are destroyed and become trophies.</p></section>
  <section><h4>END OF ROUND</h4><p>Whoever surpassed with the highest card takes the initiative, unless someone seized it. With no surpass and no seize it stays put.</p></section>
  <section><h4>END OF CHAPTER</h4><p>When hands run out, score each declared ambition: first place gains the high value of every marker there, second the low. A tie for first pays everyone tied the low value. You need at least one of the thing to qualify.</p></section>
  <section class="wide"><h4>AMBITIONS</h4><p>${AK.map((k) => `${amb(k)} ${AMBITIONS[k].counts.split(' (')[0]}`).join(' · ')}. Syndicate cards add to the ambition of their resource, like the resource itself.</p></section>`;
}

export function rulesHTML() {
  const pips = (s) => PIPS[s].slice(1).join(' ');
  const marker = (m) => `<tr><td>${m.front[0]} / ${m.front[1]}</td><td>${m.back[0]} / ${m.back[1]}</td></tr>`;
  return `
  <section><h4>THE GAME</h4>
    <p>Voidwake is a game of card-led conquest for 2 to 4 rival powers. Over as many as five <b>chapters</b> you play action cards to move fleets, build, tax, fight and win over the Council. You earn <b>renown</b> by being the best at the <b>ambitions</b> that were declared during the chapter.</p>
    <p>The game ends at the close of any chapter in which a power has reached the target (${WIN_AT[4]} renown with four players, ${WIN_AT[3]} with three, ${WIN_AT[2]} with two), or after the fifth chapter. The most renown wins. A tie goes to whoever sits earliest in turn order, counting from the initiative.</p></section>

  <section><h4>THE MAP</h4>
    <p>Six <b>sectors</b> ring a dead star. Each sector holds one <b>gate</b> and three <b>planets</b>. Each planet yields one resource and has one or two <b>building slots</b>.</p>
    <p><b>Adjacency.</b> A planet is next to its own sector's gate and to the planets beside it in the same sector. A gate is next to its three planets and to the gates of the two neighbouring sectors. Planets never link across a sector line: the only way from one sector to the next is gate to gate. On screen every legal step is a dotted pathway, and everything else is asteroid field.</p>
    <p><b>Control.</b> You control a system while you have more <b>fresh</b> ships there than each rival. Damaged ships do not count, and a tie means nobody controls it.</p></section>

  <section><h4>PIECES AND YOUR BOARD</h4>
    <p>Each power has 15 ships, 5 cities, 5 starports and 10 envoys. Ships and buildings are <b>fresh</b> or <b>damaged</b>. One hit damages a fresh piece, and one more destroys it.</p>
    <p><b>Resources</b> are ${['alloy', 'fuel', 'arms', 'artifact', 'psi'].map(res).join(', ')}, five tokens of each. You hold them in the slots on your board. Two slots are always open. Your cities sit on the rest: building your first city opens the third slot, your second opens the fourth, and your third opens the fifth and sixth. Your fourth city uncovers +2 renown, and your fifth +3 more, added whenever you win an ambition outright. If you ever hold more than your open slots, you choose what to keep.</p>
    <p><b>Trophies</b> are rival pieces you destroyed. <b>Captives</b> are rival envoys you captured.</p></section>

  <section><h4>SETUP</h4>
    <p>A setup card for the number of players names the sectors that are out of play and where each seat starts. Each power places 3 ships and a city in its first system, 3 ships and a starport in its second, and 2 ships in its third (with two players, 2 ships in each of two systems). You start with one resource for each of your first two systems.</p>
    <p>The action deck holds the cards numbered 2 to 6 in four suits. With four players the 1s and 7s are added. Everyone is dealt 6 cards. The Council shows 4 cards (3 with two players). One power holds the <b>initiative</b>. With two players, the power without it may throw in its first hand and draw six new cards.</p></section>

  <section><h4>TWO AND THREE PLAYERS</h4>
    <p>With three players two sectors are out of play, with four players one, and with two players two. A sector that is out of play is covered by a void veil: nothing can enter it, be built there or be taxed. The gates on either side of the covered stretch are joined by a path and count as adjacent.</p>
    <p>With two players the resources of the covered planets sit on the ambitions as a silent third power: they count toward ${amb('magnate')}, ${amb('curator')}, ${amb('seer')} and, for Arms, ${amb('conqueror')}. They can take first or second place away from you, and never score.</p></section>

  <section><h4>A ROUND</h4>
    <p>A chapter is a run of rounds. In each round every power that still holds cards takes one turn, starting with the initiative holder and going clockwise.</p>
    <h5>Leading</h5>
    <p>The initiative holder plays any card face up and takes one action for each <b>pip</b> on it. Instead of leading you may pass the initiative to the next power that has cards. If everyone with cards passes in a row, the chapter ends.</p>
    <h5>Following</h5>
    <p>Each other power plays one card in one of three ways.</p>
    <ul><li><b>Surpass.</b> A higher card of the lead suit, face up. You get all of its pips.</li>
      <li><b>Pivot.</b> A card of another suit, face up. You get one action from your own card's suit.</li>
      <li><b>Copy.</b> Any card, face down. You get one action from the lead card's suit.</li></ul>
    <h5>Seizing the initiative</h5>
    <p>When you follow, you may discard a second card face down to <b>seize</b> the initiative for the next round. Only one power may seize in a round. Surpassing with a 7 also seizes it, if nobody has yet.</p>
    <h5>End of the round</h5>
    <p>The initiative goes to whoever seized it. Otherwise it goes to whoever surpassed with the highest card. Otherwise it stays where it is. Played cards are discarded and a new round begins.</p></section>

  <section><h4>ACTION CARDS</h4>
    <table><tr><th>Suit</th><th>Actions</th><th>Pips on 1 to 7</th></tr>
      ${Object.keys(SUITS).map((s) => `<tr><td>${suit(s)}</td><td>${SUITS[s].actions.map((a) => a[0].toUpperCase() + a.slice(1)).join(', ')}</td><td>${pips(s)}</td></tr>`).join('')}</table>
    <p>Low numbers act more, high numbers win the initiative. Each number also names the ambition it can declare: 2 ${amb('magnate')}, 3 ${amb('despot')}, 4 ${amb('conqueror')}, 5 ${amb('curator')}, 6 ${amb('seer')}. A 7 can declare any of them and a 1 none.</p></section>

  <section><h4>THE PRELUDE</h4>
    <p>After you play your card and before your first pip, you may spend resources from your board. Each one gives an extra action or opens one up, and the token returns to the supply.</p>
    <ul>${Object.entries(RESOURCE_PRELUDE).map(([r, t]) => `<li>${res(r)}: ${t}.</li>`).join('')}</ul>
    <p>Syndicate cards and Legacies whose text begins with Prelude are used at this time as well. Once you spend a pip the prelude is over.</p></section>

  <section><h4>THE ACTIONS</h4>
    <h5>Tax</h5><p>Choose one of your cities, or a rival's city in a system you control. Gain one resource of that planet's type from the supply. Taxing a rival's city also captures one of that rival's envoys. A city can be taxed once per turn.</p>
    <h5>Build</h5><p>Build a city or a starport in an open slot on a planet where you already have a ship or a building. Or build one ship at one of your starports, once per starport per turn. Whatever you build arrives damaged if a rival controls that system.</p>
    <h5>Repair</h5><p>Turn one of your damaged ships or buildings fresh.</p>
    <h5>Move</h5><p>Move any number of your ships from one system to an adjacent system. If the move starts in a system with one of your starports, the ships may <b>Slipstream</b>: after entering a gate that no rival controls they may move again, and again, until they enter a planet or a gate a rival controls.</p>
    <h5>Influence</h5><p>Place one envoy from your board on any Council card.</p>
    <h5>Secure</h5><p>Take a Council card on which you have more envoys than each rival. Your envoys come home and every rival envoy on it becomes your captive. A <b>Syndicate</b> card stays in front of you: it counts as one resource of its suit toward ambitions and gives you its ability. A <b>Signal</b> card takes effect once and leaves. The Council then refills from its deck.</p>
    <h5>Battle</h5><p>See the next section.</p></section>

  <section><h4>BATTLE</h4>
    <p>Choose a system where you have ships and a rival has ships or buildings, and name that rival as the defender. Take up to one die for each of your ships there, in any mix, with at most six of one type. You may take <b>raid</b> dice only if the defender has a building in that system, or has no buildings anywhere on the map.</p>
    ${diceRow()}
    <p><b>Skirmish</b> dice are safe and hit half the time. <b>Assault</b> dice hit hard but can damage you and invite an intercept. <b>Raid</b> dice hit buildings and roll keys.</p>
    <p>Roll, then resolve the symbols in this order.</p>
    <ol><li><b>Self-hits.</b> Each one hits one of your attacking ships.</li>
      <li><b>Intercept.</b> If you rolled at least one, every fresh defending ship hits you once. More than one intercept changes nothing.</li>
      <li><b>Hits.</b> Each one hits a defending ship. Once no defending ships are left, hits fall on the defender's buildings.</li>
      <li><b>Building hits.</b> Each one hits one of the defender's buildings there.</li>
      <li><b>Keys.</b> If at least one of your ships is still in the system, spend keys to raid.</li></ol>
    <p>The attacker decides how hits are spread: damage fresh pieces first, or finish off damaged ones. A destroyed piece becomes a trophy for the side that destroyed it.</p></section>

  <section><h4>RAIDING</h4>
    <p>Each key is spent once. You may steal a resource from the defender's board by paying the raid cost of the slot it sits in, from the leftmost slot to the rightmost: ${SLOT_RAID_COST.join(', ')} keys. You may steal a Syndicate card by paying the raid cost printed on it. Keep raiding while you have keys and something you can afford.</p></section>

  <section><h4>DESTROYING A CITY</h4>
    <p>If you destroy a city you take <b>Infamy</b> for that planet's resource. Discard every resource of that type you hold and every Syndicate card of that suit, and set one of your envoys aside on that Infamy space for the rest of the game. While you have Infamy for a resource you cannot spend that resource in your prelude.</p>
    <p>If the city was a rival's, you then <b>plunder the Council</b>: take one Council card that has that rival's envoys on it. Every rival envoy on the card becomes your trophy.</p>
    <p>A power with no ships and no starports on the map at the end of its turn places 3 fresh ships in any gate.</p></section>

  <section><h4>AMBITIONS AND SCORING</h4>
    <p>When you <b>lead</b>, before taking actions, you may declare the ambition your card names, as long as no ambition has been declared this round and a marker is free. Put the most valuable free marker on that ambition. Your lead card then counts as a 0, so any card of its suit can surpass it. An ambition can be declared more than once and its markers add up.</p>
    <table><tr><th>Ambition</th><th>Counts</th></tr>${AK.map((k) => `<tr><td>${amb(k)}</td><td>${AMBITIONS[k].counts}</td></tr>`).join('')}</table>
    <p>Anyone can win an ambition, not only the power that declared it.</p>
    <table><tr><th>Marker, first / second</th><th>Flipped side</th></tr>${MARKERS.map(marker).join('')}</table>
    <p>At the end of the chapter each declared ambition is scored. The power with the most takes <b>first place</b> and gains the first value of every marker there, plus its city bonus. The power with the next most takes <b>second place</b> and gains the second values. You need at least one to place at all. If powers tie for first, each of them gains the second-place value and nobody else scores. If powers tie for second, none of them score.</p></section>

  <section><h4>END OF A CHAPTER</h4>
    <p>The chapter ends when a round finishes with every hand empty, or when everyone holding cards passes the initiative in a row. After scoring:</p>
    <ul><li>If ${amb('conqueror')} was scored, all trophies go back to their owners. If ${amb('despot')} was scored, all captives go home.</li>
      <li>All markers come back. The weakest marker that is still on its starting side flips to its stronger side.</li>
      <li>If nobody has won, every action card is gathered and shuffled, and each power is dealt 6 new cards. The initiative stays where it was.</li></ul></section>

  <section><h4>LEADERS AND LEGACIES</h4>
    <p>The host can turn each of these on in the lobby. They are drafted before the first chapter: one more Leader and one more Legacy than there are players are laid out, and in reverse turn order each power takes one card at a time until it has one of each.</p>
    <p>A <b>Leader</b> replaces your starting pieces and resources with its own and gives you two or three standing abilities, usually one gift and one burden. A <b>Legacy</b> is a lasting ability card. Card text always wins over these rules. Hover any card on the table to read it in full.</p></section>`;
}
