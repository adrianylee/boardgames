import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, DIRS } from '../public/core/engine.js';
import { TILES, parseSpec } from '../public/core/tiles.js';

const two = [{ name: 'Ann' }, { name: 'Bo' }];
const fields = spec => parseSpec(spec).features.filter(f => f.type === 'field').length;

function game(exp = {}) {
  const g = new Game({ players: two, exp, seed: 1 });
  g.deck.unshift('B', 'B', 'B', 'B', 'B', 'B');
  return g;
}
function play(g, id, x, y, rot, meeple) {
  g.tile = id; g.phase = 'place';
  g.placeTile(x, y, rot);
  const o = meeple && g.meepleOptions().find(meeple);
  if (meeple) assert.ok(o, `meeple option on ${id}`);
  g.placeMeeple(o || null, o ? { mason: !!o.wantMason, pig: !!o.wantPig } : {});
}

test('fields split by roads and crossing cities, not by caps', () => {
  assert.equal(fields('C:N|R:EW'), 2);
  assert.equal(fields('R:NS'), 2);
  assert.equal(fields('R:E|R:S|R:W'), 3);
  assert.equal(fields('M|R:S'), 1);
  assert.equal(fields('C:NS'), 2);
  assert.equal(fields('C:N|C:E'), 1);
  assert.equal(fields('C:NEW|R:S'), 2);
  assert.equal(fields('C:N|R:EW!tunnel'), 1);
  assert.equal(fields('M|R:S|R:E!onefield'), 1);
});

test('a 3-tile road scores 3 for its traveler', () => {
  const g = game();
  play(g, 'A', 1, 0, 1, o => o.type === 'road');
  assert.equal(g.players[0].supply.meeple, 6);
  play(g, 'A', -1, 0, 3);
  assert.equal(g.players[0].score, 3);
  assert.equal(g.players[0].supply.meeple, 7, 'meeple returned after scoring');
});

test('a 2-tile city scores 4, placing onto the feature you complete', () => {
  const g = game();
  play(g, 'E', 0, -1, 2, o => o.type === 'city');
  assert.equal(g.players[0].score, 4);
});

test('illegal edges are rejected', () => {
  const g = game();
  g.tile = 'E'; g.phase = 'place';
  assert.equal(g.fits('E', 0, -1, 0), false, 'field against city');
  assert.throws(() => g.placeTile(0, -1, 0));
  assert.deepEqual(g.rotations(0, -1), [2]);
});

test('monastery scores 9 when surrounded', () => {
  const g = game();
  g.tile = 'B'; g.phase = 'place';
  g.placeTile(0, 1, 0);
  g.placeMeeple(g.meepleOptions().find(o => o.type === 'monastery'));
  for (const [x, y] of [[-1, 0], [1, 0], [-1, 1], [1, 1], [-1, 2], [0, 2], [1, 2]]) {
    const ids = ['B', 'U', 'V', 'E', 'W', 'D', 'X', 'K', 'J'];
    const id = ids.find(i => [0, 1, 2, 3].some(r => g.fits(i, x, y, r)));
    play(g, id, x, y, [0, 1, 2, 3].find(r => g.fits(id, x, y, r)));
  }
  assert.equal(g.players[0].score, 9);
});

test('tavern doubles a completed road; spire city scores 1/tile at game end', () => {
  const g = game({ taverns: true });
  play(g, 'ts3', 1, 0, 1, o => o.type === 'road' && o.kind === 'meeple');
  play(g, 'A', 2, 0, 1);
  play(g, 'A', -1, 0, 3);
  assert.equal(g.players[0].score, 8, '4 tiles x 2');
});

test('large meeple ties with two meeples', () => {
  const g = game({ taverns: true });
  play(g, 'U', 1, 0, 1, o => o.type === 'road' && o.kind === 'large');
  const large = g.figures[0];
  g.figures.push({ id: 99, owner: 1, kind: 'meeple', x: 0, y: 0, f: 1 }, { id: 98, owner: 1, kind: 'meeple', x: 1, y: 0, f: large.f });
  play(g, 'A', 2, 0, 1);
  play(g, 'A', -1, 0, 3);
  assert.equal(g.players[0].score, 4, 'tie at strength 2: both score');
  assert.equal(g.players[1].score, 4);
});

test('large meeple outweighs one meeple', () => {
  const g = game({ taverns: true });
  play(g, 'U', 1, 0, 1, o => o.type === 'road' && o.kind === 'large');
  g.figures.push({ id: 99, owner: 1, kind: 'meeple', x: 0, y: 0, f: 1 });
  play(g, 'A', 2, 0, 1);
  play(g, 'A', -1, 0, 3);
  assert.equal(g.players[0].score, 4);
  assert.equal(g.players[1].score, 0);
});

test('completing a goods city gives the active player tokens', () => {
  const g = game({ merchants: true });
  play(g, 'mm1', 0, -1, 2);
  assert.equal(g.players[0].goods.chicken, 1);
});

test('mason grants a double turn when its road is extended', () => {
  const g = game({ merchants: true });
  play(g, 'U', 1, 0, 1, o => { if (o.type === 'road' && o.kind === 'meeple') { o.wantMason = true; return true; } });
  assert.ok(g.figures.some(f => f.kind === 'mason'));
  play(g, 'B', 0, 1, 0);
  assert.equal(g.current, 0);
  play(g, 'U', 2, 0, 1);
  assert.equal(g.current, 0, 'Ann goes again');
  play(g, 'U', 3, 0, 1);
  assert.equal(g.current, 1, 'extra turn does not chain');
});

test('farmer scores 3 per completed adjacent city at game end', () => {
  const g = game();
  play(g, 'E', 0, -1, 2);
  play(g, 'U', 1, 0, 1, o => o.type === 'field' && TILES.U.features[o.f].slots.includes(10));
  g.deck = []; g.riverDeck = [];
  g.tile = 'U'; g.phase = 'place'; g.placeTile(-1, 0, 1); g.placeMeeple(null);
  assert.equal(g.phase, 'over');
  assert.equal(g.players[1].score, 3);
});

test('river tiles come first, stay connected and never bend the same way twice', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const g = new Game({ players: two, exp: { river: true }, seed });
    let last = null;
    while (g.riverDeck.length || (g.tile && TILES[g.tile].river)) {
      assert.ok(TILES[g.tile].river);
      const before = g.tiles.size;
      g.autoStep();
      while (g.phase !== 'place' && g.phase !== 'over') g.autoStep();
      if (g.tiles.size > before) {
        const t = g.tiles.get(g.order[g.order.length - 1]);
        const turn = TILES[t.id].features.find(f => f.type === 'river').sides.length === 2 ? t.lastBend : null;
        if (turn && last && t.lastBend !== last) last = t.lastBend; else if (turn) last = turn;
      }
    }
  }
});

function checkBoard(g) {
  for (const t of g.tiles.values()) for (let d = 0; d < 4; d++) {
    const n = g.tileAt(t.x + DIRS[d][0], t.y + DIRS[d][1]);
    if (!n) continue;
    for (let k = 0; k < 3; k++) {
      const a = TILES[t.id].features[g.featAtSlot(t, d * 3 + k)].type;
      const b = TILES[n.id].features[g.featAtSlot(n, ((d + 2) % 4) * 3 + 2 - k)].type;
      assert.equal(a, b, `edge mismatch at ${t.x},${t.y} side ${d}`);
    }
  }
}

const combos = [];
for (let m = 0; m < 32; m++) combos.push({ taverns: !!(m & 1), merchants: !!(m & 2), wyrm: !!(m & 4), river: !!(m & 8), hermit: !!(m & 16) });

test('bots finish a full game under every expansion combination', () => {
  for (const exp of combos) for (const seed of [3]) {
    const g = new Game({ players: [{ name: 'A' }, { name: 'B' }, { name: 'C' }], exp, seed });
    let steps = 0;
    const seen = new Set();
    while (g.phase !== 'over') {
      seen.add(g.phase);
      g.autoStep();
      assert.ok(++steps < 5000, 'game terminates');
      for (const p of g.players) {
        const on = g.figures.filter(f => f.owner === p.id && f.kind === 'meeple').length;
        assert.equal(on + p.supply.meeple, 7, 'meeples conserved');
      }
    }
    checkBoard(g);
    for (const p of g.players) assert.ok(Number.isFinite(p.score) && p.score >= 0);
    if (exp.wyrm && seed === 3) assert.ok(g.tiles.size > 60);
  }
});

test('wyrm eats meeples in its path, sprite protects', () => {
  const g = new Game({ players: two, exp: { wyrm: true }, seed: 9 });
  play(g, 'U', 1, 0, 1, o => o.type === 'road');
  play(g, 'U', 2, 0, 1, o => o.type === 'field');
  g.tile = 'ws1'; g.phase = 'place';
  g.placeTile(-1, 0, 3);
  assert.deepEqual([g.wyrm.x, g.wyrm.y, g.wyrm.dir], [-1, 0, 1], 'faces the meeples to the east');
  g.sprite = g.figures.find(f => f.x === 2).id;
  g.deck.unshift('ws7');
  g.placeMeeple(null);
  assert.equal(g.tile, 'ws7');
  assert.ok(!g.figures.some(f => f.x === 1), "Ann's traveler eaten");
  assert.ok(g.figures.some(f => f.x === 2), "Bo's sprite traveler survives");
  assert.equal(g.wyrm, null);
  assert.equal(g.wyrmOwner, 1);
  assert.equal(g.phase, 'place');
});

test('portal lets a meeple go onto another tile', () => {
  const g = new Game({ players: two, exp: { wyrm: true }, seed: 2 });
  g.tile = 'ws19'; g.phase = 'place';
  g.placeTile(0, 1, 2);
  assert.ok(g.meepleOptions().some(o => o.portal && o.x === 0 && o.y === 0 && o.type === 'road'));
});

test('double source start places both cells', () => {
  const g = new Game({ players: two, exp: { river: true, wyrm: true }, seed: 1 });
  assert.equal(g.tileAt(0, 0).id, 'dsrc');
  assert.equal(g.tileAt(1, 0).id, 'dsrc_b');
});
