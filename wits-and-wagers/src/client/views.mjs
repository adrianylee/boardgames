import { BASE_VALUE, chipCounts, compareCash } from '../game/money.mjs';
import { drawingMarkup } from './drawing.mjs';

export const colors = [
  ['Coral', '#ff755e'], ['Orange', '#ff8b24'], ['Gold', '#edac00'], ['Lemon', '#f7e94c'],
  ['Chartreuse', '#b4dd2e'], ['Fern', '#53c34a'], ['Emerald', '#0dae70'], ['Teal', '#049b9c'],
  ['Mint', '#62e1b0'], ['Cyan', '#39cbe9'], ['Sky', '#6bb9fb'], ['Blue', '#3479ee'],
  ['Indigo', '#5553d4'], ['Violet', '#a759e5'], ['Lavender', '#b993f2'], ['Magenta', '#d63b9c'],
  ['Rose', '#f065a8'], ['Peach', '#ffaf82'], ['Copper', '#c86e38'], ['Slate', '#738fa4'],
];
export const paint = (index) => colors[index]?.[1] ?? '#7e9988';
const fmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 10 });
export const number = (n) => fmt.format(n);
export function answerValue(value, unit) {
  const label = unit?.trim();
  const formatted = /^(year|years? ad|years? bc)$/i.test(label ?? '') ? String(value) : number(value);
  return label === '%' ? formatted + '%' : formatted;
}
export const cash = (n) => '$' + number(typeof n === 'string' ? BigInt(n) : n);
export const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]);
export const initials = (name) => name.trim().split(/\s+/u).slice(0, 2).map((part) => [...part][0]).join('').toLocaleUpperCase();
export const getPlayer = (s, id) => s.players.find((p) => p.id === id);
const iconPaths = {
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  sound: '<path d="M4 9h4l5-4v14l-5-4H4zM16 9c2 2 2 4 0 6m2-8c3 3 3 7 0 10"/>',
  mute: '<path d="M4 9h4l5-4v14l-5-4H4zM17 10l4 4m0-4-4 4"/>',
  moon: '<path d="M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2m0-14-2 2M7 17l-2 2"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.4 9a2.6 2.6 0 1 1 4 2.2c-1 .7-1.4 1.3-1.4 2.3m0 3h.01"/>',
  exit: '<path d="M12 4H5v16h7m0-8h9m-4-4 4 4-4 4"/>',
};
const icon = (name) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + iconPaths[name] + '</svg>';
function iconButton(action, image, label, extra = '') {
  return '<button type="button" class="icon" data-action="' + action + '" aria-label="' + label + '" title="' + label + '"' + extra + '>' + icon(image) + '</button>';
}

export function header(state, theme, muted) {
  return `<div class="top"><div class="branding"><img src="/favicon.svg" width="28" height="28" alt=""><span class="wordmark">Wits <i>&amp;</i> Wagers</span></div>
    <nav aria-label="Game controls">
    ${state ? `<button class="room-code" data-action="invite" title="Copy invite link" aria-label="Copy invite link for room ${state.code}">${state.code}${icon('copy')}</button>` : ''}
    ${iconButton('theme', theme === 'dark' ? 'sun' : 'moon', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode', ` data-party-setting="Dark mode" data-party-group="Theme" aria-pressed="${theme === 'dark'}"`)}
    ${iconButton('sound', muted ? 'mute' : 'sound', muted ? 'Turn sound on' : 'Mute sound', ` data-party-setting="Sound" aria-pressed="${!muted}"`)}
    ${iconButton('rules', 'help', 'How to play')}${state ? iconButton('exit', 'exit', 'Exit lobby') : ''}</nav></div>`;
}

export function face(label, color, extraClass = '') {
  return `<span aria-hidden="true" class="chip-face ${extraClass}" style="--chip:${color}"><b>${esc(label)}</b></span>`;
}

// Every chip value has one colour, shared by the table chips and the arena canvas.
export const chipStyles = {
  100: { color: '#fff9e8', ink: '#171722', label: '$100' },
  500: { color: '#ff434f', ink: '#171722', label: '$500' },
  2500: { color: '#343944', ink: '#ffffff', label: '$2500' },
  5000: { color: '#8a4de8', ink: '#ffffff', label: '$5k' },
  10000: { color: '#0b9c86', ink: '#ffffff', label: '$10k' },
  25000: { color: '#ffb31f', ink: '#171722', label: '$25k' },
};
function chipFace(value) {
  const { color, ink, label } = chipStyles[value];
  return `<span aria-hidden="true" class="chip-face denom denom-${value}${ink === '#ffffff' ? '' : ' denom-pale'}" style="--chip:${color};--chip-ink:${ink}"><b>${label}</b></span>`;
}

export function pile(amount, limit = 4) {
  return chipCounts(amount).filter(({ count }) => count).map(({ value, count }) => {
    const layers = Math.min(limit, count);
    return `<span class="denom-pile" title="${number(typeof count === 'string' ? BigInt(count) : count)} × ${cash(value)}" aria-hidden="true">${Array.from({ length: layers },
      (_, i) => `<span class="pile-layer" style="--level:${i}">${chipFace(value)}</span>`).join('')}
      <small>${number(typeof count === 'string' ? BigInt(count) : count)}</small></span>`;
  }).join('');
}

export function stack(extra, index, player) {
  const layers = chipCounts(extra).flatMap(({ value, count }) => Array.from({ length: Math.min(4, count) }, () => value));
  return `<span class="stack-pieces" aria-hidden="true">${layers.map((value, level) =>
    `<span class="stack-layer" style="--level:${level}">${chipFace(value)}</span>`).join('')}
    <span class="stack-layer top-chip" style="--level:${layers.length}">${face(index + 1, paint(player.color))}</span></span>`;
}

export function entry(code) {
  return `<section class="entry"><div class="entry-copy"><h1>Take a seat.</h1><p>Guess a number. Bet on the best guess.</p><p>2–20 players</p></div>
  <form id="entry-form" class="panel entry-form"><div class="mode" aria-label="Room action">
    <button type="button" data-action="mode" data-mode="create" aria-pressed="${!code}">Create room</button>
    <button type="button" data-action="mode" data-mode="join" aria-pressed="${!!code}">Join room</button>
  </div>
  <label>Your name <input name="name" maxlength="24" required autocomplete="nickname" placeholder="Player name"></label>
  <label id="code-field" ${code ? '' : 'hidden'}>Room code <input name="code" inputmode="text" autocomplete="off" autocapitalize="characters" maxlength="4" pattern="[A-Za-z]{4}" value="${esc(code)}"></label>
  <p id="entry-error" class="error" role="alert"></p><button id="entry-submit" class="primary" type="submit">${code ? 'Join room' : 'Create room'}</button>
  </form></section>`;
}

export function colorChoices(selected, unavailable) {
  return colors.map(([name, color], i) => `<button type="button" class="swatch" data-action="color" data-color="${i}"
    aria-pressed="${i === selected}" aria-label="${name}${unavailable.includes(i) ? ' (taken)' : ''}" title="${name}${unavailable.includes(i) ? ' (taken)' : ''}"
    ${unavailable.includes(i) ? 'disabled' : ''}>${face(i === selected ? '✓' : '', color)}</button>`).join('');
}

export function roster(s) {
  const sorted = [...s.players].sort((a, b) => compareCash(b.bank, a.bank));
  const authors = new Set(s.board.find((card) => card.id === s.result?.winningSlotId)?.authors ?? []);
  const changes = new Map(s.result?.results.map((result) => [result.id, BigInt(result.change)]));
  return `<section class="roster panel"><div class="roster-heading"><h2>At the table</h2>
    <button type="button" class="roster-nudge" data-action="nudge" ${s.phase === 'reveal' && s.players.some((p) => p.id !== s.me && p.online && p.active && !p.ready) ? '' : 'disabled'}>Nudge</button></div>
    <ol>${sorted.map((p) => `<li class="${authors.has(p.id) ? 'winning-author' : ''}" style="--player:${paint(p.color)}" data-player="${esc(p.id)}">
      <span class="seat-dot" aria-hidden="true">${esc(initials(p.name))}</span><span class="seat-name">${esc(p.name)}
      ${p.id === s.me ? '<small> (you)</small>' : ''}${p.slogan ? ` <span class="slogan">${esc(p.slogan)}</span>` : ''}<small class="player-status">${p.left ? 'Left' : !p.online ? 'Offline' :
        s.phase === 'lobby' && p.id === s.hostId ? 'Host' : s.phase === 'choose' && p.id === s.pickerId ? 'Picking' :
        !p.active && s.phase !== 'lobby' && s.phase !== 'finished' ? 'Next round' :
        s.phase === 'guess' && p.guessed ? 'Guessed' : s.phase === 'reveal' && p.ready ? 'Ready' : ''}</small></span>
      <span class="score">${cash(p.bank)}${s.phase === 'bet' ? ` <small>(${cash(p.risk)})</small>` : ''}
      ${changes.has(p.id) ? `<small class="round-change ${changes.get(p.id) > 0n ? 'profit' : changes.get(p.id) < 0n ? 'loss' : 'even'}">${changes.get(p.id) < 0n ? '−' : '+'}${cash(String(changes.get(p.id) < 0n ? -changes.get(p.id) : changes.get(p.id)))}</small>` : ''}</span>
      ${authors.has(p.id) ? '<span class="sr-only">Wrote the winning guess</span>' : ''}
    </li>`).join('')}</ol></section>`;
}

const weightLabel = (key) => ({ medium: 'Normal', easy: 'Easy', hard: 'Hard' }[key] ?? key);
function weightFields(settings, group, label) {
  const entries = Object.entries(settings[group]);
  const total = entries.reduce((sum, [, value]) => sum + value, 0);
  return `<fieldset class="weight-fields"><legend>${label}</legend><div class="weight-grid">${entries.map(([key, value]) =>
    `<label>${weightLabel(key)} <output>${(100 * value / total).toFixed(0)}%</output>
      <input name="${group}.${key}" type="range" min="0" max="100" step="1" value="${value}" data-weight="${group}"></label>`).join('')}</div></fieldset>`;
}

export function lobby(s) {
  const host = s.me === s.hostId;
  return `<section class="lobby panel"><h1>Room ${s.code}</h1><p>Share the room code or invite link to bring players to the table.</p>
    <button data-action="invite">Copy invite link</button>
    <fieldset class="lobby-colors"><legend>Choose your chip color</legend><div id="colors" class="colors"></div><p id="color-note" class="muted"></p></fieldset>
    <form id="settings"><fieldset class="settings-lock" ${host ? '' : 'disabled'} style="border:0;padding:0;margin:0;min-width:0"><fieldset><legend>Game settings${host ? '' : ' (the host sets these)'}</legend><div class="settings-fields">
      <label>Rounds <input name="rounds" type="number" min="1" max="60" required value="${s.settings.rounds}"></label>
      <label>Guess seconds <input name="guessSeconds" type="number" min="15" max="180" required value="${s.settings.guessSeconds}"></label>
      <label>Bet seconds <input name="betSeconds" type="number" min="15" max="180" required value="${s.settings.betSeconds}"></label>
      <label>Question choices <select name="questionChoices">${[2,3,4].map((n) => `<option value="${n}" ${n === s.settings.questionChoices ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      </div><label class="auto-rounds"><input name="autoRounds" type="checkbox" ${s.settings.autoRounds ? 'checked' : ''}> Set rounds to twice the player count</label>
      <label class="auto-rounds"><input name="pvp" type="checkbox" aria-describedby="pvp-note" ${s.settings.pvp ? 'checked' : ''}> PVP brawl for the betting mats</label></fieldset>
      <p class="muted">Adjust relative weights. Percentages are targets; the table still gets a variety of choices.</p>
      ${weightFields(s.settings, 'categories', 'Question mix')}${weightFields(s.settings, 'difficulties', 'Difficulty mix')}
      </fieldset></form>
    ${host ? `<button form="settings">Save settings</button>
      <button class="primary" id="start" data-action="start">Start game</button><p id="lobby-status" class="muted"></p>` : '<p>Waiting for the host to start.</p>'}
      <p id="pvp-note" class="pvp-note" ${s.settings.pvp ? '' : 'hidden'}><b>PVP is on.</b> Your one worker carries your chips to the mats and brawls for a spot. Each betting round opens with 5 seconds to load chips, and every player starts in a random bay.
      WASD moves, left click punches, and right click pings a target every player sees. Grab a bolt to sprint, a red fist for 3 stunning punches, or a blue freeze gun that left click fires at the cursor.</p>
    </section>`;
}

export function phaseBar(s) {
  const stages = [['choose', 'Pick'], ['guess', 'Guess'], ['bet', 'Bet'], ['reveal', 'Reveal']];
  return `<div class="phase-bar"><span class="round-label">Round ${s.round} of ${s.settings.rounds}</span>
    <ol aria-label="Round phases">${stages.map(([key, title]) => `<li ${(s.phase === key || key === 'reveal' && s.phase === 'finished') ? 'aria-current="step"' : ''}>${title}</li>`).join('')}</ol>
    </div>`;
}

export function questionBand(s) {
  return `<div class="question-band"><div class="bank" id="bank"><img src="/table-bank.webp" width="100" height="72" alt=""><span>Bank</span></div>
    <div class="question-copy">${s.question ? `<p class="eyebrow">${esc(s.question.category)}</p><h1>${esc(s.question.prompt)}</h1>` :
      `<h1>${s.me === s.pickerId ? 'Pick the next question' : `Waiting for ${esc(getPlayer(s, s.pickerId)?.name ?? 'the picker')}`}</h1>`}</div></div>`;
}

export function plaqueHeading(value, name, unit) {
  return `<div class="plaque-heading"><strong class="card-value" title="${esc(answerValue(value, unit))}">${esc(answerValue(value, unit))}</strong><span class="authors">${esc(name)}</span></div>`;
}

export function slotView(card, s) {
  const odds = `<div class="odds">Pays ${card.odds}:1</div>`;
  if (card.empty || s.phase === 'choose' || s.phase === 'guess') return `<div class="mat-column"><article class="answer empty" aria-label="Empty ${card.odds} to 1 slot">
    <div class="card-content"><span class="empty-dash" aria-hidden="true">–</span></div></article>${odds}</div>`;
  const players = card.authors.map((id) => getPlayer(s, id)).filter(Boolean);
  const colors = players.map((p) => paint(p.color));
  const band = colors.length > 1 ? 'linear-gradient(90deg,' + colors.map((color, i) =>
    color + ' ' + (i / colors.length * 100) + '% ' + ((i + 1) / colors.length * 100) + '%').join(',') + ')' : colors[0] ?? '#91aa9a';
  const special = card.value === null;
  return `<div class="mat-column"><article class="answer ${special ? 'special' : ''}" data-slot="${card.id}" aria-label="${special ? 'All guesses too high' : esc(answerValue(card.value, s.question?.unit))}" tabindex="0" style="--answer-edge:${band};--answer-color:${colors[0] ?? '#91aa9a'}">
    <div class="card-content">${special ? '<div class="card-value">All guesses too high</div>' : `<div class="plaque-stack">
      ${players.map((p) => `<div class="answer-plaque" style="--plaque:${paint(p.color)}">${plaqueHeading(card.value, p.name, s.question?.unit)}
      <div class="drawing-zone">${s.drawings?.[p.id] ? drawingMarkup(s.drawings[p.id]) : ''}</div></div>`).join('')}</div>`}</div>
    <div class="placed-stacks"></div>
    <div class="card-controls"><div class="place-buttons">${[0, 1].map((i) =>
      `<button type="button" data-action="place" data-chip="${i}" data-target="${card.id}" aria-label="Place chip ${i + 1} on ${special ? 'all guesses too high' : esc(number(card.value))}">${i + 1}</button>`).join('')}</div>
      </div></article>${odds}<div class="slot-sliders"></div></div>`;
}

export function slider(index, player) {
  const node = document.createElement('div');
  node.className = 'wager-control';
  node.dataset.index = index;
  node.style.setProperty('--player', paint(player.color));
  node.innerHTML = `<span class="wager-target"></span><div class="slider-label"><button type="button" class="base-chip" draggable="true" data-action="select-chip" data-chip="${index}" aria-label="Select chip ${index + 1}, worth $100" aria-pressed="false">${face(index + 1, paint(player.color))}</button>
    <label for="extra-${index}"><span class="sr-only">Chip ${index + 1} extra wager</span><output>$0</output></label>
    <button type="button" class="unplace" data-action="unplace" data-chip="${index}" aria-label="Return chip ${index + 1} to tray" hidden>↶</button></div>
    <div class="range-wrap"><span class="range-track"><span class="range-open"></span><span class="range-fill"></span></span><span class="range-thumb" aria-hidden="true"></span>
      <input type="range" id="extra-${index}" min="0" max="100" step="100" value="0"></div>`;
  return node;
}

export function rulesContent() {
  return `<div class="dialog-head"><h2 id="rules-title">How to play</h2><button data-action="close-rules" aria-label="Close rules">×</button></div>
    <ol class="how-to">
    <li><b>Pick and guess.</b> The picker chooses one of the offered questions. Everyone estimates the answer. Closest without going over wins.</li>
    <li><b>Bet.</b> Submit a guess to qualify. Place either or both numbered $100 chips before the timer ends. Click 1 or 2 on a card, or drag a chip onto it. Add cash with the slider in $100 steps. Extra cash follows its numbered chip when you move it.</li>
    <li><b>Reveal.</b> The closest eligible guess pays the odds on its card. If all guesses are high, the far-left slot pays the highest odds. Winners keep their extra stake and earn profit on the full bet. Losing bets forfeit only their extra cash. Your numbered chips always return. Each person who wrote the winning guess earns $300.</li>
    <li><b>Continue.</b> Everyone connected and playing the round clicks Ready. The picker rotates, and the highest cash balance wins when the final answer is revealed. The lobby reopens when everyone connected clicks Play again.</li>
    <li><b>PVP (a lobby option).</b> Betting becomes a brawl. Your one worker is your $100 chip, and each round it starts in a random bay on the bottom row. Each round opens with 5 seconds to load your chips and plan while the worker stands still, and FIGHT tells you when it may leave the bay. The slider shows only while the worker is in the bottom start row, so load before you walk out. Then walk it onto a mat. WASD moves, left click punches, and right click drops a ping every player sees, so you can call out a rival to gang up on (a tap moves the worker on touch). A punch stuns a rival, and two hits within a second make it drop a chip that anyone can walk over to take. A worker on a mat cannot be stunned, only shoved. When the timer ends, a worker on a mat is a bet and any other worker spills its chips on the floor for later rounds.</li>
    <li><b>PVP power-ups.</b> Walk over one to take it. The yellow bolt is a 3 second sprint at triple speed. The red fist gives blue, crackling fists: the next 3 punches that land each fully stun and drop a chip, and on a mat they knock the defender twice as far. The blue gun makes the worker's next attack a freeze shot that flies in a straight line: left click fires it at the cursor. A frozen worker cannot move or act for 3 seconds and drops a chip on every hit. Mats block stuns and freezes, so a worker on a mat is only knocked back.</li>
    </ol>`;
}
