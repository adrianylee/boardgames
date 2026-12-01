import test from 'node:test';
import assert from 'node:assert/strict';
import {ROLES} from '../public/engine.js';
import {ROLE_KEYS,roleSVG,seatSVG} from '../public/art/avalon.js';

test('every engine role has its own portrait on its own team palette',()=>{
 assert.deepEqual([...ROLE_KEYS].sort(),Object.keys(ROLES).sort());
 const seen=new Map();
 for(const key of Object.keys(ROLES)){
  const svg=roleSVG(key);
  assert(svg.includes(`url(#avHt-${ROLES[key].team})`),`${key} uses the ${ROLES[key].team} halftone`);
  assert(!seen.has(svg),`${key} duplicates ${seen.get(svg)}`);
  seen.set(svg,key);
 }
});
test('seat portraits are distinct and never use a team palette',()=>{
 const seats=Array.from({length:10},(_,i)=>seatSVG(i));
 assert.equal(new Set(seats.slice(0,6)).size,6);
 for(const svg of seats)assert(svg.includes("url(#avHt-seat)"));
});
