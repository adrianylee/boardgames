// The Night Shift table: renders one seat's engine view. Practice (solo.js) and online (socket) drivers feed it.
import * as engine from './engine.js';

export const $ = id => document.getElementById(id);
const COLORS = ['white', 'yellow', 'orange', 'red'];
const CAMS = ['CAM 06 · CONTROL', 'CAM 01 · TELLERS', 'CAM 02 · LOANS', 'CAM 03 · STAIR B', 'CAM 04 · DOCK', 'CAM 05 · ATRIUM', 'CAM 07 · ROOF', 'CAM 08 · GARAGE', 'CAM 09 · LOBBY', 'CAM 10 · ARCHIVE'];
const TINTS = ['#7dffa0', '#3fae78', '#4aa0b8', '#b89a4a', '#8a6fc4', '#4ab88a', '#c46f8a', '#6f8ac4', '#b8784a', '#8ab84a'];
const SUITS = {S: '♠', H: '♥', D: '♦', C: '♣'};
const RANKS = {11: 'J', 12: 'Q', 13: 'K', 14: 'A'};
const HIGH = {11: 'Jack', 12: 'Queen', 13: 'King', 14: 'Ace'};
const PLURAL = {11: 'Jacks', 12: 'Queens', 13: 'Kings', 14: 'Aces'};
const TOOL_NAMES = {goggles: 'Night Vision Goggles', lockpick: 'Lock Pick', smoke: 'Smoke Grenade', phone: 'Burner Phone'};
const TOOL_SHORT = {goggles: 'GOGGLES', lockpick: 'LOCK PICK', smoke: 'SMOKE', phone: 'PHONE'};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const rn = r => RANKS[r] || String(r);
const plural = r => PLURAL[r] || `${r}s`;
const high = r => HIGH[r] || String(r);

export const SETTINGS = engine.SETTINGS;
export const optionsOf = s => (s.options ?? []).map(o => Array.isArray(o) ? {value: o[0], label: String(o[1] ?? o[0])} : {value: o, label: String(o)});
const configOf = config => Object.fromEntries(SETTINGS.map(s => [s.key, config?.[s.key] ?? s.default]));
/* Dry-runs configure and start on a scratch table, so a refused combination is shown before anyone presses start. */
export function refusal(count, config) {
  try {
    const room = engine.createRoom('CHECK', 'You', 'you');
    for (let i = 1; i < count; i++) engine.join(room, `Crew ${i}`, `crew-${i}`);
    engine.act(room, 'you', {type: 'configure', config: configOf(config)});
    engine.act(room, 'you', {type: 'start'});
    return null;
  } catch (e) { return e.message || String(e); }
}

/* Specialist data drives the Burner Phone form. */
const SPEC = {
  1: {name: 'Informant', target: true, viewer: true, desc: 'Recipient secretly shows one pocket card to one viewer.'},
  2: {name: 'Getaway Driver', target: true, desc: "Announces the recipient's current hand rank."},
  3: {name: 'Investor', prep: true, desc: 'Everyone announces how many face cards (J, Q, K) they hold.'},
  4: {name: 'Mastermind', target: true, rank: true, desc: 'Recipient says how many pocket cards of one rank they hold.'},
  5: {name: 'Hacker', target: true, desc: 'Recipient draws a card, then discards any one pocket card.'},
  6: {name: 'Coordinator', prep: true, desc: 'Everyone passes one pocket card to the left.'},
  7: {name: 'Jack', target: true, desc: 'Recipient adds the suitless specialist Jack, then discards another card.'},
  8: {name: 'Math Whiz', prep: true, desc: 'Everyone announces their pocket total (A = 11, faces = 10).'},
  9: {name: 'Con Artist', prep: true, desc: 'All pockets are mixed face down and redealt.'},
  10: {name: 'Muscle', target: true, desc: 'Recipient beats every hand of the same category at the showdown.'},
};

/* Poker key: weakest to strongest, paraphrased from the rulebook. */
const KEY = [
  {name: 'High card', ex: 'K♥ J♣ 8♠ 6♦ 2♠', tie: 'Top card, then the 2nd, 3rd, 4th and 5th.', long: 'Same high card → compare the 2nd card, then the 3rd, 4th and 5th.'},
  {name: 'Pair', ex: '5♣ 5♦ J♠ 10♥ 3♠', tie: 'Higher pair; same pair → kickers high to low.', long: 'Same pair → compare the highest kicker, then the next, then the next.'},
  {name: 'Two pair', ex: '8♣ 8♦ 3♥ 3♠ Q♣', tie: 'Higher pair, then lower pair, then the 5th card.', long: 'Same top pair → compare the lower pair, then the fifth card (kicker).'},
  {name: 'Three of a kind', ex: '2♣ 2♦ 2♥ A♠ 6♣', tie: 'Higher trips; same trips → top kicker, then 2nd.', long: 'Same three of a kind → compare the highest kicker, then the second.'},
  {name: 'Straight', ex: '7♣ 8♦ 9♠ 10♥ J♣', tie: 'Highest top card. A-2-3-4-5 is lowest; no K-A-2.', long: 'Higher top card wins. A-2-3-4-5 is the lowest straight; same top card is a True Tie.'},
  {name: 'Flush', ex: 'A♦ K♦ J♦ 9♦ 5♦', tie: 'Highest card, then next, down all five.', long: 'Same top card → compare the next, down all five cards. Suits never rank.'},
  {name: 'Full house', ex: '2♣ 2♦ 2♥ 10♠ 10♦', tie: 'Higher three of a kind, then the higher pair.', long: 'Higher three of a kind wins; if those match, the higher pair.'},
  {name: 'Four of a kind', ex: '6♣ 6♦ 6♥ 6♠ K♣', tie: 'Higher four; shared four → the kicker.', long: 'Higher four of a kind wins; if both share it (on the board), the kicker decides.'},
  {name: 'Straight flush', ex: '7♠ 8♠ 9♠ 10♠ J♠', tie: 'Highest top card wins.', long: 'Higher top card wins; the same top card is a True Tie.'},
  {name: 'Royal flush', ex: '10♥ J♥ Q♥ K♥ A♥', tie: 'Unbeatable. Two can only be a True Tie.', long: 'Nothing beats it; two royal flushes are a True Tie.'},
];

let driver = null, hooks = {online: false, restart() {}, settings() {}};
let prev = null, lastSeen = null, lastView = null, lastAct = null, builtFor = '';
let seenCards = new Set(), alarmTimer = 0, msgTimer = 0;
/* The viewer's own seat. Set from view.me on every render; everything that means "you" compares against it. */
let ME = 0;
let clock = 2 * 3600 + 13 * 60 + 40;
const ui = {sel: [], phone: null, target: 0, viewer: 1, rank: 14, pick: null, suit: null, dpick: [], ctarget: 0, cviewer: 1, crank: 14, heist: 0, phase: ''};

/* ---------- small renderers ---------- */
function cardHtml(c, extra = '', attrs = '') {
  if (!c) return '';
  if (c.joker) return `<div class="card jk ${extra}" data-card="${esc(c.id)}" ${attrs}><b>JOKER</b></div>`;
  const red = c.suit === 'H' || c.suit === 'D';
  const suit = c.suit ? SUITS[c.suit] : '◇';
  return `<div class="card ${red ? 'red' : ''} ${c.suit ? '' : 'nosuit'} ${extra}" data-card="${esc(c.id)}" title="${esc(cardName(c))}" ${attrs}><b>${rn(c.rank)}</b><i>${suit}</i></div>`;
}
const cardName = c => c.joker ? 'Joker' : `${high(c.rank)}${c.suit ? ' of ' + ({S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs'})[c.suit] : ' (no suit)'}`;
const cardText = c => c.joker ? 'JKR' : `${rn(c.rank)}${c.suit ? SUITS[c.suit] : '◇'}`;
const fmt = t => [Math.floor(t / 3600) % 24, Math.floor(t / 60) % 60, t % 60].map(n => String(n).padStart(2, '0')).join(':');
const nm = (v, i) => i === ME ? 'YOU' : (v.players[i]?.name || '?').toUpperCase();
const seatOf = (v, id) => v.players.findIndex(p => p.id === id);

function keyHtml(chip, color, opts = {}) {
  const lvl = ['WHITE', 'YELLOW', 'ORANGE', 'RED'][color - 1] || 'RED';
  const label = opts.title || `${lvl} clearance ${chip.value} stars`;
  return `<button class="key c${color} ${opts.cls || ''}" data-chip="${esc(chip.id)}" ${opts.go ? '' : 'tabindex="-1"'} title="${esc(label)}" aria-label="${esc(label)}"><span class="clip"></span><span class="kc"><span class="band"></span><span class="chip"></span><span class="lvl">CLR·${lvl}</span>${chip.locked ? '<span class="lk">LOCK</span>' : ''}<span class="stars">${chip.value}★</span><span class="swipeglow"></span></span></button>`;
}
function exitHtml(exit, opts = {}) {
  const label = opts.title || 'Exit keycard';
  return `<button class="key xk ${opts.cls || ''}" data-chip="${esc(exit.id)}" data-x="1" ${opts.go ? '' : 'tabindex="-1"'} title="${esc(label)}" aria-label="${esc(label)}"><span class="clip"></span><span class="kc"><span class="stars">EXIT</span><span class="swipeglow"></span></span></button>`;
}

/* ---------- best hand ---------- */
function bestOf(v) {
  const pocket = (v.players[ME]?.pocket || []).filter(c => !c.joker);
  if (!v.heist || !pocket.length) return null;
  if (v.best && Array.isArray(v.best.score) && Array.isArray(v.best.cards)) return v.best;
  const board = (v.board || []).map(pos => pos.filter(c => !c.joker)).filter(pos => pos.length);
  return engine.evaluateHand(pocket, board);
}
function describe(best) {
  const [cat, ...t] = best.score, n = best.cards.length;
  const list = a => a.map(rn).join(', ');
  const kick = a => a.length ? ` · kicker${a.length > 1 ? 's' : ''} ${list(a)}` : '';
  switch (cat) {
    case 0: return `${high(t[0])} high${t.length > 1 ? ` · then ${list(t.slice(1))}` : ''}`;
    case 1: return `Pair of ${plural(t[0])}${kick(t.slice(1))}`;
    case 2: return `Two pair, ${plural(t[0])} and ${plural(t[1])}${kick(t.slice(2))}`;
    case 3: return `Three ${plural(t[0])}${kick(t.slice(1))}`;
    case 4: return t[0] === 5 ? 'Straight to the 5 (A-2-3-4-5, the lowest straight)' : `Straight to the ${high(t[0])}`;
    case 5: return `Flush, ${rn(t[0])}-high: ${t.map(rn).join(' ')}`;
    case 6: return `Full house, ${plural(t[0])} over ${plural(t[1])}`;
    case 7: return `Four ${plural(t[0])}${n === 5 ? ` · kicker ${rn(t[1])}` : ''}`;
    case 8: return `Straight flush to the ${high(t[0])}`;
    case 9: return 'Royal flush, 10 to Ace';
    default: return best.rank || 'Unknown hand';
  }
}

/* ---------- selection rules for pocket cards ---------- */
function pickRule(v) {
  const me = v.players[ME], p = v.pending;
  if (v.phase === 'specialist-choice' && p) {
    if ((p.kind === 'informant' || p.kind === 'discard') && p.seat === ME) return {max: 1, hint: p.kind === 'informant' ? 'PICK A CARD TO SHOW' : 'PICK A CARD TO DISCARD', skip: p.kind === 'discard' && p.keepJack ? 'specialist-jack' : null};
    if (p.kind === 'pass' && !p.responded) return {max: 1, hint: 'PICK A CARD TO PASS LEFT'};
  }
  if (v.phase === 'showdown' && v.showdownSeat === ME && !me.toolUsed) {
    if (me.tool === 'lockpick') return {max: 1, hint: 'LOCK PICK · PICK A CARD'};
    if (me.tool === 'smoke') return {max: 2, hint: 'SMOKE · PICK 1-2 CARDS'};
  }
  if (me.tool === 'goggles' && !me.toolUsed && ['prepare', 'chips'].includes(v.phase)) return {max: 1, hint: 'GOGGLES · PICK A CARD TO EXPOSE', optional: true};
  return {max: 0};
}

/* ---------- console registries ---------- */
const btn = (act, label, cls = '', extra = '') => `<button class="btn ${cls}" data-act="${act}" ${extra}>${label}</button>`;
const waitBox = text => `<div class="wait">${esc(text)}</div>`;
const someone = (v, seat) => seat === undefined || seat === null ? 'THE CREW' : nm(v, seat);

const PENDING = {
  joker(v, p) {
    if (p.seat !== ME) return {status: `${nm(v, p.seat)} drew a Joker as a pocket card and is choosing a replacement in private.`, body: waitBox(`AWAITING ${someone(v, p.seat)} · JOKER SWAP`)};
    const choices = p.choices || [];
    const keep = choices.filter(c => !c.joker), hasJoker = choices.some(c => c.joker);
    return {
      status: hasJoker ? 'The other Joker turned up. Keep the normal card, or discard both and draw two more.' : 'Your Joker went to the discard. Keep one of these two cards; the other is discarded face down.',
      body: `<div class="cards">${choices.map(c => c.joker ? cardHtml(c, 'dimc') : cardHtml(c, '', `data-act="keep" role="button" tabindex="0" aria-label="Keep ${esc(cardName(c))}"`)).join('')}</div><div class="row">${keep.map(c => btn('keep', `KEEP ${esc(cardText(c))}`, '', `data-card="${esc(c.id)}"`)).join('')}${hasJoker ? btn('redraw', 'REDRAW TWO', 'warn') : ''}</div>`,
    };
  },
  informant(v, p) {
    if (p.seat !== ME) return {status: `Informant: ${nm(v, p.seat)} is choosing one pocket card to show privately.`, body: waitBox(`AWAITING ${someone(v, p.seat)} · INFORMANT`)};
    return {status: 'Informant: pick one of your pocket cards. Only the nominated viewer will see it.', body: `<div class="row">${btn('respond', 'SHOW SELECTED CARD', 'cy', ui.sel.length ? '' : 'disabled')}</div>`};
  },
  discard(v, p) {
    if (p.seat !== ME) return {status: `${nm(v, p.seat)} is discarding a pocket card face down.`, body: waitBox(`AWAITING ${someone(v, p.seat)} · DISCARD`)};
    return {status: p.keepJack ? 'Jack specialist: discard one of your other pocket cards. The suitless Jack stays.' : 'Hacker: discard one pocket card face down. It can be the one you just drew.', body: `<div class="row">${btn('respond', 'DISCARD SELECTED', 'warn', ui.sel.length ? '' : 'disabled')}</div>`};
  },
  pass(v, p) {
    if (p.responded) return {status: 'Coordinator: your card is set aside. Cards move left together once everyone has chosen.', body: waitBox(`AWAITING ${someone(v, seatOf(v, v.waitingOn))} · COORDINATOR`)};
    return {status: `Coordinator: pick one pocket card to pass left to ${nm(v, (ME + 1) % v.players.length)}. Everyone passes at once.`, body: `<div class="row">${btn('respond', 'PASS SELECTED LEFT', 'cy', ui.sel.length ? '' : 'disabled')}</div>`};
  },
  mix(v, p) {
    if (p.responded) return {status: 'Con Artist: waiting for the crew to finish looking before the pockets are mixed and redealt.', body: waitBox(`AWAITING ${someone(v, seatOf(v, v.waitingOn))} · CON ARTIST`)};
    return {status: 'Con Artist: memorise your pocket. All pockets are then mixed face down and redealt.', body: `<div class="row">${btn('seen', "I'VE SEEN MY CARDS", 'cy')}</div>`};
  },
  'dealer-offer'(v, p) {
    const how = DEALER_HOW[v.config?.dealer] || 'The dealer chooses the community cards.';
    const passed = p.declined ? ` ${p.declined} crew member${p.declined > 1 ? 's have' : ' has'} passed it on.` : '';
    if (p.seat !== ME) return {status: `The dealer chip is offered to ${nm(v, p.seat)}.${passed} ${how}`, body: waitBox(`AWAITING ${someone(v, p.seat)} · DEALER CHIP`)};
    return {status: `The dealer chip is offered to you.${passed} ${how} Take it, or pass it to ${nm(v, (ME + 1) % v.players.length)} on your left.`, body: `<div class="row">${btn('dealer-accept', 'TAKE THE DEALER CHIP')}${btn('dealer-pass', 'PASS IT LEFT', 'warn')}</div>`};
  },
  'dealer-pick'(v, p) {
    const n = p.count, what = `${n} card${n > 1 ? 's' : ''}`;
    if (p.seat !== ME) return {status: `${nm(v, p.seat)} is the dealer and is choosing ${what} for the board${p.source === 'draw' ? ` from ${n + 1} drawn cards` : ' from their pocket'}.`, body: waitBox(`AWAITING ${someone(v, p.seat)} · DEALING ${what.toUpperCase()}`)};
    const options = p.options || [];
    const from = p.source === 'pocket' ? `your ${options.length} pocket cards. The rest stay in your pocket` : `these ${options.length} drawn cards. The unpicked one is discarded`;
    return {
      status: `You deal. Choose exactly ${what} from ${from}. They land on the board in the order you pick them.`,
      body: `<div class="cards">${options.map(c => {
        const at = ui.dpick.indexOf(c.id);
        return cardHtml(c, at >= 0 ? 'sel' : '', `data-act="dpick" role="button" tabindex="0" aria-pressed="${at >= 0}" aria-label="${esc(cardName(c))}"`).replace(/<\/div>$/, `${at >= 0 ? `<span class="ord">${at + 1}</span>` : ''}</div>`);
      }).join('')}</div><div class="row">${btn('dpick-go', `PLAY ${ui.dpick.length}/${n} ON THE BOARD`, '', ui.dpick.length === n ? '' : 'disabled')}${ui.dpick.length ? btn('dpick-clear', 'CLEAR', 'warn sm') : ''}</div>`,
    };
  },
  vote(v, p) {
    const voters = `<div class="voters">${v.players.map((_, i) => `<span class="${(p.voted || []).includes(i) ? 'on' : ''}">${esc(nm(v, i))}${(p.voted || []).includes(i) ? ' ✓' : ''}</span>`).join('')}</div>`;
    const history = voteHistory(v);
    if (p.responded) return {status: `You voted to replace card ${p.myVote + 1}. The most-voted card is swapped once everyone has voted; a tie swaps every tied card.`, body: voters + history};
    return {
      status: 'Vote of Change: click the community card on the vault floor you want replaced, or use a button. The most-voted card is swapped for a fresh one; a tie swaps every tied card.',
      body: `<div class="opts">${Array.from({length: p.positions || 5}, (_, i) => btn('vote', `#${i + 1} ${esc(v.board[i] ? v.board[i].map(cardText).join('/') : '')}`, 'cy', `data-pos="${i}"`)).join('')}</div>${voters}${history}`,
    };
  },
  guess(v, p) {
    const asks = p.ask === 'rank' ? 'one card value they believe is in that pocket' : 'the hand ranking they believe that player holds';
    if (!p.mayAnswer) return {status: `${p.name}: you hold the highest red keycard, so the crew names ${p.ask === 'rank' ? 'one card value in your pocket' : 'your hand ranking'} before you reveal. You take no part.`, body: waitBox(`SCANNING YOU · ${String(p.name).toUpperCase()}`)};
    const label = (value, text) => p.ask === 'rank' ? rn(value) : text;
    return {
      status: `${p.name}: before ${nm(v, p.seat)} reveals, the crew names ${asks}. You answer for the crew. The first answer is final, and a wrong one fails the heist.`,
      body: `<div class="opts">${(p.options || []).map(([value, text]) => btn('guess', esc(label(value, text)), 'cy', `data-val="${esc(JSON.stringify(value))}" title="${esc(text)}"`)).join('')}</div>`,
    };
  },
};
const DEALER_HOW = {
  1: 'The dealer gets five extra pocket cards and plays the flop, turn and river from them.',
  2: 'The dealer draws one card more than the board needs each round and picks which to play. The chip passes left every round.',
  3: 'The dealer draws one card more than the board needs each round and picks which to play. The chip stays for the whole heist.',
};
function voteHistory(v) {
  if (!v.votes?.length) return '';
  return `<table class="res">${v.votes.map(x => `<tr><td>R${x.round}</td><td>swapped #${x.replaced.map(i => i + 1).join(', #')}</td><td>${x.votes.map((pos, i) => `${esc(nm(v, i))} #${pos + 1}`).join(' · ')}</td></tr>`).join('')}</table>`;
}
function genericPending(v, kind) {
  const who = seatOf(v, v.waitingOn);
  return {status: `The engine is waiting on ${who >= 0 ? nm(v, who) : 'the crew'}.`, body: waitBox(`AWAITING ${String(kind || 'CREW').toUpperCase()}`)};
}
const byPending = v => (PENDING[v.pending?.kind] ?? ((vv, p) => genericPending(vv, p?.kind)))(v, v.pending || {});

function resultTable(v) {
  const r = v.result;
  if (!r) return '';
  const rows = [...r.results].sort((a, b) => a.stars - b.stars || a.seat - b.seat);
  let best = null;
  const out = rows.map(x => {
    const bad = best && engine.compareHands && engine.compareHands(best, x, v.muscle === best.seat, v.muscle === x.seat) > 0 && best.stars !== x.stars;
    if (!best || engine.compareHands(x, best, v.muscle === x.seat, v.muscle === best.seat) >= 0) best = x;
    return `<tr class="${bad ? 'bad' : ''}"><td>${x.stars}★</td><td>${esc(nm(v, x.seat))}</td><td>${esc(x.rank)}${v.muscle === x.seat ? ' · MUSCLE' : ''}</td><td>${(x.cards || []).map(c => esc(cardText(c))).join(' ')}</td></tr>`;
  }).join('');
  const exited = (r.exited || []).filter(s => s !== null && s !== undefined).map(s => `<tr class="xt"><td>EXIT</td><td>${esc(nm(v, s))}</td><td colspan="2">out of the showdown</td></tr>`).join('');
  return `<table class="res">${out}${exited}${guessRows(v)}</table>`;
}
function guessRows(v) {
  return (v.guesses || []).map(g => `<tr class="gs ${g.correct === true ? 'ok' : g.correct === false ? 'bad' : ''}"><td>SCAN</td><td>${esc(g.name)}</td><td colspan="2">${esc(nm(v, g.by))} named ${esc(g.label)} for ${esc(nm(v, g.seat))} · ${g.correct === null ? 'PENDING' : g.correct ? 'CORRECT' : 'WRONG'}</td></tr>`).join('');
}

const OPS = {
  'dealer-offer': byPending,
  'dealer-pick': byPending,
  vote: byPending,
  guess(v) {
    const e = byPending(v);
    return {status: e.status, body: e.body + (v.guesses?.length ? `<table class="res">${guessRows(v)}</table>` : '')};
  },
  prepare(v) {
    const ready = v.ready.includes(v.me);
    return {status: ready ? 'Waiting on the crew to finish studying their pockets.' : 'Study your pocket on the desk, use any before-chips tools, then press READY.', body: `<div class="row">${btn('ready', ready ? 'READY ✓' : 'READY', '', ready ? 'disabled' : '')}</div>`};
  },
  'pocket-choice': byPending,
  'specialist-choice': byPending,
  chips(v) {
    const mine = v.chips.find(c => c.owner === ME), myExit = (v.exits || []).find(c => c.owner === ME);
    const exits = (v.exits || []).length;
    let s = `${COLORS[v.round - 1]?.toUpperCase() || 'RED'} round. ${mine ? `You hold the ${mine.value}★ keycard${mine.locked ? ' (locked to you)' : ''}.` : 'Take a keycard from the floor that matches how your hand ranks against the crew.'} Most stars must go to the best hand.`;
    if (exits) s += myExit ? ' You hold an EXIT: you sit out the showdown.' : ` ${exits} exit chip${exits > 1 ? 's' : ''} must be taken before the round ends; holders sit out the showdown.`;
    return {status: s, body: ''};
  },
  showdown(v) {
    const me = v.players[ME];
    if (v.showdownSeat !== ME) {
      const out = (v.exits || []).some(c => c.owner === ME);
      return {status: `${out ? 'You took an exit and sit this one out. ' : ''}Hands are revealed from the fewest stars up.`, body: waitBox(`AWAITING ${someone(v, v.showdownSeat)} · REVEAL`)};
    }
    const tool = !me.toolUsed && ['lockpick', 'smoke'].includes(me.tool) ? me.tool : null;
    return {status: tool ? `Your turn to reveal. Last chance for your ${TOOL_NAMES[tool]}: set it up in the tool locker, or reveal as is.` : 'Your turn. Reveal your hand.', body: `<div class="row">${btn('reveal', tool ? 'REVEAL WITHOUT TOOL' : 'REVEAL HAND', 'warn')}</div>`};
  },
  'heist-over'(v) {
    const r = v.result;
    const status = r?.correct ? 'Hands came out in the right order. The safe is open.' : r?.ordered ? 'Hands came out in the right order, but the scan guess was wrong. The alarm is tripped.' : 'A weaker hand came out after a stronger one. The alarm is tripped.';
    return {status, body: resultTable(v) + (isHost(v) ? `<div class="row">${btn('next', 'NEXT HEIST')}</div>` : waitBox(`AWAITING ${hostName(v)} · NEXT HEIST`))};
  },
  over(v) {
    return {status: v.winner === 'gang' ? `Shift complete: ${v.gold} of ${v.goal} vaults emptied.` : `Shift failed: ${v.alarms} alarms.`, body: resultTable(v) + endControls(v)};
  },
};
const isHost = v => v.host === v.me;
const hostName = v => someone(v, seatOf(v, v.host));
/* Online, a new shift goes back to the lobby, where the host edits settings; practice restarts on the spot. */
function endControls(v) {
  if (!isHost(v)) return waitBox(`AWAITING ${hostName(v)} · NEW SHIFT`);
  return `<div class="row">${btn('restart', hooks.online ? 'NEW SHIFT · BACK TO LOBBY' : 'NEW SHIFT')}${hooks.online ? '' : btn('settings', 'SETTINGS', 'cy')}</div>`;
}

/* ---------- tool locker ---------- */
function lockpickTargets(rank) {
  return [rank === 2 ? 14 : rank - 1, rank === 14 ? 2 : rank + 1];
}
function previewWith(v, mutate) {
  const pocket = structuredClone((v.players[ME].pocket || []).filter(c => !c.joker));
  mutate(pocket);
  const board = (v.board || []).map(pos => pos.filter(c => !c.joker)).filter(pos => pos.length);
  const b = engine.evaluateHand(pocket, board);
  return `<div class="preview">Would become: ${esc(b.rank)} · ${esc(describe(b))}</div>`;
}
function lockerHtml(v) {
  const me = v.players[ME], tool = me.tool;
  const notice = v.toolNotice ? `<p class="notice">${esc(v.toolNotice)}</p>` : '';
  if (!tool) return `<h3>TOOL LOCKER</h3><p>${v.config?.tools ? 'No tool issued to you this shift.' : `Tools of the Trade is off. ${hooks.online ? 'The host can switch it on in the lobby before the next shift.' : 'Turn it on in SHIFT SETTINGS.'}`}</p>${notice}`;
  const art = `<svg class="toolart" aria-hidden="true"><use href="#t-${esc(tool)}"/></svg>`;
  let h = `<h3>TOOL LOCKER</h3>${art}<div class="tname ${me.toolUsed ? 'used' : ''}">${esc(TOOL_NAMES[tool] || tool)}</div>`;
  if (me.toolUsed) return h + '<p>Used. One use per game.</p>' + notice;
  const preShow = ['prepare', 'chips'].includes(v.phase);
  if (tool === 'goggles') {
    h += '<p>Before the showdown: turn one pocket card face up for the whole crew.</p>';
    if (preShow) h += `<div class="row">${btn('goggles', ui.sel.length ? `EXPOSE ${esc(cardText(me.pocket.find(c => c.id === ui.sel[0]) || {}))}` : 'SELECT A CARD', 'cy sm', ui.sel.length ? '' : 'disabled')}</div>`;
  } else if (tool === 'phone') {
    h += '<p>Call in one of your two specialists before the showdown.</p>';
    const opts = me.phoneOptions || [];
    h += opts.map(n => {
      const s = SPEC[n] || {name: `Specialist ${n}`, desc: ''};
      const blocked = !preShow || (s.prep && v.phase !== 'prepare');
      return `<button class="spec ${ui.phone === n ? 'on' : ''}" data-act="phone" data-n="${n}" ${blocked ? 'disabled' : ''}><b>${n} · ${esc(s.name.toUpperCase())}</b><small>${esc(s.desc)}${s.prep ? ' Before chips only.' : ''}</small></button>`;
    }).join('');
    const s = SPEC[ui.phone];
    if (s && preShow) {
      const people = sel => v.players.map((p, i) => `<option value="${i}" ${sel === i ? 'selected' : ''}>${esc(nm(v, i))}</option>`).join('');
      h += '<div class="row">';
      if (s.target) h += `<label>RECIPIENT<select data-ui="target">${people(ui.target)}</select></label>`;
      if (s.viewer) h += `<label>VIEWER<select data-ui="viewer">${v.players.map((p, i) => i === ui.target ? '' : `<option value="${i}" ${ui.viewer === i ? 'selected' : ''}>${esc(nm(v, i))}</option>`).join('')}</select></label>`;
      if (s.rank) h += `<label>RANK<select data-ui="rank">${Array.from({length: 13}, (_, i) => i + 2).map(r => `<option value="${r}" ${ui.rank === r ? 'selected' : ''}>${rn(r)}</option>`).join('')}</select></label>`;
      h += `</div><div class="row">${btn('phone-use', `CALL ${esc(s.name.toUpperCase())}`, 'cy sm')}</div>`;
    }
  } else if (tool === 'lockpick') {
    h += '<p>At your reveal: move one pocket card up or down one rank (A↔2 wraps).</p>';
    if (v.phase === 'showdown' && v.showdownSeat === ME) {
      const card = me.pocket.find(c => c.id === ui.sel[0]);
      if (!card) h += '<p class="preview">Select a pocket card.</p>';
      else {
        h += `<div class="row">${lockpickTargets(card.rank).map(r => btn('pick', `${esc(cardText(card))} → ${rn(r)}`, `sm ${ui.pick === r ? 'on' : ''}`, `data-rank="${r}"`)).join('')}</div>`;
        if (ui.pick) h += previewWith(v, pk => { pk.find(c => c.id === card.id).rank = ui.pick; }) + `<div class="row">${btn('pick-reveal', 'PICK & REVEAL', 'warn sm')}</div>`;
      }
    }
  } else if (tool === 'smoke') {
    h += '<p>At your reveal: change one or two pocket cards to a single suit.</p>';
    if (v.phase === 'showdown' && v.showdownSeat === ME) {
      if (!ui.sel.length) h += '<p class="preview">Select one or two pocket cards.</p>';
      else {
        h += `<div class="row">${Object.entries(SUITS).map(([k, s]) => btn('suit', s, `sm ${ui.suit === k ? 'on' : ''}`, `data-suit="${k}" aria-label="${k}"`)).join('')}</div>`;
        if (ui.suit) h += previewWith(v, pk => { pk.filter(c => ui.sel.includes(c.id)).forEach(c => { c.suit = ui.suit; }); }) + `<div class="row">${btn('smoke-reveal', 'SMOKE & REVEAL', 'warn sm')}</div>`;
      }
    }
  }
  return h + notice;
}

/* Mode specialist card: one use per heist, for the whole crew. Online anyone may call it; the first call spends it. */
function contactHtml(v) {
  const c = v.mode?.specialist;
  if (!c) return '';
  let h = `<h3>CONTACT ON THE LINE <span>CARD ${c.number}</span></h3><div class="tname ${c.used ? 'used' : ''}">${esc(c.name.toUpperCase())}</div><p>${esc(c.text)}</p>`;
  if (c.used) return h + '<p class="why">Called in. The contact is spent for this heist.</p>';
  const open = ['prepare', 'chips'].includes(v.phase) && (!c.immediate || v.phase === 'prepare');
  const off = open ? '' : 'disabled';
  const people = (key, skip) => v.players.map((p, i) => i === skip ? '' : `<option value="${i}" ${ui[key] === i ? 'selected' : ''}>${esc(nm(v, i))}</option>`).join('');
  h += '<div class="row">';
  if (c.targeted) h += `<label>RECIPIENT<select data-ui="ctarget" ${off}>${people('ctarget')}</select></label>`;
  if (c.number === 1) h += `<label>VIEWER<select data-ui="cviewer" ${off}>${people('cviewer', ui.ctarget)}</select></label>`;
  if (c.number === 4) h += `<label>RANK<select data-ui="crank" ${off}>${Array.from({length: 13}, (_, i) => i + 2).map(r => `<option value="${r}" ${ui.crank === r ? 'selected' : ''}>${rn(r)}</option>`).join('')}</select></label>`;
  h += `</div><div class="row">${btn('contact', 'CALL IN FOR THE CREW', 'sm', off)}</div>`;
  h += `<p class="why">${c.immediate ? 'Immediate: only while the crew studies pockets, before the white round.' : 'Any time before the showdown: while studying pockets or during the keycard rounds.'} ${hooks.online ? 'Anyone on the crew can call it in. The first call spends it.' : 'The crew leaves this call to you.'}</p>`;
  return h;
}

/* ---------- build + layout ---------- */
function silhouette(seat) { return `<svg class="sil" viewBox="0 0 100 100" aria-hidden="true"><use href="#sil${seat % 5}"/></svg>`; }
function tileHtml(seat, name) {
  return `<div class="tile ${seat === ME ? 'me' : ''}" data-seat="${seat}" style="--tint:${TINTS[seat % TINTS.length]}"><div class="feed"><div class="screen">${silhouette(seat)}<div class="roll"></div>
    <div class="hud t"><span class="cam">${CAMS[seat % CAMS.length]}</span><span class="rec">REC</span></div>
    <div class="tags"></div><span class="badge-host"></span><span class="outstamp">EXIT · OUT</span><span class="nosignal" title="This player is offline">NO SIGNAL</span>
    <div class="who">${seat === ME ? 'YOU' : esc(name.toUpperCase())}</div>
    <div class="hud b"><span class="ts">02:13:40</span><span>CH${String(seat + 1).padStart(2, '0')}</span></div>
    <div class="hand"></div></div>
    <div class="xslot"></div><div class="slot"></div></div>
    <div class="faceup"></div><div class="strip"></div></div>`;
}
/* Feeds run clockwise from your left-hand neighbour, so "pass left" goes to the first feed. */
function build(v) {
  const n = v.players.length, others = Array.from({length: n - 1}, (_, k) => (ME + 1 + k) % n);
  $('crew').innerHTML = others.map(i => tileHtml(i, v.players[i].name)).join('');
  $('mytile').innerHTML = tileHtml(ME, 'You');
  $('bags').innerHTML = '';
  Object.assign(ui, {target: ME, viewer: (ME + 1) % n, ctarget: ME, cviewer: (ME + 1) % n});
  layoutCrew();
}
function layoutCrew() {
  const el = $('crew'), n = el.children.length;
  if (!n) return;
  const gap = 12, min = 150, max = 300, w = el.clientWidth;
  const maxCols = Math.max(1, Math.floor((w + gap) / (min + gap)));
  const rows = Math.ceil(n / maxCols), cols = Math.ceil(n / rows);
  el.style.setProperty('--cols', cols);
  el.style.setProperty('--colmax', `${max}px`);
  el.classList.toggle('compact', Math.min(max, (w - gap * (cols - 1)) / cols) < 205);
}
/* Forget the previous shift: animations, selections and the feed layout. Call before the first view of a new game. */
export function resetTable() {
  clearTimeout(alarmTimer);
  $('wall').classList.remove('alarm', 'zone');
  prev = null; lastSeen = null; lastView = null; lastAct = null; builtFor = ''; seenCards = new Set();
  Object.assign(ui, {sel: [], phone: null, target: 0, viewer: 1, rank: 14, pick: null, suit: null, dpick: [], ctarget: 0, cviewer: 1, crank: 14, heist: 0, phase: ''});
}

const tile = seat => document.querySelector(`.tile[data-seat="${seat}"]`);
const homeOf = e => e.closest('[data-seat]')?.dataset.seat ?? e.closest('.tray')?.id ?? '';
function snapshot() {
  const m = new Map();
  document.querySelectorAll('.key[data-chip]').forEach(e => m.set(e.dataset.chip, {rect: e.getBoundingClientRect(), home: homeOf(e)}));
  return m;
}
const clampScale = x => Math.min(1.4, Math.max(.6, x || 1));
function flip(before) {
  document.querySelectorAll('.key[data-chip]').forEach(e => {
    const was = before.get(e.dataset.chip);
    if (!was) { e.animate([{opacity: 0, transform: 'translateY(-16px) scale(.9)'}, {opacity: 1, transform: 'none'}], {duration: 380, easing: 'ease-out'}); return; }
    if (was.home === homeOf(e)) return;
    const o = was.rect, n = e.getBoundingClientRect();
    const dx = o.left - n.left, dy = o.top - n.top;
    if (Math.abs(dx) + Math.abs(dy) < 3) return;
    e.classList.add('fly');
    const a = e.animate([
      {transform: `translate(${dx}px,${dy}px) scale(${clampScale(o.width / n.width)},${clampScale(o.height / n.height)}) rotate(-9deg)`},
      {transform: `translate(${dx * .35}px,${dy * .35 - 14}px) scale(1.06) rotate(4deg)`, offset: .6},
      {transform: 'none'}], {duration: 620, easing: 'cubic-bezier(.25,.8,.25,1)'});
    a.onfinish = () => e.classList.remove('fly');
  });
}

/* ---------- main render ---------- */
/* `driver` has the solo.js shape: view, send(action), ready, claim, release, claimExit, releaseExit, reveal, nextHeist. */
export function setDriver(d) { driver = d; }
export function renderTable(v, last) { render(v, last); }
function render(v, last) {
  ME = Math.max(0, seatOf(v, v.me));
  const key = ME + ':' + v.players.map(p => p.id).join();
  if (key !== builtFor) { build(v); builtFor = key; }
  lastView = v; lastAct = last;
  const before = snapshot();
  const chipsPhase = v.phase === 'chips';
  const exits = v.exits || [];
  const exited = new Set(exits.map(c => c.owner).filter(o => o !== null));
  const ended = ['heist-over', 'over'].includes(v.phase);
  const failed = ended && v.result && !v.result.correct;
  const passed = ended && v.result && v.result.correct;
  const color = Math.min(4, Math.max(1, v.round || 1));
  const me = v.players[ME];

  if (ui.heist !== v.heist || ui.phase !== v.phase) {
    Object.assign(ui, {sel: [], pick: null, suit: null, dpick: []});
    if (ui.heist !== v.heist) ui.phone = null;
    ui.heist = v.heist; ui.phase = v.phase;
  }
  const pocketIds = new Set((me.pocket || []).map(c => c.id));
  ui.sel = ui.sel.filter(id => pocketIds.has(id));
  if (ui.phone && !(me.phoneOptions || []).includes(ui.phone)) ui.phone = null;

  if (!prev || v.phase !== prev.phase || v.heist !== prev.heist) {
    if (v.phase === 'prepare') seenCards = new Set();
    if (failed) alarm();
    if (!ended) { $('wall').classList.remove('zone', 'alarm'); clearTimeout(alarmTimer); }
  }
  $('wall').classList.toggle('zone', !!failed);

  /* header */
  $('heist-num').textContent = v.heist;
  $('cash-num').textContent = `${v.gold}/${v.goal}`;
  const alarmLimit = v.alarmLimit ?? 3;
  $('alarm-num').textContent = `${v.alarms}/${alarmLimit}`;
  $('leds').innerHTML = Array.from({length: alarmLimit}, (_, i) => i).map(i => `<span class="led ${i < v.alarms ? 'on' : ''}"></span>`).join('');
  const bagsEl = $('bags');
  if (bagsEl.children.length !== v.goal) bagsEl.innerHTML = Array.from({length: v.goal}, () => '<svg class="bag" viewBox="0 0 24 26"><use href="#bag"/></svg>').join('');
  [...bagsEl.children].forEach((b, i) => b.classList.toggle('on', i < v.gold));
  $('pips').innerHTML = COLORS.map((c, i) => `<span class="pip p${i + 1} ${v.heist && chipsPhase && v.round === i + 1 ? 'on' : ''} ${(v.round > i + 1 || ['showdown', 'guess', 'heist-over', 'over'].includes(v.phase)) && v.phase !== 'prepare' ? 'done' : ''}">${c.toUpperCase()}</span>`).join('');

  /* best hand drives highlights */
  const best = bestOf(v);
  const hits = new Set(best ? best.cards.map(c => c.id) : []);

  renderVinfo(v);
  renderBoard(v, hits);
  $('vault').classList.toggle('open', !!passed);

  /* showdown queue skips exit holders */
  if (['showdown', 'guess'].includes(v.phase) || ended) {
    const order = v.chips.filter(c => c.owner !== null && !exited.has(c.owner)).sort((a, b) => a.value - b.value || a.owner - b.owner);
    $('queue').innerHTML = order.map(c => `<span class="q ${v.showdownSeat === c.owner ? 'cur' : (v.revealed.includes(c.owner) || ended ? 'done' : '')}">${c.value}★ ${esc(nm(v, c.owner))}</span>`).join('');
  } else $('queue').innerHTML = '';

  caption(v, last);
  renderTiles(v, color, exited, ended);
  renderRail(v, color);
  renderPocket(v, hits);
  renderMyUp(v, hits);
  renderBest(v, best);
  $('locker').innerHTML = lockerHtml(v);
  $('contact').innerHTML = contactHtml(v);
  renderOps(v);
  renderKey(v, best);
  renderLog(v);

  const end = $('end');
  end.classList.toggle('show', v.phase === 'over');
  end.classList.toggle('win', v.winner === 'gang');
  end.classList.toggle('lose', v.winner === 'alarms');
  if (v.phase === 'over') {
    $('end-title').textContent = v.winner === 'gang' ? 'VAULT CRACKED' : 'LOCKDOWN';
    $('end-sub').textContent = v.winner === 'gang' ? `${v.gold} of ${v.goal} vaults emptied. The Gang walks out rich.` : `${v.alarms} alarms. Police lights outside.`;
    $('end-act').innerHTML = endControls(v);
  }
  renderShiftInfo(v);

  flip(before);
  if (last && last !== lastSeen && (last.type === 'claim' || last.type === 'release')) {
    document.querySelectorAll(`.key[data-chip="${CSS.escape(last.chip)}"]`).forEach(k => { k.classList.remove('swipe'); void k.offsetWidth; k.classList.add('swipe'); });
  }
  if (last && last !== lastSeen && last.type === 'reveal') {
    const t = tile(last.by);
    if (t) { t.classList.remove('zoom'); void t.offsetWidth; t.classList.add('zoom'); setTimeout(() => t.classList.remove('zoom'), 1750); }
  }
  lastSeen = last;
  prev = {phase: v.phase, heist: v.heist, chips: v.chips, exits};
  tick();
}
const rerender = () => { if (lastView) render(driver.view, lastAct); };

function caption(v, last) {
  if (!last) { $('evt').textContent = 'LASER GRID ARMED'; return; }
  if (last === lastSeen) return;
  const who = nm(v, last.by);
  const pool = last.exit ? (prev?.exits || []) : (prev?.chips || []);
  const p = pool.find(c => c.id === last.chip);
  const c = (last.exit ? v.exits : v.chips).find(x => x.id === last.chip);
  const val = last.exit ? 'EXIT' : `${c?.value ?? p?.value ?? ''}★`;
  const text = {
    claim: () => p && p.owner !== null && p.owner !== last.by ? `${who} STOLE ${val} FROM ${nm(v, p.owner)}` : `${who} SWIPED ${val} KEYCARD`,
    release: () => `${who} RETURNED ${val} KEYCARD`,
    reveal: () => `${who} HAND REVEALED${last.tool ? ` · ${TOOL_SHORT[last.tool]}` : ''}`,
    ready: () => `${who} READY`,
    goggles: () => `${who} GOGGLES · CARD EXPOSED`,
    specialist: () => last.source === 'mode' ? `${who} CALLED THE CONTACT · ${(v.mode?.specialist?.name || 'SPECIALIST').toUpperCase()}` : `${who} BURNER PHONE · ${(SPEC[last.specialist]?.name || 'SPECIALIST').toUpperCase()}`,
    'dealer-offer': () => last.accept ? `${who} TOOK THE DEALER CHIP` : `${who} PASSED THE DEALER CHIP`,
    'dealer-pick': () => `DEALER ${who} PLAYED ${last.cards?.length || ''} CARD${last.cards?.length > 1 ? 'S' : ''}`,
    vote: () => `${who} VOTED`,
    guess: () => `${who} SCAN GUESS · ${(v.guesses?.at(-1)?.label || '').toUpperCase()}`,
    'joker-choice': () => last.redraw ? `${who} REDREW AFTER JOKER` : `${who} SWAPPED A JOKER`,
    'specialist-choice': () => `${who} RESPONDED`,
    'next-heist': () => 'NEW HEIST · DECK SHUFFLED',
    start: () => 'SHIFT STARTED · CREW ON CAMERA',
  }[last.type];
  $('evt').textContent = text ? text() : `${who} ${String(last.type).toUpperCase()}`;
}

function renderVinfo(v) {
  let h = '';
  const alerts = v.mode?.challenges || [];
  if (alerts.length) {
    const rotating = v.config?.mode === 'masterThief' ? Math.min(...alerts.map(c => c.number)) : null;
    h += `<div class="alerts">${alerts.map(c => {
      const tag = c.permanent ? ['perm', 'ALL GAME'] : c.number === rotating ? ['', 'ROTATES OUT NEXT'] : ['', v.config?.mode === 'masterThief' ? 'ACTIVE' : 'THIS HEIST'];
      return `<div class="alert"><div class="ah">SECURITY ALERT · ${c.number} ${esc(c.name.toUpperCase())}<span class="${tag[0]}">${tag[1]}</span></div><p>${esc(c.text)}</p></div>`;
    }).join('')}</div>`;
  }
  if (v.votes?.length) h += `<div class="votelog">VOTE LOG · ${v.votes.map(x => `R${x.round} swapped <b>#${x.replaced.map(i => i + 1).join(', #')}</b>`).join(' · ')}</div>`;
  if (v.lockColor) h += `<div class="lockbar">VAULT LOCK · <b style="background:var(--${v.lockColor[0]})">${esc(v.lockColor.toUpperCase())}</b> keycards stick to their first holder</div>`;
  if (v.config?.vaults) {
    const shown = v.vaultsRevealed || [];
    const cards = shown.map(c => c ? `<span class="vc lk-${esc(c)}" title="${esc(c)} lock vault">${esc(c[0].toUpperCase())}<br>LK</span>` : '<span class="vc gold" title="Plain vault">$</span>').join('');
    const down = Math.max(0, 5 - shown.length);
    h += `<div class="vcards">VAULTS ${cards}${Array.from({length: down}, () => '<span class="vc down" title="Face-down vault card"></span>').join('')}<span>GOAL ${v.goal}</span></div>`;
  }
  $('vinfo').innerHTML = h;
}

/* A position is an array of alternatives (more than one only after a Joker). */
function positionCards(pos, hits) {
  const alt = pos.length > 1;
  return pos.map(c => {
    const isNew = !seenCards.has(c.id); seenCards.add(c.id);
    return cardHtml(c, `${isNew ? 'land' : ''} ${hits.has(c.id) ? 'hit' : ''} ${alt && hits.size && !hits.has(c.id) ? 'dimc' : ''}`);
  }).join('');
}
const pairName = (v, [a, b]) => `${nm(v, a)} ⇄ ${nm(v, b)}`;
const BOARD = {
  stud: v => `<div class="floornote">SEVEN CARD STUD · NO SHARED BOARD<br>Each crew member's face-up cards play only for them and show on their own feed.</div>`,
  bananaSplit(v, hits) {
    const n = v.between.length;
    const order = Array.from({length: n}, (_, k) => (k + ME + n - 1) % n);
    return `<div class="pairs">${order.map(i => {
      const b = v.between[i], mine = b.seats.includes(ME);
      const cards = b.cards.map(pos => positionCards(pos, hits)).join('');
      return `<div class="pair ${mine ? 'mine' : ''}" title="Cards between ${esc(pairName(v, b.seats))}: only these two neighbours use them"><div class="pl">${esc(pairName(v, b.seats))}</div><div class="pc">${cards || '<span class="none">DROPS FROM ROUND 2</span>'}</div></div>`;
    }).join('')}</div>`;
  },
  shared(v, hits) {
    const p = v.pending, open = v.phase === 'vote' && p && !p.responded;
    const swapped = new Map();
    (v.votes || []).forEach(x => x.replaced.forEach(i => swapped.set(i, x.round)));
    let bh = '';
    for (let i = 0; i < 5; i++) {
      const pos = v.board[i];
      if (!pos) { bh += `<div class="pos"><div class="ph">${i + 1}</div></div>`; continue; }
      const alt = pos.length > 1;
      const vtag = v.phase === 'vote' && p?.myVote === i ? '<span class="vtag mine">YOUR VOTE</span>' : swapped.has(i) ? `<span class="vtag">SWAPPED R${swapped.get(i)}</span>` : '';
      const attrs = open ? `data-act="vote" data-pos="${i}" role="button" tabindex="0" aria-label="Vote to replace card ${i + 1}"` : '';
      bh += `<div class="pos ${alt ? 'alt' : ''} ${open ? 'vote' : ''}" ${attrs} ${alt ? `title="Joker stack: use at most one of these ${pos.length} cards"` : ''}>${alt ? `<span class="alttag">PICK 1/${pos.length}</span>` : ''}${positionCards(pos, hits)}${vtag}</div>`;
    }
    return bh;
  },
};
function renderBoard(v, hits) {
  $('board').innerHTML = (BOARD[v.config?.poker] ?? BOARD.shared)(v, hits);
}

function renderTiles(v, color, exited, ended) {
  const pub = new Map(), intel = new Map();
  (v.publicCards || []).forEach(x => { if (!pub.has(x.seat)) pub.set(x.seat, []); pub.get(x.seat).push(x.card); });
  (v.privateCards || []).forEach(x => { if (!intel.has(x.from)) intel.set(x.from, []); intel.get(x.from).push(x.card); });
  v.players.forEach((p, i) => {
    const t = tile(i); if (!t) return;
    t.classList.toggle('turn', v.showdownSeat === i && v.phase === 'showdown');
    const res = v.result?.results.find(r => r.seat === i);
    const rev = v.revealed.includes(i) || (ended && !!res);
    t.classList.toggle('frozen', rev && (['showdown', 'guess'].includes(v.phase) || ended));
    t.classList.toggle('out', exited.has(i) && ['chips', 'showdown', 'heist-over', 'over'].includes(v.phase));
    t.classList.toggle('offline', hooks.online && !p.online);

    let badge = '';
    if (v.phase === 'prepare' && v.ready.includes(p.id)) badge = '<span class="badge ready">READY</span>';
    if (v.phase === 'showdown' && v.showdownSeat === i) badge = '<span class="badge turn">REVEALING</span>';
    if (v.pending && v.waitingOn === p.id && ['pocket-choice', 'specialist-choice'].includes(v.phase)) badge = `<span class="badge act">${esc(String(v.pending.kind).toUpperCase())}</span>`;
    if (v.pending?.seat === i) badge = {'dealer-offer': '<span class="badge act">DEALER CHIP?</span>', 'dealer-pick': '<span class="badge act">DEALING</span>', guess: '<span class="badge act">SCANNED</span>'}[v.phase] ?? badge;
    if (v.phase === 'vote') badge = (v.pending?.voted || []).includes(i) ? '<span class="badge ready">VOTED</span>' : '<span class="badge act">VOTING</span>';
    if (res && ended) badge = `<span class="badge rank">${esc(res.rank)}</span>`;
    t.querySelector('.badge-host').innerHTML = badge;

    const tags = [];
    if (p.tool) tags.push(`<span class="tag tool ${p.toolUsed ? 'used' : ''}">${TOOL_SHORT[p.tool] || esc(p.tool).toUpperCase()}</span>`);
    if (v.dealer === i) tags.push('<span class="tag dealer" title="Holds the dealer chip">● DEALER</span>');
    if (v.muscle === i) tags.push('<span class="tag mus">MUSCLE</span>');
    if (exited.has(i)) tags.push('<span class="tag xt">EXIT</span>');
    t.querySelector('.tags').innerHTML = tags.join('');

    let hand = '';
    if (i !== ME) {
      const shown = v.revealed.includes(i) && p.pocket ? p.pocket : (res && ended ? (p.pocket || res.cards) : null);
      if (shown) hand = shown.map(c => cardHtml(c)).join('');
      else if (v.heist && !ended) {
        const known = [...(pub.get(i) || []).map(c => ({c, cls: 'pub'})), ...(intel.get(i) || []).map(c => ({c, cls: 'intel'}))];
        const ids = new Set();
        const face = known.filter(k => !ids.has(k.c.id) && ids.add(k.c.id)).map(k => cardHtml(k.c, k.cls, `title="${k.cls === 'pub' ? 'Exposed by Goggles' : 'Shown to you by the Informant'}"`));
        hand = face.join('') + Array.from({length: Math.max(0, (p.pocketCount || 0) - face.length)}, () => '<span class="back"></span>').join('');
      }
    }
    t.querySelector('.hand').innerHTML = hand;

    const chip = v.chips.find(c => c.owner === i);
    const slot = t.querySelector('.slot');
    if (chip) {
      const own = i === ME, go = v.phase === 'chips' && !chip.locked;
      const title = own ? (chip.locked ? `Your ${chip.value}★ keycard is locked to you` : `Return your ${chip.value}★ keycard`) : (chip.locked ? `${nm(v, i)}'s ${chip.value}★ keycard is locked` : `Steal ${nm(v, i)}'s ${chip.value}★ keycard`);
      slot.innerHTML = keyHtml(chip, color, {go, cls: `${go ? 'go' : ''} ${own ? 'mine' : ''}`, title});
    } else slot.innerHTML = v.phase === 'chips' ? '<div class="empty">NO KEYCARD</div>' : '';
    const ex = (v.exits || []).find(c => c.owner === i);
    const go = v.phase === 'chips';
    t.querySelector('.xslot').innerHTML = ex ? exitHtml(ex, {go, cls: `${go ? 'go' : ''} ${i === ME ? 'mine' : ''}`, title: i === ME ? 'Return your exit keycard' : `Take ${nm(v, i)}'s exit keycard`}) : '';

    const up = i === ME ? [] : (p.personal || []);
    t.querySelector('.faceup').innerHTML = up.length ? '<span class="lbl">UP</span>' + up.map(pos => positionCards(pos, new Set())).join('') : '';

    const hist = (v.history || []).filter(h => h.round < v.round || ['showdown', 'guess', 'heist-over', 'over'].includes(v.phase));
    const wiped = v.historyHidden && (v.round > 1 || ['showdown', 'guess'].includes(v.phase));
    t.querySelector('.strip').innerHTML = '<span class="lbl">PAST</span>' + (wiped ? '<span class="wiped" title="Blackout: earlier rounds\' keycards are hidden until the heist is settled">▮▮ FOOTAGE WIPED</span>' : hist.map(h => { const c = h.chips.find(x => x.owner === i); return c ? keyHtml(c, h.round, {cls: 'mini', title: `${COLORS[h.round - 1]} round: ${c.value} stars`}) : ''; }).join('') || '<span class="lbl">—</span>');
  });
}

/* Cards on the desk that play only for you beside the pocket: Stud face-up cards or Banana Split neighbour strips. */
function renderMyUp(v, hits) {
  const el = $('myup');
  if (!v.heist) { el.innerHTML = ''; return; }
  if (v.config?.poker === 'stud') {
    const up = v.players[ME].personal || [];
    el.innerHTML = up.length ? '<span class="lbl">YOUR FACE-UP</span>' + up.map(pos => positionCards(pos, hits)).join('') : '';
    return;
  }
  if (v.config?.poker === 'bananaSplit') {
    const mine = v.between.filter(b => b.seats.includes(ME));
    el.innerHTML = mine.map(b => `<span class="lbl">WITH ${esc(nm(v, b.seats.find(s => s !== ME) ?? ME))}</span>${b.cards.map(pos => positionCards(pos, hits)).join('') || '<span class="lbl">—</span>'}`).join('');
    return;
  }
  el.innerHTML = '';
}

function renderRail(v, color) {
  const chipsPhase = v.phase === 'chips';
  const mine = v.chips.find(c => c.owner === ME);
  const sorted = [...v.chips].sort((a, b) => a.value - b.value || a.id.localeCompare(b.id));
  const lvl = COLORS[color - 1]?.toUpperCase();
  $('rail-sub').textContent = v.chips.length ? `${lvl} CLEARANCE · ${v.chips.filter(c => c.owner === null).length}/${v.chips.length} ON THE FLOOR` : 'LOCKED';
  $('tray-stars').innerHTML = '<span class="tl">STAR KEYCARDS</span>' + (sorted.length ? sorted.map(c => {
    if (c.owner === null) return `<div class="rk">${keyHtml(c, color, {go: chipsPhase, cls: chipsPhase ? 'go' : '', title: mine ? `Return your keycard to take the ${c.value}★` : `Take the ${c.value}★ keycard`})}</div>`;
    const own = c.owner === ME, go = chipsPhase && !c.locked;
    return `<button class="held ${go ? 'go' : ''} ${c.locked ? 'lockd' : ''} ${own ? 'mine' : ''}" data-steal="${esc(c.id)}" ${go ? '' : 'tabindex="-1"'} title="${own ? 'Your keycard' : `Held by ${esc(nm(v, c.owner))}`}"><b>${c.value}★</b><span>${own ? 'YOURS' : esc(nm(v, c.owner))}</span></button>`;
  }).join('') : '<span class="tl">No keycards outside the chip rounds.</span>');
  const exits = v.exits || [];
  $('tray-exits').hidden = !exits.length;
  $('tray-exits').innerHTML = exits.length ? '<span class="tl">EXIT KEYCARDS</span>' + exits.map(x => x.owner === null
    ? `<div class="rk">${exitHtml(x, {go: chipsPhase, cls: chipsPhase ? 'go' : '', title: 'Take an exit: you sit out the showdown'})}</div>`
    : `<button class="held ${chipsPhase ? 'go' : ''} ${x.owner === ME ? 'mine' : ''}" data-steal="${esc(x.id)}" data-x="1" title="Held by ${esc(nm(v, x.owner))}"><b>EXIT</b><span>${esc(nm(v, x.owner))}</span></button>`).join('') : '';
  $('rail-hint').textContent = chipsPhase
    ? `Click a keycard on the floor to take it, a crew feed's keycard to steal it, yours to return it.${exits.length ? ' Exits work the same; the round ends only when every star and exit keycard has a holder.' : ''}`
    : 'Cabinet sealed outside the chip rounds.';
}

function renderPocket(v, hits) {
  const me = v.players[ME];
  const rule = pickRule(v);
  const pub = new Set((v.publicCards || []).filter(x => x.seat === ME).map(x => x.card.id));
  $('pickhint').textContent = rule.max ? rule.hint : '';
  $('pocket').classList.toggle('many', (me.pocket || []).length > 3);
  if (!(me.pocket && v.heist)) { $('pocket').innerHTML = '<span class="none">NO CARDS</span>'; return; }
  $('pocket').innerHTML = me.pocket.map(c => {
    const can = rule.max && c.id !== rule.skip;
    const cls = `${can ? 'pickable' : ''} ${ui.sel.includes(c.id) ? 'sel' : ''} ${hits.has(c.id) ? 'hit' : ''}`;
    const flag = pub.has(c.id) || c.exposed ? '<span class="cflag">EXPOSED</span>' : c.id === 'specialist-jack' ? '<span class="cflag">NO SUIT</span>' : '';
    return cardHtml(c, cls, can ? `data-pick="${esc(c.id)}" role="button" tabindex="0" aria-pressed="${ui.sel.includes(c.id)}"` : '').replace('</div>', `${flag}</div>`);
  }).join('');
}

function renderBest(v, best) {
  const el = $('best');
  if (!best) { el.className = 'empty'; el.textContent = 'NO HAND YET'; return; }
  el.className = '';
  const cat = best.score[0], n = best.cards.length, pocketN = (v.players[ME].pocket || []).length;
  const sizeNote = n < 5 ? `<small>${n}/5 cards</small>` : pocketN > 2 ? `<small>${pocketN}-card pocket</small>` : '';
  const notes = [];
  if (best.cards.some(c => c.id === 'specialist-jack' || c.suit === null)) notes.push('Includes the suitless specialist Jack: it counts as a Jack but never makes a flush.');
  if (v.muscle === ME) notes.push('You hold the Muscle: you beat every hand of this same category.');
  if (VARIANT_NOTE[v.config?.poker]) notes.push(VARIANT_NOTE[v.config.poker].join(': '));
  el.innerHTML = `<div class="cat">${esc(KEY[cat]?.name || best.rank)}${sizeNote}</div><div class="five">${best.cards.map(c => cardHtml(c, 'xs')).join('')}</div><div class="desc">${esc(describe(best))}</div><div class="tie"><b>Tie-break:</b> ${esc(KEY[cat]?.long || '')}</div>${notes.map(x => `<div class="note">${esc(x)}</div>`).join('')}`;
}

function renderOps(v) {
  const entry = (OPS[v.phase] ?? (vv => genericPending(vv, vv.pending?.kind ?? vv.phase)))(v);
  $('ops-phase').textContent = String(v.phase || '').replace(/-/g, ' ').toUpperCase();
  $('status').textContent = entry.status;
  const intel = (v.privateCards || []).map(x => `<div class="intel">Informant: ${esc(nm(v, x.from))} showed you ${esc(cardText(x.card))}.</div>`).join('');
  $('opsbody').innerHTML = (entry.body || '') + intel;
}

const VARIANT_NOTE = {
  omaha: ['Omaha', 'use exactly 2 pocket cards + 3 board cards, never more or fewer of either.'],
  stud: ['Seven Card Stud', 'best five from your 3 pocket cards and your own face-up cards. Nobody shares a board.'],
  bananaSplit: ['Banana Split', 'best five from your pocket and the cards between you and each neighbour.'],
  voteOfChange: ['Vote of Change', 'before rounds 2-4 the crew votes a board card out and a fresh one replaces it.'],
};
function renderKey(v, best) {
  const note = VARIANT_NOTE[v.config?.poker];
  const cur = best ? best.score[0] : -1;
  const ex = s => s.split(' ').map(t => `<span class="${/[♥♦]/.test(t) ? 'r' : ''}">${t}</span>`).join(' ');
  $('pkey').innerHTML = KEY.map((k, i) => `<li class="${i === cur ? 'cur' : ''}" ${i === cur ? 'aria-current="true"' : ''}><span class="n">${i + 1}</span><span class="nm">${k.name}</span><span class="ex">${ex(k.ex)}</span><span class="tb">${k.tie}</span></li>`).join('');
  $('pkey-foot').innerHTML = '<b>Kickers:</b> unused cards that pad a hand to five. <b>True tie:</b> identical best five (e.g. the board plays); those players may hold their chips in any order between them.' + (note ? `<br><b>${note[0]}:</b> ${note[1]}` : '');
}

function renderLog(v) {
  const lines = v.log.slice(-40);
  $('log').innerHTML = lines.map(l => `<li class="${/activates|announ|has \d|face cards|pocket total|pocket cards of rank| has [A-Z]/.test(l) ? 'sp' : ''}">${esc(l)}</li>`).join('');
  $('log').scrollTop = 1e6;
}

function renderShiftInfo(v) {
  const c = v.config || {};
  const on = SETTINGS.filter(s => s.kind === 'toggle' ? c[s.key] : c[s.key] !== s.default).map(s => s.kind === 'choice' ? `${s.label}: ${optionsOf(s).find(o => o.value === c[s.key])?.label ?? c[s.key]}` : s.label);
  $('shiftinfo').innerHTML = `CREW <b>${v.players.length}</b>${on.length ? ' · ' + on.map(x => `<b>${esc(x.toUpperCase())}</b>`).join(' · ') : ' · BASE GAME'}`;
}

/* One settings row: label, help, control. The practice console and the online lobby both render SETTINGS with it. */
export function settingRow(s, value, locked, lockNote = '') {
  let ctl;
  if (s.kind === 'toggle') ctl = `<button type="button" class="sw" role="switch" aria-checked="${!!value}" data-set="${esc(s.key)}" aria-label="${esc(s.label)}" ${locked ? 'disabled' : ''}></button>`;
  else {
    const opts = optionsOf(s);
    if (opts.length <= 8 && opts.every(o => o.label.length <= 4)) ctl = `<div class="seg" role="radiogroup" aria-label="${esc(s.label)}">${opts.map(o => `<button type="button" role="radio" aria-checked="${o.value === value}" class="${o.value === value ? 'on' : ''}" data-set="${esc(s.key)}" data-val="${esc(JSON.stringify(o.value))}" ${locked ? 'disabled' : ''}>${esc(o.label)}</button>`).join('')}</div>`;
    else if (locked) ctl = `<span class="fixed">${esc(opts.find(o => o.value === value)?.label ?? value)}</span>`;
    else ctl = `<select data-set="${esc(s.key)}" aria-label="${esc(s.label)}">${opts.map(o => `<option value="${esc(JSON.stringify(o.value))}" ${o.value === value ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select>`;
  }
  const wide = s.kind === 'choice' && !ctl.startsWith('<div');
  return `<div class="set ${wide ? 'wide' : ''} ${locked ? 'locked' : ''}"><span class="l">${esc(s.label)}</span><span class="h">${esc(s.help || '')}${lockNote ? ` (${esc(lockNote)})` : ''}</span><span class="ctl">${ctl}</span></div>`;
}

/* ---------- input ---------- */
function alarm() {
  const w = $('wall');
  w.classList.remove('alarm'); void w.offsetWidth; w.classList.add('alarm');
  clearTimeout(alarmTimer);
  alarmTimer = setTimeout(() => w.classList.remove('alarm'), 4000);
}
export function say(text) {
  $('msg').textContent = text;
  clearTimeout(msgTimer);
  msgTimer = setTimeout(() => { $('msg').textContent = ''; }, 4200);
}
const attempt = fn => { try { fn(); } catch (e) { say(e.message || String(e)); } };

function keyClick(id, isExit) {
  const v = driver.view;
  if (v.phase !== 'chips') return say('Keycards only move during the chip rounds.');
  const pool = isExit ? v.exits : v.chips;
  const chip = pool.find(c => c.id === id);
  if (!chip) return;
  if (chip.owner === ME) {
    if (chip.locked) return say('That keycard is locked to you for this round.');
    return attempt(() => isExit ? driver.releaseExit(id) : driver.release(id));
  }
  if (pool.some(c => c.owner === ME)) return say(isExit ? 'You already hold an exit keycard.' : 'Return your own keycard before taking another.');
  if (chip.locked && chip.owner !== null) return say('That keycard is locked to its first holder.');
  attempt(() => isExit ? driver.claimExit(id) : driver.claim(id));
}

const ACT = {
  ready: () => driver.ready(),
  next: () => driver.nextHeist(),
  reveal: () => driver.reveal(),
  restart: () => hooks.restart(),
  settings: () => hooks.settings(),
  keep: el => driver.send({type: 'joker-choice', card: el.dataset.card}),
  redraw: () => driver.send({type: 'joker-choice', redraw: true}),
  respond: () => driver.send({type: 'specialist-choice', card: ui.sel[0]}),
  seen: () => driver.send({type: 'specialist-choice'}),
  goggles: () => driver.send({type: 'goggles', card: ui.sel[0]}),
  phone: el => {
    ui.phone = Number(el.dataset.n);
    if (ui.viewer === ui.target) ui.viewer = lastView.players.findIndex((_, i) => i !== ui.target);
    rerender();
  },
  'phone-use': () => {
    const s = SPEC[ui.phone];
    if (s?.viewer && ui.viewer === ui.target) throw Error('Pick a viewer other than the recipient.');
    driver.send({type: 'specialist', specialist: ui.phone, target: ui.target, to: ui.viewer, rank: ui.rank});
  },
  pick: el => { ui.pick = Number(el.dataset.rank); rerender(); },
  'pick-reveal': () => driver.reveal({tool: 'lockpick', card: ui.sel[0], rank: ui.pick}),
  suit: el => { ui.suit = el.dataset.suit; rerender(); },
  'smoke-reveal': () => driver.reveal({tool: 'smoke', cards: [...ui.sel], suit: ui.suit}),
  'dealer-accept': () => driver.send({type: 'dealer-offer', accept: true}),
  'dealer-pass': () => driver.send({type: 'dealer-offer', accept: false}),
  dpick: el => {
    const id = el.dataset.card, count = lastView.pending?.count ?? 0;
    if (ui.dpick.includes(id)) ui.dpick = ui.dpick.filter(x => x !== id);
    else if (ui.dpick.length < count) ui.dpick = [...ui.dpick, id];
    else throw Error(`The board takes exactly ${count}. Unpick one first.`);
    rerender();
  },
  'dpick-clear': () => { ui.dpick = []; rerender(); },
  'dpick-go': () => driver.send({type: 'dealer-pick', cards: [...ui.dpick]}),
  vote: el => driver.send({type: 'vote', position: Number(el.dataset.pos)}),
  guess: el => driver.send({type: 'guess', value: JSON.parse(el.dataset.val)}),
  contact: () => {
    const c = lastView.mode?.specialist;
    if (c?.number === 1 && ui.cviewer === ui.ctarget) throw Error('Pick a viewer other than the recipient.');
    driver.send({type: 'specialist', source: 'mode', ...(c?.targeted ? {target: ui.ctarget} : {}), to: ui.cviewer, rank: ui.crank});
  },
};

function togglePick(id) {
  const rule = pickRule(lastView);
  if (!rule.max || id === rule.skip) return;
  if (ui.sel.includes(id)) ui.sel = ui.sel.filter(x => x !== id);
  else ui.sel = rule.max === 1 ? [id] : [...ui.sel, id].slice(-rule.max);
  ui.pick = null;
  rerender();
}

document.addEventListener('click', e => {
  if (!driver) return;
  const a = e.target.closest('[data-act]');
  if (a) { if (!a.disabled) attempt(() => ACT[a.dataset.act]?.(a)); return; }
  const k = e.target.closest('.key[data-chip]');
  if (k) return keyClick(k.dataset.chip, !!k.dataset.x);
  const s = e.target.closest('[data-steal]');
  if (s) return keyClick(s.dataset.steal, !!s.dataset.x);
  const p = e.target.closest('[data-pick]');
  if (p) return togglePick(p.dataset.pick);
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const p = e.target.closest?.('[data-pick],[data-act][role="button"]');
  if (!p) return;
  e.preventDefault();
  p.click();
});
document.addEventListener('change', e => {
  const s = e.target.closest('select[data-ui]');
  if (!s) return;
  ui[s.dataset.ui] = Number(s.value);
  if (ui.viewer === ui.target) ui.viewer = lastView.players.findIndex((_, i) => i !== ui.target);
  if (ui.cviewer === ui.ctarget) ui.cviewer = lastView.players.findIndex((_, i) => i !== ui.ctarget);
  rerender();
});

function tick() { const s = fmt(clock); document.querySelectorAll('.ts').forEach(e => { e.textContent = s; }); }
setInterval(() => { clock++; tick(); }, 1000);

/* The wall, vault, desk, side panels and the settings console, as in prototypes/3-night-shift.html. */
const WALL_HTML = `<svg width="0" height="0" style="position:absolute" aria-hidden="true">
  <defs>
    <symbol id="sil0" viewBox="0 0 100 100"><path d="M6 100C8 74 28 66 50 66s42 8 44 34z" fill="currentColor" opacity=".55"/><rect x="42" y="56" width="16" height="14" fill="currentColor" opacity=".5"/><ellipse cx="50" cy="38" rx="19" ry="23" fill="currentColor" opacity=".6"/><path d="M30 28C32 10 68 10 70 28C60 22 40 22 30 28z" fill="#02060a" opacity=".85"/><rect x="33" y="35" width="34" height="7" rx="3" fill="#031008"/><rect x="36" y="37" width="10" height="3" fill="#d8ffe4"/><rect x="54" y="37" width="10" height="3" fill="#d8ffe4"/></symbol>
    <symbol id="sil1" viewBox="0 0 100 100"><path d="M4 100C6 76 26 66 50 66s44 10 46 34z" fill="currentColor" opacity=".5"/><path d="M26 44C24 14 76 14 74 44L72 62C60 70 40 70 28 62z" fill="currentColor" opacity=".38"/><ellipse cx="50" cy="42" rx="17" ry="21" fill="#02060a" opacity=".85"/><rect x="36" y="38" width="28" height="6" rx="3" fill="#031008"/><circle cx="43" cy="41" r="2.3" fill="#d8ffe4"/><circle cx="57" cy="41" r="2.3" fill="#d8ffe4"/></symbol>
    <symbol id="sil2" viewBox="0 0 100 100"><path d="M8 100C10 74 30 66 50 66s40 8 42 34z" fill="currentColor" opacity=".55"/><ellipse cx="50" cy="40" rx="18" ry="22" fill="currentColor" opacity=".62"/><path d="M30 38C30 12 70 12 70 38" fill="none" stroke="#02060a" stroke-width="4"/><circle cx="29" cy="40" r="5" fill="#02060a"/><path d="M29 45C30 56 40 60 48 58" fill="none" stroke="#02060a" stroke-width="2.5"/><rect x="32" y="37" width="36" height="7" rx="3" fill="#031008"/><rect x="36" y="39" width="9" height="3" fill="#d8ffe4"/><rect x="55" y="39" width="9" height="3" fill="#d8ffe4"/></symbol>
    <symbol id="sil3" viewBox="0 0 100 100"><path d="M6 100C8 72 28 66 50 66s42 6 44 34z" fill="currentColor" opacity=".55"/><ellipse cx="50" cy="40" rx="19" ry="22" fill="currentColor" opacity=".6"/><path d="M28 28h44l8 4H20z" fill="#02060a" opacity=".9"/><path d="M30 28C32 14 68 14 70 28z" fill="#02060a" opacity=".9"/><rect x="33" y="38" width="34" height="7" rx="3" fill="#031008"/><rect x="36" y="40" width="10" height="3" fill="#d8ffe4"/><rect x="54" y="40" width="10" height="3" fill="#d8ffe4"/></symbol>
    <symbol id="sil4" viewBox="0 0 100 100"><path d="M5 100C7 74 28 66 50 66s43 8 45 34z" fill="currentColor" opacity=".5"/><ellipse cx="50" cy="40" rx="20" ry="24" fill="currentColor" opacity=".6"/><path d="M30 24h40v8H30z" fill="#02060a" opacity=".85"/><path d="M30 46C36 62 64 62 70 46" fill="#02060a" opacity=".85"/><rect x="34" y="35" width="32" height="7" rx="3" fill="#031008"/><rect x="37" y="37" width="9" height="3" fill="#d8ffe4"/><rect x="54" y="37" width="9" height="3" fill="#d8ffe4"/></symbol>
    <symbol id="bag" viewBox="0 0 24 26"><path d="M8 4l-2-3h12l-2 3c5 3 7 8 7 14 0 5-4 7-11 7S0 23 0 18C0 12 3 7 8 4z" fill="#c9a03a" stroke="#6b4e10" stroke-width="1"/><path d="M8 4h8" stroke="#6b4e10" stroke-width="1.6" fill="none"/><text x="12" y="20" text-anchor="middle" font-size="12" font-weight="700" fill="#4a3507" font-family="monospace">$</text></symbol>
    <symbol id="t-goggles" viewBox="0 0 48 48"><path d="M4 20h40v10a6 6 0 0 1-6 6h-8l-4-5h-4l-4 5h-8a6 6 0 0 1-6-6z" fill="none" stroke="currentColor" stroke-width="2.5"/><circle cx="15" cy="26" r="5" fill="currentColor" opacity=".7"/><circle cx="33" cy="26" r="5" fill="currentColor" opacity=".7"/><path d="M10 20l4-8h20l4 8" fill="none" stroke="currentColor" stroke-width="2"/></symbol>
    <symbol id="t-lockpick" viewBox="0 0 48 48"><path d="M6 40L30 16" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M30 16l4-8 4 2-2 4 4 2-4 4" fill="none" stroke="currentColor" stroke-width="2.5"/><rect x="2" y="36" width="12" height="8" rx="2" transform="rotate(-45 8 40)" fill="currentColor" opacity=".7"/></symbol>
    <symbol id="t-smoke" viewBox="0 0 48 48"><rect x="16" y="18" width="16" height="24" rx="4" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M20 18v-4h8v4M28 14h6" stroke="currentColor" stroke-width="2.5" fill="none"/><circle cx="12" cy="10" r="5" fill="currentColor" opacity=".4"/><circle cx="20" cy="6" r="4" fill="currentColor" opacity=".3"/><circle cx="36" cy="6" r="3" fill="currentColor" opacity=".3"/></symbol>
    <symbol id="t-phone" viewBox="0 0 48 48"><rect x="14" y="6" width="20" height="36" rx="3" fill="none" stroke="currentColor" stroke-width="2.5"/><rect x="18" y="11" width="12" height="12" fill="currentColor" opacity=".5"/><path d="M18 28h3M23 28h3M28 28h2M18 32h3M23 32h3M28 32h2M18 36h3M23 36h3M28 36h2" stroke="currentColor" stroke-width="2"/><path d="M30 6V1" stroke="currentColor" stroke-width="2.5"/></symbol>
  </defs>
</svg>

<div id="wall">
  <header id="top" aria-label="Shift status">
    <div><h1>NIGHT SHIFT</h1><div class="sub">SECURITY CONTROL · FIRST NATIONAL VAULT · <span class="ts">02:13:40</span></div></div>
    <div class="gauge"><span class="lbl">HEIST</span><span class="num" id="heist-num">1</span></div>
    <div class="gauge"><span class="lbl">CASH</span><span id="bags"></span><span class="num" id="cash-num">0/3</span></div>
    <div class="gauge"><span class="lbl">ALARMS</span><span id="leds"></span><span class="num" id="alarm-num">0/3</span></div>
    <div class="spacer"></div>
    <div id="shiftinfo"></div>
    <button class="btn cy" id="btn-settings" data-act="settings" aria-haspopup="dialog"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M10.3 2h3.4l.5 2.6 1.9.8 2.2-1.5 2.4 2.4-1.5 2.2.8 1.9 2.6.5v3.4l-2.6.5-.8 1.9 1.5 2.2-2.4 2.4-2.2-1.5-1.9.8-.5 2.6h-3.4l-.5-2.6-1.9-.8-2.2 1.5-2.4-2.4 1.5-2.2-.8-1.9L2 13.7v-3.4l2.6-.5.8-1.9-1.5-2.2 2.4-2.4 2.2 1.5 1.9-.8zM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z"/></svg>SHIFT SETTINGS</button>
  </header>
  <div id="ticker" aria-hidden="true"><span>ALARM ZONE ▮ ALARM ZONE ▮ ALARM ZONE ▮ ALARM ZONE ▮ ALARM ZONE ▮ ALARM ZONE ▮ ALARM ZONE ▮ ALARM ZONE ▮</span></div>

  <div id="main">
    <div id="left">
      <section id="crew" aria-label="Crew camera feeds"></section>

      <section id="vault" class="mon" aria-label="Vault floor camera">
        <div class="deco" aria-hidden="true">
          <div class="wall3d"></div>
          <svg class="door" viewBox="0 0 200 120"><circle cx="100" cy="70" r="62" fill="#0f1b1c" stroke="#2d4a45" stroke-width="5"/><circle cx="100" cy="70" r="46" fill="none" stroke="#2d4a45" stroke-width="3"/><g stroke="#4f7a6c" stroke-width="5" stroke-linecap="round"><path d="M100 70V30M100 70L135 90M100 70L65 90"/></g><circle cx="100" cy="70" r="9" fill="#7dffa0" opacity=".7"/></svg>
          <div class="floor"></div>
          <div class="beam"></div>
        </div>
        <div class="grain"></div>
        <div class="vhud t"><span>CAM 00 · VAULT FLOOR</span><span id="pips"></span><span><span class="rec">REC</span> <span class="ts">02:13:40</span></span></div>
        <div id="vinfo"></div>
        <div id="board"></div>
        <div id="rail">
          <div class="rhead">KEY CABINET <span id="rail-sub"></span></div>
          <div class="rails"><div class="tray" id="tray-stars"></div><div class="tray ex" id="tray-exits" hidden></div></div>
          <p id="rail-hint"></p>
        </div>
        <div id="tape"><span>VAULT OPEN</span> <span>VAULT OPEN</span> <span>VAULT OPEN</span></div>
        <div class="vhud b"><span id="evt">LASER GRID ARMED</span><span id="queue"></span></div>
        <div id="end"><h3 id="end-title"></h3><div id="end-sub"></div><div id="end-act"></div></div>
      </section>

      <section class="desk" aria-label="Console desk">
        <div class="surface"></div>
        <div id="mytile"></div>
        <div class="pocketcol">
          <div class="pocketzone">
            <span class="plabel">YOUR POCKET</span><span id="pickhint"></span>
            <svg class="lamp" viewBox="0 0 210 150" aria-hidden="true"><path d="M28 146h54" stroke="#222" stroke-width="10" stroke-linecap="round"/><path d="M55 142C55 100 40 70 80 50S150 30 160 40" fill="none" stroke="#555" stroke-width="5" stroke-linecap="round"/><path d="M150 26l32 8-8 22c-14 0-26-6-30-14z" fill="#3a3f42" stroke="#111" stroke-width="2"/><ellipse cx="176" cy="52" rx="12" ry="4" fill="#ffe29a"/></svg>
            <div class="cone"></div>
            <div id="pocket"></div>
          </div>
          <div id="myup"></div>
          <div id="best" aria-live="polite"></div>
        </div>
        <div class="sidecol"><div id="locker"></div><div id="contact"></div></div>
      </section>
    </div>

    <aside id="right">
      <section class="panel" id="ops"><h2><span>OPS</span><small class="ph" id="ops-phase"></small></h2><div id="status"></div><div id="opsbody"></div><div id="msg" role="status"></div></section>
      <section class="panel"><h2>POKER KEY <small>weak → strong</small></h2><ol id="pkey"></ol><p id="pkey-foot"></p></section>
      <section class="panel"><h2>SYSTEM LOG</h2><ul id="log"></ul></section>
    </aside>
  </div>
</div>

<dialog id="settings" aria-labelledby="set-title">
  <form method="dialog" id="set-form">
    <h2 id="set-title">SHIFT SETTINGS</h2>
    <div class="sub" id="set-sub">Applying restarts the shift with a fresh crew and deck.</div>
    <div id="set-list"></div>
    <div class="notice" id="set-notice"></div>
    <div id="set-error" role="alert"></div>
    <div class="foot"><button class="btn warn" value="cancel" id="set-cancel" formnovalidate>CANCEL</button><button class="btn" id="set-apply" value="apply">APPLY &amp; RESTART</button></div>
  </form>
</dialog>`;

/* Mounts the table into root. opts.online switches on presence and host-only controls; restart and settings are the page's. */
export function mountTable(root, opts) {
  hooks = {...hooks, ...opts};
  root.innerHTML = WALL_HTML;
  new ResizeObserver(layoutCrew).observe($('crew'));
}
