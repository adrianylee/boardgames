import test from 'node:test';
import assert from 'node:assert/strict';
import {cardSymbol,plotSymbol} from '../public/symbols.js';
import {PLOTS} from '../src/engine.js';

test('each playable Quest card has a distinct accessible symbol and the correct Message meaning',()=>{
 const cards=['success','fail','rogueSuccess','rogueFail','magic','goodMessage','evilMessage'];
 const drawings=cards.map(kind=>cardSymbol(kind));
 assert.equal(new Set(drawings).size,cards.length);
 for(const drawing of drawings){assert.match(drawing,/role="img"/);assert.match(drawing,/aria-label="[^"]+"/);assert.match(drawing,/<title>[^<]+<\/title>/);}
 assert.match(cardSymbol('goodMessage'),/counts as Success/);
 assert.match(cardSymbol('evilMessage'),/counts as Fail/);
});
test('all public Plot effects retain their printed immediate, held, or permanent timing symbol',()=>{
 for(const [kind,plot] of Object.entries(PLOTS))assert.match(plotSymbol(kind),new RegExp(plot.timing==='immediate'?'Resolve immediately':plot.timing==='permanent'?'Remains in play':'Held until used'));
});
test('Good and Evil allegiance symbols are distinct and named',()=>{
 assert.notEqual(cardSymbol('good'),cardSymbol('evil'));
 assert.match(cardSymbol('good'),/Good allegiance/);
 assert.match(cardSymbol('evil'),/Evil allegiance/);
 assert.throws(()=>cardSymbol('unknown'),/Unknown card symbol/);
});
