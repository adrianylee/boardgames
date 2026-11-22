import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {BEANS,beanTypes} from '../public/beans.js';
import {RULESET,rulesFor,rulesSummary,ruleSummaryParts,NUDGE_COOLDOWN_MS,nudgeTargets,planReceivedPlanting} from '../public/rules.js';
import {newGame,viewGame} from '../src/engine.js';
const source=readFileSync(new URL('../public/app.js',import.meta.url),'utf8').replace(/^import .*;\n/gm,'').split("$('rules-open').onclick=")[0];
export function renderFixture(agreedDraw=false){
  const players=Array.from({length:3},(_,i)=>({id:`p${i}`,name:i===0?'Alice':i===1?'Bob':'Casey'}));
  const g=newGame(players,{mode:'base',seats:3},0,()=>0.5);g.phase=agreedDraw?'finished':'trade';
  g.outcome=agreedDraw?'agreed-draw':null;g.reveal=g.deck.splice(0,2);g.players[0].coins=g.deck.splice(0,9);
  g.players[0].fields[0]=[g.players[0].hand.shift()];
  g.players[1].fields[0]=[g.players[1].hand.shift()];
  g.offers=[{id:1,from:'p1',to:'p0',give:[g.players[1].hand[0].id],want:['blue','red']}];
  const state={settings:{mode:'base',seats:3},you:'p0',host:'p0',players:players.map((p,i)=>({...p,color:['#db596b','#318fd3','#b58b16'][i],online:true})),game:viewGame(g,'p0'),chat:[],marketKept:[g.reveal[0].id],votes:{skip:[],draw:[]},autoTurn:null};
  const context=vm.createContext({BEANS,beanTypes,RULESET,rulesFor,rulesSummary,ruleSummaryParts,NUDGE_COOLDOWN_MS,nudgeTargets,planReceivedPlanting,URLSearchParams,location:{search:''},document:{getElementById:()=>({})},fixture:state});
  vm.runInContext(source,context);vm.runInContext("state=fixture;token='test-recovery-key';target='p1';wanted=['blue','red'];selected=new Set([state.game.players[0].hand[0].id]);",context);
  return {html:vm.runInContext('game()',context),context};
}
test('trade previews and incoming offers explicitly label both directions and contain sprite thumbnails',()=>{
  const {html,context}=renderFixture();const plain=html.replace(/<[^>]*>/g,'');
  assert(plain.includes('Proposal from Bob to You'));assert(plain.includes('You give → Bob'));
  assert(plain.indexOf('You give → Bob')<plain.indexOf('Bob gives → You'));
  assert.match(html,/class="decline-offer small" data-cancel="1">Decline<\/button>/);
  const modal=vm.runInContext('tradeContents()',context),text=modal.replace(/<[^>]*>/g,'');
  assert(text.includes('You give → Bob'));assert(text.includes('Bob gives → You'));
  assert.equal((modal.match(/style="--player-color:#db596b">You<\/span>/g)||[]).length,2);
  assert(modal.includes('<h4>You give</h4>'));assert(modal.includes('<h4>You want</h4>'));
  assert(modal.includes('data-want-plus'));assert(modal.includes('trade-art'));
  const review=vm.runInContext('acceptOffer=1;tradeContents()',context),reviewText=review.replace(/<[^>]*>/g,'');
  assert(reviewText.includes('You give → Bob'));assert(reviewText.includes('Bob gives → You'));
  assert.equal((review.match(/style="--player-color:#db596b">You<\/span>/g)||[]).length,2);
  assert(review.includes('<h4>You give</h4>'));assert(review.includes('<h4>You want</h4>'));
  const required=review.match(/<div class="request-grid">(.*?)<\/div><p class="helper">/)[1];
  assert.equal((required.match(/class="bean-card /g)||[]).length,2);
  assert(!required.includes('<button'));
});
test('market cards appear for the active trader and other players see highlighted request types',()=>{
  const {context}=renderFixture();
  vm.runInContext("state.game.reveal=[{id:'m1',type:'blue'},{id:'m2',type:'blue'}]",context);
  const active=vm.runInContext('tradeContents()',context);
  assert(active.includes('Market <span>(trade/give away or plant these beans at the end of your trading phase)</span>'));
  assert(active.indexOf('class="cards trade-market"')<active.indexOf('>Current beans in fields</h4>'));
  assert.equal((active.match(/class="trade-field-preview\b/g)||[]).length,1);
  assert(active.includes('<figcaption>1 bean</figcaption>'));
  assert(active.includes('class="art trade-field-art"'));
  assert(active.includes('Worth 0 gold'));
  assert(active.includes('aria-label="Harvest values"'));
  assert(!active.includes('owner-plot-stage'));
  assert.equal((active.match(/data-zone="reveal"/g)||[]).length,2);
  assert(!active.includes('market-available'));
  vm.runInContext("state.you='p1';target='p0';state.game.players[1].hand=[]",context);
  const guest=vm.runInContext('tradeContents()',context);
  assert(!guest.includes('class="trade-market-title"'));
  assert(guest.indexOf('class="cards trade-hand"')<guest.indexOf('>Current beans in fields</h4>'));
  assert.equal((guest.match(/class="trade-field-preview\b/g)||[]).length,1);
  assert.equal((guest.match(/market-available/g)||[]).length,1);
  assert.match(guest,/market-available"[^>]*data-want-plus="blue"[^>]*title="Currently on the market"/);
  assert(guest.includes('Market beans are yellow.'));
  vm.runInContext("state.marketKept=['m1']",context);
  assert(vm.runInContext('tradeContents()',context).includes('market-available'));
  vm.runInContext("state.game.reveal=state.game.reveal.slice(0,1)",context);
  assert(!vm.runInContext('tradeContents()',context).includes('market-available'));
  vm.runInContext("state.marketKept=[]",context);
  assert(vm.runInContext('tradeContents()',context).includes('market-available'));
});
test('incoming donation requests, gifts, and trades use distinct review and acceptance labels',()=>{
  const {context}=renderFixture();
  vm.runInContext('acceptOffer=1;state.game.offers[0].give=[];',context);
  assert(vm.runInContext('game()',context).includes('>Review request</button>'));
  const request=vm.runInContext('tradeContents()',context);
  assert(request.includes('<h2>Review request</h2>'));
  assert(request.includes('No beans received'));
  assert(request.includes('>Donate beans</button>'));
  assert(request.includes('id="accept-confirm" class="wide"'));
  assert.match(request,/>Donate beans<\/button><button [^>]*data-cancel="1">Decline request<\/button>/);
  assert(!request.includes('Click a selected bean above to remove it.'));
  vm.runInContext("state.game.offers[0].give=[{id:'gift',type:'blue'}];state.game.offers[0].want=[];selected.clear()",context);
  assert(vm.runInContext('game()',context).includes('>Review gift</button>'));
  const gift=vm.runInContext('tradeContents()',context);
  assert(gift.includes('<h2>Review gift</h2>'));
  assert(gift.includes('<h4>You get</h4>'));
  assert(gift.includes('Accept to receive these beans. You must plant them.'));
  assert(gift.includes('>Accept this Gift</button>'));
  assert(gift.includes('id="accept-confirm" class="wide"'));
  assert(gift.includes('>Decline gift</button>'));
  vm.runInContext("state.game.offers[0].want=['red']",context);
  const trade=vm.runInContext('tradeContents()',context);
  assert(trade.includes('>Accept this Trade</button>'));
  assert(trade.includes('id="accept-confirm" class="wide"'));
  assert(trade.includes('>Decline this trade</button>'));
  assert(!trade.includes('Click a selected bean above to remove it.'));
});
test('turn order rotates clockwise with the active player, and planting nudges list players still waiting',()=>{
  const {context}=renderFixture();
  vm.runInContext("online=true;state.players[1].online=false;state.game.active=2;state.game.phase='plant';state.game.players[1].pending=[{type:'blue'}];state.game.players[2].pending=[{type:'red'}]",context);
  const order=vm.runInContext('turnOrder(state.game)',context);
  assert.match(order,/aria-current="step" style="--turn-color:#b58b16"><b>1<\/b> Casey/);
  assert.match(order,/<b>2<\/b> Alice.*<b>3<\/b> Bob/);
  assert.match(order,/Casey <span class="presence-dot connected"[^>]+aria-label="Connected"/);
  assert.match(order,/Bob <span class="presence-dot"[^>]+aria-label="Disconnected"/);
  const controls=vm.runInContext('tableControls(state.game)',context);
  assert(controls.includes('Player to nudge'));assert(controls.includes('data-nudge-target="p1"'));
  assert(controls.includes('id="nudge-timer" hidden'));
  assert(!controls.includes('value="p0"'));
});

test('wheel input over the trade hand scrolls horizontally and prevents page scrolling',()=>{
  const {context}=renderFixture();
  const row={scrollLeft:0,clientWidth:300};
  let prevented=0;
  context.wheel={currentTarget:row,deltaX:0,deltaY:2,deltaMode:1,preventDefault:()=>prevented++};
  vm.runInContext('scrollHand(wheel,true)',context);
  assert.equal(row.scrollLeft,32);
  Object.assign(context.wheel,{deltaX:-12,deltaY:4,deltaMode:0});
  vm.runInContext('scrollHand(wheel,true)',context);
  assert.equal(row.scrollLeft,20);
  assert.equal(prevented,2);
});
test('the main hand uses wheel input only while it can scroll sideways',()=>{
  const {context}=renderFixture();
  const row={scrollLeft:0,clientWidth:300,scrollWidth:300};
  let prevented=0;
  context.wheel={currentTarget:row,deltaX:0,deltaY:80,deltaMode:0,preventDefault:()=>prevented++};
  vm.runInContext('scrollHand(wheel)',context);
  assert.equal(prevented,0);
  row.scrollWidth=600;
  vm.runInContext('scrollHand(wheel)',context);
  assert.equal(row.scrollLeft,80);
  assert.equal(prevented,1);
  row.scrollLeft=300;
  vm.runInContext('scrollHand(wheel)',context);
  assert.equal(prevented,1);
});
test('table renders saved market marker, field beanometers, coin cards and controls in their requested positions',()=>{
  const {html}=renderFixture();assert(html.includes('★ Saved · unsave'));assert(html.includes('planted-bean'));assert(html.includes('field-meter'));
  assert.equal((html.match(/class="coin-card"/g)||[]).length,9);
  assert(html.indexOf('Turn phases')>html.indexOf('The Market'));
  assert(html.indexOf('Game state')>html.indexOf('Turn phases'));
  assert(html.indexOf('Table controls')>html.indexOf('Game state'));
  assert(html.indexOf('Your coins')>html.indexOf('slogan-input'));
  assert(html.includes('Skip voting and drawing need 2 of 3 connected players.'));assert(html.includes('data-vote="skip"'));assert(html.includes('data-vote="draw"'));assert(html.includes('id="remind-turn"'));
});
test('agreed draw renders without a winner or ranking and keeps the return-to-lobby actions available',()=>{
  const {context}=renderFixture(true);const html=vm.runInContext('resultsContent(state.game)',context);assert(html.includes('Game ended as a draw.'));assert(!html.includes('undefined wins'));assert(html.includes('id="results-lobby">Return to Lobby</button>'));assert(!html.includes('data-vote="skip"'));
  assert(vm.runInContext('game()',context).includes('data-action="returnLobby">Return to lobby</button>'));
});
test('post-trade skip controls target waiting players and display the connected quorum',()=>{
  const {context}=renderFixture();
  const html=vm.runInContext(`
    state.game.phase='plant';
    state.game.players[1].pending=[{id:'x',type:'blue'}];
    state.game.players[2].pending=[{id:'y',type:'red'}];
    state.players[1].online=false;
    state.votes.plantSkip={p1:['p2'],p2:['p1']};
    state.votes.draw=['p1'];
    tableControls(state.game);`,context);
  assert.match(html,/Skip voting and drawing need 2 of 2 connected players\. Skip voting is always open when this player is disconnected\./);
  assert.match(html,/Vote to end as a draw · 0\/2/);
  assert.match(html,/<select id="skip-target"[^>]+>.*Bob.*Casey.*<\/select>/);
  assert.match(html.replace(/<[^>]*>/g,''),/Skip Bob’s planting · 1\/2/);
  const other=vm.runInContext("skipTarget='p2';tableControls(state.game);",context);
  assert.match(other.replace(/<[^>]*>/g,''),/Skip Casey’s planting · 0\/2/);
});
test('quick turn reminders adapt the deck passes and reference cards to the lobby and game settings',()=>{
  const {context}=renderFixture();
  const base=vm.runInContext('reminders()',context);
  for(const title of ['Plant from hand','Reveal and trade','Plant new beans','Draw'])assert(base.includes(`<strong>${title}</strong>`));
  assert.match(base,/This game ends after 3 deck passes/);
  assert.equal((base.match(/class="bean-card /g)??[]).length,8);
  const expansion=vm.runInContext("state.game=null;state.settings.mode='expanded';reminders(true);",context);
  assert.match(expansion,/This game ends after 2 deck passes/);
  assert.match(expansion,/id="quick-turn-reminders" open/);
  assert.match(expansion,/Coffee Bean/);
  assert.doesNotMatch(expansion,/Cocoa Bean/);
  assert.equal((expansion.match(/class="bean-card /g)??[]).length,10);
  assert.match(vm.runInContext('lobby()',context),/<h3>Current Table<\/h3>/);
});
test('nudge cooldown counts down in seconds and hides when the player can nudge again',()=>{
  const {context}=renderFixture();
  const states=vm.runInContext(`
    const timer={};
    const button={dataset:{nudgeTarget:'p1'}};
    document.getElementById=id=>({'remind-turn':button,'nudge-timer':timer})[id];
    document.querySelector=()=>null;
    let now=1000;
    Date.now=()=>now;
    state.reminderEligibleAt=16000;
    const snapshot=()=>{updateTimers();return [timer.textContent,timer.hidden,button.disabled];};
    const start=snapshot();now=15500;
    const last=snapshot();now=16000;
    JSON.stringify([start,last,snapshot()]);`,context);
  assert.deepEqual(JSON.parse(states),[['You can nudge again in 15 seconds',false,true],['You can nudge again in 1 second',false,true],['',true,false]]);
});
test('player names are escaped in visual trade directions',()=>{
  const {context}=renderFixture();vm.runInContext("state.game.players[1].name='<img src=x onerror=bad()>';",context);
  const html=vm.runInContext('game()',context);assert(!html.includes('<img src=x'));assert(html.includes('&lt;img src=x'));
});

test('owner and opponent plots use the same planted art with separate seeds',()=>{
  const {context}=renderFixture();
  const own=vm.runInContext("fieldScene({type:'blue',count:24,value:4},true,'owner')",context);
  const opponent=vm.runInContext("fieldScene({type:'blue',count:24,value:4},false,'opponent')",context);
  for(const html of [own,opponent])assert.equal((html.match(/class="art planted-art"/g)||[]).length,24);
  assert(own.includes('data-plot-key=":owner:blue:24"'));
  assert(opponent.includes('data-plot-key=":opponent:blue:24"'));
});
test('discard shows only its top card and total; reference uses bean cards and coin icons',()=>{
  const {context,html}=renderFixture();
  const pile=vm.runInContext("discardPile({discardTop:'red',discardCount:5})",context);
  assert(pile.includes('Red Bean'));assert(html.includes('Discard pile: 0'));assert(!pile.includes('discard-count'));
  assert(!html.includes('Revealed beans appear here'));assert(!html.includes('Your seat recovery key'));
  const reference=vm.runInContext('beanReference()',context);
  assert.equal((reference.match(/class="bean-card /g)||[]).length,11);assert(reference.includes('coin-icon'));assert(!reference.includes('→'));
});
test('slogans beside opponents are escaped and editor enforces maximum length',()=>{
  const {context}=renderFixture();vm.runInContext("state.players[1].slogan='<script>bad()</script>'",context);
  const html=vm.runInContext('game()',context);assert(html.includes('· &lt;script&gt;'));assert(!html.includes('<script>bad'));
  assert(html.includes('maxlength="50"'));
});
test('saved-seat cleanup removes expired/invalid seats but keeps live rooms and network failures',async()=>{
  const {context}=renderFixture();const seats={AAAA:{token:'a'},BBBB:{token:'b'},CCCC:{token:'c'},DDDD:{token:'d'}};
  const local=new Map([['bean-table-seats',JSON.stringify(seats)]]),session=new Map([['bean-table-seat-AAAA','a']]);
  const storage=m=>({getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)});
  context.localStorage=storage(local);context.sessionStorage=storage(session);context.document.querySelectorAll=()=>[];
  context.fetch=async path=>{if(path.includes('CCCC'))throw Error('offline');return {ok:path.includes('BBBB'),json:async()=>({error:path.includes('AAAA')?'Room not found or expired.':path.includes('DDDD')?'Invalid session. Rejoin from the lobby.':''})};};
  vm.runInContext('state=null',context);await vm.runInContext('pruneSavedSeats()',context);
  assert.deepEqual(Object.keys(JSON.parse(local.get('bean-table-seats'))),['BBBB','CCCC']);assert(!session.has('bean-table-seat-AAAA'));
});
test('results list every place, highlight one winner and share awards across tied players',()=>{
  const {context}=renderFixture(true);
  vm.runInContext(`state.game.outcome=null;state.game.winner='p1';state.game.ranking=[{id:'p1',score:12},{id:'p2',score:10},{id:'p0',score:9}];state.game.players.forEach(p=>p.stats={trades:3,given:2,received:1,wasted:0});`,context);
  const html=vm.runInContext('resultsContent(state.game)',context);
  assert.equal((html.match(/class="score-row /g)||[]).length,3);assert.equal((html.match(/score-row winner/g)||[]).length,1);
  const plain=html.replace(/<[^>]*>/g,'');assert(plain.includes('1.Bob'));assert(plain.includes('3.Alice'));
  assert(html.includes('id="results-lobby">Return to Lobby</button>'));
  assert(vm.runInContext('game()',context).includes('data-action="returnLobby">Return to lobby</button>'));
  assert.equal((html.match(/<strong><span class="player-name"/g)||[]).length,4);assert(html.includes('--player-color:#db596b'));assert(html.includes('--player-color:#318fd3'));assert(html.includes('--player-color:#b58b16'));
  assert(html.includes('award-mogul.png'));assert(html.includes('award-spiller.png'));assert(html.includes('award-freeloader.png'));assert(html.includes('award-farmer.png'));
});
test('results show elapsed game time and all players with the local column highlighted',()=>{
  const {context}=renderFixture(true);
  vm.runInContext(`
    state.you='p1';
    Object.assign(state.game,{startedAt:1000,finishedAt:3724000});
    state.game.players.forEach((p,i)=>p.stats={trades:i,given:i+2,received:i+3,wasted:i+4});
  `,context);
  const html=vm.runInContext('resultsContent(state.game)',context);
  assert.match(html,/<h2 tabindex="-1" autofocus>Game ended as a draw\.<\/h2><time class="results-duration" datetime="PT3723S"><span>Game time<\/span> 01:02:03<\/time>/);
  assert.match(html,/<table class="stats-table" style="--stats-player-color:#318fd3">/);
  assert.match(html,/<th scope="col" class="stat-you"><span class="stat-player">Bob<small>You<\/small>/);
  assert.equal((html.match(/<th scope="col"/g)||[]).length,4);
  assert(!html.includes('Two-way trades count for both participants.'));
  assert.deepEqual([...html.matchAll(/<td class="stat-you">(\d+)<\/td>/g)].map(m=>Number(m[1])),[1,3,4,5]);
  for(const emoji of ['🤝','🫘','🎁','🗑️'])assert(html.includes(emoji));
});
test('results automatically open once, final-state button closes them and reopening works',()=>{
  const {context}=renderFixture(true);const elements=new Map();
  const element=id=>{if(!elements.has(id))elements.set(id,{open:false,innerHTML:'',onclick:null,showModal(){this.open=true;this.opens=(this.opens??0)+1;},close(){this.open=false;},querySelectorAll(){return [];},focus(){}});return elements.get(id);};
  context.document.getElementById=element;
  vm.runInContext('syncResults()',context);assert(element('game-results').open);assert.equal(element('game-results').opens,1);
  vm.runInContext('syncResults()',context);assert.equal(element('game-results').opens,1);
  element('see-final').onclick();assert(!element('game-results').open);vm.runInContext('syncResults()',context);assert(!element('game-results').open);
  vm.runInContext('viewingFinal=false;syncResults()',context);assert(element('game-results').open);
  vm.runInContext('state.game=null;syncResults()',context);assert(!element('game-results').open);
});
test('turn reminders stack independently, use safe text and fade after five seconds',()=>{
  const {context}=renderFixture();const notices=[],timers=[];
  context.document.createElement=()=>({classList:new Set(),children:[],setAttribute(){},append(...items){this.children.push(...items);},remove(){this.removed=true;}});
  context.document.getElementById=id=>id==='turn-reminders'?{append:n=>notices.push(n)}:{};
  context.setTimeout=(fn,delay)=>{timers.push({fn,delay});};
  assert.equal(vm.runInContext('NUDGE_MESSAGES.length',context),22);
  vm.runInContext("Math.random=()=>0;turnReminder('<img>');Math.random=()=>.999;turnReminder('Bob',true);",context);
  assert.equal(notices.length,2);assert.equal(timers[0].delay,5000);assert.equal(timers[1].delay,5000);
  assert.equal(notices[0].children[0].textContent,'<img> nudged you · It’s your turn');
  assert.equal(notices[0].children[1].textContent,'Any day now, deadweight.');
  assert.equal(notices[1].children[0].textContent,'Bob nudged you · Plant your received beans');
  assert.equal(notices[1].children[1].textContent,"You're stalling like you actually have a strategy. Just go.");
  timers[0].fn();assert(notices[0].classList.has('fading'));assert(!notices[0].removed);assert(!notices[1].classList.has('fading'));
  assert.equal(timers[2].delay,250);timers[2].fn();assert(notices[0].removed);
  timers[1].fn();timers[3].fn();assert(notices[1].removed);
});
test('plot controls distinguish legal zero-value dig ups from paying harvests',()=>{
  const {context}=renderFixture();vm.runInContext("state.game.players[0].fields=[{type:'blue',count:2,value:0,canHarvest:true},{type:'red',count:3,value:2,canHarvest:true},{type:'red',count:1,value:0,canHarvest:false}]",context);
  const html=vm.runInContext('game()',context);
  assert.match(html,/class="quiet small" data-harvest="0"\s+title="Harvest the whole field">Dig Up/);
  assert.match(html,/class="harvest-gold small" data-harvest="1"\s+title="Harvest the whole field">Harvest/);
  assert.match(html,/data-harvest="2" disabled/);assert(html.includes('Plant Here'));assert(html.includes('data-action="undo"'));
});

test('scattered bean positions are stable for a plot and never overlap or leave its bounds',()=>{
  const {context}=renderFixture();
  for(const width of [36,50,80,130,240,480])for(const height of [80,98,143]){
    for(let n=1;n<=24;n++){
      const expression=`scatterBeans(${n},${width},${height},'plot-blue-${n}')`;
      const beans=vm.runInContext(expression,context);
      assert.equal(beans.length,n);
      assert.deepEqual(beans,vm.runInContext(expression,context));
      for(const [i,a] of beans.entries()){
        assert(a.size>0&&a.size<=75);
        assert(a.x>=0&&a.y>=0&&a.x+a.size<=width&&a.y+a.size<=height);
        for(const b of beans.slice(i+1)){
          assert(a.x+a.size<=b.x||b.x+b.size<=a.x||a.y+a.size<=b.y||b.y+b.size<=a.y);
        }
      }
    }
  }
  assert.notDeepEqual(vm.runInContext("scatterBeans(3,200,120,'plot-blue-3')",context),vm.runInContext("scatterBeans(4,200,120,'plot-blue-4').slice(0,3)",context));
});

test('final draw warning accounts for the last pass and draws already made this turn',()=>{
  const {context}=renderFixture();
  const warnings=vm.runInContext(`
    const g={...state.game,phase:'hand',exhaustions:2,deckCount:30};
    const warning=(changes,r=rulesFor('base',3))=>finalDrawWarning({...g,...changes},r);
    [warning({}),warning({deckCount:31}),warning({exhaustions:1}),warning({awaitingShuffle:true}),
     warning({phase:'reveal',drawIndex:1,deckCount:29}),warning({phase:'trade',deckCount:29}),
     warning({phase:'draw',drawIndex:2,deckCount:26}),warning({phase:'finished'}),
     warning({exhaustions:1},rulesFor('expanded',3)),
     warning({players:Array(7),deckCount:126},rulesFor('expanded',7)),
     warning({players:Array(7),deckCount:127},rulesFor('expanded',7))]
  `,context);
  assert.deepEqual(Array.from(warnings),[true,false,false,false,true,false,true,false,true,true,false]);
  const html=vm.runInContext("state.game.exhaustions=2;state.game.deckCount=20;marketPanel(state.game,true,state.game.players[0])",context);
  assert(html.includes('deck-card final-draw-warning'));
  assert(html.includes('BEANS LEFT'));
});
test('lobby settings show current rules and composition to all, with host-only editable controls',()=>{
  const {context}=renderFixture();vm.runInContext("state.game=null;state.settings={mode:'expanded',seats:6}",context);
  let html=vm.runInContext('lobbySettings()',context);assert(html.includes('id="lobby-mode" >'));assert(html.includes('144 beans'));assert(html.includes('Coffee Bean'));
  vm.runInContext("state.you='p1'",context);html=vm.runInContext('lobbySettings()',context);assert(html.includes('id="lobby-mode" disabled'));assert(html.includes('id="lobby-seats" disabled'));
});
test('quick reminders stay collapsible and the footer lists turn and setup details once',()=>{
  const {context}=renderFixture();
  vm.runInContext("state.settings={mode:'expanded',seats:3}",context);
  const reminders=vm.runInContext('reminders()',context),footer=vm.runInContext('roomFooter()',context);
  assert.match(reminders,/<details [^>]*><summary>Quick turn reminders<\/summary>/);
  assert(!reminders.includes('Rules & reminders'));
  assert(!reminders.includes('150 beans'));
  assert.match(footer,/<span>Saved automatically · Everyone draws 1 clockwise, active player first\. End on deck exhaustion 2 \(1 reshuffle\)\.<\/span>/);
  assert.match(footer,/<span class="status-footer-setup">Rio Grande · Expansion · 3 players · 3 fields each · 150 beans · 2017<\/span>/);
  assert.equal((footer.match(/Rio Grande/g)||[]).length,1);
  assert(!footer.includes('anyone with the link'));
});

test('compact table places market in sidebar and keeps all activity tabs in one fixed panel',()=>{
 const {html,context}=renderFixture();
 assert(html.includes('<h3>Your bean plots</h3>'));
 assert(html.indexOf('Your bean plots')<html.indexOf('<aside'));
 assert(html.indexOf('class="market"')>html.indexOf('<aside'));
 assert.equal((html.match(/class="table-box|class="panel table-box/g)||[]).length,1);
 assert(html.includes('id="panel-talk" aria-labelledby="tab-talk" >'));
 assert(html.includes('id="panel-log" aria-labelledby="tab-log" hidden'));
 assert(!html.includes('market-help'));assert(!html.includes('id="trade-target"'));assert(!html.includes('id="want-type"'));
 const opponent=vm.runInContext("fieldScene({type:'blue',count:5,value:1})",context);assert(!opponent.includes('field-meter'));assert(opponent.includes('Now: 1'));
 const tooltip=vm.runInContext("opponentField({type:'blue',count:5,value:1},{id:'p1'},0)",context);
 assert(tooltip.includes('aria-describedby="opponent-field-p1-0"'));
 assert(tooltip.includes('Worth 1 gold'));assert(tooltip.includes('4 beans earn 1 gold'));
 for(const own of [true,false]){
   const empty=vm.runInContext(`fieldScene({type:null,count:0,value:0},${own})`,context);
   assert(empty.includes('<span class="empty-plot">Empty field</span>'));
 }
 vm.runInContext("state.game.players[0].pending=[{id:'mine',type:'blue'}]",context);
 assert(!vm.runInContext('game()',context).includes('must-plant'));
 vm.runInContext("state.game.phase='plant';state.game.players[1].pending=[{id:'wait',type:'blue'}]",context);
 const planting=vm.runInContext('game()',context);
 assert(planting.includes('<div class="action-banner"><div class="state-message">'));
 assert(planting.replace(/<[^>]*>/g,'').includes('Waiting for Alice, Bob to plant'));
 assert.match(planting,/class="bean-card [^"]*must-plant"[^>]*data-card="mine"/);
 assert(!planting.match(/<div class="state-message">(.*?)<div class="turn-actions">/s)[1].replace(/<[^>]+>/g,'').includes('.'));
 assert(planting.includes('aria-current="step"><b>03</b> Plant new beans'));
});

test('theme and mute persist, unsupported audio is harmless and muted sounds never play',()=>{
 const {context}=renderFixture(),saved=new Map(),els=new Map();
 context.localStorage={getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)};
 context.document.documentElement={dataset:{}};
 context.document.getElementById=id=>{if(!els.has(id))els.set(id,{setAttribute(k,v){this[k]=v;}});return els.get(id);};
 vm.runInContext("savePreference('bean-theme','dark');savePreference('bean-sounds','off');applyPreferences()",context);
 assert.equal(context.document.documentElement.dataset.theme,'dark');assert.equal(els.get('sound-toggle')['aria-pressed'],'true');
 let downloads=0;context.audio={state:'running'};context.fetch=()=>{downloads++;throw Error('should not run muted');};
 vm.runInContext("audioContext=audio;playSound('cash')",context);assert.equal(downloads,0);
 context.window={};vm.runInContext("savePreference('bean-sounds','on');applyPreferences();audioContext=null;unlockAudio();playSound('turn')",context);
 assert.equal(els.get('sound-toggle')['aria-pressed'],'false');
});

test('move cues reach every seat while offer and turn cues are private and deduplicated',()=>{
  const {context}=renderFixture();
  context.cues=[];
  vm.runInContext(`
    playSound=(kind,delay)=>cues.push([kind,delay]);
    const players=[{id:'p0'},{id:'p1'},{id:'p2'}];
    const first={game:{id:'game',players,active:0,turn:1,phase:'hand',logSequence:7}};
    const second={you:'p1',game:{id:'game',players,active:0,turn:1,offers:[{id:1,to:'p1'}],logSequence:12,logEntries:[
      {sequence:7,sound:'cash'},{sequence:8,sound:'plant'},
      {sequence:9,sound:'gift'},{sequence:10,sound:'dig'},
      {sequence:11,sound:'dealMarket'},{sequence:12,sound:'cash'}
    ]}};
    soundForUpdate(first,second);
    soundForUpdate(second,second);
    cues.push(['other seat']);
    soundForUpdate(first,{...second,you:'p2'});
    cues.push(['new turn']);
    const third={...second,game:{...second.game,active:1,turn:2,logSequence:13,logEntries:[{sequence:13,sound:'dealTurn'}]}};
    soundForUpdate(second,third);
    soundForUpdate(second,{...third,you:'p2'});
    soundForUpdate(third,third);
    cues.push(['first turn']);
    soundForUpdate({game:null},{...first,you:'p0'});
  `,context);
  assert.deepEqual(context.cues.map(([kind])=>kind),[
    'plant','dig','draw','cash','notification','other seat',
    'plant','dig','draw','cash','new turn','draw','turn','draw','first turn','draw','turn'
  ]);
});

test('dig-up stops planting audio and plays only the supplied trumpet clip',async()=>{
  const {context}=renderFixture(),events=[];
  context.fetch=async path=>({ok:true,arrayBuffer:async()=>path});
  context.audio={
    state:'running',currentTime:0,destination:{},
    decodeAudioData:async path=>path,
    createGain:()=>({gain:{},connect(){},disconnect(){}}),
    createBufferSource:()=>({
      connect(gain){return gain;},disconnect(){},
      start(){events.push(['start',this.buffer]);},
      stop(){events.push(['stop',this.buffer]);}
    })
  };
  await vm.runInContext("audioContext=audio;playSound('plant')",context);
  await vm.runInContext("Promise.all([playSound('plant'),playSound('dig')])",context);
  assert.deepEqual(events,[
    ['start','/assets/audio/dirt.ogg?v=20'],
    ['stop','/assets/audio/dirt.ogg?v=20'],
    ['start','/assets/audio/sad.mp3?v=20']
  ]);
});

test('market and turn draws use the same cue once per batch',()=>{
  const {context}=renderFixture();
  context.cues=[];
  vm.runInContext(`
    playSound=kind=>cues.push(kind);
    for(const cue of ['dealMarket','dealTurn']){
      const game={id:'draw-game',logSequence:1};
      soundForUpdate({game},{game:{...game,logSequence:3,logEntries:[{sequence:2,sound:cue},{sequence:3,sound:cue}]}});
    }
  `,context);
  assert.deepEqual(context.cues,['draw','draw']);
});

test('trade popup buttons modify requested counts, select exact cards, and send consent-based offers',async()=>{
 const {context}=renderFixture(),roots=new Map(),fixed=new Map();
 function node(attrs={}){return {dataset:{},value:'',style:{},open:false,...attrs,setAttribute(k,v){this[k]=v;},addEventListener(k,fn){this['on'+k]=fn;},showModal(){this.open=true;},close(){this.open=false;},focus(){},querySelectorAll(){return [];}};}
 function root(id,object=node()){
  fixed.set(id,object);let html='';Object.defineProperty(object,'innerHTML',{get:()=>html,set:value=>{
    html=value;const nodes=[];
    for(const m of value.matchAll(/<(button|input|form|div|span)\b([^>]*)>/g)){
      const e=node({tag:m[1]});for(const a of m[2].matchAll(/([\w-]+)="([^"]*)"/g)){const [,k,v]=a;if(k.startsWith('data-'))e.dataset[k.slice(5).replace(/-([a-z])/g,(_,x)=>x.toUpperCase())]=v;else e[k]=v;}nodes.push(e);
    }roots.set(id,nodes);
  }});return object;
 }
 root('app',vm.runInContext('app',context));root('room-toolbar');root('trade-dialog');root('game-results');root('room-mode');root('home');
 const all=()=>[...roots.values()].flat();
 context.document.getElementById=id=>all().find(e=>e.id===id)??fixed.get(id)??null;
 context.document.querySelectorAll=selector=>{const attr=selector.match(/^\[data-([\w-]+)\]$/);if(attr){const key=attr[1].replace(/-([a-z])/g,(_,x)=>x.toUpperCase());return all().filter(e=>key in e.dataset);}return [];};
 context.document.querySelector=()=>null;context.document.activeElement=null;
 context.captured=[];vm.runInContext('fitFields=()=>{};action=async a=>{captured.push(a);return true;};render()',context);
 const find=(key,value)=>all().find(e=>e.dataset[key]===value);
 find('tradePlayer','p1').onclick();assert(fixed.get('trade-dialog').open);
 assert.equal(vm.runInContext('wanted.length',context),0);
 find('wantPlus','blue').onclick();find('wantPlus','blue').onclick();find('removeWant','0').onclick();
 assert.equal(vm.runInContext("wanted.join(',')",context),'blue');
 const id=vm.runInContext('state.game.players[0].hand[0].id',context);find('card',id).onclick();
 find('removeGive',id).onclick();
 assert.equal(vm.runInContext('selected.size',context),0);
 find('card',id).onclick();
 await context.document.getElementById('offer').onclick();
 assert.equal(context.captured[0].type,'offer');assert.equal(context.captured[0].to,'p1');assert.equal(context.captured[0].give[0],id);assert.equal(context.captured[0].want[0],'blue');assert(!fixed.get('trade-dialog').open);
 find('tableTab','log').onclick();assert.equal(vm.runInContext('tableTab',context),'log');
 vm.runInContext("state.game.players[0].fields[1]={type:'red',count:2,value:1,canHarvest:true};render()",context);
 await find('harvest','0').onclick();
 await find('harvest','1').onclick();
 assert.deepEqual(context.captured.slice(1).map(({type,field})=>[type,field]),[['harvest',0],['harvest',1]]);
});
test('opponent plot tooltip spells out the next payout and what a harvest now would discard',()=>{
  const {context}=renderFixture();
  const tip=vm.runInContext("opponentField({type:'blue',count:5,value:1},{id:'p1'},0)",context).replace(/<[^>]*>/g,'');
  assert(tip.includes('1 bean more for 2 gold'));assert(tip.includes('Harvest now: 1 gold, 4 beans to discard'));
  const top=vm.runInContext("opponentField({type:'garden',count:3,value:3},{id:'p1'},1)",context).replace(/<[^>]*>/g,'');
  assert(top.includes('Top payout reached'));assert(top.includes('0 beans to discard'));
});
test('market lists beans the active player already traded away this turn, and forgets them next turn',()=>{
  const {context}=renderFixture();
  vm.runInContext("state.game.active=0;trackReveals(state.game)",context);
  const given=vm.runInContext("const c=state.game.reveal.shift();state.game.players[1].pending.push(c);c",context);
  const html=vm.runInContext("marketBeans(state.game,true,state.game.players[0])",context);
  assert(html.includes('traded-away'));assert(html.replace(/<[^>]*>/g,'').includes('Traded to Bob'));
  assert(!html.includes(`data-card="${given.id}"`),'traded bean is shown but cannot be selected');
  vm.runInContext("state.game.turn+=1;trackReveals(state.game)",context);
  assert(!vm.runInContext("marketBeans(state.game,true,state.game.players[0])",context).includes('traded-away'));
});
test('the pixel skin is the default, a saved classic choice is kept, and unknown skins fall back to the default',()=>{
  const {context}=renderFixture();
  assert.equal(vm.runInContext("currentSkin()",context),'pixel16');
  const store={};context.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v);}};
  vm.runInContext("savePreference('bean-skin','pixel16')",context);assert.equal(vm.runInContext("currentSkin()",context),'pixel16');
  vm.runInContext("savePreference('bean-skin','classic')",context);assert.equal(vm.runInContext("currentSkin()",context),'classic');
  vm.runInContext("savePreference('bean-skin','vaporwave')",context);assert.equal(vm.runInContext("currentSkin()",context),'pixel16');
});
