import {createRoom, join, act, view, makeDeck, evaluateHand, compareHands, chipValues, exitsRequired} from '../src/engine.js';

const CREW = ['Vega', 'Moss', 'Rook', 'Juno', 'Kit', 'Ash', 'Nico', 'Sable', 'Wren'];
const SPECIALIST_IN_PREPARE_ONLY = [3, 6, 8, 9];

function equity(pocket, board, opponents, samples = Math.ceil(300 / opponents)) {
  const visible = board.map(position => position[0]);
  const known = new Set([...pocket, ...board.flat()].map(c => c.id));
  const pool = makeDeck(false).filter(c => !known.has(c.id));
  let total = 0;
  for (let s = 0; s < samples; s++) {
    const deck = [...pool];
    const take = () => deck.splice(Math.floor(Math.random() * deck.length), 1)[0];
    const fullBoard = [...visible];
    while (fullBoard.length < 5) fullBoard.push(take());
    const community = fullBoard.map(c => [c]);
    const mine = evaluateHand(pocket, community);
    let beaten = 0;
    for (let o = 0; o < opponents; o++) {
      const cmp = compareHands(mine, evaluateHand([take(), take()], community));
      beaten += cmp > 0 ? 1 : cmp === 0 ? 0.5 : 0;
    }
    total += beaten / opponents;
  }
  return total / samples;
}

const lowest = cards => [...cards].sort((a, b) => a.rank - b.rank)[0];
const highest = cards => [...cards].sort((a, b) => b.rank - a.rank)[0];

export function createSoloHeist({players = 4, name = 'You', pace = 650, modules = {}, onChange = () => {}} = {}) {
  const me = 'you';
  const crewIds = CREW.slice(0, players - 1).map((n, i) => 'crew-' + i);
  let state, timers = [], last = null, equityCache = new Map();

  const emit = () => onChange(view(state, me), last);
  const run = (id, action) => {
    act(state, id, action);
    last = {...action, by: state.players.findIndex(p => p.id === id)};
    emit();
    schedule();
  };
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));
  const clear = () => { timers.forEach(clearTimeout); timers = []; };
  const isCrew = seat => state.players[seat].id !== me;
  const crewSeats = () => state.players.map((_, i) => i).filter(isCrew);

  function strength(seat) {
    const p = state.players[seat];
    const key = `${state.heist}:${state.round}:${seat}:${p.pocket.map(c => c.id + c.rank + c.suit).join()}`;
    if (!equityCache.has(key)) equityCache.set(key, holdem() ? equity(p.pocket, state.board, players - 1) : scoreStrength(view(state, p.id).best));
    return equityCache.get(key);
  }

  const holdem = () => view(state, me).config.poker === 'holdem';
  function scoreStrength(best) {
    if (!best) return 0.5;
    const [category, top = 8] = best.score;
    return Math.min(1, (category + (top - 2) / 13) / 4);
  }

  function wantedValue(seat) {
    const values = chipValues(players).sort((a, b) => a - b);
    return values[Math.round(strength(seat) * (values.length - 1))];
  }

  function phoneAction(seat) {
    const p = state.players[seat];
    const usable = p.phoneOptions.filter(n => state.phase === 'prepare' || !SPECIALIST_IN_PREPARE_ONLY.includes(n));
    if (!usable.length) return null;
    const specialist = usable[Math.floor(Math.random() * usable.length)];
    const top = highest(p.pocket.filter(c => !c.joker));
    return {type: 'specialist', specialist, target: seat, to: 0, rank: top?.rank ?? 14};
  }

  const crewPolicy = {
    prepare(seat) {
      const id = state.players[seat].id, p = state.players[seat];
      if (state.ready.includes(id)) return null;
      if (p.tool === 'phone' && !p.toolUsed && Math.random() < 0.7) return phoneAction(seat) ?? {type: 'ready'};
      if (p.tool === 'goggles' && !p.toolUsed && Math.random() < 0.5) return {type: 'goggles', card: highest(p.pocket).id};
      return {type: 'ready'};
    },
    'pocket-choice'(seat) {
      if (state.pending.seat !== seat) return null;
      const normal = state.pending.choices.filter(c => !c.joker);
      return {type: 'joker-choice', card: highest(normal).id};
    },
    'specialist-choice'(seat) {
      const pending = state.pending, p = state.players[seat];
      if (pending.kind === 'informant') return pending.seat === seat ? {type: 'specialist-choice', card: highest(p.pocket).id} : null;
      if (pending.kind === 'discard') {
        if (pending.seat !== seat) return null;
        const options = p.pocket.filter(c => !(pending.keepJack && c.id === 'specialist-jack'));
        return {type: 'specialist-choice', card: lowest(options).id};
      }
      if (pending.kind === 'pass') return Object.hasOwn(pending.choices, p.id) ? null : {type: 'specialist-choice', card: lowest(p.pocket).id};
      if (pending.kind === 'mix') return pending.seen.includes(p.id) ? null : {type: 'specialist-choice'};
      return null;
    },
    chips(seat) {
      const humanHolds = state.chips.some(c => c.owner === 0);
      const held = state.chips.find(c => c.owner === seat);
      if (!held) {
        const want = wantedValue(seat);
        const free = state.chips.filter(c => c.owner === null).sort((a, b) => Math.abs(a.value - want) - Math.abs(b.value - want));
        const target = free.find(c => c.value === want) ?? (free.length > 1 || humanHolds ? free[0] : null);
        return target ? {type: 'claim', chip: target.id, exit: false} : null;
      }
      const freeExit = state.exits.find(c => c.owner === null);
      const hasExit = state.exits.some(c => c.owner === seat);
      if (!freeExit || hasExit) return null;
      const exited = new Set(state.exits.map(c => c.owner));
      const weakestCrew = state.chips.filter(c => c.owner !== null && isCrew(c.owner) && !exited.has(c.owner)).sort((a, b) => a.value - b.value);
      const freeExits = state.exits.filter(c => c.owner === null).length;
      return weakestCrew.slice(0, freeExits).some(c => c.owner === seat) ? {type: 'claim', chip: freeExit.id, exit: true} : null;
    },
    'dealer-offer'(seat) {
      return state.pending.seat === seat ? {type: 'dealer-offer', accept: Math.random() < 0.5} : null;
    },
    'dealer-pick'(seat) {
      if (state.pending.seat !== seat) return null;
      const pending = view(state, state.players[seat].id).pending;
      const options = [...pending.options].filter(c => !c.joker).concat(pending.options.filter(c => c.joker));
      const picked = pending.source === 'pocket' ? [...options].sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0)) : options;
      return {type: 'dealer-pick', cards: picked.slice(0, pending.count).map(c => c.id)};
    },
    vote(seat) {
      const pending = view(state, state.players[seat].id).pending;
      if (pending.responded) return null;
      const ranks = state.board.map(position => Math.max(...position.map(c => c.rank ?? 0)));
      return {type: 'vote', position: ranks.indexOf(Math.min(...ranks))};
    },
    guess(seat) {
      const pending = view(state, state.players[seat].id).pending;
      if (!pending.mayAnswer || state.pending.seat !== 0) return null;
      const options = pending.options.map(([value]) => value);
      return {type: 'guess', value: options[Math.floor(options.length / 2)]};
    },
    showdown(seat) {
      return state.showdownOrder[state.showdownIndex] === seat ? {type: 'reveal'} : null;
    },
  };

  function schedule() {
    clear();
    const policy = crewPolicy[state.phase];
    if (!policy) return;
    const delay = state.phase === 'chips' ? pace + Math.random() * pace : state.phase === 'showdown' ? pace * 1.4 : pace / 2;
    later(() => {
      for (const seat of crewSeats()) {
        const action = policy(seat);
        if (action) { run(state.players[seat].id, action); return; }
      }
    }, delay);
  }

  function restart() {
    clear();
    equityCache = new Map();
    state = createRoom('SOLO', name, me);
    crewIds.forEach((id, i) => join(state, CREW[i], id));
    act(state, me, {type: 'configure', config: {morePlayers: players > 6, jokers: false, tools: false, vaults: false, ...modules}});
    last = null;
    run(me, {type: 'start'});
  }

  restart();
  return {
    get view() { return view(state, me); },
    seat: 0,
    ready: () => run(me, {type: 'ready'}),
    claim: chip => run(me, {type: 'claim', chip, exit: false}),
    release: chip => run(me, {type: 'release', chip, exit: false}),
    claimExit: chip => run(me, {type: 'claim', chip, exit: true}),
    releaseExit: chip => run(me, {type: 'release', chip, exit: true}),
    reveal: tool => run(me, {type: 'reveal', ...tool}),
    nextHeist: () => run(me, {type: 'next-heist'}),
    restart,
    send: action => run(me, action),
  };
}
