import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {readFile} from 'node:fs/promises';
import {deck} from '../src/engine.js';
import {CARD_ART,ARTWORKS} from '../public/card-art.js';
import {AUCTION_SYMBOLS,auctionSymbol} from '../public/auction-symbols.js';
import {cardFace,cardContents,artworkFor} from '../public/card-presentation.js';
import {validateCardArt} from '../tools/validate-card-art.mjs';

const publicRoot=fileURLToPath(new URL('../public/',import.meta.url));
test('all seventy canonical cards have unique original-game artwork bytes and provenance',async()=>{
  const result=await validateCardArt(deck(),ARTWORKS,publicRoot);
  assert.deepEqual(result,{cards:70,artworks:70,counts:[12,13,14,15,16]});
  assert.equal(Object.keys(CARD_ART).length,70);
});
test('art validation rejects repeated paths, repeated content and missing inventory rather than calling them unique',async()=>{
  const repeatedPath=structuredClone(ARTWORKS);repeatedPath[1].src=repeatedPath[0].src;
  await assert.rejects(validateCardArt(deck(),repeatedPath,publicRoot),/paths must be unique/);
  const repeatedContent=structuredClone(ARTWORKS);repeatedContent[1].contentHash='not-the-content';
  await assert.rejects(validateCardArt(deck(),repeatedContent,publicRoot),/bytes changed/);
  await assert.rejects(validateCardArt(deck(),ARTWORKS.slice(1),publicRoot),/exactly one/);
});
test('each auction has its own accessible symbol and the Double mark explicitly means a pair',()=>{
  assert.deepEqual(Object.keys(AUCTION_SYMBOLS).sort(),['double','fixed','hidden','once','open']);
  assert.equal(new Set(Object.values(AUCTION_SYMBOLS).map(symbol=>symbol.paths)).size,5);
  for(const type of Object.keys(AUCTION_SYMBOLS)){
    const markup=auctionSymbol(type);
    assert(markup.includes(`data-auction-symbol="${type}"`));
    assert(markup.includes(`aria-label="${AUCTION_SYMBOLS[type].name}"`));
    assert(markup.includes('title='));
  }
  assert.match(auctionSymbol('double'),/2×/);
  assert.throws(()=>auctionSymbol('missing'));
});
test('every card face, compact collection and hand content includes the correct symbol and unique artwork',()=>{
  const artworks=new Set();
  for(const card of deck()){
    const artwork=artworkFor(card);artworks.add(artwork.artworkId);
    for(const html of [cardFace(card),cardContents(card),cardContents(card,{compact:true})]){
      assert(html.includes(`data-auction-symbol="${card.type}"`));
      assert(html.includes(`data-artwork="${artwork.artworkId}"`));
      assert(html.includes(artwork.src));
    }
  }
  assert.equal(artworks.size,70);
  assert.throws(()=>artworkFor({id:'unknown',artist:0}));
});
test('Long Shot contains eight individual horse captures plus ducks, the track and six different venues',async()=>{
  const longShot=ARTWORKS.filter(art=>art.artist===4);
  assert.equal(longShot.length,16);
  assert.deepEqual(longShot.slice(0,8).map(art=>art.subject),Array.from({length:8},(_,index)=>`horse-${index+1}`));
  for(const subject of ['ducks','racecourse','grandstand','winners-circle','stables','tote-board','clubhouse','dice-tray'])assert(longShot.some(art=>art.subject===subject));
  const manifest=JSON.parse(await readFile(new URL('../public/art/long-shot/manifest.json',import.meta.url),'utf8'));
  assert.equal(manifest.length,16);
  for(const art of longShot)assert(manifest.some(entry=>art.src.endsWith('/'+entry.file)));
});
