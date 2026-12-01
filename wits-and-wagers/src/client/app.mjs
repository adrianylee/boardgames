import '@fontsource-variable/dm-sans';
import '@fontsource/dm-serif-text/400.css';
import './style.css';
import './table.css';
import './refinements.css';
import { connectRoom, createRoom, joinRoom, normalizeCode, validCode } from './connection.mjs';
import { addCash, availableStake, BASE_VALUE, moneyValue } from '../game/money.mjs';
import { answerValue, cash, colorChoices, colors, entry, esc, face, getPlayer, header, lobby, paint,
  phaseBar, pile, plaqueHeading, questionBand, roster, rulesContent, slider, slotView, stack } from './views.mjs';
import { playReveal, sound, unlockAudio } from './motion.mjs';
import { matSlots } from '../game/mat.mjs';
import { attachDrawing, drawingViewBox } from './drawing.mjs';
import { buttonFeedback, confetti, playClip, reduced, setTicking, shake } from './feedback.mjs';
import './arena.css';
import { arenaMarkup, mountArena } from './arena-view.mjs';
import { BET_SECONDS } from '../game/rules.mjs';

const main = document.querySelector('#main');
const top = document.querySelector('#header');
const notice = document.querySelector('#notice');
const rules = document.querySelector('#rules');
const exit = document.querySelector('#exit');
const read = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key, value) => { try { localStorage.setItem(key, value); } catch {} };
const preferred = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
let theme = read('wits.theme') ?? preferred;
let muted = read('wits.muted') === 'true';
let connection;
let state;
let phaseKey;
let connectionStatus;
let clockOffset = 0;
let noticeTimer;
let mode = 'create';
let chatDraft = '';
let touchDrag;
let draft = null;
let selectedChip = 0;
let draggedChip = null;
let sent = 0;
let betTimer;
let sliderNodes = [];
let stackSignatures = new Map();
let reactionCursor = null;
let counterTimer;
let readyRequested = false;
let arena = null;

rules.innerHTML = rulesContent();
exit.innerHTML = '<div class="dialog-head"><h2 id="exit-title">Leave the table?</h2></div><p>Your seat and color will become available.</p><div class="dialog-actions"><button data-action="cancel-exit" autofocus>Stay</button><button data-action="leave" class="primary">Leave room</button></div>';
document.documentElement.dataset.theme = theme;

function message(text, persistent = false) {
  clearTimeout(noticeTimer);
  notice.textContent = text;
  if (text && !persistent) noticeTimer = setTimeout(() => { notice.textContent = ''; }, 4200);
}

function renderHeader() {
  const active = document.activeElement?.dataset?.action;
  top.innerHTML = header(state, theme, muted);
  if (active) top.querySelector('[data-action="' + active + '"]')?.focus();
}

function inviteCode() {
  const url = new URL(location.href);
  return normalizeCode(url.searchParams.get('room') ?? '');
}

function seat() {
  try {
    const saved = JSON.parse(sessionStorage.getItem('wits.seat') ?? 'null');
    if (validCode(saved?.code ?? '') && /^[a-f0-9]{64}$/.test(saved?.token ?? '') && (!inviteCode() || inviteCode() === saved.code)) return saved;
  } catch {}
  return null;
}

function updateUrl(code = '') {
  const url = new URL(location.href);
  if (code) url.searchParams.set('room', code);
  else url.searchParams.delete('room');
  history.replaceState(null, '', url);
}

function closeArena() {
  arena?.destroy();
  arena = null;
  document.body.classList.remove('pvp-live');
}

function showHome(code = '') {
  closeArena();
  connection?.disconnect();
  connection = null;
  state = null;
  phaseKey = null;
  reactionCursor = null;
  setTicking(0);
  chatDraft = '';
  mode = code ? 'join' : 'create';
  renderHeader();
  main.innerHTML = entry(code);
}

function renderColors() {
  const node = document.querySelector('#colors');
  if (!node || !state) return;
  const selected = getPlayer(state, state.me).color;
  const taken = state.players.filter((p) => p.id !== state.me && !p.left).map((p) => p.color);
  const html = colorChoices(selected, taken);
  if (node.innerHTML === html || node.dataset.colors === html) return;
  const focused = document.activeElement?.dataset?.color;
  node.dataset.colors = html;
  node.innerHTML = html;
  document.querySelector('#color-note').textContent = colors[selected][0] + ' selected.';
  if (focused !== undefined) node.querySelector('[data-color="' + focused + '"]')?.focus();
}

function switchMode(next) {
  const form = document.querySelector('#entry-form');
  if (!form || mode === next) return;
  mode = next;
  form.querySelectorAll('[data-mode]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.mode === mode)));
  const field = document.querySelector('#code-field');
  field.hidden = mode !== 'join';
  field.querySelector('input').required = mode === 'join';
  document.querySelector('#entry-submit').textContent = mode === 'join' ? 'Join room' : 'Create room';
  document.querySelector('#entry-error').textContent = '';
}

function enterRoom(credentials) {
  try { sessionStorage.setItem('wits.seat', JSON.stringify(credentials)); } catch {}
  updateUrl(credentials.code);
  main.innerHTML = '<section class="panel connecting"><h1>Joining the table…</h1><button data-action="back-home">Back to room entry</button></section>';
  connection = connectRoom(credentials, {
    onState: onState,
    onArena: (frame) => arena?.frame(frame),
    onStatus(status) {
      connectionStatus = status;
      if (status === 'connected') {
        if (notice.dataset.connection) message('');
        delete notice.dataset.connection;
      } else if (status !== 'connecting') {
        notice.dataset.connection = 'true';
        const label = status === 'replaced' ? 'This seat is open in another tab.' : status === 'closed' ?
          'This room has closed.' : 'Connection lost. Reconnecting…';
        message(label, true);
      }
    },
  });
}

async function act(action) {
  if (!connection || connectionStatus !== 'connected') {
    message('Wait for the connection to the table.');
    return false;
  }
  try {
    await connection.action(action);
    return true;
  } catch (problem) {
    message(problem.message);
    return false;
  }
}

function numericGuess(value) {
  const raw = String(value ?? '').trim().replaceAll(',', '');
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(raw)) return null;
  const guess = Number(raw);
  return Number.isFinite(guess) && Math.abs(guess) <= 10 ** 15 ? guess : null;
}

function updatePlaque(s) {
  const holder = document.querySelector('#my-plaque');
  if (!holder || s.myGuess === null) return;
  if (!holder.firstElementChild) {
    const player = getPlayer(s, s.me);
    holder.innerHTML = `<section class="guess-plaque" style="--plaque:${paint(player.color)}" aria-label="Your submitted answer">
      ${plaqueHeading(s.myGuess, player.name, s.question.unit)}
      <div class="drawing-zone"><svg viewBox="${drawingViewBox}" preserveAspectRatio="none" aria-label="Draw on your plaque with the black pen"></svg></div></section>
      <div class="drawing-tools"><button type="button">Clear drawing</button><small>Your drawing appears when betting opens.</small></div>`;
    const round = s.round;
    attachDrawing(holder.querySelector('svg'), holder.querySelector('button'), s.myDrawing, (drawing) => {
      if (state?.round === round && state.phase === 'guess' && connectionStatus === 'connected') {
        void connection.action({ type: 'draw', round, drawing }).catch(() => {});
      }
    });
  }
  holder.querySelector('.card-value').textContent = answerValue(s.myGuess, s.question.unit);
}

function updateChat() {
  const log = document.querySelector('#chat-log');
  if (!log) return;
  const entries = state.chat ?? [];
  const signature = JSON.stringify(entries);
  if (signature === log.dataset.entries) return;
  const pinned = log.scrollHeight - log.clientHeight - log.scrollTop < 30;
  log.dataset.entries = signature;
  log.innerHTML = entries.map((entry) => `<li><b style="--player:${paint(entry.color)}">${esc(entry.name)}</b>
    <span>${esc(entry.text)}</span></li>`).join('');
  if (pinned) log.scrollTop = log.scrollHeight;
}

function guessPanel(s) {
  const me = getPlayer(s, s.me);
  return `<form id="guess-form" class="guess-form"><label>Your estimate <span class="muted">(${esc(s.question.unit)})</span>
    <input type="text" inputmode="decimal" autocomplete="off" name="guess" placeholder="Enter a number" value="${s.myDraft ?? s.myGuess ?? ''}" required></label>
    <button class="primary phase-action">${me.guessed ? 'Update guess' : 'Submit guess'}</button><p id="guess-status" role="status"></p></form>
    <div id="my-plaque"></div>`;
}

function choosePanel(s) {
  if (s.me !== s.pickerId) return '<p class="wait">The round begins when a question is chosen.</p>';
  return `<div class="choices">${s.choices.map((q, i) => `<button type="button" data-action="choose" data-choice="${i}">
    <span class="eyebrow">${esc(q.category)}</span><span>${esc(q.prompt)}</span></button>`).join('')}</div>`;
}

function revealPanel(s) {
  const outcome = s.result.results.find((r) => r.id === s.me);
  const winningNames = s.winners.map((id) => getPlayer(s, id)?.name).filter(Boolean);
  const source = s.result.source;
  const url = new URL(source.url);
  const sourceHref = url.protocol === 'https:' ? url.href : '#';
  const winners = s.phase === 'finished' ? `<p class="victory">${winningNames.length ?
    esc(winningNames.join(' & ')) + (winningNames.length === 1 ? ' wins!' : ' tie for the win!') : 'Game complete'}</p>` : '';
  return `<section class="reveal" aria-label="Round results">
    <span id="actual-answer" class="sr-only" role="status"></span>
    <div class="answer-result"><span class="eyebrow">Correct answer</span><strong aria-hidden="true"><span id="answer-count">0</span> <small>${s.question.unit === '%' ? '' : esc(s.question.unit)}</small></strong>
    <a href="${esc(sourceHref)}" target="_blank" rel="noopener noreferrer">Source · ${esc(source.publisher)}</a></div>
    <div class="outcome">${outcome ? `<span>${outcome.change > 0 ? '+' : outcome.change < 0 ? '−' : ''}${cash(outcome.change < 0 ? moneyValue(-BigInt(outcome.change)) : outcome.change)} this round</span>
       <small>${[outcome.profit && cash(outcome.profit) + ' won', outcome.lost && cash(outcome.lost) + ' lost',
       outcome.bonus && cash(outcome.bonus) + ' for writing the winning guess',
       outcome.brawl > 0 && cash(outcome.brawl) + ' grabbed in the brawl',
       outcome.brawl < 0 && cash(moneyValue(-BigInt(outcome.brawl))) + ' left on the arena floor'].filter(Boolean).join(' · ') || 'No change'}</small>` : ''}</div>
    ${winners}${s.phase === 'finished' ? '<button class="congratulate" data-action="congratulate">Congratulate</button>' : ''}</section>`;
}

function cashPanel(s) {
  return `<div id="my-cash" class="cash-panel"><span class="eyebrow">Your cash</span><strong id="cash-value">${cash(getPlayer(s, s.me).bank)}</strong>
    <div id="cash-piles" class="cash-piles"></div></div>`;
}

function game(s) {
  const cards = matSlots(s.board, s.roundSeats);
  const plaqueRows = Math.max(s.roundSeats, ...s.board.map((slot) => slot.authors.length));
  const board = `<section class="board" aria-label="Answer cards"${cards.length > 14 ? ' data-dense' : ''} style="--slots:${cards.length};--seats:${plaqueRows}">
    ${cards.map((card) => slotView(card, s)).join('')}</section>`;
  const tray = s.phase === 'bet' ? '<div class="tray"><div id="tray-sliders" aria-label="Unplaced chips"></div></div>' : '';
  return `<section class="game panel phase-${s.phase}${s.phase === 'bet' && getPlayer(s, s.me).guessed ? ' can-wager' : ''}">${phaseBar(s)}${questionBand(s)}<div class="felt">
    ${s.phase === 'choose' ? choosePanel(s) : ''}${s.phase === 'guess' ? guessPanel(s) : ''}${board}
    ${s.result ? revealPanel(s) : ''}${tray}</div><footer class="table-footer">${cashPanel(s)}${roundAction(s)}</footer></section>`;
}

function roundAction(s) {
  if (s.phase === 'bet') return '<span class="chip-base-note muted">Chip base value $100 each</span>';
  const content = {
    reveal: '<button id="ready" class="primary phase-action" data-action="ready" aria-live="polite" disabled>Ready to continue</button>',
    finished: '<button id="replay" class="primary phase-action" data-action="replay" aria-live="polite" disabled>Play again</button>',
  };
  return (s.phase === 'finished' || getPlayer(s, s.me).active) && content[s.phase]
    ? '<div id="lock-section">' + content[s.phase] + '</div>' : '';
}

function changeScreen(s) {
  document.querySelector('.winner-spotlight')?.remove();
  clearTimeout(betTimer);
  draft = null;
  sent = 0;
  readyRequested = false;
  sliderNodes = [];
  stackSignatures = new Map();
  selectedChip = 0;
  if (s.arena) {
    showArena(s);
    return;
  }
  closeArena();
  const priorFocus = document.activeElement;
  main.innerHTML = `<div class="table-layout">${s.phase === 'lobby' ? lobby(s) : game(s)}
    <aside id="sidebar" aria-label="Players and chat">${s.deadline === null ? '' : '<div class="round-clock panel"><div id="timer" role="timer" aria-label="Time remaining"></div></div>'}<div id="roster"></div>
      <form id="slogan-form" class="slogan-form"><label>Your slogan <input name="slogan" maxlength="48" value="${esc(getPlayer(s, s.me).slogan)}"></label><button>Save</button></form>
      <section class="chat panel" aria-label="Chat"><h2>Chat</h2><ol id="chat-log" role="log" aria-label="Messages"></ol>
      <form id="chat-form"><input name="message" aria-label="Chat message" maxlength="240" value="${esc(chatDraft)}" placeholder="Message the table" required><button>Send</button></form>
      </section></aside></div>`;
  if ((s.phase === 'bet' && getPlayer(s, s.me).guessed) || (s.result && s.myWagers.some(Boolean))) {
    draft = s.myWagers.map((w) => ({ slotId: w?.slotId ?? null, extra: w?.extra ?? 0, x: w?.x, y: w?.y }));
    sliderNodes = [0, 1].map((i) => slider(i, getPlayer(s, s.me)));
  }
  if (s.phase === 'bet' && !getPlayer(s, s.me).guessed) {
    main.querySelector('.tray').innerHTML = '<p>Submit a guess next round to bet.</p>';
  }
  if (priorFocus && !priorFocus.isConnected && priorFocus !== document.body) {
    main.focus({ preventScroll: true });
  }
}

// A PVP round keeps one arena on screen from the first step of betting to the end of the convoy.
function showArena(s) {
  if (arena?.round !== s.round) {
    closeArena();
    document.body.classList.add('pvp-live');
    main.innerHTML = arenaMarkup(s);
    arena = mountArena({ root: main, state: s, send: (input) => connection?.arenaInput(input), notify: message, isMuted: () => muted });
  }
  if (!s.result) return;
  const panel = main.querySelector('#pvp-reveal');
  panel.hidden = false;
  panel.innerHTML = revealPanel(s) + roundAction(s) +
    (s.phase === 'reveal' ? '<button type="button" class="roster-nudge" data-action="nudge">Nudge</button>' : '');
}

function onState(next) {
  const prev = state;
  state = next;
  clockOffset = next.serverNow - Date.now();
  const key = [next.round, next.phase, next.phase === 'choose' ? next.pickerId : '', next.phase === 'lobby' ? next.hostId : ''].join('/');
  const changed = key !== phaseKey;
  const previousRows = rosterPositions();
  if (!prev || prev.code !== next.code) renderHeader();
  if (changed) {
    const boardScroll = prev?.round === next.round ? main.querySelector('.board')?.scrollLeft : 0;
    phaseKey = key;
    changeScreen(next);
    if (boardScroll && main.querySelector('.board')) main.querySelector('.board').scrollLeft = boardScroll;
    if (prev && prev.phase !== next.phase && ['guess', 'bet'].includes(next.phase)) {
      sound(next.phase === 'guess' ? 'pick' : 'bet', muted);
      message(next.phase === 'guess' ? 'Guessing is open.' : next.arena ? 'Load your chips now: drag the slider and plan your target. The fight starts in 5 seconds.' : 'Betting is open.');
    }
  }
  arena?.update(next);
  updateRoster(previousRows);
  updateChat();
  updateCash();
  if (next.phase === 'lobby') updateLobby();
  if (next.phase === 'guess') {
    const status = document.querySelector('#guess-status');
    if (status) status.textContent = next.myGuess === null ? 'Your estimate submits when the timer ends.' : 'Saved: ' + answerValue(next.myGuess, next.question.unit);
    updatePlaque(next);
  }
  if (!arena && (next.phase === 'bet' || next.result)) paintBets();
  if (next.phase === 'reveal') updateReady();
  if (next.phase === 'finished') updateReplay();
  if (next.result && changed) playReveal(next, () => muted, prev?.phase === 'bet');
  handleReactions(next);
  updateClock();
}

function rosterPositions() {
  return new Map([...main.querySelectorAll('.roster [data-player]')].map((row) =>
    [row.dataset.player, row.getBoundingClientRect().top]));
}

function updateRoster(previous) {
  const sidebar = document.querySelector('#roster');
  if (!sidebar) return;
  const html = roster(state);
  if (sidebar.dataset.rendered === html) return;
  const focused = sidebar.contains(document.activeElement);
  const scroll = sidebar.querySelector('ol')?.scrollTop ?? 0;
  sidebar.dataset.rendered = html;
  sidebar.innerHTML = html;
  sidebar.querySelector('ol').scrollTop = scroll;
  if (focused) sidebar.querySelector('button')?.focus({ preventScroll: true });
  const next = rosterPositions();
  const beforeOrder = [...previous.keys()].filter((id) => next.has(id)).join(',');
  const nextOrder = [...next.keys()].filter((id) => previous.has(id)).join(',');
  if (beforeOrder === nextOrder) return;
  for (const row of sidebar.querySelectorAll('[data-player]')) {
    const offset = previous.get(row.dataset.player) - next.get(row.dataset.player);
    if (offset && !reduced()) row.animate([{ translate: '0 ' + offset + 'px' }, { translate: '0 0' }],
      { duration: 460, easing: 'cubic-bezier(.22,.8,.2,1)' });
  }
  sound('shuffle', muted);
}

function handleReactions(s) {
  const entries = s.reactions ?? [];
  const fresh = reactionCursor === null ? [] : entries.filter((event) => event.id > reactionCursor);
  reactionCursor = Math.max(reactionCursor ?? 0, ...entries.map((event) => event.id));
  for (const event of fresh) {
    if (event.type === 'congratulate') {
      const clip = event.clip ? 'confetti-pop' : 'confetti-pop-sound-effect';
      confetti(event.id, clip === 'confetti-pop-sound-effect');
      playClip(clip, .2, () => muted);
    } else if (event.senderId !== s.me) {
      message(event.name + ' nudged you');
      shake(main);
      sound('nudge', muted);
    }
  }
  const latest = entries.findLast((event) => event.type === 'congratulate' || event.senderId === s.me);
  const button = latest && main.querySelector('[data-action="' + latest.type + '"]');
  if (!button || button.dataset.counter === String(latest.id)) return;
  const age = Math.max(0, s.serverNow - latest.at);
  if (age >= 2000) return;
  button.dataset.counter = latest.id;
  button.querySelector('.nudge-counter')?.remove();
  const counter = document.createElement('span');
  counter.className = 'nudge-counter';
  counter.setAttribute('aria-hidden', 'true');
  counter.textContent = '×' + latest.count;
  counter.style.animationDelay = '-' + age + 'ms';
  button.append(counter);
  clearTimeout(counterTimer);
  counterTimer = setTimeout(() => counter.remove(), 2000 - age);
}

function updateReplay() {
  const button = document.querySelector('#replay');
  if (!button) return;
  const voted = getPlayer(state, state.me).replay;
  const online = state.players.filter((p) => p.online && !p.left);
  button.disabled = voted || !main.querySelector('.game')?.classList.contains('reveal-complete');
  button.textContent = voted ? online.filter((p) => p.replay).length + '/' + online.length + ' Ready' : 'Play again';
  button.classList.toggle('has-voted', voted);
}

function readSettings(form) {
  const data = new FormData(form);
  const settings = { autoRounds: data.has('autoRounds'), pvp: data.has('pvp'), categories: {}, difficulties: {} };
  for (const [name, value] of data) {
    const [group, key] = name.split('.');
    if (key) settings[group][key] = Number(value);
    else if (name !== 'autoRounds' && name !== 'pvp') settings[name] = Number(value);
  }
  return settings;
}

function updateWeightLabels(form, group) {
  const sliders = [...form.querySelectorAll('[data-weight="' + group + '"]')];
  const total = sliders.reduce((sum, input) => sum + Number(input.value), 0);
  for (const input of sliders) {
    const percent = total ? Math.round(100 * Number(input.value) / total) : 0;
    input.parentElement.querySelector('output').textContent = percent + '%';
    input.setAttribute('aria-valuetext', percent + '% of target mix');
  }
}

// A player who cannot change the settings sees the host's current values.
function showSettings(form, settings) {
  for (const name of ['rounds', 'guessSeconds', 'betSeconds', 'questionChoices']) form.elements[name].value = settings[name];
  form.elements.autoRounds.checked = settings.autoRounds;
  form.elements.pvp.checked = settings.pvp;
  for (const group of ['categories', 'difficulties']) {
    for (const [key, value] of Object.entries(settings[group])) form.elements[`${group}.${key}`].value = value;
    updateWeightLabels(form, group);
  }
}

function updateLobby() {
  renderColors();
  document.querySelector('#pvp-note').hidden = !state.settings.pvp;
  const start = document.querySelector('#start');
  const form = document.querySelector('#settings');
  if (!start) {
    if (form) showSettings(form, state.settings);
    return;
  }
  if (form.elements.autoRounds.checked) form.elements.rounds.value = Math.max(2, 2 * state.players.filter((p) => !p.left).length);
  updateWeightLabels(form, 'categories');
  updateWeightLabels(form, 'difficulties');
  const count = state.players.filter((p) => !p.left).length;
  start.disabled = count < 2;
  document.querySelector('#lobby-status').textContent = count < 2 ? 'One more player is needed.' : count + ' players ready to start.';
}

function updateCash() {
  const wallet = document.querySelector('#cash-value');
  if (!wallet) return;
  const me = getPlayer(state, state.me);
  const placedExtra = state.phase === 'bet' ? (draft ?? state.myWagers).reduce((sum, w) => addCash(sum, w?.extra ?? 0), 0) : 0;
  const available = availableStake(me.bank, placedExtra);
  wallet.textContent = cash(available);
  const coins = document.querySelector('#cash-piles');
  coins.setAttribute('aria-label', cash(available) + ' in cash chips');
  const content = pile(available);
  if (coins.dataset.amount !== String(available)) {
    coins.dataset.amount = available;
    coins.innerHTML = content;
  }
}

function updateClock() {
  const el = document.querySelector('#timer');
  if (!el || !state) { setTicking(0); return; }
  const remaining = state.deadline === null ? 0 : state.deadline - Date.now() - clockOffset;
  const player = getPlayer(state, state.me);
  const needsAction = (state.phase === 'choose' && state.pickerId === state.me) ||
    (state.phase === 'guess' && player?.active && !player.guessed) ||
    (state.phase === 'bet' && player?.guessed);
  setTicking(!muted && needsAction ? remaining : 0);
  const cap = state.phase === 'bet' && state.arena ? state.settings.betSeconds : Infinity;
  const seconds = state.deadline === null ? null : Math.min(cap, Math.max(0, Math.ceil((state.deadline - (Date.now() + clockOffset)) / 1000)));
  const value = seconds === null ? '' : Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  if (el.textContent !== value) el.textContent = value;
  el.closest('.round-clock').classList.toggle('urgent', remaining > 0 && remaining <= 5000);
}
setInterval(updateClock, 200);

function updateReady() {
  const button = document.querySelector('#ready');
  if (!button) return;
  const ready = getPlayer(state, state.me).ready;
  const players = state.players.filter((p) => p.active && p.online);
  if (ready || readyRequested) {
    button.dataset.waiting = 'true';
    button.disabled = true;
    button.textContent = ready ? players.filter((p) => p.ready).length + '/' + players.length + ' Ready' : 'Sending…';
    button.classList.toggle('has-voted', ready);
  }
}

function scatter(items) {
  let seed = 2166136261;
  for (const item of items) {
    for (const ch of item.id) seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619);
  }
  const ordered = items.map((item, i) => ({ item, rank: (Math.imul(i + 1, 2654435761) ^ seed) >>> 0 })).sort((a, b) => a.rank - b.rank);
  const columns = Math.ceil(Math.sqrt(ordered.length * 1.6));
  const rows = Math.ceil(ordered.length / columns);
  return ordered.map(({ item, rank }, i) => ({ ...item, x: ((i % columns + .5) / columns) * 82 + 9 + rank % 5 - 2,
    y: ((Math.floor(i / columns) + .5) / rows) * 68 + 21 + (rank >>> 9) % 9 - 4 }));
}

function paintBets() {
  const live = canBet();
  const bets = state.placed;
  const cards = [...document.querySelectorAll('[data-slot]')];
  for (const card of cards) {
    const slot = card.dataset.slot;
    const items = [];
    for (const [id, wagers] of Object.entries(bets)) {
      if (id === state.me) continue;
      const player = getPlayer(state, id);
      if (!player) continue;
      wagers.forEach((w, i) => { if (w?.slotId === slot) items.push({ id: id + '-' + i, player, i, extra: w.extra, dropX: w.x, dropY: w.y }); });
    }
    // Your own chips sit on the mat too (as well as on the sliders below), drawn from your local
    // draft while betting so they move the instant you place, move or resize a bet.
    const me = getPlayer(state, state.me);
    const mine = state.phase === 'bet' && draft ? draft : bets[state.me];
    if (me && mine) mine.forEach((w, i) => { if (w?.slotId === slot) items.push({ id: state.me + '-' + i, player: me, i, extra: w.extra, dropX: w.x, dropY: w.y, mine: true }); });
    const overlay = card.querySelector('.placed-stacks');
    const signature = JSON.stringify(items.map(({ id, extra, dropX, dropY }) => [id, extra, dropX, dropY]));
    if (stackSignatures.get(slot) !== signature) {
      const existing = new Map([...overlay.children].map((node) => [node.dataset.stack, node]));
      for (const item of scatter(items)) {
        let node = existing.get(item.id);
        const fresh = !node;
        if (!node) {
          node = document.createElement('span');
          node.dataset.stack = item.id;
          node.className = 'table-stack';
          overlay.append(node);
        }
        node.style.setProperty('--player', paint(item.player.color));
        node.style.setProperty('--x', (item.dropX === undefined ? item.x : item.dropX * 100) + '%');
        node.style.setProperty('--y', (item.dropY === undefined ? item.y : item.dropY * 100) + '%');
        node.classList.toggle('mine', !!item.mine);
        node.title = (item.mine ? 'Your' : item.player.name + ' ·') + ' Chip ' + (item.i + 1) + ' · ' + cash(addCash(BASE_VALUE, item.extra));
        node.setAttribute('aria-label', node.title);
        node.dataset.chip = item.i;
        if (fresh || node.dataset.extra !== String(item.extra)) {
          node.dataset.extra = item.extra;
          node.innerHTML = stack(item.extra, item.i, item.player);
          node.classList.remove('chip-drop');
          void node.offsetWidth;
          node.classList.add('chip-drop');
        }
        existing.delete(item.id);
      }
      for (const node of existing.values()) node.remove();
      stackSignatures.set(slot, signature);
    }
    card.classList.toggle('crowded', items.length > 7);
    card.querySelectorAll('[data-action="place"]').forEach((button) => {
      button.disabled = !live;
      button.setAttribute('aria-pressed', String(draft?.[Number(button.dataset.chip)]?.slotId === slot));
    });
    if (state.result?.winningSlotId === slot) {
      const authors = state.board.find((b) => b.id === slot).authors;
      const lights = authors.map((id) => paint(getPlayer(state, id)?.color));
      if (lights.length && !card.dataset.pulse) {
        card.dataset.pulse = 'true';
        const palette = [...lights, lights[0]];
        card.animate(palette.map((c) => ({ boxShadow: '0 0 0 3px ' + c + ', 0 0 22px ' + c })),
          { duration: Math.max(1600, lights.length * 950), iterations: Infinity, easing: 'ease-in-out' }).pause();
      }
    }
  }
  if (draft) updateSliders(live);
}

function updateSliders(live = canBet()) {
  if (!draft) return;
  const me = getPlayer(state, state.me);
  sliderNodes.forEach((node, i) => {
    const w = draft[i];
    const slot = w.slotId && document.querySelector('[data-slot="' + w.slotId + '"]');
    const dest = slot ? slot.parentElement.querySelector('.slot-sliders') : document.querySelector('#tray-sliders');
    node.classList.toggle('settled', state.phase !== 'bet');
    node.hidden = state.phase !== 'bet' && !w.slotId;
    const label = node.querySelector('.wager-target');
    const card = state.board.find((candidate) => candidate.id === w.slotId);
    label.textContent = !card ? 'Unplaced' : card.value === null ? 'All guesses too high' : 'On ' + answerValue(card.value, state.question.unit);
    label.title = label.textContent;
    if (dest && node.parentNode !== dest) {
      const focused = node.contains(document.activeElement) ? document.activeElement : null;
      dest.append(node);
      focused?.focus({ preventScroll: true });
    }
    node.classList.toggle('placed-control', !!slot);
    const input = node.querySelector('input');
    const max = availableStake(me.bank, draft[1 - i].extra);
    const scale = stakeScale(me.bank);
    const limit = BigInt(me.bank || BASE_VALUE);
    input.step = String(BASE_VALUE / scale);
    input.max = String(limit / BigInt(scale));
    input.value = String(BigInt(w.extra) / BigInt(scale));
    input.disabled = !live || max === 0;
    input.setAttribute('aria-valuemax', String(BigInt(max) / BigInt(scale)));
    input.setAttribute('aria-valuetext', cash(w.extra) + ' extra, up to ' + cash(max));
    node.querySelector('output').textContent = cash(w.extra);
    const grip = node.querySelector('.base-chip');
    grip.setAttribute('aria-pressed', String(selectedChip === i));
    grip.disabled = !live;
    grip.draggable = live;
    const previewExtra = w.extra;
    if (grip.dataset.extra !== String(previewExtra)) {
      grip.dataset.extra = previewExtra;
      grip.innerHTML = previewExtra ? stack(previewExtra, i, me) : face(i + 1, paint(me.color));
      grip.classList.toggle('has-stack', previewExtra > 0);
    }
    node.querySelector('.unplace').hidden = !w.slotId || state.phase !== 'bet';
    node.querySelector('.unplace').disabled = !live;
    node.style.setProperty('--available', Number(max) / Number(limit) * 100 + '%');
    node.style.setProperty('--used', Number(w.extra) / Number(limit) * 100 + '%');
    node.style.setProperty('--thumb', String(Number(w.extra) / Number(limit)));
  });
}

function syncBet() {
  clearTimeout(betTimer);
  if (!draft || state.phase !== 'bet') return;
  const round = state.round;
  const request = ++sent;
  const chips = draft.map((w) => w.slotId ? { slotId: w.slotId, extra: w.extra, x: w.x, y: w.y } : null);
  void act({ type: 'wagers', round, chips }).then((ok) => {
    if (!draft || state.phase !== 'bet' || round !== state.round || request !== sent) return;
    if (!ok) {
      draft = state.myWagers.map((w) => ({ slotId: w?.slotId ?? null, extra: w?.extra ?? 0, x: w?.x, y: w?.y }));
      paintBets();
      updateCash();
    }
  });
}

function canBet() {
  return !!draft && state.phase === 'bet';
}

function dropPosition(target, event) {
  const area = target.querySelector('.placed-stacks');
  if (!area) return undefined;
  const rect = area.getBoundingClientRect();
  if (!rect.width || !rect.height) return undefined;
  const clamp = (fraction) => Math.min(.96, Math.max(.04, fraction));
  return { x: clamp((event.clientX - rect.left) / rect.width), y: clamp((event.clientY - rect.top) / rect.height) };
}

function place(i, slot, position) {
  if (!canBet() || !draft[i]) return;
  if (draft[i].slotId === slot && !position) return;
  Object.assign(draft[i], { slotId: slot, x: position?.x, y: position?.y });
  selectedChip = i;
  sound('chip', muted);
  paintBets();
  updateCash();
  syncBet();
}

function stakeScale(bank) {
  return typeof bank === 'string' ? BASE_VALUE : 1;
}

function changeStake(i, value) {
  if (!canBet()) return;
  const me = getPlayer(state, state.me);
  const max = availableStake(me.bank, draft[1 - i].extra);
  const scale = stakeScale(me.bank);
  const requested = BigInt(Math.max(0, Math.round(value / (BASE_VALUE / scale)))) * BigInt(BASE_VALUE);
  const stake = moneyValue(requested > BigInt(max) ? max : requested);
  const changed = stake !== draft[i].extra;
  draft[i].extra = stake;
  selectedChip = i;
  if (changed && draft[i].slotId) {
    sound('chip', muted);
    clearTimeout(betTimer);
    if (state.deadline - Date.now() - clockOffset <= 1000) syncBet();
    else betTimer = setTimeout(syncBet, 75);
  }
  paintBets();
  updateCash();
}

function leaveHome(keepCode = '') {
  try { sessionStorage.removeItem('wits.seat'); } catch {}
  updateUrl(keepCode);
  showHome(keepCode);
}

document.addEventListener('pointerdown', unlockAudio, { passive: true });
document.addEventListener('keydown', unlockAudio);

document.addEventListener('input', (event) => {
  if (event.target.name === 'code') {
    event.target.value = normalizeCode(event.target.value);
  }
  if (event.target.name === 'message') chatDraft = event.target.value;
  if (event.target.name === 'guess' && state?.phase === 'guess' && connectionStatus === 'connected') {
    void connection.action({ type: 'guessDraft', round: state.round, value: numericGuess(event.target.value) }).catch(() => {});
  }
  if (event.target.form?.id === 'settings') {
    const form = event.target.form;
    if (event.target.name === 'rounds') form.elements.autoRounds.checked = false;
    if (event.target.name === 'autoRounds' && event.target.checked) updateLobby();
    if (event.target.name === 'pvp') {
      const [from, to] = event.target.checked ? [BET_SECONDS.classic, BET_SECONDS.pvp] : [BET_SECONDS.pvp, BET_SECONDS.classic];
      if (Number(form.elements.betSeconds.value) === from) form.elements.betSeconds.value = to;
    }
    if (event.target.dataset.weight) updateWeightLabels(form, event.target.dataset.weight);
  }
  if (event.target.type === 'range' && event.target.closest('.wager-control')) {
    changeStake(Number(event.target.closest('.wager-control').dataset.index), Number(event.target.value));
  }
});

main.addEventListener('wheel', (event) => {
  const control = event.target.closest('.range-wrap');
  const input = control?.querySelector('input');
  if (!input || input.disabled || !event.deltaY || event.ctrlKey) return;
  event.preventDefault();
  const step = BASE_VALUE / stakeScale(getPlayer(state, state.me).bank);
  changeStake(Number(control.closest('.wager-control').dataset.index), Number(input.value) + (event.deltaY < 0 ? step : -step));
}, { passive: false });

main.addEventListener('pointerdown', (event) => {
  const chip = event.target.closest('[draggable="true"][data-chip]');
  if (event.pointerType === 'mouse' || !chip || !canBet()) return;
  touchDrag = { id: event.pointerId, chip, index: Number(chip.dataset.chip), x: event.clientX, y: event.clientY };
  chip.setPointerCapture(event.pointerId);
});
main.addEventListener('pointermove', (event) => {
  if (touchDrag?.id !== event.pointerId) return;
  if (!touchDrag.ghost && Math.hypot(event.clientX - touchDrag.x, event.clientY - touchDrag.y) >= 6) {
    const ghost = document.createElement('div');
    ghost.className = 'drag-ghost';
    ghost.innerHTML = face(touchDrag.index + 1, paint(getPlayer(state, state.me).color));
    document.body.append(ghost);
    touchDrag.ghost = ghost;
  }
  if (touchDrag.ghost) touchDrag.ghost.style.transform = `translate3d(${event.clientX}px,${event.clientY}px,0)`;
});
function finishTouchDrag(event) {
  if (touchDrag?.id !== event.pointerId) return;
  if (touchDrag.ghost && event.type === 'pointerup') {
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-slot], .tray');
    if (target) place(touchDrag.index, target.dataset.slot ?? null, dropPosition(target, event));
  }
  touchDrag.ghost?.remove();
  touchDrag = null;
}
main.addEventListener('pointerup', finishTouchDrag);
main.addEventListener('pointercancel', finishTouchDrag);

main.addEventListener('dragstart', (event) => {
  const chip = event.target.closest('[draggable="true"][data-chip]');
  if (!chip || !canBet()) return;
  draggedChip = Number(chip.dataset.chip);
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData('text/plain', String(draggedChip));
  main.classList.add('dragging-chip');
});
main.addEventListener('dragover', (event) => {
  if (draggedChip !== null && event.target.closest('[data-slot], .tray')) {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }
});
main.addEventListener('drop', (event) => {
  const target = event.target.closest('[data-slot], .tray');
  if (draggedChip === null || !target) return;
  event.preventDefault();
  place(draggedChip, target.dataset.slot ?? null, dropPosition(target, event));
  draggedChip = null;
  main.classList.remove('dragging-chip');
});
main.addEventListener('dragend', () => {
  draggedChip = null;
  main.classList.remove('dragging-chip');
});

document.addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.target;
  const data = new FormData(form);
  if (form.id === 'entry-form') {
    const error = document.querySelector('#entry-error');
    const button = document.querySelector('#entry-submit');
    const body = { name: String(data.get('name')) };
    const code = normalizeCode(String(data.get('code') ?? ''));
    if (mode === 'join' && !validCode(code)) { error.textContent = 'Enter four letters for the room code.'; return; }
    button.disabled = true;
    try { enterRoom(await (mode === 'create' ? createRoom(body) : joinRoom(code, body))); }
    catch (problem) {
      error.textContent = problem.message;
    } finally { button.disabled = false; }
  }
  if (form.id === 'chat-form') {
    const input = form.elements.message;
    const value = input.value;
    if (await act({ type: 'chat', text: value }) && input.value === value) {
      input.value = '';
      chatDraft = '';
    }
  }
  if (form.id === 'slogan-form') {
    if (await act({ type: 'slogan', text: data.get('slogan') })) message('Slogan saved.');
  }
  if (form.id === 'settings') {
    const settings = readSettings(form);
    if (await act({ type: 'settings', settings })) message('Game settings saved.');
  }
  if (form.id === 'guess-form') {
    const guess = numericGuess(data.get('guess'));
    if (guess === null) {
      message('Enter a number for your guess.');
      return;
    }
    if (await act({ type: 'guess', round: state.round, value: guess })) sound('submit', muted);
  }
});

document.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) {
    const slot = event.target.closest('.card-content')?.closest('[data-slot]')?.dataset.slot;
    if (slot && canBet()) place(selectedChip, slot);
    return;
  }
  const action = button.dataset.action;
  const i = Number(button.dataset.chip);
  switch (action) {
    case 'theme':
      theme = theme === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = theme;
      write('wits.theme', theme);
      renderHeader();
      break;
    case 'sound':
      muted = !muted;
      write('wits.muted', String(muted));
      renderHeader();
      updateClock();
      if (!muted) sound('click', muted);
      break;
    case 'rules': rules.showModal(); break;
    case 'close-rules': rules.close(); break;
    case 'exit': exit.showModal(); break;
    case 'cancel-exit': exit.close(); break;
    case 'back-home': leaveHome(inviteCode()); break;
    case 'leave': {
      if (connectionStatus === 'connected' && !await act({ type: 'leave' })) break;
      exit.close();
      leaveHome();
      break;
    }
    case 'invite': {
      const url = new URL(location.href);
      url.searchParams.set('room', state.code);
      try { await navigator.clipboard.writeText(url.href); message('Invite link copied.'); }
      catch { message('Share room code ' + state.code + '.'); }
      break;
    }
    case 'mode': switchMode(button.dataset.mode); break;
    case 'color': await act({ type: 'color', color: Number(button.dataset.color) }); break;
    case 'start': {
      const form = document.querySelector('#settings');
      if (form?.reportValidity() && await act({ type: 'settings', settings: readSettings(form) })) await act({ type: 'start' });
      break;
    }
    case 'choose': await act({ type: 'choose', round: state.round, index: Number(button.dataset.choice) }); break;
    case 'select-chip': selectedChip = i; updateSliders(); break;
    case 'place': place(i, button.dataset.target); break;
    case 'unplace': place(i, null); break;
    case 'nudge': case 'congratulate':
      await act({ type: action, round: state.round });
      break;
    case 'ready':
      readyRequested = true;
      updateReady();
      if (!await act({ type: 'ready', round: state.round }) && state.phase === 'reveal') {
        readyRequested = false;
        delete button.dataset.waiting;
        button.disabled = false;
        button.textContent = 'Ready to continue';
      }
      break;
    case 'replay': await act({ type: 'replay', round: state.round }); break;
  }
});

document.addEventListener('click', (event) => {
  const button = event.target.closest?.('button, summary');
  if (!event.isTrusted || !button || button.matches(':disabled')) return;
  buttonFeedback(button);
  if (!button.matches('#guess-form button, [data-action="sound"]')) sound('click', muted);
}, true);

main.addEventListener('wheel', (event) => {
  const board = event.target.closest('.board');
  if (!board || event.defaultPrevented || event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY) ||
      board.scrollWidth <= board.clientWidth || !event.deltaY) return;
  if (event.deltaY < 0 ? board.scrollLeft <= 0 : board.scrollLeft + board.clientWidth >= board.scrollWidth - 1) return;
  event.preventDefault();
  board.scrollLeft += event.deltaY * (event.deltaMode === 1 ? 16 : 1);
}, { passive: false });

const existing = seat();
showHome(inviteCode());
if (existing) enterRoom(existing);
