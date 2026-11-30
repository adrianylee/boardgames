import test from 'node:test';
import assert from 'node:assert/strict';
import {createRoom,join,act,view} from '../src/engine.js';
import {botToMove,botMove,ERR} from '../src/bot.js';

function seeded(seed){return ()=>{seed=(seed*1664525+1013904223)>>>0;return seed/2**32;};}

function table(seed,level,n){
  const rng=seeded(seed),s=createRoom('BOTS','Host','h',rng);
  for(let i=1;i<n;i++)act(s,'h',{type:'addBot',level},rng);
  act(s,'h',{type:'start'},rng);
  Object.assign(s.players[0],{bot:true,level});
  return {s,rng};
}
// Plays the room to its end the way the worker does, advancing the Psychic Probe clock by hand.
function play(s,rng,limit=6000){
  let now=0,steps=0;
  while(s.phase!=='over'&&steps++<limit){
    const id=botToMove(s,s.window?s.window.until:now);
    assert.ok(id,`a bot is always on the move (phase ${s.phase}, prompt ${s.prompt?.kind})`);
    act(s,id,botMove(s,id,rng),rng,s.window?s.window.until:now);
  }
  return steps;
}

test('bot-only games finish at both levels with no illegal action',()=>{
  for(const level of ['normal','hard'])for(let seed=1;seed<=12;seed++){
    const {s,rng}=table(seed*7,level,2+seed%5);
    play(s,rng);
    assert.equal(s.phase,'over',`${level} game ${seed} ended`);
    assert.ok(s.winners.length>=0);
  }
});

test('the host adds and removes bots, and bots count toward the table',()=>{
  const s=createRoom('BOTS','Host','h',seeded(3));
  assert.throws(()=>act(s,'h',{type:'addBot',level:'brutal'}),/normal or hard/);
  act(s,'h',{type:'addBot',level:'hard'});
  const bot=s.players[1];
  assert.ok(bot.id.startsWith('bot-')&&bot.bot&&bot.level==='hard');
  join(s,'Guest','g');
  assert.throws(()=>act(s,'g',{type:'addBot',level:'normal'}),/Only the host/);
  assert.throws(()=>act(s,'g',{type:'removeBot',id:bot.id}),/Only the host/);
  assert.throws(()=>act(s,'h',{type:'removeBot',id:'g'}),/Choose a bot/);
  for(let i=0;i<3;i++)act(s,'h',{type:'addBot',level:'normal'});
  assert.throws(()=>act(s,'h',{type:'addBot',level:'normal'}),/six monsters/);
  const v=view(s,'h',['h']);
  assert.ok(v.online.includes(bot.id),'bots show as online');
  assert.deepEqual(v.players.filter(p=>p.bot).map(p=>p.level),['hard','normal','normal','normal']);
  act(s,'h',{type:'removeBot',id:bot.id});assert.equal(s.players.length,5);
  act(s,'h',{type:'start'});
  assert.throws(()=>act(s,'h',{type:'addBot',level:'normal'}),/lobby/);
});

test('a lone host plus one bot can start, and bots survive a restart',()=>{
  const {s,rng}=table(5,'hard',2);
  assert.equal(s.players.length,2);
  s.phase='over';s.winners=[];
  act(s,'h',{type:'restart'});
  assert.ok(s.players[1].bot&&s.players[1].level==='hard');
});

test('error rates follow the level',()=>{
  assert.ok(ERR.hard<=0.05&&ERR.normal>=0.2&&ERR.normal<=0.25);
  const trial=level=>{let off=0,total=0;
    for(let seed=1;seed<=10;seed++){
      const {s,rng}=table(seed,level,3);
      for(let k=0;k<400&&s.phase!=='over';k++){
        const id=botToMove(s,s.window?s.window.until:0);
        const a=botMove(s,id,()=>1),b=botMove(s,id,rng);
        if(s.phase==='buy'||s.prompt){total++;if(JSON.stringify(a)!==JSON.stringify(b))off++;}
        act(s,id,b,rng,s.window?s.window.until:0);
      }
    }
    return off/total;};
  const hard=trial('hard'),normal=trial('normal');
  assert.ok(hard<0.1,`hard errs rarely (${hard})`);
  assert.ok(normal>hard&&normal>0.08,`normal errs more (${normal})`);
});
