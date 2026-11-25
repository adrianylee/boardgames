// Bundles src/engine.js with its data into one classic script that defines globalThis.SplendorEngine.
import { readFileSync, writeFileSync } from 'node:fs';
const root = new URL('..', import.meta.url);
const cards = JSON.parse(readFileSync(new URL('data/cards.json', root)));
const nobles = JSON.parse(readFileSync(new URL('data/nobles.json', root)));
const slim = list => list.map(({ source, status, ...rest }) => rest);
const engine = readFileSync(new URL('src/engine.js', root), 'utf8')
  .replace(/^import .*$/m, '')
  .replace(/^export /gm, '');
const out = `(function(){
const COLORS=['black','white','red','blue','green'];const TOKEN_TYPES=[...COLORS,'gold'];
const DEVELOPMENT_CARDS=${JSON.stringify(slim(cards))};
const SOURCE_NOBLES=${JSON.stringify(slim(nobles))};
${engine}
globalThis.SplendorEngine={COLORS,TOKEN_TYPES,DEVELOPMENT_CARDS,SOURCE_NOBLES,createGame,applyAction,getPlayerView,getLegalActions,paymentFor,bonuses,score,RuleError};
})();
`;
const target = process.argv[2] ?? 'public/engine.js';
writeFileSync(target, out);
console.log('wrote', target, out.length, 'bytes');
