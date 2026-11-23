// Palette-indexed pixel monsters (16 to 30 pixels wide). Each frame is the base rows with some rows replaced;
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
    pal: { y:'#ffd23f', Y:'#fff6a8', g:'#9a3a0c', G:'#ff9a4a', b:'#2a1408', e:'#10131c', m:'#3a0a0a', t:'#ff4fd8' },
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
    color: '#dcd6ff',
    pal: { h:'#4a4680', H:'#c8c4f0', F:'#7a70b8', e:'#ffe14a', m:'#1a1030', y:'#fff6a8' },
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
  },
  hydra: {
    color: '#3a7bff',
    por: [4, 0],
    pal: { d:'#0f2466', B:'#2a5fd8', b:'#7ab8ff', c:'#bfeaff', e:'#ffe14a', r:'#ff2e4d', w:'#ffffff', y:'#ffd23f', s:'#3ff0ff' },
    base: [
      '............y.y.y...........',
      '............yyyyy...........',
      '...........dBBBBBd..........',
      '..........dBBbBBeBBd........',
      '..........dBBBBBBBBBBd......',
      '...dBBBd..dBBBBrwrwrwr......',
      '..dBeBBBBd.dBBBBBBBBd.......',
      '.dBBBBBBBd...dBBBd....dBBBd.',
      'wrwrwBBBd....dBBBd...dBBBeBd',
      '.rrrrBBd.....dBcBd..dBBBBBBB',
      '..dBBBd......dBcBd..dBBrwrwr',
      '...dBBd......dBcBd...dBBBBd.',
      '....dBBd.....dBcBd...dBBd...',
      '.....dBBd....dBcBd..dBBd....',
      '......dBBd...dBcBd.dBBd.....',
      '.......dBBBdddBcBddBBd......',
      '......dBBBBBBBBcBBBBBBd.....',
      '.....dBBbBBBBcccBBBBbBBd....',
      '....dBBBBbBBcccccBBbBBBBd...',
      '...dBBbBBBBBcccccBBBBBbBBd..',
      '.s.sssddddddddddddddddsss.s.',
      'bsbbbsbbbsbbbsbbbsbbbsbbbsbb',
      '............................',
      '............................'],
    idle2: { 5:'...dBBBd..dBBBBBBBBBBd......', 10:'..dBBBd......dBcBd..dBBBBBBB', 20:'s.sss.ddddddddddddddddss.ss.', 21:'bbsbbbsbbbsbbbsbbbsbbbsbbbsb' },
    attack: { _pal:{ e:'#ff2e4d' }, 4:'..........dBBBBBBBBBBBd.....', 5:'...dBBBd..dBBBBrrrrrrr......', 6:'..dBeBBBBd.dBBBwwwwwd.......', 8:'rrrrrBBBd....dBBBd...dBBBeBd', 9:'wwwwwBBd.....dBcBd..dBBBBBBB', 10:'..dBBBd......dBcBd..dBBrrrrr', 11:'...dBBd......dBcBd...dBBwwww' },
    hurt: { 0:'.............y.y.y..........', 3:'..........dBBbBBdBBd........', 6:'..dBdBBBBd.dBBBBBBBBd.......', 8:'wrwrwBBBd....dBBBd...dBBBdBd' }
  },
  rex: {
    color: '#ffe14a',
    por: [4, 0],
    pal: { k:'#1a1d2a', g:'#4a5478', G:'#a8b4d8', y:'#ffe14a', c:'#3ff0ff', e:'#ff2e4d', w:'#ffffff' },
    base: [
      '...........c..c.........',
      '...........G..G.ggggg...',
      '..........gGggGgGGGGGg..',
      '.........gGgGgGgGGeGGGg.',
      '........gGgGgGgGGGGGGGGg',
      '........gGgGgGgGwkwkwkwk',
      '.......gGgGgGgGGkkkkkkk.',
      '.......gGgGgGgGGwkwkwk..',
      '......gGgGgGgGgGGGGG....',
      '.....gGgGgyGgGgGg.......',
      '....gGgGgyyyGgGgGGg.....',
      '...gGgGgyyyyyGgGg.gG....',
      '..gGgGgyykyyyGgGg..G....',
      '.gGgGgyykkkyyyGgGg......',
      'gGg.gGgyyyyyyGgGgGg.....',
      'gg...gGgGgGgGgGgGg......',
      'g.....gGgGgGgGgGg.......',
      '......gGgGg..gGgG.......',
      '......gGgG....gGgG......',
      '......gGgG....gGgG......',
      '......gGgG.....gGgG.....',
      '......gGgG.....gGgG.....',
      '.....kkkkkk...kkkkkk....',
      '........................',
      '........................'],
    idle2: { 0:'...........cccc.........', 3:'.........gGgGgGgGGkGGGg.' },
    attack: { _pal:{ e:'#ffffff' }, 0:'..c.c......c..c.c..c....', 6:'.......gGgGgGgGGkkkkkkkc', 7:'.......gGgGgGgGGkkkkkkcc', 8:'......gGgGgGgGgGwkwkwkcc' },
    hurt: { 0:'..........y..y..........', 3:'.........gGgGgGgGGkGGGg.', 5:'........gGgGgGgGGGGGGGGg' }
  },
  kraken: {
    color: '#8f9cb8',
    por: [1, 0],
    pal: { k:'#1a1424', s:'#3a3450', S:'#6a6488', l:'#b8b0d0', h:'#2a2438', e:'#c8ff3a', m:'#2a0a1a' },
    base: [
      '..........ll..........',
      '.......l.llll.........',
      '........kk.ll.........',
      '........hh............',
      '.....sSShhSSSs........',
      '....sSSSSSSSSSSs......',
      '...sSSlSSSSSSSSSs.....',
      '...sSSSSSSSSSSSSs.....',
      '..sSSkkkSSSSkkkSSs....',
      '..sSSeekSSSSeekSSs....',
      '..sSSSSSSSSSSSSSSs....',
      '..sSSSSSSmmmSSSSSs....',
      '...sSSSSSSSSSSSSs.....',
      '..sSsSsSSsSsSSsSs.....',
      '.sS.sS.sSS.sS.sSs.....',
      'sS..sS..sS..sS..sS....',
      's....s...s....s...s...',
      '......................',
      '......................'],
    idle2: { 0:'.........ll...........', 1:'........llll.l........', 9:'..sSSkeeSSSSkeeSSs....', 15:'.sS..sS..sS..sS..sS...', 16:'..s....s...s....s..s..' },
    attack: { _pal:{ e:'#ffffff' }, 0:'.l..ll...ll..l........', 1:'..llllll.llll.........', 8:'..sSSeeeSSSSeeeSSs....', 9:'..sSSekeSSSSekeSSs....', 11:'..sSSSSSmmmmmSSSSs....' },
    hurt: { 8:'..sSSSSSSSSSSSSSSs....', 9:'..sSSkkkSSSSkkkSSs....', 11:'..sSSSSSSmSmSSSSSs....' }
  },
  wyrm: {
    color: '#ff4a2a',
    por: [10, 0],
    pal: { k:'#1a0a08', d:'#4a140c', r:'#d8301a', o:'#ff8a1a', y:'#ffd23f', Y:'#fff6a8', e:'#fff6a8', w:'#ffffff', f:'#ff6a1a' },
    base: [
      '..............................',
      '..........d...................',
      '.........dod..........y.y.....',
      '........dood..........drrrd...',
      '.......doood.........drrerrd..',
      '......dooood.........drrrrrrrd',
      '.....doooood........drrrrkkkkk',
      '....dddddddd........drrrrwkwkw',
      '........dd.........drrrrd.....',
      '.......yyydyyy....drrrrd......',
      'y....drrrrrrrrrrdrrrrrd.......',
      'fy..drrrrooooorrrrrrrd........',
      '.frrrrooooooooooorrrd.........',
      '..ddrrrrrrrrrrrrrrd...........',
      '.......dd.d.....dd.d..........',
      '..............................',
      '..............................'],
    idle2: { 1:'..............................', 2:'..........d...........y.y.....', 3:'.........dod..........drrrd...', 10:'f....drrrrrrrrrrdrrrrrd.......', 11:'yf..drrrrooooorrrrrrrd........' },
    attack: { _pal:{ e:'#ff2e4d' }, 6:'.....doooood........drrrryyfff', 7:'....dddddddd........drrrrrffyY', 8:'........dd.........drrrrdfyf..' },
    hurt: { 4:'.......doood.........drrkrrd..', 6:'.....doooood........drrrrrrrrr', 7:'....dddddddd........drrrrrrrr.' }
  },
  golem: {
    color: '#c08050',
    por: [1, 2],
    pal: { k:'#1a1410', t:'#6a3a1a', T:'#c08050', g:'#5a6488', G:'#a8b4d8', y:'#ffd23f', w:'#ffffff', e:'#3ff0ff', E:'#ff4fd8', p:'#ff7aa8' },
    base: [
      '........y...............',
      '.........t..............',
      '........t...............',
      '......gggggggggg........',
      '......gGGGGGGGGg........',
      '......gGwwwGGGGg........',
      '......gGwewGGEGg........',
      '......gGwwwGGGGg........',
      '......gGGkkkkkGg........',
      '......gGGkpppkGg........',
      '....TTTTTTppTTTTTT......',
      '..TTtTTTTTpTTTTTtTTT....',
      '.TTtTTgggggggTTTTtTTT...',
      '.TTt.TgyGGGygTTT.tTT....',
      '.TTt.TgGGGGGgTTT.tTT....',
      '.TTt.TgyGGGygTTT.tTT....',
      '.TTt.TgggggggTTT.tTT....',
      'TTTTt.TTTTTTTTTT.TTTT...',
      'TyyTT.TTTT.TTTTT.TyyT...',
      'TTTT...ttt...ttt..TTTT..',
      '.......ggg...ggg........',
      '......gggg...gggg.......',
      '........................',
      '........................'],
    idle2: { 0:'.........y..............', 1:'........t...............', 2:'.........t..............', 6:'......gGwewGGkGg........', 9:'......gGGkkkkkGg........', 10:'....TTTTTTTTTTTTTT......' },
    attack: { _pal:{ e:'#ff2e4d' }, 3:'.TTT..gggggggggg..TTT...', 4:'.TyT..gGGGGGGGGg..TyT...', 5:'.TTT..gGwwwGGGGg..TTT...', 6:'..T...gGwewGGEGg...T....', 7:'..T...gGwwwGGGGg...T....', 8:'..T...gGGkwkwkGg...T....', 9:'..TT..gGGkkkkkGg..TT....', 17:'....t.TTTTTTTTTT.t......', 18:'......TTTT.TTTTT........' },
    hurt: { 0:'............y...........', 1:'..........tt............', 2:'.........t..............', 6:'......gGwkwGGkGg........', 9:'......gGGkkkkkGg........' }
  },
  mantis: {
    color: '#b6ff2e',
    por: [0, 1],
    pal: { n:'#b6ff2e', N:'#3f7a10', l:'#f0ffc0', e:'#ff2e4d', k:'#10131c', p:'#ff4fd8', c:'#3ff0ff' },
    base: [
      '..n.......n.....',
      '...n.....n......',
      '...eeNnnNee.....',
      '...eeNnnNee.....',
      '....NnlnnN......',
      '.....NnnN.......',
      '......kk........',
      '......Nn........',
      '....NnnnnN......',
      '...Nn.Nn.nN.....',
      '..Nn..Nn..nN....',
      '..n...Nn...nl...',
      '..ll..Nn..ll....',
      '...l.cNnc..l....',
      '....ccNncc......',
      '....cNnnNc......',
      '....cNnpnNc.....',
      '.....NnpnN......',
      '.....NnnnN......',
      '......NnN.......',
      '....N.N.N.N.....',
      '...N..N.N..N....',
      '..N...N.N...N...',
      '................',
      '................'],
    idle2: { 0:'.n.......n......', 1:'..n.....n.......', 13:'...l..NnN..l....', 14:'....c.Nn.c......' },
    attack: { _pal:{ e:'#ffffff' }, 8:'l...NnnnnN....l.', 9:'l..Nn.Nn.nN..l..', 10:'.lNn..Nn..nNl...', 11:'......Nn........', 12:'......Nn........', 13:'.....cNnc.......' },
    hurt: { 2:'...kkNnnNkk.....', 3:'...eeNnnNee.....', 0:'...n.......n....' }
  }
};

// Sprites are keyed by the engine's monster id (player.monster). An unknown id falls back by seat.
const ORDER = Object.keys(SPRITES);
export const monsterKey = (p, i) => SPRITES[p?.monster] ? p.monster : ORDER[i % ORDER.length];
export const monsterColor = (p, i) => SPRITES[monsterKey(p, i)].color;

function build(rows, pal, white) {
  const W = Math.max(...rows.map(r => r.length)), H = rows.length, cv = document.createElement('canvas');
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
// Sprites range from 16 to 30 pixels wide; a portrait centres small ones and crops big ones
// to the window whose top-left is the sprite's `por` offset (its head).
export function paintPortrait(cv, key) {
  const x = cv.getContext('2d'), img = frames(key).idle[0].n, [px, py] = SPRITES[key].por || [0, 0];
  const dx = img.width <= cv.width ? Math.floor((cv.width - img.width) / 2) : -px;
  const dy = img.height <= cv.height ? Math.floor((cv.height - img.height) / 2) : -py;
  x.clearRect(0, 0, cv.width, cv.height); x.drawImage(img, dx, dy);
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
