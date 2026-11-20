import {mkdir,readdir,writeFile} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const exec=promisify(execFile),root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const games=['wavelength','scrabble','king-of-tokyo','so-clover','the-mind'];
const remote=process.argv.includes('--remote'),results=[];
for(const game of games){
 const dir=resolve(root,game),tests=(await readdir(resolve(dir,'test'))).filter(f=>f.endsWith('.test.js')).map(f=>pathToFileURL(resolve(dir,'test',f)).href);
 const run=await exec(process.execPath,['-e','await Promise.all('+JSON.stringify(tests)+'.map(u=>import(u)))'],{cwd:dir,maxBuffer:2000000});
 const row={game,tests:Number(run.stdout.match(/ℹ tests (\d+)/)?.[1]),rules:'PASS'};
 if(remote){
 const url='https://'+game+'.beancryptomogul.workers.dev';const r=await fetch(url);if(r.status!==200)throw Error(game+' HTTP '+r.status);
 const net=await exec(process.execPath,[resolve(dir,'test/transport-smoke.mjs')],{cwd:dir,env:{...process.env,BASE:url},timeout:240000,maxBuffer:2000000});
 row.url=url;row.remote='PASS';row.evidence=net.stdout.trim();
 if(game==='scrabble'){const ospd=await exec(process.execPath,[resolve(dir,'test/ospd-live.mjs')],{cwd:dir,env:{...process.env,BASE:url},timeout:60000,maxBuffer:2000000});row.ospd=ospd.stdout.trim();}
 }
 results.push(row);console.log(JSON.stringify(row));
}
await mkdir(resolve(root,'hub/.deploy'),{recursive:true});
const file=resolve(root,'hub/.deploy',remote?'remote-verification.json':'rules-verification.json');await writeFile(file,JSON.stringify({at:new Date().toISOString(),results},null,2));
console.log('PASS '+results.length+' selected games; '+results.reduce((n,r)=>n+r.tests,0)+' rules tests'+(remote?' and five remote multiplayer flows.':'.'));
