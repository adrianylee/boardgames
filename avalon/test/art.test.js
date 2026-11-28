import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {ATHLETE_IDS} from '../public/art/catalog.js';

test('every Athlete seat uses a real copied racer, never the missing-art fallback',async()=>{
 const sandbox={};vm.createContext(sandbox);
 for(const name of ['athlete.js','athlete-parts.js'])vm.runInContext(await readFile(new URL(`../public/art/${name}`,import.meta.url),'utf8'),sandbox);
 for(const id of ATHLETE_IDS){assert(sandbox.MAArt.has(id),`Missing racer ${id}`);assert.doesNotMatch(sandbox.MAArt.racer(id),new RegExp(`>${id}</text>`));}
});
test('copied art kits retain their repository source bytes',async()=>{
 for(const [copy,source] of [['athlete.js','magical-athlete/public/art.js'],['athlete-parts.js','magical-athlete/public/art-1.js'],['blitz/art.js','dutch-blitz/public/art.js'],['blitz/rules.js','dutch-blitz/public/rules.js']])assert.deepEqual(await readFile(new URL(`../public/art/${copy}`,import.meta.url)),await readFile(new URL(`../../${source}`,import.meta.url)));
});
