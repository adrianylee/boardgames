export const RULES_HTML = `
<div class="rules">
  <p><b>Goal.</b> Work together to discover cures for the four diseases (blue, yellow, black, red) before the world falls apart. Everyone wins or loses together.</p>
  <h3>You lose if</h3>
  <ul>
    <li>the 8th outbreak happens,</li>
    <li>you need to place a disease cube and none of that colour are left in the supply, or</li>
    <li>a player must draw from the player deck and it has too few cards.</li>
  </ul>
  <h3>On your turn</h3>
  <ol>
    <li><b>Do 4 actions</b> (any mix, repeats allowed).</li>
    <li><b>Draw 2 player cards.</b> Epidemic cards trigger an epidemic. If your hand goes over 7, discard down to 7 (Event cards can be played instead).</li>
    <li><b>Infect cities.</b> Flip as many infection cards as the infection rate shows and add one cube of that city's colour to each.</li>
  </ol>
  <h3>Actions</h3>
  <ul>
    <li><b>Drive or ferry</b> to a connected city.</li>
    <li><b>Direct flight</b> by discarding the card of the city you fly to.</li>
    <li><b>Charter flight</b> by discarding the card of the city you are in, to fly anywhere.</li>
    <li><b>Shuttle flight</b> between two research stations.</li>
    <li><b>Build a research station</b> by discarding the card of your current city (up to 6 stations).</li>
    <li><b>Treat disease</b> by removing 1 cube from your city (all cubes of a colour if it is cured).</li>
    <li><b>Share knowledge</b> by giving or taking the card of the city you both stand in.</li>
    <li><b>Discover a cure</b> at a research station by discarding 5 city cards of one colour.</li>
  </ul>
  <h3>Epidemics</h3>
  <ol>
    <li><b>Increase.</b> The infection rate marker moves up one space.</li>
    <li><b>Infect.</b> Draw the bottom infection card and put 3 cubes on that city. If it already has cubes, add up to 3 and it outbreaks.</li>
    <li><b>Intensify.</b> Shuffle the infection discard pile and put it back on top of the infection deck.</li>
  </ol>
  <h3>Outbreaks</h3>
  <p>A city with 3 cubes that must gain another does not take it. It outbreaks instead: the outbreak marker moves up one and every connected city gains 1 cube of that colour. A city can outbreak only once per chain.</p>
  <h3>Cures and eradication</h3>
  <p>A cured disease stays on the board, but its cubes are easier to treat. When a cured disease has no cubes left on the board, it is eradicated and that colour never infects again. Cure all four to win.</p>
  <h3>Event cards</h3>
  <p>Event cards can be played by anyone, at any time, and do not use an action.</p>
</div>`;
