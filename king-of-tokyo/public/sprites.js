// Palette-indexed 20x20 pixel monsters. Each frame is the base rows with some rows replaced;
// the one-pixel outline is generated when the frame is first drawn.
export const OUTLINE = '#0b0614';
export const SPRITES = {
  nightjaw: {
    color: '#4cffa0',
    pal: { D:'#2fae7f', d:'#17604a', b:'#c9f29b', w:'#ffffff', r:'#7a1030', e:'#ffe14a', k:'#10131c', s:'#ff4fd8' },
    base: [
      '....................',
      '....................',
      '........s.s.........',
      '.......sDDDDDD......',
      '......sDDDDDDDDD....',
      '......DDDDDekDDDD...',
      '.....sDDDDDDDDDDDD..',
      '.....DDDDrrrrrrrrr..',
      '.....DDDDwrwrwrwrw..',
      '.....dDDDrrrrrrrrr..',
      '.....dDDDDwrwrwrwD..',
      '....ddDbbDDDDDDDD...',
      '..dddDbbbbDDDD.DD...',
      '.dd..Dbbbbbdd..d....',
      'dd...DbbbbbDd.......',
      'd....DDbbbDDD.......',
      '.....DD...DD........',
      '....ddd...ddd.......',
      '....................',
      '....................'],
    idle2: { 5:'......DDDDDkkDDDD...', 13:'..d..Dbbbbbdd..d....', 14:'.dd..DbbbbbDd.......', 15:'dd...DDbbbDDD.......', 16:'......DD..DD........', 17:'.....ddd..ddd.......' },
    attack: { _pal:{ e:'#ff3b3b' }, 6:'.....sDDDDDDDDDDDDD.', 7:'.....DDDDrrrrrrrrrr.', 8:'.....DDDDwrwrwrwrwr.', 9:'.....dDDDrrrrrrrrrr.', 10:'.....dDDDrrrrrrrrrr.', 11:'....ddDbbDwrwrwrwrw.', 12:'..dddDbbbbDDDD.DDD..' },
    hurt: { 5:'......DDDDkDkDDDD...', 7:'.....DDDDDDDDDDDDD..', 8:'.....DDDDwwwwwwwww..', 9:'.....dDDDDDDDDDDDD..', 10:'.....dDDDDDDDDDD....' }
  },
  moth: {
    color: '#c77dff',
    pal: { a:'#ffd6fb', V:'#6a3fa0', e:'#ff4fd8', f:'#efe2ff', m:'#2a0a3a', p:'#6b21a8', P:'#c77dff', o:'#ffd23f', v:'#3a1f5a' },
    base: [
      '....................',
      '......a......a......',
      '.......a....a.......',
      '........aVVa........',
      '.pp....VVVVVV....pp.',
      'pPPp...VeVVeV...pPPp',
      'pPoPp..VVVVVV..pPoPp',
      'pPPPPp.fVmmVf.pPPPPp',
      'pPPoPPpffffffpPPoPPp',
      '.pPPPPPffffffPPPPPp.',
      '..pPPPPffffffPPPPp..',
      '...ppPPffffffPPpp...',
      '..pPPPpVffffVpPPPp..',
      '.pPoPPp.VffV.pPPoPp.',
      '.pPPPp..VVVV..pPPPp.',
      '..ppp...V..V...ppp..',
      '........V..V........',
      '.......vv..vv.......',
      '....................',
      '....................'],
    idle2: { 4:'pp.....VVVVVV.....pp', 5:'pPp....VeVVeV....pPp', 6:'pPPp...VVVVVV...pPPp', 7:'pPoPp..fVmmVf..pPoPp', 8:'pPPPPppffffffppPPPPp', 9:'pPPoPPPffffffPPPoPPp', 10:'.pPPPPPffffffPPPPPp.', 11:'..ppPPPffffffPPPpp..', 12:'...pPPpVffffVpPPp...', 13:'...pPPp.VffV.pPPp...', 14:'....pp..VVVV..pp....', 15:'........V..V........' },
    attack: { _pal:{ e:'#ff3b3b' }, 1:'.....a........a.....', 2:'......a......a......', 7:'pPPPPp.fmmmmf.pPPPPp' },
    hurt: { 5:'pPPp...VmVVmV...pPPp', 7:'pPPPPp.fVVVVf.pPPPPp' }
  },
  coil: {
    color: '#ff9a4a',
    pal: { y:'#ffd23f', Y:'#fff6a8', g:'#2f7a2a', G:'#8fe04a', b:'#ff9a4a', e:'#ff2e4d', m:'#3a0a0a', t:'#ff4fd8' },
    base: [
      '....................',
      '....................',
      '..........y.y.y.....',
      '..........yYyYy.....',
      '.........gGGGGGg....',
      '.........GeGGGeG....',
      '.........GGGGGGGtt..',
      '..........GmmmG.....',
      '...........GGG......',
      '.......gGGGGG.......',
      '.....gGGbbbbGg......',
      '....gGbbbbbbbbGg....',
      '...gGGGGGGGGGGGGg...',
      '..gGbbbbbbbbbbbbGg..',
      '..GGGGGGGGGGGGGGGGg.',
      '.gGbbbbbbbbbbbbbbGg.',
      '.gGGGGGGGGGGGGGGGGg.',
      '..gggggggggggggggg..',
      '....................',
      '....................'],
    idle2: { 6:'.........GGGGGGG.t..', 7:'..........GmmmG..t..' },
    attack: { _pal:{ e:'#ffffff' }, 5:'.........GeGGGeGG...', 6:'.........GmmmmmmGtt.', 7:'..........GmmmmG....' },
    hurt: { 5:'.........GmGGGmG....', 7:'..........GGGGG.....' }
  },
  ape: {
    color: '#ff6b6b',
    pal: { h:'#5a2a3a', H:'#a8505f', F:'#ffb59a', e:'#10131c', m:'#3a0a1a', y:'#ffe9b4' },
    base: [
      '....................',
      '....................',
      '.......hhhhhh.......',
      '......hHHHHHHh......',
      '......hFFFFFFh......',
      '......hFeFFeFh......',
      '......hFFFFFFh......',
      '....hhhhFmmFhhhh....',
      '...hHHHHhhhhHHHHh...',
      '..hHHHHHHHHHHHHHHh..',
      '..hHHhHHHyyHHHhHHh..',
      '..hHhhHHyHHHHHhhHh..',
      '..hHh.hHyHHHHh.hHh..',
      '..FFh.hHHyyHHh.hFF..',
      '..FF..hHHHHHHh..FF..',
      '......hhh..hhh......',
      '.....hHHh..hHHh.....',
      '.....FFFF..FFFF.....',
      '....................',
      '....................'],
    idle2: { 13:'..hHh.hHHyyHHh.hHh..', 14:'..FFh.hHHHHHHh.hFF..', 15:'..FF..hhh..hhh..FF..' },
    attack: { 3:'.FF...hHHHHHHh...FF.', 4:'.hHh..hFFFFFFh..hHh.', 5:'.hHh..hFeFFeFh..hHh.', 6:'..hHh.hFmmmmFh.hHh..', 7:'...hhhhhFmmFhhhhh...', 8:'...hHHHHhhhhHHHHh...', 9:'....hHHHHHHHHHHh....', 10:'....hHHHHyyHHHHh....', 11:'....hHHHyHHHHHHh....', 12:'....hHHHyHHHHHHh....', 13:'....hHHHHyyHHHHh....', 14:'......hHHHHHHh......' },
    hurt: { 5:'......hFmFFmFh......', 7:'....hhhhFFFFhhhh....' }
  },
  ghost: {
    color: '#3ff0ff',
    pal: { c:'#1a8fa0', C:'#c8fbff', b:'#10131c', m:'#10131c', z:'#ffe14a' },
    base: [
      '....................',
      '.........z..........',
      '........zz..........',
      '.......zzcccc.......',
      '.....cCCzCCCCc......',
      '....cCCCCCCCCCc.....',
      '....cCbbCCCbbCc.....',
      '...cCCbbCCCbbCCc....',
      '...cCCCCCCCCCCCc....',
      '...cCCCCCmmCCCCc.z..',
      '.z.cCCCCCmmCCCCc.zz.',
      '.zzcCCCCCCCCCCCcz...',
      '..zcCCCCCCCCCCCCc...',
      '...cCCCCCCCCCCCCc...',
      '...cCCCCCCCCCCCCc...',
      '...cCCcCCCcCCCcCc...',
      '...cc.cc..cc..cc....',
      '....................',
      '....................',
      '....................'],
    idle2: { 1:'..........z.........', 2:'.........zz.........', 9:'...cCCCCCmmCCCCc....', 10:'...cCCCCCmmCCCCc.z..', 11:'.z.cCCCCCCCCCCCczz..', 12:'.zzcCCCCCCCCCCCCc...', 15:'...cCcCCCcCCCcCCc...', 16:'....c.cc..cc..cc.c..' },
    attack: { _pal:{ b:'#ffe14a' }, 9:'...cCCCCmmmmCCCc.z..', 10:'.z.cCCCCmmmmCCCc.zz.' },
    hurt: { 6:'....cCbCbCCbCbCc....', 7:'...cCCbCCCCCbCCc....' }
  },
  bloom: {
    color: '#ff4fd8',
    pal: { p:'#a3268a', P:'#ff4fd8', y:'#ffd23f', e:'#10131c', s:'#3fa34d', m:'#4b5a6e', M:'#cfdbe6', l:'#6fd36b', g:'#3ff0ff' },
    base: [
      '....................',
      '.......pp..pp.......',
      '......pPPppPPp......',
      '.....ppPPPPPPpp.....',
      '....pPPPyyyyPPPp....',
      '.....pPyeyyeyPp.....',
      '....pPPyyyyyyPPp....',
      '.....ppPPyyPPpp.....',
      '.......pPPPPp.......',
      '.........ss.........',
      '...ssmMMMMMMMMmss...',
      '...l.mMgMMMMgMm.l...',
      '...l.mMMMggMMMm.l...',
      '..ll.mMMMggMMMm.ll..',
      '.....mMMMMMMMMm.....',
      '......mm....mm......',
      '......mM....Mm......',
      '.....mmmm..mmmm.....',
      '....................',
      '....................'],
    idle2: { 1:'......p..pp..p......', 2:'.....pPppPPppPp.....', 3:'.....pPPPPPPPPp.....' },
    attack: { _pal:{ e:'#ff2e4d', g:'#ff2e4d' }, 11:'..ll.mMgMMMMgMm.ll..', 12:'.l...mMMMggMMMm...l.', 13:'.l...mMMMggMMMm...l.' },
    hurt: { 4:'....pPPPeyyePPPp....', 5:'.....pPyyyyyyPp.....' }
  }
};

// The engine names six monsters; each owns one sprite. Unknown names fall back by seat.
const BY_NAME = { 'Nightjaw':'nightjaw', 'Velvet Moth':'moth', 'Coil King':'coil', 'Moon Ape':'ape', 'Static Ghost':'ghost', 'Iron Bloom':'bloom' };
const ORDER = Object.keys(SPRITES);
export const monsterKey = (p, i) => BY_NAME[p?.monster] || ORDER[i % ORDER.length];
export const monsterColor = (p, i) => SPRITES[monsterKey(p, i)].color;

function build(rows, pal, white) {
  const W = 20, H = rows.length, cv = document.createElement('canvas');
  cv.width = W + 2; cv.height = H + 2;
  const x = cv.getContext('2d');
  const at = (i, j) => rows[j]?.[i] ?? '.';
  for (let j = -1; j <= H; j++) for (let i = -1; i <= W; i++) {
    const ch = at(i, j);
    if (ch !== '.') { x.fillStyle = white ? '#fff' : (pal[ch] || '#f0f'); x.fillRect(i + 1, j + 1, 1, 1); }
    else if (at(i - 1, j) !== '.' || at(i + 1, j) !== '.' || at(i, j - 1) !== '.' || at(i, j + 1) !== '.') { x.fillStyle = white ? '#fff' : OUTLINE; x.fillRect(i + 1, j + 1, 1, 1); }
  }
  return cv;
}
function flip(cv) {
  const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height;
  const x = c.getContext('2d'); x.scale(-1, 1); x.drawImage(cv, -cv.width, 0); return c;
}
function frame(def, ov) {
  const rows = def.base.slice();
  for (const k in ov) if (k !== '_pal') rows[+k] = ov[k];
  const pal = { ...def.pal, ...(ov._pal || {}) }, n = build(rows, pal), w = build(rows, pal, true);
  return { n, nf: flip(n), w, wf: flip(w) };
}
const cache = {};
export function frames(key) {
  const d = SPRITES[key];
  return cache[key] ??= { idle: [frame(d, {}), frame(d, d.idle2)], attack: frame(d, d.attack), hurt: frame(d, d.hurt) };
}
export function paintPortrait(cv, key) {
  const x = cv.getContext('2d'); x.clearRect(0, 0, cv.width, cv.height); x.drawImage(frames(key).idle[0].n, 0, 0);
}

export const GLYPH = {
  '1': ['..##..', '.###..', '..##..', '..##..', '..##..', '..##..', '.####.'],
  '2': ['.####.', '##..##', '....##', '...##.', '..##..', '.##...', '######'],
  '3': ['#####.', '....##', '....##', '.####.', '....##', '....##', '#####.'],
  claw: ['#..#..#..', '#..#..#..', '.#..#..#.', '.#..#..#.', '..#..#..#', '..#..#..#'],
  heart: ['.##...##.', '####.####', '#########', '#########', '.#######.', '..#####..', '...###...', '....#....'],
  energy: ['....###', '...###.', '..###..', '.######', '...###.', '..###..', '.##....', '.#.....'],
  '?': ['.####.', '##..##', '....##', '...##.', '..##..', '......', '..##..']
};
const GCOL = { '1':'#f4f0ff', '2':'#f4f0ff', '3':'#f4f0ff', claw:'#ff4a4a', heart:'#ff6fa8', energy:'#ffd23f', '?':'#5a4a94' };
export const FACES = ['1', '2', '3', 'claw', 'heart', 'energy'];
export function drawFace(cv, face) {
  const x = cv.getContext('2d'); x.clearRect(0, 0, 13, 13);
  const k = GLYPH[face] ? face : '?', g = GLYPH[k], gw = g[0].length, gh = g.length;
  const ox = Math.floor((13 - gw) / 2), oy = Math.floor((13 - gh) / 2);
  for (const [col, dx] of [['#000', 1], [GCOL[k], 0]]) {
    x.fillStyle = col;
    g.forEach((r, j) => { for (let i = 0; i < gw; i++) if (r[i] === '#') x.fillRect(ox + i + dx, oy + j + dx, 1, 1); });
  }
}
