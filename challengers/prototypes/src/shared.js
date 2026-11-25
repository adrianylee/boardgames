// Shared prototype core: a small match engine, five original themes and a critter art generator.
// Card mechanics follow the tournament rules (flag possession, attack totals, 6-seat bench).
// Every name, line of card text and picture here is original prototype content.
(function (root) {
  'use strict';

  // ---------- mechanics (same for every theme) ----------
  // set: 0 = rainbow (counts as every set), 1..6 = the six themed sets
  // fx kinds: none | atkBenchSet | atkEmptyBench | flagPlus | noFlagFans | benchAuraSet | benchAuraPow2 | atkPerOppSeat3 | atkPerSetSeat | atkPerSeatUsed | benchAuraAll
  const MECH = [
    // starters
    { id: 's0', lvl: 'S', pow: 0, set: 0, fx: { k: 'none' } },
    { id: 's1', lvl: 'S', pow: 1, set: 0, fx: { k: 'none' } },
    { id: 's2', lvl: 'S', pow: 1, set: 0, fx: { k: 'none' } },
    { id: 's3', lvl: 'S', pow: 2, set: 0, fx: { k: 'none' } },
    { id: 's4', lvl: 'S', pow: 2, set: 0, fx: { k: 'none' } },
    { id: 's5', lvl: 'S', pow: 3, set: 0, fx: { k: 'none' } },
    // level A
    { id: 'a0', lvl: 'A', pow: 2, set: 1, fx: { k: 'atkBenchSet', v: 2 } },
    { id: 'a1', lvl: 'A', pow: 3, set: 2, fx: { k: 'none' } },
    { id: 'a2', lvl: 'A', pow: 1, set: 3, fx: { k: 'atkEmptyBench', v: 3 } },
    { id: 'a3', lvl: 'A', pow: 4, set: 4, fx: { k: 'none' }, rare: true },
    { id: 'a4', lvl: 'A', pow: 2, set: 5, fx: { k: 'flagPlus', v: 2 } },
    { id: 'a5', lvl: 'A', pow: 3, set: 6, fx: { k: 'noFlagFans', v: 1 } },
    { id: 'a6', lvl: 'A', pow: 2, set: 0, fx: { k: 'benchAuraPow2', v: 1 } },
    { id: 'a7', lvl: 'A', pow: 3, set: 1, fx: { k: 'none' } },
    // level B
    { id: 'b0', lvl: 'B', pow: 5, set: 2, fx: { k: 'flagPlus', v: 1 } },
    { id: 'b1', lvl: 'B', pow: 4, set: 3, fx: { k: 'benchAuraSet', v: 1 } },
    { id: 'b2', lvl: 'B', pow: 6, set: 4, fx: { k: 'none' } },
    { id: 'b3', lvl: 'B', pow: 3, set: 5, fx: { k: 'atkPerSetSeat', v: 2 } },
    { id: 'b4', lvl: 'B', pow: 5, set: 6, fx: { k: 'noFlagFans', v: 2 } },
    { id: 'b5', lvl: 'B', pow: 7, set: 1, fx: { k: 'none' }, rare: true },
    { id: 'b6', lvl: 'B', pow: 4, set: 0, fx: { k: 'atkPerOppSeat3', v: 3 } },
    // level C
    { id: 'c0', lvl: 'C', pow: 9, set: 2, fx: { k: 'none' } },
    { id: 'c1', lvl: 'C', pow: 6, set: 3, fx: { k: 'flagPlus', v: 3 } },
    { id: 'c2', lvl: 'C', pow: 8, set: 4, fx: { k: 'atkPerSeatUsed', v: 1 } },
    { id: 'c3', lvl: 'C', pow: 11, set: 5, fx: { k: 'none' }, rare: true },
    { id: 'c4', lvl: 'C', pow: 7, set: 6, fx: { k: 'benchAuraAll', v: 1 } },
    { id: 'c5', lvl: 'C', pow: 10, set: 0, fx: { k: 'none' } },
  ];

  // Tournament plan for a 4-player table (prototype layout of the 7 rounds).
  const PLAN = [
    { r: 1, half: 0, opts: [{ lv: 'A', n: 3 }] },
    { r: 2, half: 1, opts: [{ lv: 'A', n: 3 }] },
    { r: 3, half: 2, opts: [{ lv: 'B', n: 2 }, { lv: 'A', n: 3 }] },
    { r: 4, half: 3, opts: [{ lv: 'B', n: 2 }, { lv: 'C', n: 1 }] },
    { r: 5, half: 0, opts: [{ lv: 'B', n: 2, fans: 2 }, { lv: 'C', n: 1 }] },
    { r: 6, half: 1, opts: [{ lv: 'C', n: 1 }, { lv: 'B', n: 2 }] },
    { r: 7, half: 2, opts: [{ lv: 'C', n: 1, fans: 2 }, { lv: 'C', n: 1 }] },
  ];

  // ---------- themes ----------
  // Each theme names the sets and the 27 card slots, in MECH order: "Name|species|hat".
  const THEMES = {
    sandcastle: {
      game: 'Sandcastle Open', tag: 'The tide waits for no crab.',
      terms: { flag: 'Pennant', fans: 'Fans', trophy: 'Shell trophy', bench: 'Beach chairs', seat: 'chair', exhaust: 'Cooler', deck: 'Tote', round: 'Tide', final: 'Sunset final' },
      sets: [['Sunburst', '#f4b63b'], ['Tide Pool', '#2fa7b8'], ['Boardwalk', '#d9653b'], ['Lighthouse', '#c53d4c'], ['Surf Shack', '#4f7fd9'], ['Snack Hut', '#e98bb1'], ['Dune Camp', '#8a9b3c']],
      cards: ['Sand Speck|blob|none', 'Shy Clam|clam|none', 'Pebble Pal|blob|cap', 'Paddle Pup|pup|bucket', 'Kite Kid|kid|cap', 'Lifeguard Larry|kid|visor',
        'Hermit Hopper|crab|shell', 'Saltwater Taffy|blob|bow', 'Lantern Moth|moth|none', 'Board Waxer|otter|bandana', 'Ice Pop Penguin|bird|scarf', 'Dune Tortoise|turtle|bucket', 'Rainbow Starfish|star|none', 'Tide Crab|crab|none',
        'Ferris Gull|gull|cap', 'Keeper Owl|owl|lamp', 'Big Kahuna|otter|lei', 'Churro Gang|blob|chef', 'Bonfire Bear|bear|beanie', 'Old Man Walrus|walrus|captain', 'Prism Ray|ray|none',
        'Pier Pelican|gull|captain', 'Beacon Golem|robot|lamp', 'Wave Rider|otter|helmet', 'Sundae Kraken|squid|cherry', 'Mirage Camel|camel|turban', 'King Tide|whale|crown'],
    },
    floodlight: {
      game: 'Floodlight Derby', tag: 'Under the lights, anything can carry the flag.',
      terms: { flag: 'Flag', fans: 'Fans', trophy: 'Trophy', bench: 'Dugout', seat: 'seat', exhaust: 'Laundry bin', deck: 'Kit bag', round: 'Match', final: 'Championship' },
      sets: [['All-Star', '#f2c230'], ['Locker Room', '#3a86ff'], ['Press Box', '#9b5de5'], ['Parking Lot', '#8d99ae'], ['Concessions', '#ff6b35'], ['Grounds Crew', '#2a9d8f'], ['Mascot Row', '#ef476f']],
      cards: ['Water Boy|kid|cap', 'Bench Warmer|kid|beanie', 'Ball Kid|kid|visor', 'Rookie|kid|headband', 'Rookie|kid|headband', 'Team Captain|kid|captain',
        'Towel Snapper|kid|headband', 'Play-by-Play|robot|headset', 'Night Moth|moth|none', 'Tailgate Grill|robot|chef', 'Hot Dog Hank|blob|bun', 'Turf Mole|mole|helmet', 'Foam Finger|blob|none', 'Kicker|kid|helmet',
        'Stat Owl|owl|headset', 'Lucky Cone|blob|none', 'Shuttle Bus|robot|cap', 'Popcorn Pals|blob|bow', 'Sprinkler Sam|robot|cap', 'Mega Mascot|bear|crown', 'Wave Machine|robot|none',
        'Jumbotron|robot|headset', 'Lineman Moose|moose|helmet', 'Zamboni Zed|robot|beanie', 'Nacho Titan|blob|chef', 'Dancing Bear|bear|bow', 'Golden Glove|blob|crown'],
    },
    sticker: {
      game: 'Sticker Swap Cup', tag: 'Peel. Stick. Steal the flag.',
      terms: { flag: 'Flag', fans: 'Fans', trophy: 'Foil trophy', bench: 'Album page', seat: 'slot', exhaust: 'Swap pile', deck: 'Pack', round: 'Week', final: 'Grand swap' },
      sets: [['Holo', '#b48cff'], ['Space Pups', '#3d5afe'], ['Fruit Gang', '#ff5252'], ['Monster Mall', '#7cb342'], ['Robo Rumble', '#607d8b'], ['Sweet Shop', '#ff80ab'], ['Deep Sea', '#00acc1']],
      cards: ['Blank Sticker|blob|none', 'Smiley|blob|none', 'Gold Star|star|none', 'Tiny Heart|blob|bow', 'Rainbow Dot|blob|none', 'Lucky Clover|blob|cap',
        'Astro Pup|pup|helmet', 'Grumpy Lemon|blob|leaf', 'Tiny Yeti|yeti|none', 'Bolt Bot|robot|antenna', 'Gummy Bear|bear|bow', 'Angler|fish|lamp', 'Holo Unicorn|pony|horn', 'Moon Pup|pup|none',
        'Banana Duo|blob|leaf', 'Mall Goblin|goblin|cap', 'Mecha Mk2|robot|antenna', 'Jelly Jar|blob|bow', 'Puffer|fish|none', 'Rocket Hound|pup|helmet', 'Shiny Dragon|dragon|none',
        'Watermelon Boss|blob|crown', 'Escalator Ogre|goblin|crown', 'Robo Titan|robot|crown', 'Cake Queen|blob|crown', 'Abyss Whale|whale|lamp', 'Hyper Holo|star|crown'],
    },
    colorwar: {
      game: 'Color War', tag: 'Last week of camp. One flag. Total chaos.',
      terms: { flag: 'Flag', fans: 'Cheers', trophy: 'Spirit ribbon', bench: 'Bunk bench', seat: 'bunk', exhaust: 'Lost & found', deck: 'Cabin', round: 'Day', final: 'Final whistle' },
      sets: [['Spirit Stick', '#f2a541'], ['Lakefront', '#2e86ab'], ['Craft Cabin', '#e4572e'], ['Mess Hall', '#76b041'], ['Campfire', '#ff8c42'], ['Ranger Station', '#5c6e4a'], ['Talent Night', '#a23b72']],
      cards: ['Homesick Kid|kid|none', 'New Camper|kid|cap', 'Bug Spray Kid|kid|bucket', 'Bunk Buddy|kid|beanie', 'Bunk Buddy|kid|beanie', 'Junior Counselor|kid|whistle',
        'Canoe Kid|kid|cap', 'Glitter Gluer|kid|bow', 'Night Owl|owl|none', 'Lunch Lady|kid|chef', 'S\'more Scout|kid|scarf', 'Trail Raccoon|raccoon|bandana', 'Friendship Bracelet|blob|none', 'Lake Frog|frog|none',
        'Lifeguard Lou|kid|visor', 'Lanyard Legend|kid|headband', 'Mystery Meat|blob|chef', 'Ghost Story Gus|ghost|none', 'Ranger Rita|kid|ranger', 'Camp Director|kid|whistle', 'Air Horn|robot|none',
        'Lake Monster|squid|none', 'Paper Mache Dragon|dragon|none', 'Food Fight|blob|chef', 'Bonfire Spirit|ghost|crown', 'Moose of Legend|moose|ranger', 'Color War Captain|kid|crown'],
    },
    broadcast: {
      game: 'Flag Frenzy Live', tag: 'Live from Studio 7: the flag never sleeps.',
      terms: { flag: 'Flag', fans: 'Viewers', trophy: 'Ratings trophy', bench: 'Green room', seat: 'couch', exhaust: 'Cutting room', deck: 'Lineup', round: 'Episode', final: 'Season finale' },
      sets: [['Primetime', '#ffd23f'], ['Weather Desk', '#3bceac'], ['Cooking Show', '#ee4266'], ['Game Show', '#540d6e'], ['Nature Doc', '#0ead69'], ['Late Night', '#1f5aa6'], ['Kids Block', '#ff8811']],
      cards: ['Studio Intern|kid|headset', 'Audience Plant|kid|cap', 'Boom Mic|robot|none', 'Cue Card Kid|kid|cap', 'Cue Card Kid|kid|cap', 'Floor Manager|kid|headset',
        'Storm Chaser|kid|hood', 'Sous Chef|kid|chef', 'Pocket Lemur|lemur|none', 'Prize Wheel|robot|none', 'House Band|kid|beanie', 'Puppet Fox|fox|bow', 'Applause Sign|robot|none', 'Rain Gauge|robot|cap',
        'Forecast Owl|owl|headset', 'Head Chef|kid|chef', 'Quiz Host|kid|tophat', 'Sloth Narrator|sloth|none', 'Sidekick|kid|headset', 'Hurricane Hal|kid|hood', 'Laugh Track|robot|none',
        'Flambé Phantom|ghost|chef', 'Grand Prize|robot|crown', 'Narrating Eagle|gull|none', 'Monologue|kid|tophat', 'Saturday Dino|dragon|cap', 'Network Star|star|crown'],
    },
  };

  // ---------- small helpers ----------
  function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
  function shuffle(a, r) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function hash(str) { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

  function makeCatalog(themeKey) {
    const t = THEMES[themeKey];
    return MECH.map((m, i) => {
      const [name, species, hat] = t.cards[i].split('|');
      return { ...m, name, species, hat, setName: t.sets[m.set][0], color: t.sets[m.set][1], text: fxText(m.fx, m.set, t) };
    });
  }

  function fxText(fx, set, t) {
    const s = t.sets[set][0], b = t.terms.bench.toLowerCase(), seat = t.terms.seat;
    switch (fx.k) {
      case 'atkBenchSet': return { when: 'During the attack', text: `+${fx.v} if a ${s} card sits in your ${b}.` };
      case 'atkEmptyBench': return { when: 'During the attack', text: `+${fx.v} while your ${b} is empty.` };
      case 'flagPlus': return { when: 'Holding the flag', text: `+${fx.v}.` };
      case 'noFlagFans': return { when: 'No flag win', text: `Take ${fx.v} ${t.terms.fans.toLowerCase()}.` };
      case 'benchAuraSet': return { when: `From the ${b}`, text: `Your ${s} cards get +${fx.v}.` };
      case 'benchAuraPow2': return { when: `From the ${b}`, text: `Your cards with base power 2 get +${fx.v}.` };
      case 'benchAuraAll': return { when: `From the ${b}`, text: `All your cards get +${fx.v}.` };
      case 'atkPerOppSeat3': return { when: 'During the attack', text: `+${fx.v} if your rival uses 3 or more ${seat}s.` };
      case 'atkPerSetSeat': return { when: 'During the attack', text: `+${fx.v} for each ${s} ${seat} in your ${b}.` };
      case 'atkPerSeatUsed': return { when: 'During the attack', text: `+${fx.v} for each ${seat} you use.` };
      default: return null;
    }
  }

  // ---------- match engine ----------
  const SEATS = 6;
  function sameSet(card, set) { return card.set === 0 || set === 0 || card.set === set; }

  function createMatch(themeKey, opts = {}) {
    const cat = makeCatalog(themeKey);
    const byId = Object.fromEntries(cat.map(c => [c.id, c]));
    const r = rng(opts.seed || Date.now());
    let uid = 0;
    const inst = id => ({ ...byId[id], uid: ++uid });
    const myIds = opts.myDeck || ['s0', 's1', 's3', 's4', 's5', 'a0', 'a4', 'a6', 'a7', 'b1', 'b5', 'c4'];
    const opIds = opts.oppDeck || ['s0', 's1', 's2', 's3', 's5', 'a1', 'a3', 'a5', 'a2', 'b0', 'b2', 'c1'];
    const side = (ids, name) => ({ name, deck: shuffle(ids.map(inst), r), stack: [], bench: [], exhaust: [], fans: 0 });
    const S = { me: side(myIds, opts.myName || 'You'), opp: side(opIds, opts.oppName || 'Rival'), holder: null, attacker: null, over: null, log: [], turn: 0 };
    const other = k => (k === 'me' ? 'opp' : 'me');

    function benchBonus(sideKey, card) {
      let b = 0;
      for (const seat of S[sideKey].bench) {
        const c = seat[0];
        const n = seat.length;
        if (c.fx.k === 'benchAuraSet' && sameSet(card, c.set)) b += c.fx.v * n;
        if (c.fx.k === 'benchAuraPow2' && card.pow === 2) b += c.fx.v * n;
        if (c.fx.k === 'benchAuraAll') b += c.fx.v * n;
      }
      return b;
    }
    function cardBonus(sideKey, card, role) {
      const me = S[sideKey], op = S[other(sideKey)];
      let b = benchBonus(sideKey, card);
      const fx = card.fx;
      if (role === 'attack') {
        if (fx.k === 'atkBenchSet' && me.bench.some(seat => sameSet(seat[0], card.set))) b += fx.v;
        if (fx.k === 'atkEmptyBench' && me.bench.length === 0) b += fx.v;
        if (fx.k === 'atkPerOppSeat3' && op.bench.length >= 3) b += fx.v;
        if (fx.k === 'atkPerSetSeat') b += fx.v * me.bench.filter(seat => sameSet(seat[0], card.set)).length;
        if (fx.k === 'atkPerSeatUsed') b += fx.v * me.bench.length;
      }
      if (role === 'flag' && fx.k === 'flagPlus') b += fx.v;
      return b;
    }
    function total(sideKey) {
      const st = S[sideKey].stack;
      if (!st.length) return 0;
      if (S.holder === sideKey) { const top = st[st.length - 1]; return top.pow + cardBonus(sideKey, top, 'flag'); }
      return st.reduce((a, c) => a + c.pow + cardBonus(sideKey, c, 'attack'), 0);
    }
    function cardTotal(sideKey, card) {
      const role = S.holder === sideKey ? 'flag' : 'attack';
      return card.pow + cardBonus(sideKey, card, role);
    }
    const vb = (k, verb) => `${S[k].name} ${S[k].name === 'You' ? verb : verb + 's'}`;
    function log(msg, kind = 'info') { S.log.unshift({ msg, kind, t: ++S.turn }); if (S.log.length > 40) S.log.pop(); }

    function benchCards(sideKey, cards) {
      const B = S[sideKey].bench;
      for (const c of cards) {
        const seat = B.find(s => s[0].name === c.name);
        if (seat) seat.push(c);
        else if (B.length < SEATS) B.push([c]);
        else return false;
      }
      return true;
    }

    function start(first) {
      const k = first || (r() < 0.5 ? 'me' : 'opp');
      const c = S[k].deck.shift();
      S[k].stack.push(c); S.holder = k; S.attacker = other(k);
      log(`${vb(k, 'open')} with ${c.name} and ${S[k].name === 'You' ? 'take' : 'takes'} the flag.`, 'flag');
      return { type: 'open', side: k, card: c };
    }

    // One reveal by the current attacker. Returns an event the UI can animate.
    function step() {
      if (S.over) return { type: 'over' };
      if (!S.holder) return start(opts.first);
      const a = S.attacker, d = S.holder, A = S[a];
      if (!A.deck.length) {
        S.over = { winner: d, reason: `${vb(a, 'run')} out of cards before reaching ${total(d)}. ${S[d].name} ${S[d].name === 'You' ? 'win' : 'wins'} the match.` };
        log(S.over.reason, 'win');
        return { type: 'win', side: d };
      }
      const c = A.deck.shift();
      A.stack.push(c);
      const need = total(d), have = total(a);
      if (have >= need) {
        // flag changes hands
        const lost = S[d].stack.splice(0);
        const under = A.stack.slice(0, -1);
        const top = A.stack[A.stack.length - 1];
        A.stack = [...under, top];
        const ok = benchCards(d, lost.reverse());
        S.holder = a; S.attacker = d;
        log(`${vb(a, 'reveal')} ${c.name}: ${have} beats ${need}. Flag taken.`, 'flag');
        if (!ok) {
          S.over = { winner: a, reason: `${S[d].name === 'You' ? 'Your' : S[d].name + '\'s'} bench is full. ${S[a].name} ${S[a].name === 'You' ? 'win' : 'wins'} the match.` };
          log(S.over.reason, 'win');
          return { type: 'win', side: a, card: c, benched: lost };
        }
        return { type: 'flag', side: a, card: c, have, need, benched: lost };
      }
      if (c.fx.k === 'noFlagFans') { A.fans += c.fx.v; log(`${c.name} cheers: +${c.fx.v} fans.`, 'fans'); }
      log(`${vb(a, 'reveal')} ${c.name}: ${have} of ${need}.`);
      return { type: 'reveal', side: a, card: c, have, need };
    }

    return { S, step, total, cardTotal, cardBonus, other, catalog: cat, byId, SEATS };
  }

  function draft(themeKey, level, n = 5, seed) {
    const cat = makeCatalog(themeKey).filter(c => c.lvl === level);
    const pool = [];
    cat.forEach(c => { const copies = c.rare ? 2 : 4; for (let i = 0; i < copies; i++) pool.push(c); });
    return shuffle(pool, rng(seed || Date.now())).slice(0, n);
  }

  // ---------- critter art (original, procedural SVG) ----------
  // style: { stroke, sw, flat, shade } ; returns an SVG string in a 100x100 box.
  function critter(card, style = {}) {
    const col = card.color || '#888';
    const ink = style.stroke || '#1d1b26';
    const sw = style.sw ?? 3;
    const h = hash(card.name);
    const skin = style.mono ? col : pick(['#ffd7b5', '#f2b88f', '#c98d63', '#8d5b3f', '#ffe3c8'], h);
    const fur = style.mono ? col : shade(col, (h % 5 - 2) * 8);
    const eye = `<circle cx="40" cy="48" r="4.5" fill="${ink}"/><circle cx="60" cy="48" r="4.5" fill="${ink}"/><circle cx="41.5" cy="46.5" r="1.5" fill="#fff"/><circle cx="61.5" cy="46.5" r="1.5" fill="#fff"/>`;
    const smile = h % 3 === 0 ? `<path d="M42 60 Q50 67 58 60" fill="none" stroke="${ink}" stroke-width="${sw * .8}" stroke-linecap="round"/>`
      : h % 3 === 1 ? `<path d="M44 61 Q50 64 56 61" fill="none" stroke="${ink}" stroke-width="${sw * .8}" stroke-linecap="round"/>`
        : `<ellipse cx="50" cy="62" rx="5" ry="4" fill="${ink}"/>`;
    const st = `stroke="${ink}" stroke-width="${sw}" stroke-linejoin="round"`;
    const blush = style.flat ? '' : `<circle cx="34" cy="57" r="4" fill="#ff7b9c" opacity=".45"/><circle cx="66" cy="57" r="4" fill="#ff7b9c" opacity=".45"/>`;
    let body = '';
    switch (card.species) {
      case 'crab': body = `<path d="M18 52 l-8 -14 l10 4 M82 52 l8 -14 l-10 4" fill="none" ${st}/><circle cx="14" cy="34" r="7" fill="${fur}" ${st}/><circle cx="86" cy="34" r="7" fill="${fur}" ${st}/><ellipse cx="50" cy="60" rx="32" ry="22" fill="${fur}" ${st}/><path d="M28 78 l-6 8 M38 81 l-3 9 M62 81 l3 9 M72 78 l6 8" ${st}/>`; break;
      case 'clam': body = `<path d="M16 62 Q50 10 84 62 Z" fill="${fur}" ${st}/><path d="M16 62 Q50 92 84 62 Z" fill="${shade(fur, -12)}" ${st}/><path d="M50 22 V62 M34 30 L42 62 M66 30 L58 62" stroke="${ink}" stroke-width="${sw * .5}" opacity=".5"/>`; break;
      case 'gull': case 'bird': case 'owl': {
        const belly = card.species === 'owl' ? shade(fur, 25) : '#fff';
        body = `<ellipse cx="50" cy="58" rx="28" ry="30" fill="${fur}" ${st}/><ellipse cx="50" cy="66" rx="17" ry="18" fill="${belly}" ${st}/>` +
          (card.species === 'owl' ? `<path d="M26 36 l-4 -12 l12 8 M74 36 l4 -12 l-12 8" fill="${fur}" ${st}/><circle cx="40" cy="48" r="9" fill="#fff" ${st}/><circle cx="60" cy="48" r="9" fill="#fff" ${st}/>` : '') +
          `<path d="M44 56 L50 64 L56 56 Z" fill="#f6a623" ${st}/><path d="M22 60 q-10 6 -6 18 M78 60 q10 6 6 18" fill="none" ${st}/>`; break;
      }
      case 'moth': body = `<path d="M50 50 Q14 18 12 52 Q16 74 50 58 Q84 74 88 52 Q86 18 50 50Z" fill="${fur}" ${st}/><ellipse cx="50" cy="60" rx="10" ry="22" fill="${shade(fur, -20)}" ${st}/><path d="M46 38 q-6 -14 -14 -16 M54 38 q6 -14 14 -16" fill="none" ${st}/>`; break;
      case 'star': body = `<path d="M50 10 L61 38 L91 40 L67 59 L75 89 L50 72 L25 89 L33 59 L9 40 L39 38 Z" fill="${fur}" ${st}/>`; break;
      case 'turtle': body = `<ellipse cx="50" cy="70" rx="34" ry="16" fill="${shade(fur, -15)}" ${st}/><path d="M18 70 Q50 18 82 70 Z" fill="${fur}" ${st}/><path d="M34 54 l16 -10 l16 10 l-6 14 h-20 z" fill="none" stroke="${ink}" stroke-width="${sw * .6}" opacity=".6"/><circle cx="50" cy="34" r="14" fill="${skin}" ${st}/>`; break;
      case 'ray': body = `<path d="M50 24 Q90 44 92 60 Q70 58 50 76 Q30 58 8 60 Q10 44 50 24Z" fill="${fur}" ${st}/><path d="M50 76 q4 12 14 16" fill="none" ${st}/>`; break;
      case 'robot': body = `<rect x="22" y="30" width="56" height="50" rx="8" fill="${fur}" ${st}/><rect x="30" y="38" width="40" height="26" rx="5" fill="${shade(fur, 35)}" ${st}/><circle cx="34" cy="74" r="3" fill="${ink}"/><circle cx="66" cy="74" r="3" fill="${ink}"/>`; break;
      case 'squid': body = `<path d="M24 54 Q24 14 50 14 Q76 14 76 54 Z" fill="${fur}" ${st}/>` + [28, 38, 50, 62, 72].map(x => `<path d="M${x} 54 q${(x - 50) / 6} 18 ${(x - 50) / 3} 34" fill="none" ${st} stroke-linecap="round"/>`).join(''); break;
      case 'whale': body = `<path d="M10 60 Q12 26 52 26 Q90 26 88 60 Q84 82 50 82 Q16 82 10 60Z" fill="${fur}" ${st}/><path d="M18 70 Q50 64 82 70" fill="none" stroke="#fff" stroke-width="${sw * 1.4}" opacity=".7"/><path d="M50 26 q-4 -10 -10 -12 M50 26 q4 -10 10 -12" fill="none" ${st}/>`; break;
      case 'fish': body = `<path d="M20 54 Q40 24 70 40 Q78 46 78 54 Q78 62 70 68 Q40 84 20 54Z" fill="${fur}" ${st}/><path d="M74 54 l16 -14 v28 z" fill="${shade(fur, -15)}" ${st}/>`; break;
      case 'camel': body = `<ellipse cx="50" cy="66" rx="30" ry="16" fill="${fur}" ${st}/><circle cx="40" cy="50" r="12" fill="${fur}" ${st}/><circle cx="60" cy="50" r="12" fill="${fur}" ${st}/><ellipse cx="50" cy="40" rx="15" ry="16" fill="${shade(fur, 10)}" ${st}/>`; break;
      case 'ghost': body = `<path d="M24 86 V44 Q24 16 50 16 Q76 16 76 44 V86 l-9 -8 l-9 8 l-8 -8 l-8 8 l-9 -8 z" fill="${style.mono ? fur : '#f7f4ff'}" ${st}/>`; break;
      case 'dragon': body = `<path d="M22 40 l-10 -16 l16 6 M78 40 l10 -16 l-16 6" fill="${shade(fur, -15)}" ${st}/><ellipse cx="50" cy="58" rx="30" ry="28" fill="${fur}" ${st}/><ellipse cx="50" cy="66" rx="14" ry="10" fill="${shade(fur, 25)}" ${st}/><path d="M40 22 l4 10 M60 22 l-4 10" ${st}/>`; break;
      case 'frog': body = `<ellipse cx="50" cy="62" rx="32" ry="24" fill="${fur}" ${st}/><circle cx="36" cy="40" r="11" fill="${fur}" ${st}/><circle cx="64" cy="40" r="11" fill="${fur}" ${st}/>`; break;
      case 'kid': body = `<path d="M26 92 Q26 70 50 70 Q74 70 74 92 Z" fill="${fur}" ${st}/><circle cx="50" cy="48" r="24" fill="${skin}" ${st}/><path d="M27 42 Q30 20 50 22 Q70 20 73 42 Q62 32 50 34 Q38 32 27 42Z" fill="${pick(['#2b1d12', '#6b3e1f', '#e0b04a', '#a33b20', '#1d1b26'], h >> 3)}" ${st}/>`; break;
      case 'pony': body = `<ellipse cx="50" cy="56" rx="26" ry="28" fill="#fff" ${st}/><path d="M28 40 Q20 60 30 76 M72 40 Q80 60 70 76" fill="none" stroke="${fur}" stroke-width="${sw * 3}" stroke-linecap="round"/>`; break;
      case 'yeti': body = `<path d="M18 64 Q14 22 50 18 Q86 22 82 64 Q78 88 50 88 Q22 88 18 64Z" fill="#eef3ff" ${st}/><ellipse cx="50" cy="52" rx="20" ry="16" fill="${fur}" ${st}/>`; break;
      default: { // blob, pup, otter, bear, walrus, mole, moose, goblin, raccoon, lemur, fox, sloth
        const ears = { pup: `<ellipse cx="24" cy="40" rx="9" ry="16" fill="${shade(fur, -18)}" ${st}/><ellipse cx="76" cy="40" rx="9" ry="16" fill="${shade(fur, -18)}" ${st}/>`,
          bear: `<circle cx="28" cy="28" r="10" fill="${fur}" ${st}/><circle cx="72" cy="28" r="10" fill="${fur}" ${st}/>`,
          otter: `<circle cx="30" cy="30" r="7" fill="${fur}" ${st}/><circle cx="70" cy="30" r="7" fill="${fur}" ${st}/>`,
          fox: `<path d="M24 36 L26 10 L44 28 Z M76 36 L74 10 L56 28 Z" fill="${fur}" ${st}/>`,
          goblin: `<path d="M24 48 L4 36 L26 40 Z M76 48 L96 36 L74 40 Z" fill="${fur}" ${st}/>`,
          moose: `<path d="M30 28 Q10 22 14 8 Q22 18 28 12 Q30 22 36 20 M70 28 Q90 22 86 8 Q78 18 72 12 Q70 22 64 20" fill="${shade(fur, -25)}" ${st}/>`,
          raccoon: `<path d="M26 34 L24 14 L40 26 Z M74 34 L76 14 L60 26 Z" fill="${fur}" ${st}/>`,
          lemur: `<circle cx="24" cy="36" r="10" fill="${fur}" ${st}/><circle cx="76" cy="36" r="10" fill="${fur}" ${st}/>`,
          mole: '', sloth: '', walrus: '', blob: '' }[card.species] || '';
        body = ears + `<path d="M18 62 Q16 24 50 22 Q84 24 82 62 Q80 88 50 88 Q20 88 18 62Z" fill="${fur}" ${st}/>`;
        if (card.species === 'raccoon') body += `<path d="M28 48 Q40 40 50 48 Q60 40 72 48 Q60 56 50 52 Q40 56 28 48Z" fill="${ink}" opacity=".8"/>`;
        if (card.species === 'walrus') body += `<path d="M42 64 v16 M58 64 v16" stroke="#fff" stroke-width="${sw * 1.8}" stroke-linecap="round"/><ellipse cx="50" cy="62" rx="14" ry="7" fill="${shade(fur, 15)}" ${st}/>`;
        if (card.species === 'sloth') body += `<ellipse cx="40" cy="49" rx="9" ry="6" fill="${shade(fur, -30)}"/><ellipse cx="60" cy="49" rx="9" ry="6" fill="${shade(fur, -30)}"/>`;
        if (card.species === 'pup' || card.species === 'otter' || card.species === 'bear') body += `<ellipse cx="50" cy="62" rx="12" ry="9" fill="${shade(fur, 30)}" ${st}/>`;
      }
    }
    const faceless = ['clam', 'ray'].includes(card.species) ? false : false;
    const face = (card.species === 'clam' ? `<g transform="translate(0,8)">${eye}${smile}</g>` : card.species === 'star' ? `<g transform="translate(0,6)">${eye}${smile}</g>` : card.species === 'turtle' ? `<g transform="translate(0,-14) scale(1)">${eye.replace(/cy="48"/g, 'cy="48"')}</g>` : eye + smile) + (faceless ? '' : blush);
    const hat = hatSvg(card.hat, ink, sw, col, card.species);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">${body}${card.species === 'turtle' ? `<g transform="translate(0,-14)">${eye}</g>` : face}${hat}</svg>`;
  }

  function hatSvg(kind, ink, sw, col, sp) {
    const st = `stroke="${ink}" stroke-width="${sw}" stroke-linejoin="round"`;
    const y = sp === 'turtle' ? -6 : 0;
    const g = s => `<g transform="translate(0,${y})">${s}</g>`;
    switch (kind) {
      case 'cap': return g(`<path d="M28 30 Q30 12 50 12 Q70 12 72 30 Z" fill="${shade(col, -10)}" ${st}/><path d="M60 28 Q80 26 86 32 Q72 34 58 32Z" fill="${shade(col, -25)}" ${st}/>`);
      case 'bucket': return g(`<path d="M30 30 L34 12 H66 L70 30 Z" fill="#f4e2b8" ${st}/><path d="M22 30 H78" ${st} stroke-linecap="round"/>`);
      case 'visor': return g(`<path d="M26 28 Q50 20 74 28" fill="none" stroke="${col}" stroke-width="${sw * 2.4}" stroke-linecap="round"/><path d="M50 26 Q72 26 84 32 Q70 36 50 32Z" fill="${shade(col, -20)}" ${st}/>`);
      case 'crown': return g(`<path d="M30 26 L30 8 L40 18 L50 4 L60 18 L70 8 L70 26 Z" fill="#ffd23f" ${st}/>`);
      case 'beanie': return g(`<path d="M26 32 Q26 8 50 8 Q74 8 74 32 Z" fill="${shade(col, -15)}" ${st}/><circle cx="50" cy="6" r="5" fill="#fff" ${st}/>`);
      case 'chef': return g(`<path d="M32 30 V20 Q22 18 26 8 Q34 0 42 6 Q50 -2 58 6 Q66 0 74 8 Q78 18 68 20 V30 Z" fill="#fff" ${st}/>`);
      case 'captain': return g(`<path d="M26 26 Q50 6 74 26 Z" fill="#fff" ${st}/><path d="M24 28 H76" stroke="${ink}" stroke-width="${sw * 1.6}"/><circle cx="50" cy="18" r="3" fill="#ffd23f"/>`);
      case 'helmet': return g(`<path d="M24 40 Q22 12 50 10 Q78 12 76 40 Z" fill="${shade(col, -10)}" ${st}/><path d="M50 10 V40" stroke="#fff" stroke-width="${sw * 1.4}"/>`);
      case 'headband': case 'bandana': return g(`<path d="M27 34 Q50 26 73 34" fill="none" stroke="${kind === 'bandana' ? '#e63946' : '#fff'}" stroke-width="${sw * 2.2}" stroke-linecap="round"/>`);
      case 'headset': return g(`<path d="M26 46 Q26 18 50 18 Q74 18 74 46" fill="none" ${st}/><rect x="20" y="40" width="9" height="14" rx="3" fill="${ink}"/><path d="M24 54 Q30 66 40 64" fill="none" ${st}/>`);
      case 'bow': return g(`<path d="M50 20 L36 12 V28 Z M50 20 L64 12 V28 Z" fill="#ff5fa2" ${st}/>`);
      case 'shell': return `<path d="M60 40 Q90 30 88 62 Q72 70 60 56 Z" fill="#f5c9a8" ${st}/>`;
      case 'lamp': return g(`<path d="M50 20 Q50 4 64 2" fill="none" ${st}/><circle cx="66" cy="4" r="5" fill="#fff6a5" ${st}/>`);
      case 'scarf': return `<path d="M30 76 Q50 84 70 76 L70 84 Q50 92 30 84 Z" fill="#e63946" ${st}/>`;
      case 'lei': return `<path d="M28 78 Q50 92 72 78" fill="none" stroke="#ff7eb6" stroke-width="${sw * 2.6}" stroke-dasharray="3 3" stroke-linecap="round"/>`;
      case 'turban': return g(`<path d="M32 30 Q30 12 50 14 Q70 12 68 30 Z" fill="#fff" ${st}/><circle cx="50" cy="20" r="3" fill="#e63946"/>`);
      case 'cherry': return g(`<circle cx="50" cy="8" r="6" fill="#e63946" ${st}/><path d="M50 2 Q54 -6 60 -6" fill="none" ${st}/>`);
      case 'bun': return `<path d="M14 66 Q14 50 30 54 L70 54 Q86 50 86 66 Q86 80 70 78 L30 78 Q14 80 14 66Z" fill="#e8a756" ${st} opacity=".95"/>`;
      case 'leaf': return g(`<path d="M50 22 Q46 8 54 2 Q66 8 56 20 Z" fill="#43a047" ${st}/>`);
      case 'antenna': return g(`<path d="M50 30 V12" ${st}/><circle cx="50" cy="10" r="5" fill="#ff5252" ${st}/>`);
      case 'horn': return g(`<path d="M44 26 L50 0 L56 26 Z" fill="#ffd23f" ${st}/>`);
      case 'whistle': return `<path d="M42 70 Q50 82 58 70" fill="none" stroke="#e63946" stroke-width="${sw}"/><rect x="46" y="78" width="10" height="6" rx="2" fill="#c0c0c0" ${st}/>`;
      case 'ranger': return g(`<path d="M18 30 H82 L68 24 Q50 2 32 24 Z" fill="#a0784a" ${st}/>`);
      case 'hood': return g(`<path d="M22 56 Q18 14 50 14 Q82 14 78 56 Q70 30 50 30 Q30 30 22 56Z" fill="#f6c90e" ${st}/>`);
      case 'tophat': return g(`<rect x="34" y="2" width="32" height="24" rx="2" fill="${ink}"/><path d="M24 28 H76" stroke="${ink}" stroke-width="${sw * 1.8}" stroke-linecap="round"/>`);
      default: return '';
    }
  }

  // Draws a card face to a canvas (used for 3D textures). Resolves once the art has loaded.
  function cardCanvas(card, o = {}) {
    const W = o.w || 360, H = Math.round(W * 1.4), c = document.createElement('canvas');
    c.width = W; c.height = H;
    const x = c.getContext('2d');
    const ink = o.ink || '#1d1b26', paper = o.paper || '#fffaf0', font = o.font || 'system-ui, sans-serif';
    const R = W * 0.07;
    const rr = (X, Y, w, h, r) => { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); };
    x.fillStyle = card.set === 0 ? 'transparent' : card.color; rr(0, 0, W, H, R); x.fill();
    if (card.set === 0) { const g = x.createLinearGradient(0, 0, W, H); ['#ff6b6b', '#ffd93d', '#6bcB77', '#4d96ff', '#b983ff'].forEach((col, i) => g.addColorStop(i / 4, col)); x.fillStyle = g; rr(0, 0, W, H, R); x.fill(); }
    x.fillStyle = paper; rr(W * .05, W * .05, W * .9, H - W * .1, R * .7); x.fill();
    // art window
    x.fillStyle = o.artBg || shade(card.color, 38); rr(W * .1, W * .2, W * .8, W * .72, R * .5); x.fill();
    // power badges
    const badge = (X) => { x.fillStyle = card.color; x.beginPath(); x.arc(X, W * .14, W * .1, 0, 7); x.fill(); x.lineWidth = W * .012; x.strokeStyle = ink; x.stroke(); x.fillStyle = '#fff'; x.font = `700 ${W * .12}px ${font}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.strokeStyle = ink; x.lineWidth = W * .02; x.strokeText(card.pow, X, W * .147); x.fillText(card.pow, X, W * .147); };
    badge(W * .16); badge(W * .84);
    x.fillStyle = ink; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = `700 ${W * .075}px ${font}`; x.fillText(card.lvl, W / 2, W * .13);
    let fs = W * .085; x.font = `700 ${fs}px ${font}`;
    while (x.measureText(card.name).width > W * .82 && fs > 10) { fs -= 1; x.font = `700 ${fs}px ${font}`; }
    x.fillText(card.name, W / 2, W * 1.02);
    x.font = `600 ${W * .045}px ${font}`; x.fillStyle = shade(card.color, -30); x.fillText(card.setName.toUpperCase(), W / 2, W * 1.1);
    if (card.text) {
      x.fillStyle = ink; x.font = `700 ${W * .048}px ${font}`; x.fillText(card.text.when, W / 2, W * 1.19);
      x.font = `500 ${W * .05}px ${font}`;
      const words = card.text.text.split(' '); let line = '', y = W * 1.26; const lines = [];
      for (const w of words) { const t = line ? line + ' ' + w : w; if (x.measureText(t).width > W * .8) { lines.push(line); line = w; } else line = t; }
      lines.push(line); lines.forEach((l, i) => x.fillText(l, W / 2, y + i * W * .06));
    }
    return new Promise(res => {
      const img = new Image();
      img.onload = () => { x.drawImage(img, W * .2, W * .23, W * .6, W * .66); res(c); };
      img.onerror = () => res(c);
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(critter(card, o.art || {}));
    });
  }

  function pick(arr, h) { return arr[h % arr.length]; }
  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    const f = v => Math.max(0, Math.min(255, v + amt * 2.55)) | 0;
    return '#' + [f(n >> 16), f((n >> 8) & 255), f(n & 255)].map(v => v.toString(16).padStart(2, '0')).join('');
  }

  root.Proto = { cardCanvas, MECH, PLAN, THEMES, makeCatalog, createMatch, draft, critter, shade, hash, rng, shuffle, SEATS };
})(typeof window !== 'undefined' ? window : globalThis);
