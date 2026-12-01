import { TILES, GOODS, buildDeck } from './tiles.js';

export const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
export const COLORS = [
  { name: 'Red', hex: '#d33b2c' }, { name: 'Blue', hex: '#2f6fd6' }, { name: 'Yellow', hex: '#f0c419' },
  { name: 'Green', hex: '#2e9e4f' }, { name: 'Black', hex: '#2b2b2b' }, { name: 'Pink', hex: '#e46ab4' },
];
const STRENGTH = { meeple: 1, large: 2, abbot: 1, builder: 0, pig: 0 };
const OCCUPIERS = new Set(['meeple', 'large', 'abbot']);
const key = (x, y) => `${x},${y}`;
const rotOff = (dx, dy, rot) => { for (let i = 0; i < rot; i++) [dx, dy] = [-dy, dx]; return [dx, dy]; };

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Game {
  constructor({ players, exp = {}, seed = Date.now() }) {
    this.rand = rng(seed);
    this.exp = { inns: false, traders: false, dragon: false, river: false, abbot: false, ...exp };
    const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const deck = buildDeck(this.exp, shuffle);
    this.players = players.map((p, i) => ({
      name: p.name, color: p.color || COLORS[i].hex, bot: !!p.bot, id: i, score: 0,
      supply: { meeple: 7, large: this.exp.inns ? 1 : 0, abbot: this.exp.abbot ? 1 : 0, builder: this.exp.traders ? 1 : 0, pig: this.exp.traders ? 1 : 0 },
      goods: { chicken: 0, grain: 0, cloth: 0 },
    }));
    this.tiles = new Map();
    this.order = [];
    this.figures = [];
    this.nextFig = 1;
    this.deck = deck.land;
    this.riverDeck = deck.river;
    this.current = 0;
    this.turn = 1;
    this.tile = null;
    this.lastPlaced = null;
    this.dragon = null;
    this.dragonOwner = null;
    this.fairy = null;
    this.builderAtStack = null;
    this.extraTurn = false;
    this.events = [];
    this.log = [];
    this.discarded = [];
    for (const c of this.cellsFor(deck.start, 0, 0, 0)) this._put(c.id, c.x, c.y, 0);
    this._beginTurn();
  }

  // ---------- queries ----------
  tileAt(x, y) { return this.tiles.get(key(x, y)); }
  def(t) { return TILES[t.id]; }
  get tilesLeft() { return this.deck.length + this.riverDeck.length; }
  get currentPlayer() { return this.players[this.current]; }
  featAtSlot(t, slot) { return TILES[t.id].slotFeat[(slot - 3 * t.rot + 120) % 12]; }

  emit(e) {
    // Players are often named "You"; keep the log grammatical.
    if (e.text) e.text = e.text.replace(/\bYou (places|sets|calls|recalls|trades|wins|keeps|scores)\b/g, (_, v) => 'You ' + v.slice(0, -1)).replace(/\bYou's\b/g, 'Your');
    this.events.push(e);
    if (e.text) this.log.push(e.text);
  }
  takeEvents() { const e = this.events; this.events = []; return e; }

  // Feature graph depends only on the tiles, which only grow, so cache by placement count.
  analyze() {
    if (this._an && this._anVer === this._ver && this._anSize === this.tiles.size) return this._an;
    this._anVer = this._ver;
    this._anSize = this.tiles.size;
    return (this._an = this._analyze());
  }

  _analyze() {
    const parent = new Map();
    const nid = (t, i) => `${t.x},${t.y}#${i}`;
    const find = a => { while (parent.get(a) !== a) { parent.set(a, parent.get(parent.get(a))); a = parent.get(a); } return a; };
    const union = (a, b) => { a = find(a); b = find(b); if (a !== b) parent.set(a, b); };
    for (const t of this.tiles.values()) TILES[t.id].features.forEach((_, i) => parent.set(nid(t, i), nid(t, i)));
    for (const t of this.tiles.values()) {
      for (const d of [1, 2]) {
        const n = this.tileAt(t.x + DIRS[d][0], t.y + DIRS[d][1]);
        if (!n) continue;
        for (let k = 0; k < 3; k++) {
          const a = this.featAtSlot(t, d * 3 + k), b = this.featAtSlot(n, ((d + 2) % 4) * 3 + 2 - k);
          if (a >= 0 && b >= 0) union(nid(t, a), nid(n, b));
        }
      }
    }
    const feats = new Map();
    for (const t of this.tiles.values()) {
      TILES[t.id].features.forEach((f, i) => {
        const root = find(nid(t, i));
        let info = feats.get(root);
        if (!info) feats.set(root, info = { root, type: f.type, cells: new Set(), nodes: [], shields: 0, inn: false, cathedral: false, goods: [], open: 0, cityRoots: new Set() });
        info.cells.add(key(t.x, t.y));
        info.nodes.push({ x: t.x, y: t.y, f: i });
        info.shields += f.shield || 0;
        info.inn ||= !!f.inn;
        info.cathedral ||= !!f.cathedral;
        if (f.goods) info.goods.push(...f.goods);
        for (const s of f.sides) {
          const d = (s + t.rot) % 4;
          if (!this.tileAt(t.x + DIRS[d][0], t.y + DIRS[d][1])) info.open++;
        }
        if (f.type === 'field') for (const c of f.cities) info.cityRoots.add(find(nid(t, c)));
        if (f.type === 'monastery' || f.type === 'garden') info.neighbors = this.neighborCount(t.x, t.y);
      });
    }
    for (const info of feats.values()) {
      info.complete = info.type === 'field' ? false
        : info.type === 'monastery' || info.type === 'garden' ? info.neighbors === 8
        : info.open === 0;
    }
    return { feats, rootOf: (x, y, f) => find(`${x},${y}#${f}`) };
  }

  neighborCount(x, y) {
    let n = 0;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if ((dx || dy) && this.tileAt(x + dx, y + dy)) n++;
    return n;
  }

  occupants(root, an) {
    return this.figures.filter(f => OCCUPIERS.has(f.kind) && an.rootOf(f.x, f.y, f.f) === root);
  }

  // Cells a placement would fill: [{x, y, id}].
  cellsFor(id, x, y, rot) {
    const def = TILES[id];
    const cells = [{ x, y, id }];
    if (def.pair) { const [dx, dy] = rotOff(1, 0, rot); cells.push({ x: x + dx, y: y + dy, id: def.pair }); }
    return cells;
  }

  fits(id, x, y, rot) {
    const cells = this.cellsFor(id, x, y, rot);
    if (cells.some(c => this.tileAt(c.x, c.y))) return false;
    const own = new Set(cells.map(c => key(c.x, c.y)));
    let touches = false, riverLinks = 0;
    for (const c of cells) {
      const def = TILES[c.id];
      for (let d = 0; d < 4; d++) {
        const nx = c.x + DIRS[d][0], ny = c.y + DIRS[d][1];
        if (own.has(key(nx, ny))) continue;
        const n = this.tileAt(nx, ny);
        if (!n) continue;
        touches = true;
        const nd = TILES[n.id];
        for (let k = 0; k < 3; k++) {
          const a = def.features[def.slotFeat[(d * 3 + k - 3 * rot + 120) % 12]];
          const b = nd.features[this.featAtSlot(n, ((d + 2) % 4) * 3 + 2 - k)];
          if (a.type !== b.type) return false;
        }
        const mine = def.features[def.slotFeat[(d * 3 + 1 - 3 * rot + 120) % 12]];
        if (mine.type === 'river') {
          riverLinks++;
          const turn = this.riverTurn(c.id, rot, d);
          if (turn && turn === n.lastBend) return false;
        }
      }
    }
    if (!touches) return false;
    if (cells.some(c => TILES[c.id].river) && riverLinks === 0) return false;
    return true;
  }

  // Turn direction of a bending river tile entered from side `inSide`.
  riverTurn(id, rot, inSide) {
    const river = TILES[id].features.find(f => f.type === 'river');
    if (!river || river.sides.length !== 2) return null;
    const sides = river.sides.map(s => (s + rot) % 4);
    if (!sides.includes(inSide)) return null;
    const out = sides.find(s => s !== inSide);
    const heading = (inSide + 2) % 4;
    if (out === heading) return null;
    return out === (heading + 1) % 4 ? 'R' : 'L';
  }

  frontier() {
    const out = new Map();
    for (const t of this.tiles.values()) for (const [dx, dy] of DIRS) {
      const x = t.x + dx, y = t.y + dy;
      if (!this.tileAt(x, y)) out.set(key(x, y), { x, y });
    }
    return [...out.values()];
  }

  legalPlacements(id = this.tile) {
    if (!id) return [];
    const res = [], seen = new Set();
    for (const c of this.frontier()) for (let rot = 0; rot < 4; rot++) {
      const anchors = [[c.x, c.y]];
      if (TILES[id].pair) { const [dx, dy] = rotOff(1, 0, rot); anchors.push([c.x - dx, c.y - dy]); }
      for (const [x, y] of anchors) {
        const k = `${x},${y},${rot}`;
        if (seen.has(k)) continue;
        seen.add(k);
        if (this.fits(id, x, y, rot)) res.push({ x, y, rot, cells: this.cellsFor(id, x, y, rot) });
      }
    }
    return res;
  }

  // ---------- turn flow ----------
  _beginTurn() {
    if (this.exp.dragon && this.dragonOwner === this.current) {
      this.phase = 'dragonReturn';
      return;
    }
    this._draw();
  }

  hoardTiles() { return [...this.tiles.values()].filter(t => TILES[t.id].flags.hoard); }

  returnDragon(x, y) {
    if (this.phase !== 'dragonReturn') throw new Error('not returning dragon');
    const t = this.tileAt(x, y);
    if (!t || !TILES[t.id].flags.hoard) throw new Error('not a dragon hoard');
    this.dragonOwner = null;
    this.dragon = { x, y, dir: null };
    this.emit({ type: 'dragonPlace', x, y, text: `${this.currentPlayer.name} sets the dragon back on its hoard.` });
    this._orient(() => this._draw());
  }

  _draw() {
    for (;;) {
      const id = this.riverDeck.length ? this.riverDeck.shift() : this.deck.shift();
      if (!id) return this._endGame();
      this.tile = id;
      this.emit({ type: 'draw', id, player: this.current });
      if (TILES[id].flags.dragon && this.dragon) {
        this.emit({ type: 'dragonWakes', text: 'The dragon is hungry!' });
        return this._dragonMoves(2);
      }
      if (this._readyToPlace()) return;
    }
  }

  _readyToPlace() {
    if (this.legalPlacements().length) { this.phase = 'place'; return true; }
    this.discarded.push(this.tile);
    this.emit({ type: 'discard', id: this.tile, text: 'No legal spot for that tile, it goes back in the box.' });
    this.tile = null;
    return false;
  }

  _dragonMoves(left) {
    if (left === 0 || !this.dragon) { if (!this._readyToPlace()) this._draw(); return; }
    const path = [[this.dragon.x, this.dragon.y]];
    const removed = [];
    let protectedBy = null;
    if (this.dragon.dir !== null) {
      const [dx, dy] = DIRS[this.dragon.dir];
      while (this.tileAt(this.dragon.x + dx, this.dragon.y + dy)) {
        this.dragon.x += dx; this.dragon.y += dy;
        path.push([this.dragon.x, this.dragon.y]);
        const here = this.figures.filter(f => f.x === this.dragon.x && f.y === this.dragon.y);
        const fairyFig = here.find(f => f.id === this.fairy);
        for (const f of here) {
          if (fairyFig && (f === fairyFig || f.attach === fairyFig.id)) continue;
          if (this.figures.includes(f)) { removed.push({ ...f }); this._returnFig(f); }
        }
        if (fairyFig) { protectedBy = fairyFig.owner; break; }
      }
    }
    this.emit({ type: 'dragonMove', path, removed, text: removed.length ? `The dragon eats ${removed.length} figure${removed.length > 1 ? 's' : ''}.` : 'The dragon prowls.' });
    if (protectedBy !== null) {
      this.dragon = null;
      this.dragonOwner = protectedBy;
      this.emit({ type: 'fairyScare', player: protectedBy, text: `The fairy chases the dragon off. ${this.players[protectedBy].name} keeps it.` });
      if (!this._readyToPlace()) this._draw();
      return;
    }
    this._orient(() => this._dragonMoves(left - 1));
  }

  dragonOptions() {
    if (!this.dragon) return [];
    const adj = [0, 1, 2, 3].filter(d => this.tileAt(this.dragon.x + DIRS[d][0], this.dragon.y + DIRS[d][1]));
    const seen = adj.filter(d => {
      let x = this.dragon.x, y = this.dragon.y;
      for (;;) {
        x += DIRS[d][0]; y += DIRS[d][1];
        if (!this.tileAt(x, y)) return false;
        if (this.figures.some(f => OCCUPIERS.has(f.kind) && f.x === x && f.y === y)) return true;
      }
    });
    return seen.length ? seen : adj;
  }

  _orient(next) {
    const opts = this.dragonOptions();
    if (opts.length <= 1) { this.dragon.dir = opts.length ? opts[0] : null; return next(); }
    this.phase = 'dragonOrient';
    this._orientNext = next;
  }

  orientDragon(dir) {
    if (this.phase !== 'dragonOrient' || !this.dragonOptions().includes(dir)) throw new Error('illegal dragon direction');
    this.dragon.dir = dir;
    const next = this._orientNext;
    this._orientNext = null;
    next();
  }

  rotations(x, y) { return [0, 1, 2, 3].filter(r => this.fits(this.tile, x, y, r)); }

  placeTile(x, y, rot) {
    if (this.phase !== 'place') throw new Error('not placing');
    if (!this.fits(this.tile, x, y, rot)) throw new Error('illegal placement');
    const cells = this.cellsFor(this.tile, x, y, rot);
    for (const c of cells) this._put(c.id, c.x, c.y, rot);
    this.lastPlaced = { x, y, rot, cells };
    this.emit({ type: 'place', id: this.tile, x, y, rot, player: this.current });
    this.tile = null;
    this._turnStats = { completedUnscored: false };
    const b = this.figures.find(f => f.kind === 'builder' && f.owner === this.current);
    if (b && !this.extraTurn) {
      const an = this.analyze();
      const root = an.rootOf(b.x, b.y, b.f);
      const hit = cells.some(c => TILES[c.id].features.some((f, i) =>
        (f.type === 'road' || f.type === 'city') && an.rootOf(c.x, c.y, i) === root));
      if (hit) {
        this.figures = this.figures.filter(f => f !== b);
        this.builderAtStack = this.current;
        this.emit({ type: 'builder', player: this.current, text: `${this.currentPlayer.name}'s builder earns a double turn.` });
      }
    }
    const hoard = cells.find(c => TILES[c.id].flags.hoard);
    if (hoard) {
      this.dragonOwner = null;
      this.dragon = { x: hoard.x, y: hoard.y, dir: null };
      this.emit({ type: 'dragonPlace', x: hoard.x, y: hoard.y, text: 'The dragon settles onto its hoard.' });
      this._orient(() => { this.phase = 'meeple'; });
    } else this.phase = 'meeple';
  }

  _put(id, x, y, rot) {
    const t = { id, x, y, rot, lastBend: null };
    this.tiles.set(key(x, y), t);
    this.order.push(key(x, y));
    this._ver = (this._ver || 0) + 1;
    const river = TILES[id].features.find(f => f.type === 'river');
    if (river) for (const side of river.sides) {
      const d = (side + rot) % 4;
      const n = this.tileAt(x + DIRS[d][0], y + DIRS[d][1]);
      if (!n || n.id === TILES[id].pair || n.id === TILES[id].pairOf) continue;
      t.lastBend = this.riverTurn(id, rot, d) || n.lastBend;
      break;
    }
  }

  meepleOptions() {
    if (this.phase !== 'meeple') return [];
    const p = this.currentPlayer, an = this.analyze(), opts = [];
    const taken = new Set(this.figures.filter(f => OCCUPIERS.has(f.kind)).map(f => an.rootOf(f.x, f.y, f.f)));
    const add = (x, y, f, otherTile) => {
      const t = this.tileAt(x, y), def = TILES[t.id], feat = def.features[f];
      if (def.flags.hoard || feat.type === 'river') return;
      const root = an.rootOf(x, y, f), info = an.feats.get(root);
      if (taken.has(root)) return;
      if (otherTile && info.complete) return;
      const kinds = [];
      if (feat.type !== 'garden') { if (p.supply.meeple) kinds.push('meeple'); if (p.supply.large) kinds.push('large'); }
      if (p.supply.abbot && (feat.type === 'monastery' || feat.type === 'garden')) kinds.push('abbot');
      for (const kind of kinds) opts.push({
        x, y, f, kind, type: feat.type, portal: !!otherTile,
        builder: kind !== 'abbot' && (feat.type === 'road' || feat.type === 'city') && p.supply.builder > 0,
        pig: kind !== 'abbot' && feat.type === 'field' && p.supply.pig > 0,
      });
    };
    const cells = this.lastPlaced.cells;
    for (const c of cells) TILES[c.id].features.forEach((_, i) => add(c.x, c.y, i, false));
    if (this.exp.dragon && cells.some(c => TILES[c.id].flags.portal)) {
      const own = new Set(cells.map(c => key(c.x, c.y)));
      for (const t of this.tiles.values()) if (!own.has(key(t.x, t.y))) TILES[t.id].features.forEach((_, i) => add(t.x, t.y, i, true));
    }
    if (this.figures.some(f => f.kind === 'abbot' && f.owner === this.current)) opts.push({ kind: 'abbotReturn' });
    return opts;
  }

  // opt: one of meepleOptions() (optionally with builder/pig set true to attach), or null to pass.
  placeMeeple(opt, { builder = false, pig = false } = {}) {
    if (this.phase !== 'meeple') throw new Error('not placing a meeple');
    const p = this.currentPlayer;
    if (opt && opt.kind === 'abbotReturn') {
      const ab = this.figures.find(f => f.kind === 'abbot' && f.owner === this.current);
      const pts = 1 + this.neighborCount(ab.x, ab.y);
      p.score += pts;
      this.emit({ type: 'score', feature: 'abbot', cells: [key(ab.x, ab.y)], points: pts, players: [this.current], text: `${p.name} recalls the abbot for ${pts}.` });
      this._returnFig(ab);
    } else if (opt) {
      const legal = this.meepleOptions().find(o => o.x === opt.x && o.y === opt.y && o.f === opt.f && o.kind === opt.kind);
      if (!legal) throw new Error('illegal meeple placement');
      const fig = this._addFig(opt.kind, opt.x, opt.y, opt.f);
      if (builder && legal.builder) this._addFig('builder', opt.x, opt.y, opt.f, fig.id);
      if (pig && legal.pig) this._addFig('pig', opt.x, opt.y, opt.f, fig.id);
      this.emit({ type: 'meeple', fig: { ...fig }, text: `${p.name} places a ${opt.kind === 'large' ? 'large meeple' : opt.kind} on a ${opt.type}.` });
    }
    this._scoreTurn();
    const mine = this.figures.filter(f => f.owner === this.current && OCCUPIERS.has(f.kind));
    if (this.exp.dragon && this._turnStats.completedUnscored && mine.length) { this.phase = 'fairy'; return; }
    this._endTurn();
  }

  fairyOptions() { return this.phase === 'fairy' ? this.figures.filter(f => f.owner === this.current && OCCUPIERS.has(f.kind)) : []; }

  placeFairy(figId) {
    if (this.phase !== 'fairy') throw new Error('not placing the fairy');
    if (figId != null) {
      if (!this.fairyOptions().some(f => f.id === figId)) throw new Error('illegal fairy target');
      this.fairy = figId;
      this.emit({ type: 'fairy', fig: figId, text: `${this.currentPlayer.name} calls the fairy.` });
    }
    this._endTurn();
  }

  _addFig(kind, x, y, f, attach) {
    const fig = { id: this.nextFig++, owner: this.current, kind, x, y, f };
    if (attach) fig.attach = attach;
    this.currentPlayer.supply[kind]--;
    this.figures.push(fig);
    return fig;
  }

  _returnFig(fig) {
    if (!this.figures.includes(fig)) return;
    this.figures = this.figures.filter(f => f !== fig);
    this.players[fig.owner].supply[fig.kind]++;
    if (this.fairy === fig.id) this.fairy = null;
    for (const a of this.figures.filter(f => f.attach === fig.id)) this._returnFig(a);
  }

  featureValue(info, final) {
    const n = info.cells.size;
    switch (info.type) {
      case 'road': return final ? n : n * (info.inn ? 2 : 1);
      case 'city': return final ? n + info.shields : (n + info.shields) * (info.cathedral ? 3 : 2);
      case 'monastery': case 'garden': return 1 + info.neighbors;
      default: return 0;
    }
  }

  _scoreFeature(info, an, final, value = this.featureValue(info, final)) {
    const occ = this.occupants(info.root, an);
    if (!occ.length) return [];
    const str = new Map();
    for (const f of occ) str.set(f.owner, (str.get(f.owner) || 0) + STRENGTH[f.kind]);
    const max = Math.max(...str.values());
    const winners = max > 0 ? [...str].filter(([, s]) => s === max).map(([o]) => o) : [];
    for (const w of winners) this.players[w].score += value;
    const names = winners.map(w => this.players[w].name).join(' & ');
    this.emit({ type: 'score', feature: info.type, cells: [...info.cells], points: value, players: winners, final, text: winners.length ? `${names} score${winners.length > 1 ? '' : 's'} ${value} for a ${info.type}.` : '' });
    const fairyFig = occ.find(f => f.id === this.fairy);
    if (fairyFig && !final) {
      this.players[fairyFig.owner].score += 3;
      this.emit({ type: 'score', feature: 'fairy', cells: [key(fairyFig.x, fairyFig.y)], points: 3, players: [fairyFig.owner], text: `The fairy gives ${this.players[fairyFig.owner].name} 3.` });
    }
    if (!final) for (const f of occ) this._returnFig(f);
    return winners;
  }

  _scoreTurn() {
    const an = this.analyze();
    const roots = new Set();
    for (const c of this.lastPlaced.cells) {
      TILES[c.id].features.forEach((_, i) => roots.add(an.rootOf(c.x, c.y, i)));
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        const t = this.tileAt(c.x + dx, c.y + dy);
        if (t) TILES[t.id].features.forEach((f, i) => { if (f.type === 'monastery' || f.type === 'garden') roots.add(an.rootOf(t.x, t.y, i)); });
      }
    }
    let pigTime = false;
    for (const root of roots) {
      const info = an.feats.get(root);
      if (!info.complete || !['road', 'city', 'monastery', 'garden'].includes(info.type)) continue;
      const winners = this._scoreFeature(info, an, false);
      if ((info.type === 'road' || info.type === 'city') && !winners.includes(this.current)) this._turnStats.completedUnscored = true;
      if (info.type === 'city' && this.exp.traders) {
        if (info.goods.length) {
          for (const gd of info.goods) this.currentPlayer.goods[gd]++;
          this.emit({ type: 'goods', player: this.current, goods: info.goods, cells: [...info.cells], text: `${this.currentPlayer.name} trades for ${info.goods.join(', ')}.` });
        }
        if (info.shields) pigTime = true;
      }
    }
    if (pigTime) this._scorePigs(an);
  }

  _scorePigs(an) {
    const n = this.players.length;
    for (let i = 0; i < n; i++) {
      const owner = (this.current + i) % n;
      for (const pig of this.figures.filter(f => f.kind === 'pig' && f.owner === owner)) {
        const field = an.feats.get(an.rootOf(pig.x, pig.y, pig.f));
        const cities = [...field.cityRoots].filter(r => an.feats.get(r).complete).length;
        const pts = 3 * cities;
        this.players[owner].score += pts;
        this.emit({ type: 'score', feature: 'pig', cells: [...field.cells], points: pts, players: [owner], text: `${this.players[owner].name}'s pig scores ${pts}.` });
        this._returnFig(pig);
      }
    }
  }

  _endTurn() {
    if (this.builderAtStack === this.current) {
      this.builderAtStack = null;
      this.currentPlayer.supply.builder++;
      if (!this.extraTurn) { this.extraTurn = true; this.turn++; this.emit({ type: 'turn', player: this.current, extra: true }); return this._beginTurn(); }
    }
    this.extraTurn = false;
    this.current = (this.current + 1) % this.players.length;
    this.turn++;
    this.emit({ type: 'turn', player: this.current });
    this._beginTurn();
  }

  _endGame() {
    this.tile = null;
    const an = this.analyze();
    for (const info of an.feats.values()) {
      if (info.type === 'field') {
        const cities = [...info.cityRoots].filter(r => an.feats.get(r).complete).length;
        this._scoreFeature(info, an, true, 3 * cities);
      } else if (info.type !== 'river') this._scoreFeature(info, an, true);
    }
    if (this.fairy != null) {
      const f = this.figures.find(x => x.id === this.fairy);
      if (f) { this.players[f.owner].score += 3; this.emit({ type: 'score', feature: 'fairy', cells: [key(f.x, f.y)], points: 3, players: [f.owner], final: true, text: `Fairy bonus: ${this.players[f.owner].name} +3.` }); }
    }
    if (this.exp.traders) for (const gd of GOODS) {
      const max = Math.max(...this.players.map(p => p.goods[gd]));
      if (max <= 0) continue;
      for (const p of this.players) if (p.goods[gd] === max) {
        p.score += 10;
        this.emit({ type: 'score', feature: 'goods', good: gd, cells: [], points: 10, players: [p.id], final: true, text: `${p.name} wins the ${gd} majority (+10).` });
      }
    }
    this.phase = 'over';
    this.emit({ type: 'over', text: 'Game over.' });
  }

  // ---------- bot ----------
  autoStep() {
    const pick = a => a[Math.floor(this.rand() * a.length)];
    switch (this.phase) {
      case 'dragonReturn': { const t = pick(this.hoardTiles()); return this.returnDragon(t.x, t.y); }
      case 'dragonOrient': return this.orientDragon(pick(this.dragonOptions()));
      case 'place': {
        const all = this.legalPlacements();
        const best = all.map(p => ({ p, s: this._placementScore(p) + this.rand() })).sort((a, b) => b.s - a.s)[0].p;
        return this.placeTile(best.x, best.y, best.rot);
      }
      case 'meeple': {
        const opts = this.meepleOptions().filter(o => o.kind !== 'abbotReturn' && !(o.type === 'field' && this.rand() < 0.7));
        if (!opts.length || this.rand() < 0.35) return this.placeMeeple(null);
        const o = pick(opts);
        return this.placeMeeple(o, { builder: this.rand() < 0.6, pig: this.rand() < 0.6 });
      }
      case 'fairy': return this.placeFairy(pick(this.fairyOptions()).id);
      default: return undefined;
    }
  }

  _placementScore(p) {
    let s = 0;
    for (const c of p.cells) s += this.neighborCount(c.x, c.y) * 0.3;
    return s;
  }
}
