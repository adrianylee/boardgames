// The racer registry: every racer from the base game (36), Second Wind (36) and our own custom set (34) is one entry.
//
//   RACERS[id] = { name, set: 'base' | 'second-wind' | 'custom', power, text, ...hooks }
//
// Phase hooks the race engine calls (all optional). `me` is the racer holding the power.
//   setup(g, me)                  "before my race"
//   turnStart(g, me)              at the start of my turn
//   anyTurnStart(g, me, ev)       another racer (ev.x) starts its turn
//   preMain(g, me)                just before I choose how to take my main move
//   mainOptions(g, me, opts, ctl) ways to take the main move other than rolling; alt(g, me, v) performs one
//   dice                          how many dice I roll for a main move
//   forceDie / rerollDie / afterReroll   change any die anyone rolls
//   rerollSource / useReroll      an optional reroll offered to the roller
//   forceReroll                   an optional reroll another racer may force
//   faceDie(g, me)                my main-move die is chosen and I may still turn it over (Mirrorball); runs before anything reacts
//   mainRolled(g, me, ev)         a main-move die is final (ev.x rolled ev.v; ev.prev is the final die of the rolled main move before it)
//   mainPlan(g, me, mover, plan)  reshape a main move (direction, multiplier)
//   moveMod(g, me, mover, plan)   +/- to someone's main move
//   ride / skipsOccupied / blocksFinish / solid   how moving and stopping work around me
//   passed(g, me, ev)             ev.r passed the racers in ev.list
//   stopped(g, me, ev)            ev.r stopped on a space; ev.with were already there
//   moved(g, me, ev)              ev.r went from ev.from to ev.to (ev.d progress, ev.kind move/warp/bump, ev.by whose power)
//   wouldTrip(g, me, ev)          I am about to trip; return true after emitting a prompt to take the trip over
//   tripped(g, me, ev)            ev.r just tripped
//   onPower(g, me, ev)            another racer's power happened
//   turnEnd(g, me, ev)            ev.x ended its turn
//   firstFinish / finished        someone crossed the line
//   raceEnd(g, me)                the race is over
//   on[key]                       continuations for this power's prompts and dice
// Flags: copies (Copy Cat), voids (<NULL>), rollsTripped (Penguin), offTrack (works outside a race), immune (Ghost),
//   scenic (Derrick: harmful board effects pass me by), tumble (Tumbla: backward moves and warps go forward). `strike` is a crossed-out word the client shows before the name.
// Positions are compared through prog() and stepped with fwd(), so every power still works after Scammer swaps the lines.
import { emit, fx, say, nm, mark, move, warp, trip, knock, call, roll, ask, yn, pts, RC, live, inOrder, others, at, lead, last, leftOf, powersOf, holders, planMain, copyChoices, retire, prog, progAt, fwd, startSq, immune, flip, rnd } from './race.js';
import { CORNER1, CORNER2, FIN, MYSTERY_SQUARE, MAX_CHAIN, chase } from './boards.js';

const keys = (l) => l.map((r) => r.key);
const SIX = [1, 2, 3, 4, 5, 6];
// Melara's main-move bonus for 0, 1 and 2 rocket stages.
const THRUST = [0, 3, 7];
const plan = (g) => g.race.turn.plan;
const mine = (me, ev) => ev.x === me.key && !ev.extra;
// Queue a power's follow-up for the end of the holder's own main move (it does not run if the move is cancelled).
const afterMain = (id, k) => (g, me, mover, P) => { if (mover === me && P.base != null) P.post.push(call(me, id, k, {})); };
const diceOf = (g, ev) => ev.dice ?? g.race.turn.dice ?? [];
// Take on another racer's card (Egg, Twin, Understudy), including its "before my race" power.
function adopt(g, me, ids, as) {
  me.powers = ids; me.as = as;
  fx(g, { t: 'gain', r: me.key, p: as, how: 'adopt' });
  say(g, `${nm(me)} races with the power of ${RACERS[as].name}.`);
  emit(ids.filter((p) => RACERS[p].setup).map((p) => ({ t: 'hook', h: 'setup', r: me.key, p })));
}

// Trini's objects, one picked at random for each stash. The client draws them in her flippers and on her head.
const TRINKETS = ['bear', 'mini', 'bouquet'], TRINKET_NAMES = { bear: 'a teddy bear', mini: 'a mini Scammer', bouquet: 'a bouquet' };
const TRINI_SET = 3, TRINI_PAY = 5;
const objs = (me) => me.mem.objs ?? [];

// U-Haul's cargo: a map space it can lift. Portals, the twist card and the mystery trampoline stay put.
const CARGO = { trip: 'root', move: 'tree', mud: 'mud hole', oasis: 'oasis', dune: 'dune', gulch: 'gulch', crumble: 'crumbling ledge', tramp: 'trampoline' };
const cargoName = (c) => (c.kind === 'move' && c.n > 0 ? 'sunbeam' : CARGO[c.kind]);
function cargoAt(g, i) {
  const s = g.race.specials.find((x) => x.i === i), map = g.race.map ?? {};
  if (s) return CARGO[s.kind] && s.kind !== 'tramp' && !(s.kind === 'crumble' && map.crumbled?.includes(i)) ? { ...s } : null;
  return map.tramps?.includes(i) ? { i, kind: 'tramp' } : null;
}
function canDrop(g, c, i) {
  const race = g.race, map = race.map ?? {};
  if (i === startSq(g) || i === race.goal || i <= 0 || i >= FIN || race.specials.some((s) => s.i === i) || map.tramps?.includes(i) || map.crumbled?.includes(i)) return false;
  if (c.kind === 'tramp') return !(race.board === 'bouncyBoulevard' && i === MYSTERY_SQUARE);
  if (c.kind !== 'move') return true;
  if (i + c.n < 1 || i + c.n > FIN - 1) return false;
  const r = chase([...race.specials, { ...c, i }], i);
  return !r.loop && r.jumps <= MAX_CHAIN;
}

export const RACERS = {
  // ======================= base game =======================
  alchemist: { name: 'Alchemist', set: 'base', power: "TRANSMUTE 'N' SCOOT", text: 'When I roll a 1 or 2 for my main move, I can move 4 instead.',
    mainRolled(g, me, ev) { const P = plan(g); if (mine(me, ev) && P && !P.cancel && (P.v === 1 || P.v === 2)) emit(yn(me, 'alchemist', 'gold', `Alchemist rolled a ${P.v}. Move 4 instead?`)); },
    on: { gold(g, me, v) { const P = plan(g); if (v && P) { P.base = 4; P.fixed = true; emit(mark(me, 'alchemist')); } } } },
  babayaga: { name: 'Baba Yaga', set: 'base', power: 'LEG IT', text: 'Trip any racer that stops on my space, or when I stop on theirs.',
    stopped(g, me, ev) {
      if (ev.r === me.key) { const l = ev.with.map((k) => RC(g, k)).filter(live); if (l.length) emit(l.map((o) => trip(o)), mark(me, 'babayaga')); }
      else if (ev.with.includes(me.key)) emit(trip(RC(g, ev.r)), mark(me, 'babayaga'));
    } },
  banana: { name: 'Banana', set: 'base', power: 'THE SLIP', text: 'I trip any racer that passes me.',
    passed(g, me, ev) { if (ev.list.includes(me.key)) emit(trip(RC(g, ev.r)), mark(me, 'banana')); } },
  bigbaby: { name: 'Big Baby', printed: 'Huge Baby', set: 'base', power: 'REALLY HUGE', text: 'No one can ever be on my space, besides the Start. Whenever that would happen, put the racer on the space behind me instead.',
    solid: true },
  blimp: { name: 'Blimp', set: 'base', power: 'BLOW IT', text: 'When I start my turn before the second corner of the track, I get +3 to my main move. On or after that corner, I get -1.',
    moveMod: (g, me, mover) => (mover !== me ? 0 : progAt(g, g.race.turn.start) < CORNER2 ? 3 : -1) },
  centaur: { name: 'Centaur', set: 'base', power: 'HOOFWHACK', text: 'When I pass a racer, they move backwards 2.',
    passed(g, me, ev) { if (ev.r === me.key) emit(ev.list.map((k) => move(RC(g, k), -2)), mark(me, 'centaur')); } },
  cheerleader: { name: 'Cheerleader', set: 'base', power: 'RAH RAH', text: 'At the start of my turn, I can make the racers in last place move 2. If I do, I move 1.',
    turnStart(g, me) { emit(yn(me, 'cheerleader', 'rah', 'Cheerleader: cheer last place on? They move 2, then you move 1.')); },
    on: { rah(g, me, v) { if (!v) return; const l = last(g); emit(l.map((o) => move(o, 2, { group: keys(l) })), move(me, 1), mark(me, 'cheerleader')); } } },
  coach: { name: 'Coach', set: 'base', power: 'GOOD HUSTLE', text: 'Everyone on my space gets +1 to their main move, including me.',
    moveMod: (g, me, mover) => (mover.pos === me.pos ? 1 : 0) },
  copycat: { name: 'Copy Cat', set: 'base', power: 'COPY THAT', text: "I have the power of the racer currently in the lead. If there's a tie, I pick.",
    copies: true,
    turnStart(g, me) { const c = copyChoices(g, me); if (new Set(c.map((r) => r.as ?? r.id)).size > 1) emit(ask(me, 'copycat', 'pick', { ui: 'racer', opts: keys(c), text: 'Copy Cat: the lead is tied. Whose power do you copy?' })); },
    on: { pick(g, me, v) { me.copy = v; } } },
  dicemonger: { name: 'Dicemonger', set: 'base', power: 'DICEY DEALS', text: 'Anyone can reroll their main move once per turn. When another racer does it, I move 1.',
    rerollSource: (g, me, roller, T) => !T.monger,
    useReroll(g, me, roller, T) { T.monger = true; emit(roller !== me ? move(me, 1) : null, mark(me, 'dicemonger')); } },
  duelist: { name: 'Duelist', set: 'base', power: 'DUEL!', text: 'Whenever a racer shares my space, I can shout DUEL! We roll our dice and whoever rolls highest moves 2. I win ties.',
    stopped(g, me, ev) { const l = ev.r === me.key ? ev.with : ev.with.includes(me.key) ? [ev.r] : []; emit(l.map((k) => RC(g, k)).filter(live).map((o) => duelAsk(g, me, o))); },
    turnStart(g, me) { emit(at(g, me.pos, me).map((o) => duelAsk(g, me, o))); },
    on: {
      duel(g, me, v, d) { const o = RC(g, d.opp); if (v && live(o) && live(me) && o.pos === me.pos) emit(roll(me, 'duel', call(me, 'duelist', 'mine', { opp: o.key }))); },
      mine(g, me, ev) { emit(roll(RC(g, ev.opp), 'duel', call(me, 'duelist', 'theirs', { opp: ev.opp, a: ev.dice[0] }))); },
      theirs(g, me, ev) { const o = RC(g, ev.opp), win = ev.a >= ev.dice[0] ? me : o; say(g, `Duel! ${nm(me)} ${ev.a}, ${nm(o)} ${ev.dice[0]}. ${nm(win)} moves 2.`); emit(move(win, 2), mark(me, 'duelist')); },
    } },
  egg: { name: 'Egg', set: 'base', power: 'SCRAMBLE', text: 'Before my race, draw 3 new racers from the deck and pick one. I have its powers.',
    setup(g, me) { const c = g.deck.splice(0, 3); if (c.length) emit(ask(me, 'egg', 'hatch', { ui: 'card', opts: c, text: 'Egg: pick the racer you hatch into' })); },
    on: { hatch(g, me, v) { adopt(g, me, [v], v); } } },
  flipflop: { name: 'Flip Flop', set: 'base', power: 'FLOP FLIP', text: 'I can skip rolling for my main move and swap spaces with another racer instead.',
    mainOptions(g, me, opts) { const t = others(g, me).filter((o) => o.pos !== me.pos); if (t.length) opts.push({ o: 'flipflop', targets: keys(t) }); },
    alt(g, me, v) { emit({ t: 'swap', a: me.key, b: v.target, src: 'flipflop' }, mark(me, 'flipflop')); } },
  genius: { name: 'Genius', set: 'base', power: 'THINK GOOD', text: "I can predict what number I'll roll for my main move. If I'm right, I take an extra turn.",
    preMain(g, me) { emit(ask(me, 'genius', 'guess', { ui: 'num', opts: SIX, none: true, text: 'Genius: predict your roll' })); },
    mainRolled(g, me, ev) { const P = plan(g); if (mine(me, ev) && P && P.v != null && P.v === g.race.turn.genius) { g.race.nextUp = me.key; say(g, 'Genius called it and takes an extra turn.'); emit(mark(me, 'genius')); } },
    on: { guess(g, me, v) { g.race.turn.genius = v; if (v) { fx(g, { t: 'guess', r: me.key, n: v }); say(g, `Genius predicts a ${v}.`); } } } },
  gunk: { name: 'Gunk', set: 'base', power: "GOOP 'EM", text: 'Other racers get -1 to their main move.',
    moveMod: (g, me, mover) => (mover !== me ? -1 : 0) },
  hare: { name: 'Hare', set: 'base', power: 'HUBRIS', text: 'I get +2 to my main move. When I start my turn alone in the lead, I skip my main move.',
    moveMod: (g, me, mover) => (mover === me ? 2 : 0),
    turnStart(g, me) { const l = lead(g); if (l.length === 1 && l[0] === me && others(g, me).length) { g.race.turn.skip = true; say(g, 'Hare is alone in the lead and takes a nap.'); emit(mark(me, 'hare')); } } },
  heckler: { name: 'Heckler', set: 'base', power: 'SCHADENFREUDE', text: 'When a racer ends their turn within 1 space of where they started, I move 2.',
    turnEnd(g, me, ev) { const x = RC(g, ev.x); if (live(x) && Math.abs(x.pos - g.race.turn.start) <= 1) emit(move(me, 2), mark(me, 'heckler')); } },
  hypnotist: { name: 'Hypnotist', set: 'base', power: 'HSSSSST', text: 'At the start of my turn, I can warp a racer to my space.',
    turnStart(g, me) { emit(ask(me, 'hypnotist', 'come', { ui: 'racer', opts: keys(others(g, me).filter((o) => o.pos !== me.pos)), none: true, text: 'Hypnotist: warp a racer to your space?' })); },
    on: { come(g, me, v) { if (v) emit(warp(RC(g, v), me.pos), mark(me, 'hypnotist')); } } },
  inchworm: { name: 'Inchworm', set: 'base', power: 'WRIGGLE', text: 'When another racer rolls a 1 for their main move, they skip that move and I move 1.',
    mainRolled(g, me, ev) { const P = plan(g); if (ev.x !== me.key && P && diceOf(g, ev).includes(1) && !immune(g, RC(g, ev.x))) { P.cancel = true; emit(move(me, 1), mark(me, 'inchworm')); } } },
  lackey: { name: 'Lackey', set: 'base', power: 'VERY GOOD SIRE', text: 'When another racer rolls a 6 for their main move, I move 2.',
    mainRolled(g, me, ev) { if (ev.x !== me.key && diceOf(g, ev).includes(6)) emit(move(me, 2), mark(me, 'lackey')); } },
  leaptoad: { name: 'Leaptoad', set: 'base', power: 'JUMPFROG', text: 'I skip spaces with other racers on them.',
    skipsOccupied: true },
  longlegs: { name: 'Long Legs', printed: 'Legs', set: 'base', power: 'JOG', text: 'I can skip rolling for my main move and move 5 instead.',
    mainOptions(g, me, opts) { opts.push({ o: 'longlegs' }); },
    alt(g, me) { emit(mark(me, 'longlegs')); planMain(g, me, 5); } },
  loveableloser: { name: 'Loveable Loser', set: 'base', power: "D'AWW", text: "At the start of my turn, I get 1 point chip if I'm alone in last place.",
    turnStart(g, me) { const l = last(g); if (l.length === 1 && l[0] === me && others(g, me).length) { pts(g, me.owner, 1, me, 'loveableloser'); emit(mark(me, 'loveableloser')); } } },
  magician: { name: 'Magician', set: 'base', power: 'POOF', text: 'I can reroll my main move up to two times.',
    rerollSource: (g, me, roller, T) => roller === me && T.magic < 2,
    useReroll(g, me, roller, T) { T.magic++; emit(mark(me, 'magician')); } },
  mastermind: { name: 'Mastermind', set: 'base', power: 'KNOW-IT-ALL', text: "At the start of my first turn, I predict which racer will win. If I'm right, the race ends immediately and I finish 2nd.",
    turnStart(g, me) { if (me.turns === 1 && !me.mem.predict) emit(ask(me, 'mastermind', 'predict', { ui: 'racer', opts: keys(inOrder(g)), text: 'Mastermind: who will win this race?' })); },
    finished(g, me, fin) {
      if (fin.place !== 1 || me.mem.predict !== fin.key) return;
      emit(mark(me, 'mastermind'));
      if (me === fin) g.race.sweep = me.key;
      else if (live(me) && g.race.placed.length < 2) { retire(g, me, 'finished'); me.place = g.race.placed.push(me.key); fx(g, { t: 'finish', r: me.key, place: 2 }); }
      say(g, `Mastermind predicted ${nm(fin)}. The race ends and Mastermind takes 2nd.`);
      emit({ t: 'end', why: 'mastermind' });
    },
    on: { predict(g, me, v) { me.mem.predict = v; fx(g, { t: 'predict', r: me.key, x: v }); say(g, `Mastermind predicts ${nm(RC(g, v))} will win.`); } } },
  mouth: { name: 'M.O.U.T.H.', set: 'base', power: 'CHOMP', text: "When I stop on a space with exactly one other racer, they're eliminated from the race.",
    stopped(g, me, ev) { if (ev.r === me.key && ev.n === 1 && ev.with.length === 1 && live(RC(g, ev.with[0]))) emit(knock(RC(g, ev.with[0]), { src: 'mouth' }), mark(me, 'mouth')); } },
  partyanimal: { name: 'Party Animal', set: 'base', power: 'ANIMAL MAGNETISM', text: 'At the start of my turn, all racers move 1 space towards me. Each other racer on my space gives me +1 to my main move.',
    turnStart(g, me) { const l = others(g, me).filter((o) => o.pos !== me.pos); if (l.length) emit(l.map((o) => move(o, Math.sign(prog(g, me) - prog(g, o)), { group: keys(l) })), mark(me, 'partyanimal')); },
    moveMod: (g, me, mover) => (mover === me ? at(g, me.pos, me).length : 0) },
  rocketscientist: { name: 'Rocket Scientist', set: 'base', power: 'KABLOOEY', text: 'I can double my main move roll. When I do, I trip.',
    mainRolled(g, me, ev) { const P = plan(g); if (mine(me, ev) && P && !P.cancel && P.rolled) emit(yn(me, 'rocketscientist', 'boom', `Rocket Scientist rolled a ${P.v}. Double it and trip?`)); },
    on: { boom(g, me, v) { const P = plan(g); if (v && P) { P.mult *= 2; P.post.push(trip(me, { src: 'rocket' })); emit(mark(me, 'rocketscientist')); } } } },
  romantic: { name: 'Romantic', set: 'base', power: 'AH, LOVE!', text: 'When anyone stops on a space with exactly one other racer, I move 2.',
    stopped(g, me, ev) { if (ev.n === 1 && ev.with.length === 1) emit(move(me, 2), mark(me, 'romantic')); } },
  scoocher: { name: 'Scoocher', set: 'base', power: 'SCOOCH SCOOCH', text: "When another racer's power happens, I move 1.",
    onPower(g, me) { emit(move(me, 1), mark(me, 'scoocher')); } },
  sisyphus: { name: 'Sisyphus', set: 'base', power: "KEEP ROLLIN'", text: 'Before my race, I take 4 point chips. When I roll a 6 for my main move, instead of moving, I warp to the Start and lose 1 point chip.',
    setup(g, me) { pts(g, me.owner, 4, me, 'sisyphus'); say(g, 'Sisyphus takes 4 point chips.'); },
    mainRolled(g, me, ev) { const P = plan(g); if (mine(me, ev) && P && !P.cancel && P.v === 6) { P.cancel = true; pts(g, me.owner, -1, me, 'sisyphus'); emit(warp(me, startSq(g), { src: 'sisyphus' }), mark(me, 'sisyphus')); } } },
  skipper: { name: 'Skipper', set: 'base', power: 'SALTY DOG', text: 'When anyone rolls a 1 for their main move, I go next in turn order.',
    mainRolled(g, me, ev) { if (diceOf(g, ev).includes(1)) { g.race.nextUp = me.key; say(g, 'A 1! Skipper goes next.'); emit(mark(me, 'skipper')); } } },
  stickler: { name: 'Stickler', set: 'base', power: 'ACTUALLY...', text: "Other racers can only cross the finish line by moving the exact amount they need. If they overshoot, they don't move.",
    blocksFinish: (g, me, mover) => mover !== me },
  suckerfish: { name: 'Suckerfish', set: 'base', power: 'SUCKER!', text: 'When a racer starts a move on my space, I can move with them.',
    ride: (g, me, mover, ev) => mover !== me && mover.pos === me.pos && !(ev.group ?? []).includes(me.key) },
  thirdwheel: { name: 'Third Wheel', set: 'base', power: 'ROLL THROUGH', text: 'At the start of my turn, I can warp to any space with exactly 2 racers on it.',
    turnStart(g, me) {
      const n = {};
      for (const o of others(g, me)) n[o.pos] = (n[o.pos] ?? 0) + 1;
      emit(ask(me, 'thirdwheel', 'join', { ui: 'space', opts: Object.keys(n).map(Number).filter((p) => n[p] === 2 && p !== me.pos), none: true, text: 'Third Wheel: warp to a space with exactly 2 racers?' }));
    },
    on: { join(g, me, v) { if (v != null) emit(warp(me, v), mark(me, 'thirdwheel')); } } },
  twin: { name: 'Twin', set: 'base', power: 'DOUBLE DIP', text: 'Before my race, I can pick a racer who won a previous race and race with their powers.',
    setup(g, me) { emit(ask(me, 'twin', 'dip', { ui: 'card', opts: [...new Set(g.winners)].filter((id) => id !== 'twin'), none: true, text: 'Twin: race with the powers of a past winner?' })); },
    on: { dip(g, me, v) { if (v) adopt(g, me, [v], v); } } },

  // ======================= Second Wind =======================
  bitemark: { name: 'Bite Mark', set: 'second-wind', power: 'HUUAARRGGHHH!!!!', text: 'When I roll a 1 or 2 for my main move, I transform into a W.E.R.E.M.O.U.T.H. who eliminates any racers I pass.',
    mainRolled(g, me, ev) { const P = plan(g); if (mine(me, ev) && P && !me.were && (P.v === 1 || P.v === 2)) { me.were = true; fx(g, { t: 'transform', r: me.key }); say(g, 'Bite Mark transforms into the W.E.R.E.M.O.U.T.H.!'); emit(mark(me, 'bitemark')); } },
    passed(g, me, ev) { if (ev.r === me.key && me.were) emit(ev.list.map((k) => knock(RC(g, k), { src: 'were' })), mark(me, 'bitemark')); } },
  blunderdog: { name: 'Blunderdog', set: 'second-wind', power: 'BLUNDERTRAIL', text: "When I'm in last place, triple my main move roll. When I'm not, I move backwards for my main move instead.",
    mainPlan(g, me, mover, P) { if (mover !== me) return; if (last(g).includes(me)) { if (P.rolled && !P.fixed) P.mult *= 3; } else P.dir *= -1; emit(mark(me, 'blunderdog')); } },
  cheatah: { name: 'Cheatah', set: 'second-wind', power: 'SLEIGHT OF PAW', text: "Instead of rolling for my main move, I secretly set my die to any number. If the player to my right guesses the number, I don't move.",
    mainOptions(g, me, opts, ctl) { opts.push({ o: 'cheatah', nums: SIX }); if (!powersOf(g, me).some((p) => RACERS[p].dice)) ctl.noRoll = true; },
    alt(g, me, v) {
      const { order, racers } = g.race, i = order.indexOf(me.key);
      let who = null;
      for (let k = 1; k < order.length && who == null; k++) { const r = racers[order[(i - k + order.length) % order.length]]; if (r.owner !== me.owner) who = r.owner; }
      g.race.turn.secret = v.n;
      if (who == null) return RACERS.cheatah.on.guess(g, me, null);
      emit(ask(me, 'cheatah', 'guess', { who, ui: 'num', opts: SIX, text: `Guess the number ${nm(me)} secretly set. Guess right and it does not move.` }));
    },
    on: { guess(g, me, v) {
      const n = g.race.turn.secret;
      g.race.turn.secret = null;
      fx(g, { t: 'cheat', r: me.key, n, guess: v });
      emit(mark(me, 'cheatah'));
      if (v === n) { say(g, `Caught! Cheatah set a ${n} and does not move.`); fx(g, { t: 'nomove', r: me.key, why: 'caught' }); }
      else { say(g, `Cheatah set a ${n}${v ? ` (the guess was ${v})` : ''}.`); planMain(g, me, n); }
    } } },
  critic: { name: 'Critic', set: 'second-wind', power: 'BON MOTS', text: 'I can make racers ahead of me reroll their main move once per turn.',
    forceReroll: (g, me, roller, T) => roller !== me && prog(g, roller) > prog(g, me) && T.crit[me.key] !== 1 && T.crit[me.key] !== 'n' + T.gen,
    on: { force(g, me, v, d) {
      const T = g.race.turn, x = RC(g, d.x);
      if (!v) { T.crit[me.key] = 'n' + T.gen; return; }
      T.crit[me.key] = 1;
      emit(mark(me, 'critic'), roll(x, 'main', { t: 'rolled', r: x.key, gen: ++T.gen, st: 0 }));
    } } },
  diva: { name: 'Diva', set: 'second-wind', power: 'QUELLE DRAMATIQUE!', text: "If I'm in last place at the start of my turn, I swap spaces with the lead racer. Otherwise, I swap with the last place racer.",
    turnStart(g, me) {
      const pool = (last(g).includes(me) ? lead(g) : last(g)).filter((o) => o !== me && o.pos !== me.pos);
      if (pool.length === 1) emit({ t: 'swap', a: me.key, b: pool[0].key, src: 'diva' }, mark(me, 'diva'));
      else if (pool.length) emit(ask(me, 'diva', 'swap', { ui: 'racer', opts: keys(pool), text: 'Diva: swap spaces with which racer?' }));
    },
    on: { swap(g, me, v) { emit({ t: 'swap', a: me.key, b: v, src: 'diva' }, mark(me, 'diva')); } } },
  doppelgangster: { name: 'Doppelgängster', set: 'second-wind', power: 'TAKE A DIVE', text: 'The racer who finishes 1st is eliminated instead. I get their power.',
    firstFinish(g, me, fin) {
      if (g.race.dived) return false;
      g.race.dived = true;
      retire(g, fin, 'out');
      g.race.outs.push(fin.key);
      fx(g, { t: 'out', r: fin.key, src: 'dive' });
      say(g, `${nm(fin)} crosses first, takes a dive and is eliminated.`);
      if (me !== fin) { const got = fin.powers.filter((p) => !RACERS[p].offTrack && !me.extra.includes(p)); me.extra.push(...got); if (got.length) fx(g, { t: 'gain', r: me.key, p: got[0], how: 'dive' }); }
      emit(mark(me, 'doppelgangster'));
      return true;
    } },
  gloth: { name: 'Gloth', set: 'second-wind', power: 'GLORPOR', text: "I get -1 to my main move. When the race ends, I get 3 points if I'm not past the second corner.",
    moveMod: (g, me, mover) => (mover === me ? -1 : 0),
    raceEnd(g, me) { if (prog(g, me) <= CORNER2) { pts(g, me.owner, 3, me, 'gloth'); say(g, 'Gloth never made it past the second corner: 3 points.'); } } },
  hogknight: { name: 'Hog Knight', set: 'second-wind', power: 'PIGGYBACK', text: "I start my race on a hog that gives +2 to its rider's main move. When a racer stops on the hog's space, they take it.",
    setup(g, me) { g.race.hogs.push({ rider: me.key, pos: me.pos }); fx(g, { t: 'hog', r: me.key }); } },
  hopfrog: { name: 'Hopfrog', set: 'second-wind', power: 'BOIOIOING', text: 'When I end my turn 1 space behind a racer, I take an extra turn.',
    turnEnd(g, me, ev) { if (ev.x === me.key && at(g, me.pos + fwd(g)).length) { g.race.nextUp = me.key; say(g, 'Hopfrog is right behind someone and takes an extra turn.'); emit(mark(me, 'hopfrog')); } } },
  hotel: { name: 'Hotel', set: 'second-wind', power: 'MONOPOLIZE', text: "When a racer stops on my space, they pay me 1 point. If they can't, they trip.",
    stopped(g, me, ev) {
      if (ev.r === me.key || !ev.with.includes(me.key)) return;
      const x = RC(g, ev.r);
      if (immune(g, x)) return;
      if (x.owner !== me.owner) { if (g.players[x.owner].points > 0) { pts(g, x.owner, -1, x, 'rent'); pts(g, me.owner, 1, me, 'rent'); } else emit(trip(x, { src: 'hotel' })); }
      emit(mark(me, 'hotel'));
    } },
  icarus: { name: 'Icarus', set: 'second-wind', power: 'FLIGHT RISK', text: "I get +3 to my main move. If I roll a 6 for my main move, I'm eliminated.",
    moveMod: (g, me, mover) => (mover === me ? 3 : 0),
    mainRolled(g, me, ev) { const P = plan(g); if (mine(me, ev) && P && P.v === 6) { P.cancel = true; emit(knock(me, { src: 'sun' }), mark(me, 'icarus')); } } },
  kingtripper: { name: 'Kingtripper', set: 'second-wind', power: 'REGISLIDE', text: 'At the start of my turn, I can trip the lead racer.',
    turnStart(g, me) { emit(ask(me, 'kingtripper', 'trip', { ui: 'racer', opts: keys(lead(g).filter((o) => o !== me && !o.tripped)), none: true, text: 'Kingtripper: trip the lead racer?' })); },
    on: { trip(g, me, v) { if (v) emit(trip(RC(g, v), { src: 'king' }), mark(me, 'kingtripper')); } } },
  kraken: { name: 'Kraken', set: 'second-wind', power: 'GET OVER HERE', text: 'Once per race, at the start of my turn, I can warp all other racers to my space and trip them.',
    turnStart(g, me) { if (!me.mem.kraken && others(g, me).length) emit(yn(me, 'kraken', 'grab', 'Kraken: warp every other racer to your space and trip them? Once per race.')); },
    on: { grab(g, me, v) { if (!v) return; me.mem.kraken = true; const l = others(g, me); emit(l.map((o) => warp(o, me.pos, { group: keys(l), quiet: true, src: 'kraken' })), l.map((o) => trip(o, { src: 'kraken' })), mark(me, 'kraken')); } } },
  lesaboteur: { name: 'Le Saboteur', set: 'second-wind', power: 'TROIS REVOIR', text: 'When other racers roll a 3 for their main move, they move backwards instead.',
    mainRolled(g, me, ev) { const P = plan(g); if (ev.x !== me.key && P && !P.cancel && !P.sab && diceOf(g, ev).includes(3) && !immune(g, RC(g, ev.x))) { P.dir *= -1; P.sab = true; emit(mark(me, 'lesaboteur')); } } },
  magicalathlete: { name: 'Magical Athlete', set: 'second-wind', power: 'FLEXOMANCY', text: 'When I roll this for my main move... 1: I move 7. 2: The last place racer warps to me. 3: I warp to another racer and trip them. 4: I move 4 and take an extra turn. 5: The lead racer moves backwards 5. 6: I move 6 and trip any racers I pass.',
    mainRolled(g, me, ev) {
      const P = plan(g), T = g.race.turn;
      if (!mine(me, ev) || !P || P.cancel) return;
      if (P.v === 1) { P.base = 7; P.fixed = true; }
      else if (P.v === 2) { P.cancel = true; const l = last(g).filter((o) => o !== me && o.pos !== me.pos); emit(l.map((o) => warp(o, me.pos, { group: keys(l), src: 'flex' }))); }
      else if (P.v === 3) { P.cancel = true; emit(ask(me, 'magicalathlete', 'zap', { ui: 'racer', opts: keys(others(g, me).filter((o) => o.pos !== me.pos)), text: 'Magical Athlete: warp to which racer and trip them?' })); }
      else if (P.v === 4) { P.base = 4; P.fixed = true; g.race.nextUp = me.key; }
      else if (P.v === 5) { P.cancel = true; emit(lead(g).map((o) => move(o, -5))); }
      else { P.base = 6; P.fixed = true; T.flex6 = me.key; }
      emit(mark(me, 'magicalathlete'));
    },
    passed(g, me, ev) { if (ev.r === me.key && ev.main && g.race.turn.flex6 === me.key) emit(ev.list.map((k) => trip(RC(g, k), { src: 'flex' }))); },
    on: { zap(g, me, v) { const o = RC(g, v); emit(warp(me, o.pos, { src: 'flex' }), at(g, o.pos, me).map((x) => trip(x, { src: 'flex' }))); } } },
  mole: { name: 'Mole', set: 'second-wind', power: "TUNNELIN'", text: "If there aren't any racers within 1 space of me, I can skip rolling for my main move and move 6 instead.",
    mainOptions(g, me, opts) { if (!others(g, me).some((o) => Math.abs(o.pos - me.pos) <= 1)) opts.push({ o: 'mole' }); },
    alt(g, me) { emit(mark(me, 'mole')); planMain(g, me, 6); } },
  mrdiceguy: { name: 'Mr. Dice Guy', set: 'second-wind', power: 'YES! MORE!', text: 'I roll all six dice for my main move and pick any number that was rolled more than once.',
    dice: 6 },
  mush: { name: 'Mush', set: 'second-wind', power: 'GLOBSTER MASH', text: 'When I roll a 1 or 2 for my main move, I draw a racer card and get its power for the rest of the race.',
    mainRolled(g, me, ev) {
      const P = plan(g);
      if (!mine(me, ev) || !P || (P.v !== 1 && P.v !== 2)) return;
      const id = g.deck.shift();
      if (!id) return;
      me.extra.push(id);
      fx(g, { t: 'gain', r: me.key, p: id, how: 'mush' });
      say(g, `Mush absorbs ${RACERS[id].name}.`);
      emit(mark(me, 'mush'));
    } },
  nemesis: { name: 'Nemesis', set: 'second-wind', power: 'GRUDGE MATCH', text: 'When other racers roll for their main move, I can roll too. If I roll the same, I move that amount.',
    mainRolled(g, me, ev) { const P = plan(g); if (ev.x !== me.key && !ev.extra && P && P.v != null) emit(roll(me, 'nemesis', call(me, 'nemesis', 'match', { v: P.v }))); },
    on: { match(g, me, ev) { if (ev.dice[0] !== ev.v) return; const P = plan(g), m = move(me, ev.v); if (P) P.post.push(m); else emit(m); say(g, `Nemesis matches the ${ev.v} and will move ${ev.v}.`); emit(mark(me, 'nemesis')); } } },
  nepobaby: { name: 'Nepo Baby', set: 'second-wind', power: 'HUGELY RICH', text: 'I start the race on the first corner of the track.',
    setup(g, me) { fx(g, { t: 'warp', r: me.key, from: me.pos, to: CORNER1, src: 'nepo' }); me.pos = CORNER1; say(g, 'Nepo Baby starts on the first corner.'); } },
  null: { name: '<NULL>', set: 'second-wind', power: 'VOID', text: 'Racers ahead of me get -1 to their main move and have no powers.',
    voids: true,
    moveMod: (g, me, mover) => (mover !== me && prog(g, mover) > prog(g, me) ? -1 : 0) },
  overtaker: { name: 'Overtaker', set: 'second-wind', power: 'SKULLDIGGERY', text: 'I get +1 to my main move for each racer ahead of me.',
    moveMod: (g, me, mover) => (mover === me ? others(g, me).filter((o) => prog(g, o) > prog(g, me)).length : 0) },
  partypooper: { name: 'Party Pooper', set: 'second-wind', power: 'NOISE COMPLAINT', text: 'All sixes must be rerolled. When they are, I move 1.',
    rerollDie: (g, me, roller, v) => v === 6,
    afterReroll: (g, me) => [move(me, 1), mark(me, 'partypooper')] },
  penguin: { name: 'Penguin', set: 'second-wind', power: 'TUMMY TIME', text: "Whenever a racer passes me, I trip. While I'm tripped, double my roll for my main move instead of skipping it.",
    rollsTripped: true,
    passed(g, me, ev) { if (ev.list.includes(me.key)) emit(trip(me, { src: 'penguin' }), mark(me, 'penguin')); },
    mainPlan(g, me, mover, P) { if (mover === me && g.race.turn.tripRoll && P.rolled && !P.fixed) { P.mult *= 2; emit(mark(me, 'penguin')); } } },
  rerunner: { name: 'Re-Runner', set: 'second-wind', power: 'RUN IT BACK', text: 'After my first race, I race as an extra racer for my player in all remaining races.',
    offTrack: true },
  showoff: { name: 'Show-Off', set: 'second-wind', power: 'GUYS, WATCH!', text: "After I roll for my main move, I can keep rolling and adding each amount to my move. If I ever roll the same or lower, I don't move.",
    mainRolled(g, me, ev) { const P = plan(g); if (mine(me, ev) && P && !P.cancel && P.rolled) { g.race.turn.high = P.v; if (P.v < 6) emit(showAsk(me, P)); } },
    on: {
      more(g, me, v) { if (v && plan(g)) emit(roll(me, 'showoff', call(me, 'showoff', 'next', {}))); },
      next(g, me, ev) {
        const P = plan(g), T = g.race.turn, v = ev.dice[0];
        if (!P) return;
        emit(holders(g, 'mainRolled').filter((h) => h.r !== me).map((h) => ({ t: 'hook', h: 'mainRolled', r: h.r.key, p: h.p, x: me.key, extra: true, dice: [v] })), mark(me, 'showoff'));
        if (v <= T.high) { P.cancel = true; say(g, `Show-Off rolls a ${v}, not higher than ${T.high}. No move!`); return; }
        P.base += v; T.high = v; T.final = v;
        if (v < 6) emit(showAsk(me, P));
      },
    } },
  soulmate: { name: 'Soulmate', set: 'second-wind', power: 'TWIN FLAME', text: 'Before my race, I pick any opposing racer. When I start my turn within 5 spaces of them, I warp to their space.',
    setup(g, me) { const o = others(g, me), opp = o.filter((x) => x.owner !== me.owner); emit(ask(me, 'soulmate', 'mate', { ui: 'racer', opts: keys(opp.length ? opp : o), text: 'Soulmate: pick your other half' })); },
    turnStart(g, me) { const m = RC(g, me.mem.mate); if (live(m) && m.pos !== me.pos && Math.abs(m.pos - me.pos) <= 5) emit(warp(me, m.pos, { src: 'soulmate' }), mark(me, 'soulmate')); },
    on: { mate(g, me, v) { me.mem.mate = v; fx(g, { t: 'predict', r: me.key, x: v, how: 'mate' }); say(g, `Soulmate picks ${nm(RC(g, v))}.`); } } },
  speeddemon: { name: 'Speed Demon', set: 'second-wind', power: 'TERMINAL VELOCITY', text: "I get +1 to my main move for each point my player has. I am eliminated if I'm 4+ spaces in the lead at the start of my turn.",
    moveMod: (g, me, mover) => (mover === me ? g.players[me.owner].points : 0),
    turnStart(g, me) { const o = others(g, me); if (o.length && prog(g, me) - Math.max(...o.map((x) => prog(g, x))) >= 4) emit(knock(me, { src: 'speed' }), mark(me, 'speeddemon')); } },
  spoilsport: { name: 'Spoilsport', set: 'second-wind', power: 'CRY FOUL', text: 'If all other racers are 5+ spaces ahead of me at the start of my turn, the race is cancelled and I get 3 points.',
    turnStart(g, me) {
      const o = others(g, me);
      if (!o.length || !o.every((x) => prog(g, x) >= prog(g, me) + 5)) return;
      g.race.cancelled = true;
      pts(g, me.owner, 3, me, 'spoilsport');
      say(g, 'Spoilsport cries foul. The race is cancelled!');
      emit(mark(me, 'spoilsport'), { t: 'end', why: 'foul' });
    } },
  stepdad: { name: 'Stepdad', set: 'second-wind', power: 'STEP UP', text: 'The racer to my left gets +2 to their main move. If they finish 1st, I get 3 points.',
    moveMod: (g, me, mover) => (mover !== me && leftOf(g, me) === mover ? 2 : 0),
    finished(g, me, fin) { if (fin.place === 1 && fin !== me && leftOf(g, me, fin.key) === fin) { pts(g, me.owner, 3, me, 'stepdad'); say(g, "Stepdad's stepkid wins: 3 points."); emit(mark(me, 'stepdad')); } } },
  streaker: { name: 'Streaker', set: 'second-wind', power: 'EXHIBIT B', text: 'When I pass any number of racers during my main move, I get 1 point.',
    passed(g, me, ev) { if (ev.r === me.key && ev.main) { pts(g, me.owner, 1, me, 'streaker'); emit(mark(me, 'streaker')); } } },
  stunner: { name: 'Stunner', set: 'second-wind', power: 'STOP TRAFFIC', text: 'Other racers within 1 space of me roll a 1 for all rolls.',
    forceDie: (g, me, roller, v) => (roller !== me && v !== 1 && Math.abs(roller.pos - me.pos) <= 1 ? 1 : null) },
  switcharoo: { name: 'Switcharoo', set: 'second-wind', power: 'MARSWAPIAL', text: 'When I end my turn within 1 space of another racer, I can swap who controls which racer: their player takes my card and I take theirs.',
    turnEnd(g, me, ev) { if (ev.x === me.key) emit(ask(me, 'switcharoo', 'swap', { ui: 'racer', opts: keys(others(g, me).filter((o) => o.owner !== me.owner && Math.abs(o.pos - me.pos) <= 1 && !immune(g, o))), none: true, text: 'Switcharoo: trade racers with a neighbour?' })); },
    on: { swap(g, me, v) {
      if (!v) return;
      const o = RC(g, v), { order } = g.race, i = order.indexOf(me.key), j = order.indexOf(o.key);
      [order[i], order[j]] = [order[j], order[i]];
      [me.owner, o.owner] = [o.owner, me.owner];
      fx(g, { t: 'trade', a: me.key, b: o.key });
      say(g, `Switcharoo! ${g.players[me.owner].name} now runs ${nm(me)} and ${g.players[o.owner].name} runs ${nm(o)}.`);
      emit(mark(me, 'switcharoo'));
    } } },
  tail: { name: 'Tail', set: 'second-wind', power: 'REAR END', text: 'At the start of my turn, I can warp to the space behind the next racer ahead of me.',
    turnStart(g, me) { const a = others(g, me).filter((o) => prog(g, o) > prog(g, me)); if (!a.length) return; const to = progAt(g, Math.min(...a.map((o) => prog(g, o))) - 1); if (progAt(g, to) > prog(g, me)) emit(yn(me, 'tail', 'rear', `Tail: warp to space ${to}, right behind the next racer?`, { to })); },
    on: { rear(g, me, v, d) { if (v) emit(warp(me, d.to, { src: 'tail' }), mark(me, 'tail')); } } },
  thehose: { name: 'The Hose', set: 'second-wind', power: 'POWER WASH', text: 'At the end of my turn, roll a die and trip every racer within that many spaces ahead of me.',
    turnEnd(g, me, ev) { if (ev.x === me.key) emit(roll(me, 'hose', call(me, 'thehose', 'spray', {}))); },
    on: { spray(g, me, ev) { const d = ev.dice[0], l = others(g, me).filter((o) => prog(g, o) > prog(g, me) && prog(g, o) <= prog(g, me) + d); fx(g, { t: 'spray', r: me.key, n: d }); emit(l.map((o) => trip(o, { src: 'hose' })), mark(me, 'thehose')); } } },
  understudy: { name: 'Understudy', set: 'second-wind', power: 'THE METHOD', text: "Before my race, I copy an opposing racer's power.",
    setup(g, me) { emit(ask(me, 'understudy', 'study', { ui: 'racer', opts: keys(others(g, me)), text: 'Understudy: whose power do you copy?' })); },
    on: { study(g, me, v) { const o = RC(g, v); adopt(g, me, o.powers.filter((p) => p !== 'understudy' && !RACERS[p].offTrack), o.as ?? o.id); } } },

  // ======================= custom =======================
  scammer: { name: 'Scammer', strike: 'Adrian', set: 'custom', power: "WAIT, THOSE AREN'T THE RULES!", text: 'Once per race, at the start of my turn, if any racer is at or past the halfway mark, I can swap the Start and the Finish.',
    turnStart(g, me) { if (!g.race.scammed && inOrder(g).some((o) => prog(g, o) >= FIN / 2)) emit(yn(me, 'scammer', 'swap', 'Scammer: swap the Start and the Finish? Everyone still racing runs the other way. Once per race.')); },
    on: { swap(g, me, v) { if (v && flip(g, me, me)) emit(mark(me, 'scammer')); } } },
  procrastinator: { name: 'Procrastinator', set: 'custom', power: "I'LL DO IT LATER", text: 'I skip my first 3 main moves. After that, I get +3 to my main move.',
    turnStart(g, me) { const n = me.mem.late ?? 0; if (n >= 3) return; me.mem.late = n + 1; g.race.turn.skip = true; say(g, `Procrastinator will do it later (${n + 1} of 3).`); emit(mark(me, 'procrastinator')); },
    moveMod: (g, me, mover) => (mover === me ? 3 : 0) },
  ghost: { name: 'Ghost', set: 'custom', power: 'UNTOUCHABLE', text: "Other racers' powers and map effects never affect me.",
    immune: true },
  paramedic: { name: 'Jonathan, M.D.', set: 'custom', power: 'WALK IT OFF', text: 'When another racer trips, I can stand them back up. If I do, I move 3.',
    tripped(g, me, ev) { const x = RC(g, ev.r); if (x !== me && live(x) && x.tripped) emit(yn(me, 'paramedic', 'patch', `${nm(me)}: stand ${nm(x)} back up and move forward 3?`, { x: x.key })); },
    on: { patch(g, me, v, d) { const x = RC(g, d.x); if (v && live(x) && x.tripped) { fx(g, { t: 'ambulance', r: me.key, x: x.key }); emit({ t: 'recover', r: x.key }, move(me, 3), mark(me, 'paramedic')); } } } },
  shadow: { name: 'Shadow', set: 'custom', power: 'RIGHT BEHIND YOU', text: 'When another racer warps, I can warp to the same space.',
    moved(g, me, ev) { if (ev.kind === 'warp' && ev.r !== me.key && ev.src !== 'shadow' && ev.to !== me.pos && ev.to !== g.race.goal) emit(yn(me, 'shadow', 'tail', `Shadow: warp to space ${ev.to}, where ${nm(RC(g, ev.r))} just landed?`, { to: ev.to })); },
    on: { tail(g, me, v, d) { if (v) emit(warp(me, d.to, { src: 'shadow' }), mark(me, 'shadow')); } } },
  closer: { name: 'The Closer', set: 'custom', power: 'FAMOUS LAST WORDS', text: 'When any other racer is 10 or fewer spaces from the finish, I get +2 to my main move.',
    moveMod: (g, me, mover) => (mover === me && others(g, me).some((o) => prog(g, o) >= FIN - 10) ? 2 : 0) },
  auctioneer: { name: 'Auctioneer', set: 'custom', power: 'GOING ONCE!', text: 'At the start of my turn, each other player can move their racer 1. I move 1 for each player who does.',
    turnStart(g, me) {
      // One offer per player: their first racer in turn order that my power can reach.
      const asked = new Set([me.owner]), l = others(g, me).filter((o) => !immune(g, o) && !asked.has(o.owner) && asked.add(o.owner));
      g.race.turn.bids = 0;
      if (l.length) emit(l.map((o) => ask(me, 'auctioneer', 'bid', { who: o.owner, ui: 'yn', opts: [true, false], text: `Going once! Move ${nm(o)} forward 1? Auctioneer moves 1 for every player who does.`, data: { x: o.key } })), call(me, 'auctioneer', 'sold', {}));
    },
    on: {
      bid(g, me, v, d) { const x = RC(g, d.x); if (v && live(x)) { g.race.turn.bids++; emit(move(x, 1)); } },
      sold(g, me) { const n = g.race.turn.bids ?? 0; if (n && live(me)) emit(move(me, n), mark(me, 'auctioneer')); },
    } },
  rubberbandit: { name: 'Rubber Bandit', set: 'custom', power: 'SNAP BACK!', text: 'When another racer moves or warps backward, I move 2.',
    moved(g, me, ev) { if (ev.r !== me.key && ev.d < 0) emit(move(me, 2), mark(me, 'rubberbandit')); } },
  conductor: { name: 'Conductor', set: 'custom', power: 'ALL ABOARD!', text: 'After my main move, every racer on a space the same colour as mine moves 1, including me.',
    mainPlan: afterMain('conductor', 'aboard'),
    on: { aboard(g, me) { const c = g.race.tint[me.pos]; if (!live(me) || c < 0) return; const l = inOrder(g).filter((o) => g.race.tint[o.pos] === c); emit(l.map((o) => move(o, 1, { group: keys(l) })), mark(me, 'conductor')); } } },
  professor: { name: 'Professor', set: 'custom', power: 'WHAT ARE THE ODDS?', text: 'When two main moves in a row roll the same number, I move 1.',
    mainRolled(g, me, ev) { if (!ev.extra && ev.v != null && ev.v === ev.prev) emit(move(me, 1), mark(me, 'professor')); } },
  trapper: { name: 'Trapper', set: 'custom', power: 'WATCH YOUR STEP', text: 'At the start of my turn, I can put my trap 4 spaces ahead of the leader. Any other racer that stops on it trips.',
    turnStart(g, me) {
      const lead = Math.max(...Object.values(g.race.racers).filter(live).map((o) => prog(g, o)));
      const at = progAt(g, Math.max(1, Math.min(FIN - 1, lead + 4)));
      if (g.race.traps.some((t) => t.by === me.key && t.i === at)) return;
      emit(yn(me, 'trapper', 'move', `Trapper: move your trap to space ${at}, 4 ahead of the leader?`, { at }));
    },
    on: { move(g, me, v, d) {
      if (!v) return;
      g.race.traps = g.race.traps.filter((t) => t.by !== me.key).concat({ i: d.at, by: me.key });
      fx(g, { t: 'trap', r: me.key, at: d.at }); say(g, `Trapper moves the trap to space ${d.at}.`); emit(mark(me, 'trapper'));
    } },
    stopped(g, me, ev) {
      const x = RC(g, ev.r), k = g.race.traps.findIndex((t) => t.by === me.key && t.i === ev.at);
      if (x === me || k < 0 || !live(x) || x.pos !== ev.at || immune(g, x)) return;
      fx(g, { t: 'snap', r: x.key, at: ev.at, by: me.key });
      emit(trip(x, { src: 'trap' }), mark(me, 'trapper'));
    } },
  snowball: { name: 'Snowball', set: 'custom', power: 'GAINING MOMENTUM', text: 'I start with -6 to my main move. After each of my main moves, I get +2 more, up to +4.',
    setup(g, me) { me.mem.snow = -6; },
    moveMod: (g, me, mover) => (mover === me ? me.mem.snow ?? -6 : 0),
    mainPlan: afterMain('snowball', 'grow'),
    on: { grow(g, me) { me.mem.snow = Math.min(4, (me.mem.snow ?? -6) + 2); } } },
  mirrorball: { name: 'Mirrorball', set: 'custom', power: 'FLIP IT!', text: 'I can flip my main move die to the opposite side (1 and 6, 2 and 5, 3 and 4). If I do, every other racer moves 1.',
    faceDie(g, me) { const P = plan(g); if (P && !P.cancel && P.rolled && P.v != null) emit(yn(me, 'mirrorball', 'flip', `Mirrorball rolled a ${P.v}. Flip it to a ${7 - P.v}? Every other racer moves forward 1.`)); },
    on: { flip(g, me, v) {
      const P = plan(g);
      if (!v || !P) return;
      // The die on the table is turned over too, so powers that read the table see the new face.
      const T = g.race.turn, i = T.dice.indexOf(P.v);
      if (P.base === P.v) P.base = 7 - P.v;
      P.v = 7 - P.v;
      if (i >= 0) T.dice = T.dice.map((d, k) => (k === i ? P.v : d));
      fx(g, { t: 'dice', r: me.key, dice: [P.v], why: 'flip' });
      say(g, `Mirrorball flips the die to a ${P.v}.`);
      const l = others(g, me);
      emit(l.map((o) => move(o, 1, { group: keys(l) })), mark(me, 'mirrorball'));
    } } },
  anchor: { name: 'Anchor', set: 'custom', power: "YOU'RE COMING WITH ME!", text: 'Before my main move, I can pick another racer. Until my next turn, when they make their main move, I move exactly as far, bonuses and penalties included. I get -2 to my main move.',
    moveMod: (g, me, mover) => (mover === me ? -2 : 0),
    turnStart(g, me) {
      delete me.mem.hook;
      const l = others(g, me);
      if (l.length) emit(ask(me, 'anchor', 'hook', { ui: 'racer', opts: keys(l), none: true, text: 'Anchor: hook a racer? Until your next turn, you move as far as each of their main moves.' }));
    },
    mainPlan(g, me, mover, P) { if (mover !== me && mover.key === me.mem.hook && P.base != null) P.post.push(call(me, 'anchor', 'tow', { x: mover.key })); },
    on: {
      hook(g, me, v) { if (!v) return; me.mem.hook = v; fx(g, { t: 'anchor', r: me.key, x: v }); say(g, `Anchor hooks onto ${nm(RC(g, v))}.`); emit(mark(me, 'anchor')); },
      tow(g, me, ev) {
        const n = g.race.turn.mainN;
        if (!live(me) || !n) return;
        fx(g, { t: 'tow', r: me.key, x: ev.x, n });
        say(g, `Anchor is towed ${Math.abs(n)} ${n > 0 ? 'forward' : 'backward'} behind ${nm(RC(g, ev.x))}.`);
        emit(move(me, n, { src: 'anchor', by: me.key }), mark(me, 'anchor'));
      },
    } },
  bingocaller: { name: 'Bingo Caller', set: 'custom', power: 'BINGO!', text: 'Before the race, I pick a number from 1 to 6. When anyone rolls it for their main move, I move 1.',
    setup(g, me) { emit(ask(me, 'bingocaller', 'call', { ui: 'num', opts: SIX, text: 'Bingo Caller: pick your number' })); },
    mainRolled(g, me, ev) { if (!ev.extra && ev.v != null && ev.v === me.mem.bingo) emit(move(me, 1), mark(me, 'bingocaller')); },
    on: { call(g, me, v) { me.mem.bingo = v; fx(g, { t: 'bingo', r: me.key, n: v }); say(g, `Bingo Caller calls number ${v}.`); } } },
  engineer: { name: 'Melara', set: 'custom', power: 'BUILD BUILD BUILD!', text: 'Instead of my main move, I can build a rocket stage (2 max). My next main move gets +3 for one stage or +7 for two, and trips every racer I pass.',
    mainOptions(g, me, opts) { if ((me.mem.builds ?? 0) < 2) opts.push({ o: 'engineer' }); },
    alt(g, me) {
      const n = (me.mem.builds = (me.mem.builds ?? 0) + 1);
      fx(g, { t: 'build', r: me.key, n, d: THRUST[n] }); fx(g, { t: 'nomove', r: me.key, why: 'build' });
      say(g, `Melara builds ${n === 1 ? 'a rocket' : 'a second stage'}: +${THRUST[n]} to the next main move.`);
      emit(mark(me, 'engineer', { d: THRUST[n] }));
    },
    moveMod: (g, me, mover) => (mover === me ? THRUST[me.mem.builds ?? 0] : 0),
    // The launch is the first main move that really happens after a build; a cancelled move leaves the rocket standing.
    mainPlan(g, me, mover, P) {
      const n = me.mem.builds;
      if (mover !== me || P.base == null || !n) return;
      g.race.turn.launch = me.key;
      fx(g, { t: 'launch', r: me.key, n, d: THRUST[n] });
      say(g, `Melara launches: +${THRUST[n]}, and every racer passed trips.`);
      P.post.push(call(me, 'engineer', 'spent', {}));
      emit(mark(me, 'engineer'));
    },
    passed(g, me, ev) { if (ev.r === me.key && ev.main && g.race.turn.launch === me.key) emit(ev.list.map((k) => trip(RC(g, k), { src: 'launch' }))); },
    on: { spent(g, me) { delete me.mem.builds; } } },
  gambler: { name: 'Gambler', set: 'custom', power: 'DOUBLE OR NOTHING!', text: 'After my main move, I can roll again. Even: I move that many. Odd: I move back that many.',
    mainPlan: afterMain('gambler', 'offer'),
    on: {
      offer(g, me) { emit(yn(me, 'gambler', 'bet', 'Gambler: roll again? Evens move you forward that many, odds move you backward.')); },
      bet(g, me, v) { if (v) emit(roll(me, 'gambler', call(me, 'gambler', 'pay', {}))); },
      pay(g, me, ev) { const d = ev.dice[0]; say(g, `Gambler rolls a ${d} and moves ${d % 2 ? 'backward' : 'forward'} ${d}.`); emit(move(me, d % 2 ? -d : d), mark(me, 'gambler')); },
    } },
  grandfatherclock: { name: 'Grandfather Clock', set: 'custom', power: 'TICK TOCK!', text: 'My main moves take turns getting +3 and -2, starting with +3.',
    moveMod: (g, me, mover) => (mover !== me ? 0 : (me.mem.tick ?? 0) % 2 ? -2 : 3),
    mainPlan: afterMain('grandfatherclock', 'tock'),
    on: { tock(g, me) { me.mem.tick = (me.mem.tick ?? 0) + 1; } } },
  jackpot: { name: 'Jackpot', set: 'custom', power: 'ALL OR NOTHING!', text: 'Instead of my main move, I can roll 4 dice. If they are all different, I move their total. If not, I move back 2.',
    mainOptions(g, me, opts) { opts.push({ o: 'jackpot' }); },
    alt(g, me) { emit(roll(me, 'jackpot', call(me, 'jackpot', 'spin', {}), 4)); },
    on: { spin(g, me, ev) {
      const hit = new Set(ev.dice).size === ev.dice.length, sum = ev.dice.reduce((a, b) => a + b, 0);
      fx(g, { t: 'jackpot', r: me.key, dice: ev.dice, hit });
      say(g, `Jackpot rolls ${ev.dice.join(' ')}: ${hit ? `all different, forward ${sum}` : 'no luck, backward 2'}.`);
      emit(move(me, hit ? sum : -2), mark(me, 'jackpot'));
    } } },
  chauffeur: { name: 'Chauffeur', set: 'custom', power: 'HOP IN!', text: 'Once per game, after my main move, I can pick a racer up to 3 spaces behind me. We both move 5.',
    mainPlan: afterMain('chauffeur', 'offer'),
    on: {
      offer(g, me) {
        if (!live(me) || me.mem.chauffeur) return;
        const l = others(g, me).filter((o) => { const d = prog(g, me) - prog(g, o); return d >= 1 && d <= 3 && !immune(g, o); });
        emit(ask(me, 'chauffeur', 'hop', { ui: 'racer', opts: keys(l), none: true, text: 'Chauffeur: give a racer up to 3 spaces behind you a lift? You both move forward 5. Once per game.' }));
      },
      hop(g, me, v) { if (!v) return; me.mem.chauffeur = true; const l = [RC(g, v), me]; emit(l.map((o) => move(o, 5, { group: keys(l) })), mark(me, 'chauffeur')); },
    } },
  crashtestdummy: { name: 'Crash-Test Dummy', set: 'custom', power: "DIDN'T FEEL A THING!", text: 'When I would trip, I move 3 instead.',
    wouldTrip(g, me) { say(g, "Crash-Test Dummy didn't feel a thing and moves forward 3."); emit(move(me, 3), mark(me, 'crashtestdummy')); return true; } },
  tolltroll: { name: 'Toll Troll', set: 'custom', power: 'PAY THE TOLL!', text: 'When another racer passes me, they choose: they move back 2, or I move 2.',
    passed(g, me, ev) {
      const x = RC(g, ev.r);
      if (!ev.list.includes(me.key) || x === me || !live(x) || immune(g, x)) return;
      emit(ask(me, 'tolltroll', 'toll', { who: x.owner, ui: 'yn', opts: [true, false], text: `${nm(x)} passed Toll Troll. Pay the toll and let Toll Troll move forward 2? If not, ${nm(x)} moves backward 2.`, data: { x: x.key } }));
    },
    on: { toll(g, me, v, d) { const x = RC(g, d.x); emit(v ? move(me, 2) : live(x) ? move(x, -2) : null, mark(me, 'tolltroll')); } } },
  taxcollector: { name: 'Tax Collector', set: 'custom', power: 'LUXURY TAX!', text: "At the start of another racer's turn, if they are alone in the lead, they choose: my player gets 1 point, or they move back 2.",
    anyTurnStart(g, me, ev) {
      const x = RC(g, ev.x), l = lead(g);
      if (!live(x) || l.length !== 1 || l[0] !== x || x.owner === me.owner || immune(g, x)) return;
      emit(ask(me, 'taxcollector', 'tax', { who: x.owner, ui: 'yn', opts: [true, false], text: `Luxury tax! ${nm(x)} is alone in the lead. Let Tax Collector's player score 1 point? If not, ${nm(x)} moves backward 2.`, data: { x: x.key } }));
    },
    on: { tax(g, me, v, d) {
      const x = RC(g, d.x);
      if (v) { pts(g, me.owner, 1, me, 'taxcollector'); say(g, `${nm(x)} pays the luxury tax: 1 point to Tax Collector's player.`); } else if (live(x)) emit(move(x, -2));
      emit(mark(me, 'taxcollector'));
    } } },
  swapmeet: { name: 'Swap Meet', set: 'custom', power: 'TRADE SECRETS!', text: 'At the start of my turn, I can swap the spaces of two other racers.',
    turnStart(g, me) {
      const l = others(g, me).filter((o) => !immune(g, o));
      if (new Set(l.map((o) => o.pos)).size < 2) return;
      emit(ask(me, 'swapmeet', 'first', { ui: 'racer', opts: keys(l), none: true, text: 'Swap Meet: swap the positions of two other racers? Pick the first.' }));
    },
    on: {
      first(g, me, v) { if (!v) return; const a = RC(g, v), l = others(g, me).filter((o) => o.pos !== a.pos && !immune(g, o)); emit(ask(me, 'swapmeet', 'second', { ui: 'racer', opts: keys(l), text: `Swap Meet: swap ${nm(a)} with which racer?`, data: { a: v } })); },
      second(g, me, v, d) { emit({ t: 'swap', a: d.a, b: v, src: 'swapmeet' }, mark(me, 'swapmeet')); },
    } },
  pharmacist: { name: 'Retail Pharmacist', set: 'custom', power: "WE'RE SHORT-STAFFED!", text: 'I get +1 to my main move. I skip every third main move, and when I do, all other racers move back 3.',
    moveMod: (g, me, mover) => (mover === me ? 1 : 0),
    // Counts the main moves she actually gets to: a turn lost to a trip or a nap is not one of them.
    preMain(g, me) {
      const n = (me.mem.shifts = (me.mem.shifts ?? 0) + 1);
      if (n % 3) return;
      g.race.turn.skip = true;
      fx(g, { t: 'shortstaff', r: me.key, n }); fx(g, { t: 'nomove', r: me.key, why: 'shortstaff' });
      say(g, 'The Retail Pharmacist is short-staffed and skips a main move. Everyone else moves backward 3.');
      // Rearmost first, so the pack shifts back together and nobody passes anybody on the way.
      const l = others(g, me).sort((a, b) => prog(g, a) - prog(g, b));
      emit(mark(me, 'pharmacist'), l.map((o) => move(o, -3, { src: 'shortstaff', group: keys(l) })));
    } },
  traveler: { name: 'Derrick', set: 'custom', power: 'SCENIC ROUTE!', text: "Harmful map spaces don't affect me.",
    scenic: true },
  taunter: { name: 'Sofia', set: 'custom', power: 'LOOOOOOSER', text: 'When another racer ends their turn alone in last place, I move 2. If that racer is me, I move back 1.',
    turnEnd(g, me, ev) {
      const l = last(g);
      if (!live(me) || l.length !== 1 || l[0].key !== ev.x || !others(g, me).length) return;
      const d = l[0] === me ? -1 : 2;
      if (d < 0 && me.pos === startSq(g)) return;
      fx(g, { t: 'taunt', r: me.key, x: l[0].key, d });
      emit(move(me, d, { src: 'taunt' }), mark(me, 'taunter'));
    } },
  prosecutor: { name: 'Richard, J.D.', set: 'custom', power: 'OBJECTION!', text: 'When another racer passes me on their main move, I can make them reroll it. If the new roll is lower, they trip.',
    // Only a rolled main move can be objected to, and a 1 cannot be beaten downward.
    passed(g, me, ev) {
      const x = RC(g, ev.r), was = g.race.turn.final;
      if (!ev.main || !ev.list.includes(me.key) || x === me || !live(x) || immune(g, x) || !(was > 1)) return;
      emit(yn(me, 'prosecutor', 'object', `Objection! ${nm(x)} rolled a ${was} and passed Richard. Make them roll again? Lower than ${was} and they trip.`, { x: x.key, was }));
    },
    on: {
      object(g, me, v, d) { const x = RC(g, d.x); if (v && live(x)) emit(mark(me, 'prosecutor'), roll(x, 'objection', call(me, 'prosecutor', 'verdict', { x: x.key, was: d.was }))); },
      verdict(g, me, ev) {
        const x = RC(g, ev.x), now = ev.dice[0], hit = now < ev.was;
        fx(g, { t: 'objection', r: me.key, x: x.key, was: ev.was, now, trip: hit });
        say(g, `Objection! ${nm(x)} rolled ${ev.was}, objection reroll ${now}: ${hit ? 'trips' : 'overruled'}.`);
        if (hit && live(x)) emit(trip(x, { src: 'objection' }));
      },
    } },
  jason: { name: 'Big J', set: 'custom', power: '666', text: 'If I roll three 6s for my main moves in one race, I jump to the finish.',
    mainRolled(g, me, ev) {
      if (ev.x !== me.key || ev.extra || ev.v !== 6 || !live(me)) return;
      const n = (me.mem.sixes = (me.mem.sixes ?? 0) + 1);
      if (n < 3) { fx(g, { t: 'sixes', r: me.key, n }); say(g, `Big J rolls 6 number ${n} of 3.`); return emit(mark(me, 'jason')); }
      const from = me.pos;
      me.pos = g.race.goal;
      fx(g, { t: 'warp', r: me.key, from, to: me.pos, src: 'sixes', by: me.key });
      say(g, 'Big J rolls a third 6 and jumps straight to the finish line.');
      emit(mark(me, 'jason'), { t: 'finish', r: me.key });
    } },
  michael: { name: 'Mike', set: 'custom', power: 'PROFESSIONAL HATER', text: 'When another racer takes the lead, they trip.',
    moved(g, me, ev) {
      const x = RC(g, ev.r);
      if (x === me || !live(me) || !live(x) || x.tripped || immune(g, x)) return;
      const top = Math.max(...inOrder(g).filter((o) => o !== x).map((o) => prog(g, o)));
      if (prog(g, x) <= top || progAt(g, ev.from) > top) return;
      fx(g, { t: 'hate', r: me.key, x: x.key });
      emit(trip(x, { src: 'hate' }), mark(me, 'michael'));
    } },
  trini: { name: 'Trini', set: 'custom', power: "HEY! THAT'S MINE", text: 'After I roll for my main move, I can move 1 less to collect an object (3 max). At the start of my turn, if I have 3, I can give them up to move 5.',
    faceDie(g, me) { const P = plan(g); if (P && !P.cancel && P.v > 0 && objs(me).length < TRINI_SET) emit(yn(me, 'trini', 'stash', `Trini rolled a ${P.v}. Stash 1 of it as an object and move ${P.v - 1}?`)); },
    moveMod: (g, me, mover, P) => (mover === me && P.stash ? -1 : 0),
    turnStart(g, me) { if (objs(me).length === TRINI_SET && live(me)) emit(yn(me, 'trini', 'cash', `Trini: give up all ${TRINI_SET} objects to move forward ${TRINI_PAY}?`)); },
    on: {
      stash(g, me, v) {
        const P = plan(g);
        if (!v || !P) return;
        P.stash = true;
        const kind = TRINKETS[Math.floor(rnd(g) * TRINKETS.length)];
        me.mem.objs = [...objs(me), kind];
        fx(g, { t: 'stash', r: me.key, kind, objs: me.mem.objs });
        say(g, `Trini stashes ${TRINKET_NAMES[kind]}.`);
        emit(mark(me, 'trini'));
      },
      cash(g, me, v) {
        const n = objs(me).length;
        if (!v || n !== TRINI_SET || !live(me)) return;
        delete me.mem.objs;
        fx(g, { t: 'unstash', r: me.key, n, d: TRINI_PAY });
        say(g, `Trini gives up all ${n} objects and moves forward ${TRINI_PAY}.`);
        emit(move(me, TRINI_PAY, { src: 'stash', by: me.key }), mark(me, 'trini'));
      },
    } },
  jellyfish: { name: 'Bui', set: 'custom', power: 'GO WITH THE FLOW!', text: 'At the start of my turn, I can warp to the middle space between the leader and last place.',
    turnStart(g, me) {
      const ps = inOrder(g).map((o) => prog(g, o)), mid = Math.floor((Math.max(...ps) + Math.min(...ps)) / 2);
      if (ps.length < 2 || mid === prog(g, me)) return;
      const to = progAt(g, mid);
      emit(yn(me, 'jellyfish', 'drift', `Bui: drift to space ${to}, halfway between the leader and last place?`, { to }));
    },
    on: { drift(g, me, v, d) { if (v) emit(mark(me, 'jellyfish'), warp(me, d.to, { src: 'jellyfish', by: me.key })); } } },
  uhaul: { name: 'U-Haul', set: 'custom', power: 'MOVE IT!', text: 'When I start my turn on a special map space, I can pick it up and drop it wherever I end my turn.',
    turnStart(g, me) {
      const c = !me.mem.cargo && cargoAt(g, me.pos);
      if (c) emit(yn(me, 'uhaul', 'load', `U-Haul: load up the ${cargoName(c)} on space ${me.pos} and drop it where you end your turn?`));
    },
    // A square it cannot use (a line, another special space) keeps the cargo on the truck for a later turn.
    turnEnd(g, me, ev) {
      const c = me.mem.cargo;
      if (ev.x !== me.key || !c || !live(me) || !canDrop(g, c, me.pos)) return;
      const at = me.pos;
      delete me.mem.cargo;
      if (c.kind === 'tramp') g.race.map.tramps.push(at);
      else g.race.specials = [...g.race.specials, { ...c, i: at }].sort((a, b) => a.i - b.i);
      fx(g, { t: 'cargo', r: me.key, up: false, from: c.i, at, spec: { ...c, i: at } });
      say(g, `U-Haul drops the ${cargoName(c)} off on space ${at}.`);
      emit(mark(me, 'uhaul'));
    },
    on: { load(g, me, v) {
      const c = cargoAt(g, me.pos);
      if (!v || !c) return;
      if (c.kind === 'tramp') g.race.map.tramps = g.race.map.tramps.filter((i) => i !== c.i);
      else g.race.specials = g.race.specials.filter((s) => s.i !== c.i);
      me.mem.cargo = c;
      fx(g, { t: 'cargo', r: me.key, up: true, at: c.i, spec: c });
      say(g, `U-Haul loads up the ${cargoName(c)} from space ${c.i}.`);
      emit(mark(me, 'uhaul'));
    } } },
  tumbleweed: { name: 'Tumbla', set: 'custom', power: 'BLOWN BACKWARDS!', text: 'Whenever anything would move me backward, I move forward that far instead.',
    tumble: true },
};
// Once-per-game powers, spent when mem[id] is set. The view lists the spent ones.
export const ONCE = ['chauffeur'];

// One challenge per opponent per space per turn: a duel rolls fresh dice, so nothing else would ever stop two racers
// that keep being put back on the same space (Big Baby in a mud hole, a hole next to the Start) from duelling forever.
function duelAsk(g, me, o) { const T = g.race.turn, k = `${me.key}:${o.key}:${me.pos}`; T.duels ??= {}; if (T.duels[k]) return null; T.duels[k] = 1; return yn(me, 'duelist', 'duel', `Duelist: shout DUEL! at ${nm(o)}?`, { opp: o.key }); }
function showAsk(me, P) { return yn(me, 'showoff', 'more', `Show-Off has ${P.base}. Roll again? The same or lower loses the whole move.`); }

export const RACER_IDS = Object.keys(RACERS);
export const publicRacers = () => Object.fromEntries(RACER_IDS.map((id) => [id, { name: RACERS[id].name, set: RACERS[id].set, power: RACERS[id].power, text: RACERS[id].text, ...(RACERS[id].strike ? { strike: RACERS[id].strike } : {}) }]));
