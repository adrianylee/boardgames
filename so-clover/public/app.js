import {mountLanding} from './landing.js';
import {renderView} from './view.js';
const $=s=>document.querySelector(s),app=$('#app'),params=new URLSearchParams(location.search);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const NUM=['I','II','III','IV'];
const BUY_NOTICE='Not affiliated with Repos Production. Made using AI assistance. Please support the original creators and buy the game here: <a href="https://www.rprod.com/en/games/so-clover" target="_blank" rel="noopener">www.rprod.com/en/games/so-clover</a>';
const themes={herbarium:{edition:'HERBARIUM / 01',headline:'Good words.\nBetter connections.',desc:'Grow a little garden of shared ideas. Write four secret clues, then see how your friends put the pieces together.'},candy:{edition:'CANDY CLUB / 02',headline:'Sweet words.\nWild connections.',desc:'A bright little puzzle for big imaginations. Mix four word cards, sprinkle in a decoy, and find what belongs together.'},midnight:{edition:'MIDNIGHT GARDEN / 03',headline:'Let your\nideas bloom.',desc:'In a garden after dark, every word has a hidden connection. Leave four clues for the minds wandering beside you.'}};
let theme=themes[params.get('theme')]?params.get('theme'):'herbarium',state=null,seat=null,ws=null,leaving=false,retry=0,reconnectTimer=null,toastTimer=null,selected=null,selectedRot=0,dragging=false,dragUid=null,dragRot=0,draft=['','','',''],boardTurns=0,motion=true,demo=false;
let lastSeen={phase:null,attempt:null,round:null},nudgeSeen,nudgeCount=0,nudgeTimer=null,actx=null;
const countShown=new Map();
const reduced=()=>!motion||matchMedia('(prefers-reduced-motion: reduce)').matches||!Element.prototype.animate;

function applyTheme(){document.body.dataset.theme=theme;$('#edition').textContent=themes[theme].edition;document.querySelectorAll('nav [data-theme]').forEach(b=>b.classList.toggle('selected',b.dataset.theme===theme));}
applyTheme();
document.querySelector('nav').onclick=e=>{const b=e.target.closest('[data-theme]');if(!b)return;theme=b.dataset.theme;const u=new URL(location);u.searchParams.set('theme',theme);history.replaceState(null,'',u);applyTheme();render();};

function toast(t){clearTimeout(toastTimer);const el=$('#toast');el.style.display='none';void el.offsetWidth;el.textContent=t;el.style.display='block';toastTimer=setTimeout(()=>el.style.display='none',4500);}
function send(a){if(demo)return demoAct(a);if(ws?.readyState===1)ws.send(JSON.stringify(a));else toast('Reconnecting to the garden.');}
async function post(p,b){const r=await fetch(p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}),v=await r.json();if(!r.ok)throw Error(v.error||'Unable to connect.');return v;}

async function connect(s){
 demo=false;seat=s;nudgeSeen=undefined;nudgeCount=0;sessionStorage.setItem('soclover-seat',JSON.stringify(s));leaving=false;clearTimeout(reconnectTimer);
 if(ws){ws.onclose=null;ws.close();}
 ws=new WebSocket((location.protocol==='https:'?'wss:':'ws:')+'//'+location.host+'/api/'+s.code+'/socket?token='+encodeURIComponent(s.token));
 $('#connection').textContent='Connecting';
 ws.onopen=()=>{retry=0;$('#connection').textContent='Connected to friends';};
 ws.onmessage=e=>{
  if(e.data==='pong')return;
  const m=JSON.parse(e.data);
  if(m.type==='error')toast(m.message);
  if(m.type==='state'){
   if(m.state.phase==='clues'&&state?.phase!=='clues')draft=['','','',''];
   state=m.state;onNudge(state.nudge);
   if(!dragging)render();
  }
 };
 ws.onclose=e=>{$('#connection').textContent='Disconnected';if(leaving)return;if(e.code===4001){toast('This seat is open in another tab.');return;}reconnectTimer=setTimeout(()=>connect(seat),Math.min(1000*2**retry++,15000));};
 ws.onerror=()=>{};
}
setInterval(()=>{if(ws?.readyState===1)ws.send('ping');},25000);

/* Nudges: the nudged player's screen shakes and a bell plays. The notice sits bottom-right. */
function nudgeTarget(){
 const p=state.players;let i=-1;
 if(state.phase==='clues')i=p.findIndex(x=>!x.ready);
 else if(state.phase==='resolve')i=(state.spectator+1)%p.length;
 else if(state.phase==='lobby'||state.phase==='result')i=p.findIndex(x=>x.id===state.host);
 return i===state.you?-1:i;
}
function onNudge(n){
 if(nudgeSeen===undefined){nudgeSeen=n?.id??0;return;}
 if(!n||n.id<=nudgeSeen)return;
 nudgeSeen=n.id;
 if(n.to===state.you&&n.from!==state.you){bell();shake();toast((state.players[n.from]?.name||'Someone')+' nudged you'+(n.count>1?' ×'+n.count:'')+'.');}
}
function bell(){
 try{
  actx??=new (window.AudioContext||window.webkitAudioContext)();actx.resume?.();const t=actx.currentTime;
  [880,1318,1760].forEach((f,i)=>{const o=actx.createOscillator(),g=actx.createGain();o.type='sine';o.frequency.value=f;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.22/(i+1),t+.01);g.gain.exponentialRampToValueAtTime(.0008,t+1.3);o.connect(g).connect(actx.destination);o.start(t);o.stop(t+1.4);});
 }catch{}
}
function shake(){
 if(reduced())return;
 for(const el of [$('header'),app,$('footer')])el?.animate([{translate:'0'},{translate:'-12px'},{translate:'11px'},{translate:'-9px'},{translate:'7px'},{translate:'-4px'},{translate:'0'}],{duration:560,easing:'ease-out'});
}
function nudgeLabel(){const name=state.players[nudgeTarget()]?.name||'';return 'Nudge '+esc(name)+(nudgeCount>1?'<span class="x">×'+nudgeCount+'</span>':'');}

function landing(){
 let saved;try{saved=JSON.parse(sessionStorage.getItem('soclover-seat'));}catch{}
 mountLanding({root:app,title:'So Clover!',image:sampleArt(),room:new URLSearchParams(location.search).get('room'),resume:saved?.code,themes:[['herbarium','Herbarium'],['candy','Candy club'],['midnight','Midnight garden']],theme,motion,onCreate:()=>enter(false),onJoin:()=>enter(true),onPreview:startDemo,onResume:()=>post('/api/'+saved.code+'/resume',{token:saved.token}).then(connect).catch(e=>toast(e.message)),onTheme:t=>{theme=t;const u=new URL(location);u.searchParams.set('theme',t);history.replaceState(null,'',u);applyTheme();render();},onMotion:enabled=>{motion=enabled;saveView();}});
 app.insertAdjacentHTML('beforeend','<p class="buy-notice">'+BUY_NOTICE+'</p>');
}
async function enter(joining){
 try{
  const name=$('#name').value.trim(),code=$('#code').value.trim().toUpperCase();
  if(!name)throw Error('Enter your name.');
  if(joining&&!/^[A-Z]{4}$/.test(code))throw Error('Enter a four-letter room code.');
  draft=['','','',''];selected=null;
  connect(await post(joining?'/api/'+code+'/join':'/api/create',{name}));
 }catch(e){toast(e.message);}
}

function players(){
 const cap=(state.spectator+1)%state.players.length;
 return '<div class="players">'+state.players.map((p,i)=>{
  let badge='',cls='';
  if(state.phase==='resolve'&&i===state.spectator){badge='SPECTATOR';cls=' spec';}
  else if(p.score!==null){badge=p.score+' PT';cls=' done';}
  else if(state.phase==='clues'){badge=p.ready?'SEALED':'THINKING';cls=p.ready?' done':'';}
  else if(state.phase==='resolve'&&i===cap){badge='SUBMITS';cls=' sub';}
  else if(state.phase==='result'&&i===state.spectator){badge='SPECTATOR';cls=' spec';}
  return '<div class="player '+(p.online?'':'offline')+'"><span class="avatar">'+esc(p.name.slice(0,1))+'</span><span>'+esc(p.name)+(i===state.you?' <small>(you)</small>':'')+'</span><span class="badge'+cls+'">'+badge+'</span></div>';
 }).join('')+'</div>';
}
function guide(){
 return '<details class="rules-guide"><summary>How to play</summary><p>Everyone gets four keyword cards on a clover board. The eight outside words form four pairs. For each pair write one single-word clue that ties both words together. A name, number, acronym or sound is fine, and a compound word is allowed. Never use a keyword, its translation, a word from its family, or a made-up word.</p><p>Seal your clues. Your four cards are mixed with a decoy card and everyone but you works together to put them back on your clover, turning cards until the outside words fit. You are the silent Spectator. If the table disagrees, the player to your left makes the final decision and submits.</p><p>All four cards right on the first attempt scores 6 points. Otherwise the correct cards stay, the wrong ones return to the pool, and the team gets one final attempt that scores 1 point per correct card. Every player is the Spectator once, then the game ends.</p></details>';
}
function top(){
 const phase=state.phase,t=phase!=='over'?nudgeTarget():-1;
 return '<div class="topbar"><div><div class="eyebrow">Table <span class="code">'+state.code+'</span> / '+(phase==='lobby'?'Gathering good minds':phase==='clues'?'Secret cluewriting':'Clover '+state.round+' of '+state.players.length)+'</div><h1>'+(phase==='lobby'?'A place for your people.':phase==='clues'?'Four little connections.':phase==='over'?'Look what grew together.':esc(state.players[state.spectator]?.name)+'’s clover')+'</h1></div><div class="row">'
  +(t>=0?'<button id="nudge" class="nudge-btn" title="Remind the player we are waiting on">'+nudgeLabel()+'</button>':'')
  +(phase==='resolve'||phase==='result'?'<button class="side-toggle" data-side-toggle aria-label="Show scores and chat">Scores · Chat</button>':'')
  +'<button id="copy">Copy invite</button><button id="leave">Exit table</button>'+(seat.id===state.host&&phase!=='lobby'?'<button data-action="restart">New game</button>':'')+'</div></div>';
}
function lobby(){
 const host=seat.id===state.host;
 return '<div class="lobby"><section class="panel"><div class="eyebrow">The garden party</div><h2>Room for six good minds.</h2>'+players()+'</section><section class="panel"><div class="eyebrow">A little preparation</div><h2>Make connections together.</h2><p>Everyone writes secret clues at the same time. Then you take turns being the silent Spectator while the group rebuilds your word cards.</p><label>Decoy cards per clover <select id="extras" '+(!host?'disabled':'')+'>'+[1,2,3].map(n=>'<option '+(n===state.extras?'selected':'')+' value="'+n+'">'+n+(n===1?' · original game':' · extra challenge')+'</option>').join('')+'</select></label><p class="hint">All four edge words and their card groupings come from your supplied workbook. Clue meaning is judged by the table.</p>'+(host?'<button class="primary" data-action="start" '+(state.players.length<3?'disabled':'')+'>Begin the clover game</button>':'<p>Waiting for the host to begin.</p>')+'<p class="hint">Need at least three players.</p>'+guide()+'</section></div>';
}
function leafMark(){return '<svg viewBox="0 0 60 60" aria-hidden="true"><path d="M30 30C5 29 8 5 23 11Q34 15 30 30C31 5 56 8 49 23Q45 34 30 30C55 31 52 56 37 49Q26 45 30 30C29 55 4 52 11 37Q15 26 30 30Z" fill="currentColor"/><path d="M30 30Q38 44 31 56" fill="none" stroke="currentColor" stroke-width="3"/></svg>';}
function wordcard(c,rot=0){return '<div class="wordcard" data-card="'+esc(c.uid)+'" data-card-rot="'+rot+'" style="--rot:'+rot+'">'+c.words.map((w,i)=>'<span class="word e'+i+'" style="--letters:'+Math.max(4,w.length)+'">'+esc(w)+'</span>').join('')+'<span class="card-center" aria-hidden="true">'+leafMark()+'</span></div>';}

function board(cards,clues,interactive=false,marks=null){
 const edit=interactive&&(demo||state.you!==state.spectator);
 return '<div class="board-shell"><div class="board-tools"><button data-board-turn="-1" aria-label="Turn whole clover left" title="Turn your view left">⟲</button><button data-board-turn="1" aria-label="Turn whole clover right" title="Turn your view right">⟳</button></div>'
 +'<div class="board-wrap" style="--board-angle:'+boardTurns*90+'deg"><svg class="clover-shape" viewBox="0 0 600 600" aria-hidden="true"><path d="M300 300C-25 292 65 15 232 83Q329 120 300 300C308-25 585 65 517 232Q480 329 300 300C625 308 535 585 368 517Q271 480 300 300C292 625 15 535 83 368Q120 271 300 300Z"/><path d="M300 300Q390 430 330 580" class="stem"/></svg>'
 +['north','east','south','west'].map((d,i)=>'<div class="clue-label '+d+'"><small>'+NUM[i]+'</small><strong>'+esc(clues?.[i]||'')+'</strong></div>').join('')
 +'<div class="clover-grid">'+cards.map((c,i)=>{
   const fixed=interactive&&state.fixed?.[i],cls=(fixed?' fixed':'')+(marks?(marks[i]?' ok':' miss'):'')+(c&&selected===c.uid?' selected-slot':'');
   return '<div class="slot'+cls+'" data-slot="'+i+'" style="--i:'+i+'"'+(edit&&!fixed?' tabindex="0" role="group" aria-label="Clover space '+(i+1)+(c?', '+esc(c.words.join(', ')):', empty')+'"':'')+'>'
    +(c?wordcard(c,c.rot):'<button class="empty" data-place="'+i+'" '+(edit?'':'disabled')+'>'+(edit?(selected?'Place here':'Place card'):'Empty')+'</button>')
    +(edit&&c&&!fixed?'<div class="slot-actions"><button data-rotate="'+i+'" data-direction="-1" aria-label="Turn card '+(i+1)+' left" title="Turn left">↺</button><button data-rotate="'+i+'" data-direction="1" aria-label="Turn card '+(i+1)+' right" title="Turn right">↻</button><button data-remove="'+i+'" aria-label="Return card '+(i+1)+' to the pool" title="Back to the pool">✕</button></div>':'')+'</div>';
  }).join('')+'</div></div></div>';
}

function cluewriting(){
 if(state.players[state.you].ready){
  const n=state.players.filter(p=>p.ready).length;
  return '<div class="layout"><section class="panel sealed"><div class="seal-stamp">Sealed</div><div class="sealed-clues">'+draft.map((c,i)=>c?'<span style="animation-delay:'+(.45+i*.14)+'s">'+esc(c)+'</span>':'').join('')+'</div><h2>Your clues are sealed.</h2><p>Let your connections rest while the others finish.</p><div class="ready-dots">'+state.players.map(p=>'<span class="avatar'+(p.ready?' on':'')+'" title="'+esc(p.name)+(p.ready?' is ready':' is still writing')+'">'+esc(p.name.slice(0,1))+'</span>').join('')+'</div><p class="hint">'+n+' of '+state.players.length+' clovers ready</p></section><aside class="side"><section class="panel">'+players()+'</section><section class="panel guide-panel">'+guide()+'</section></aside></div>';
 }
 return '<div class="clue-private"><section><div class="eyebrow">Private clover / only you can see these cards</div>'+board(state.privateBoard,draft)+'</section><section class="panel"><div class="eyebrow">The outside edges make four pairs</div><h2>What do they share?</h2><form id="cluesform" class="clueform" novalidate>'+state.pairs.map((p,i)=>'<div class="clue-entry"><span class="number">'+NUM[i]+'</span><label>'+esc(p[0])+' + '+esc(p[1])+'<input id="clue-'+i+'" data-clue="'+i+'" maxlength="40" autocomplete="off" spellcheck="false" placeholder="One-word connection" value="'+esc(draft[i])+'"></label></div>').join('')+'<p id="clue-err" class="err" role="alert"></p><button class="primary">Seal my four clues</button></form><p class="hint">One word per clue. Do not use either keyword, a word from its family, a translation, or a made-up word. Compound words are welcome. Join them or use a hyphen.</p>'+guide()+'</section></div>';
}
function validateClues(){
 for(let i=0;i<4;i++){
  const c=draft[i].trim(),keys=state.pairs[i].map(w=>w.toLocaleLowerCase());
  if(!c)return {i,msg:'Clue '+NUM[i]+' is empty.'};
  if(/\s/.test(c))return {i,msg:'Clue '+NUM[i]+' must be a single word. Join compound words or use a hyphen.'};
  if(keys.includes(c.toLocaleLowerCase()))return {i,msg:'Clue '+NUM[i]+' repeats one of its keywords.'};
 }
 return null;
}
function chat(){
 const mute=state.you===state.spectator&&state.phase==='resolve'&&!demo;
 return '<section class="panel chatbox"><div class="eyebrow">Garden talk</div><div class="messages" id="messages">'+(state.chat||[]).slice(-30).map(m=>'<p><b>'+esc(state.players[m.p]?.name)+':</b> '+esc(m.text)+'</p>').join('')+'</div><form id="chat" class="chat"><input id="chatinput" maxlength="300" autocomplete="off" aria-label="Table chat" placeholder="'+(mute?'You are the silent Spectator':'A connection?')+'" '+(mute?'disabled':'')+'><button '+(mute?'disabled':'')+'>Send</button></form><p class="hint">The Spectator stays silent.</p></section>';
}
function scorePanel(){
 return '<section class="panel"><div class="eyebrow">Our growing score</div><div class="bigscore"><span class="count" data-count="'+state.total+'" data-count-key="total">'+state.total+'</span><small>/ '+state.players.length*6+'</small></div>'+players()+'</section>';
}
function reconstruction(){
 const spectator=!demo&&state.you===state.spectator,captain=(state.spectator+1)%state.players.length,resolving=state.phase==='resolve';
 const placed=state.placements.map(p=>{const c=p&&state.candidates.find(c=>c.uid===p.uid);return c?{...c,rot:p.rot}:null;});
 const left=demo?'':'<aside class="col-left" id="side"><div class="drawer-head"><span>Scores and chat</span><button data-side-toggle aria-label="Close scores and chat">Close</button></div>'+scorePanel()+chat()+'<section class="panel guide-panel">'+guide()+'</section></aside><div class="scrim" data-side-toggle></div>';
 const status='<div class="status"><span class="step">'+(resolving?'Attempt '+state.attempt+' of 2':'Clover revealed')+'</span><span class="hint">'+(spectator?'You are the silent Spectator.':esc(state.players[captain].name)+' submits the team’s decision.')+'</span></div>';
 const marks=resolving?null:state.fixed;
 const center='<section class="col-center">'+(demo?'<div class="practice-label">Practice clover <button id="demo-reset">Shuffle again</button><button id="demo-solve">Show solution</button></div>':'')+status+board(resolving?placed:state.solution,state.clues,resolving,marks)+'</section>';
 let right;
 if(resolving){
  const inPool=state.candidates.filter(c=>!state.placements.some(p=>p?.uid===c.uid)).length,decoys=state.candidates.length-4;
  right='<aside class="col-right"><section class="panel pool-wrap"><div class="pool-head"><span>Card pool</span><small>'+inPool+' in pool · '+decoys+' decoy'+(decoys===1?'':'s')+'</small></div><div class="pool" id="pool">'+state.candidates.map(c=>{
    const used=state.placements.some(p=>p?.uid===c.uid);
    return used?'<div class="pool-card used" aria-hidden="true"></div>':'<button class="pool-card '+(selected===c.uid?'selected':'')+'" data-pool="'+esc(c.uid)+'" draggable="'+(!spectator)+'" '+(spectator?'disabled':'')+' aria-label="Select card '+esc(c.words.join(', '))+'">'+wordcard(c,selected===c.uid?selectedRot:0)+'</button>';
  }).join('')+'</div></section><div class="actionbar"><div class="turns">'+(selected&&!spectator?'<button id="rotate-selection-left" aria-label="Turn selected card left">↺ Turn left</button><button id="rotate-selection" aria-label="Turn selected card right">Turn right ↻</button>':'')+'</div><p class="hint">'+(state.feedback?esc(state.feedback):selected?'Now choose a space on the clover.':spectator?'Watch your friends make connections. No hints.':'Select or drag a card into a space. Turn it until its outside words connect to the clues.')+'</p>'+(state.you===captain?'<button class="primary" data-action="submit" '+(!state.placements.every(Boolean)?'disabled':'')+'>Check our clover</button>':spectator?'':'<p class="hint">Everyone can arrange cards. '+esc(state.players[captain].name)+' makes the final decision.</p>')+'</div></aside>';
 }else{
  const score=state.result.score,perfect=score===6;
  right='<aside class="col-right"><section class="panel resultbox'+(perfect?' perfect':'')+'"><div class="eyebrow">'+(perfect?'Perfect on the first try':'The clover is complete')+'</div><h2>+<span class="count" data-count="'+score+'" data-count-key="result-'+state.round+'" data-from="0">'+score+'</span> points together.</h2><p class="hint">'+state.result.correct+' correct card'+(state.result.correct===1?'':'s')+' · '+(state.result.attempt===1?'first':'second')+' attempt</p>'+((seat.id===state.host||spectator)?'<button class="primary" data-action="next">'+(state.round===state.players.length?'See our garden score':'Next clover')+'</button>':'<p class="hint">Waiting for the next clover.</p>')+'</section></aside>';
 }
 return '<div class="layout play3'+(demo?' demo':'')+'">'+left+center+right+'</div>';
}
function ending(){
 return '<section class="ready result"><div class="eyebrow">Record of legends / a garden of shared ideas</div><h1><span class="count ending-total" data-count="'+state.total+'" data-count-key="final" data-from="0">'+state.total+'</span> <span style="font-size:.4em">/ '+state.players.length*6+'</span></h1><p>Every clover tells a little story about how you think together.</p><div class="scorecards">'+state.players.map((p,i)=>'<div class="scorecard" style="animation-delay:'+(.2+i*.1)+'s">'+esc(p.name)+'<strong>'+p.score+'</strong>points</div>').join('')+'</div>'+(seat.id===state.host?'<button class="primary" data-action="restart">Grow another garden</button>':'<p>The host can start another game.</p>')+'</section>';
}

function placeCard(uid,slot,rot){send({type:'place',uid,slot,rot});selected=null;selectedRot=0;}
function turnSelected(d){
 const slot=state.placements.findIndex(p=>p?.uid===selected);
 if(slot>=0&&!state.fixed[slot])send({type:'rotate',slot,direction:d});
 else{selectedRot=(selectedRot+d+4)%4;render();}
}
function activateSlot(i){
 if(state.fixed?.[i])return;
 if(selected){const uid=selected,placedAt=state.placements.findIndex(p=>p?.uid===uid),rot=placedAt>=0?state.placements[placedAt].rot:selectedRot;if(placedAt===i){selected=null;render();return;}placeCard(uid,i,rot);}
 else if(state.placements[i]){selected=state.placements[i].uid;selectedRot=state.placements[i].rot;render();}
}
function bind(){
 app.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>{if(b.dataset.action==='restart'&&!confirm('Return everyone to setup?'))return;send({type:b.dataset.action});});
 if($('#copy'))$('#copy').onclick=async()=>{const u=new URL(location);u.searchParams.set('room',state.code);u.searchParams.set('mode','join');try{await navigator.clipboard.writeText(u.href);toast('Invite copied. Room '+state.code);}catch{toast(u.href);}};
 if($('#leave'))$('#leave').onclick=()=>{leaving=true;clearTimeout(reconnectTimer);ws?.close();demo=false;state=null;lastSeen={phase:null,attempt:null,round:null};countShown.clear();document.body.classList.remove('side-open');$('#connection').textContent='Not connected';render();};
 if($('#extras'))$('#extras').onchange=e=>send({type:'options',extras:Number(e.target.value)});
 if($('#nudge'))$('#nudge').onclick=()=>{send({type:'nudge'});nudgeCount++;$('#nudge').innerHTML=nudgeLabel();clearTimeout(nudgeTimer);nudgeTimer=setTimeout(()=>{nudgeCount=0;const b=$('#nudge');if(b&&state)b.innerHTML=nudgeLabel();},1500);};
 app.querySelectorAll('[data-side-toggle]').forEach(b=>b.onclick=()=>document.body.classList.toggle('side-open'));
 if($('#cluesform')){
  $('#cluesform').oninput=e=>{if(e.target.dataset.clue!==undefined){const edge=Number(e.target.dataset.clue);draft[edge]=e.target.value;const leaf=app.querySelectorAll('.clue-label strong')[edge];if(leaf)leaf.textContent=e.target.value;e.target.closest('.clue-entry').classList.remove('bad');$('#clue-err').textContent='';}};
  $('#cluesform').onsubmit=e=>{e.preventDefault();const bad=validateClues();if(bad){$('#clue-err').textContent=bad.msg;const entry=$('#clue-'+bad.i).closest('.clue-entry');entry.classList.remove('bad');void entry.offsetWidth;entry.classList.add('bad');$('#clue-'+bad.i).focus();return;}send({type:'clues',clues:draft.map(c=>c.trim())});};
 }
 if($('#chat'))$('#chat').onsubmit=e=>{e.preventDefault();const t=$('#chatinput').value;if(!t.trim())return;send({type:'chat',text:t});$('#chatinput').value='';};
 app.querySelectorAll('[data-pool]').forEach(b=>b.onclick=()=>{if(selected===b.dataset.pool){selected=null;}else{selected=b.dataset.pool;selectedRot=0;}render();});
 if($('#rotate-selection'))$('#rotate-selection').onclick=()=>turnSelected(1);
 if($('#rotate-selection-left'))$('#rotate-selection-left').onclick=()=>turnSelected(-1);
 app.querySelectorAll('[data-place]').forEach(b=>b.onclick=()=>{if(!selected)return toast('Choose a card from the pool first.');const uid=selected,placedAt=state.placements.findIndex(p=>p?.uid===uid);placeCard(uid,Number(b.dataset.place),placedAt>=0?state.placements[placedAt].rot:selectedRot);});
 app.querySelectorAll('[data-rotate]').forEach(b=>b.onclick=()=>send({type:'rotate',slot:Number(b.dataset.rotate),direction:Number(b.dataset.direction)}));
 app.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{selected=null;send({type:'remove',slot:Number(b.dataset.remove)});});
}

/* Drag and drop: pool to space, space to space (swap), space back to the pool. Click-to-place still works. */
function clearOver(){app.querySelectorAll('.drag-over').forEach(x=>x.classList.remove('drag-over'));}
function startDrag(e,uid,rot,el){dragging=true;dragUid=uid;dragRot=rot;selected=uid;selectedRot=rot;e.dataTransfer.setData('text/plain',uid);e.dataTransfer.effectAllowed='move';el.classList.add('dragging');}
function endDrag(){dragging=false;dragUid=null;clearOver();render();}
function bindBoard(){
 app.querySelectorAll('[data-board-turn]').forEach(b=>b.onclick=()=>{boardTurns+=Number(b.dataset.boardTurn);saveView();const board=$('.board-wrap');if(board)board.style.setProperty('--board-angle',boardTurns*90+'deg');});
 if($('#demo-reset'))$('#demo-reset').onclick=startDemo;
 if($('#demo-solve'))$('#demo-solve').onclick=()=>{state.placements=[0,1,2,3].map(i=>({uid:'practice'+i,rot:0}));state.feedback='The four edge pairs connect to SKY, OCEAN, TRAVEL, and HOME.';render();};
 if(state.phase!=='resolve'||(!demo&&state.you===state.spectator))return;
 app.querySelectorAll('[data-pool]').forEach(b=>{b.ondragstart=e=>startDrag(e,b.dataset.pool,0,b);b.ondragend=endDrag;});
 app.querySelectorAll('.slot .wordcard').forEach(el=>{
  const slot=Number(el.closest('[data-slot]').dataset.slot);if(state.fixed?.[slot])return;
  el.draggable=true;el.ondragstart=e=>startDrag(e,el.dataset.card,Number(el.dataset.cardRot),el);el.ondragend=endDrag;
 });
 app.querySelectorAll('[data-slot]').forEach(el=>{
  const slot=Number(el.dataset.slot);
  if(!state.fixed?.[slot]){
   el.ondragover=e=>{if(!dragUid)return;e.preventDefault();e.dataTransfer.dropEffect='move';el.classList.add('drag-over');};
   el.ondragleave=e=>{if(!el.contains(e.relatedTarget))el.classList.remove('drag-over');};
   el.ondrop=e=>{e.preventDefault();clearOver();const uid=dragUid||e.dataTransfer.getData('text/plain');if(uid)placeCard(uid,slot,dragRot);};
   el.onkeydown=e=>{if(e.target!==el)return;if(e.key==='Enter'||e.key===' '){e.preventDefault();activateSlot(slot);}else if(e.key==='ArrowRight'&&state.placements[slot]){e.preventDefault();send({type:'rotate',slot,direction:1});}else if(e.key==='ArrowLeft'&&state.placements[slot]){e.preventDefault();send({type:'rotate',slot,direction:-1});}else if((e.key==='Backspace'||e.key==='Delete')&&state.placements[slot]){e.preventDefault();send({type:'remove',slot});}};
  }
  el.onclick=e=>{if(e.target.closest('button'))return;activateSlot(slot);};
 });
 const pool=$('#pool');
 if(pool){
  pool.ondragover=e=>{if(!dragUid)return;const at=state.placements.findIndex(p=>p?.uid===dragUid);if(at<0||state.fixed[at])return;e.preventDefault();pool.classList.add('drag-over');};
  pool.ondragleave=e=>{if(!pool.contains(e.relatedTarget))pool.classList.remove('drag-over');};
  pool.ondrop=e=>{e.preventDefault();clearOver();const at=state.placements.findIndex(p=>p?.uid===dragUid);if(at>=0&&!state.fixed[at]){selected=null;send({type:'remove',slot:at});}};
 }
}

/* Motion: cards slide, spin and settle between the pool and the clover. */
function cardPositions(){
 const map=new Map();
 app.querySelectorAll('.pool-card .wordcard[data-card],.slot .wordcard[data-card]').forEach(el=>{
  const matrix=new DOMMatrixReadOnly(getComputedStyle(el).transform);
  map.set(el.dataset.card,{rect:el.getBoundingClientRect(),width:el.offsetWidth,rot:Number(el.dataset.cardRot),angle:Math.atan2(matrix.b,matrix.a)*180/Math.PI,placed:!!el.closest('.slot'),slot:el.closest('[data-slot]')?.dataset.slot});
 });
 return map;
}
function animateCards(before){
 if(reduced())return;
 app.querySelectorAll('.slot .wordcard[data-card],.pool-card .wordcard[data-card]').forEach(el=>{
  const old=before.get(el.dataset.card);if(!old)return;
  const inSlot=!!el.closest('.slot'),rot=Number(el.dataset.cardRot),samePlace=old.placed===inSlot&&old.slot===el.closest('[data-slot]')?.dataset.slot;
  if(samePlace&&rot===old.rot)return;
  const now=el.getBoundingClientRect(),angle=el.closest('.board-wrap')?boardTurns*Math.PI/2:0;
  const dx=old.rect.left+old.rect.width/2-now.left-now.width/2,dy=old.rect.top+old.rect.height/2-now.top-now.height/2;
  const x=dx*Math.cos(angle)+dy*Math.sin(angle),y=-dx*Math.sin(angle)+dy*Math.cos(angle),scale=old.width/el.offsetWidth;
  const target=old.angle+((rot*90-old.angle+540)%360)-180;
  el.animate([{transform:'translate('+x+'px,'+y+'px) rotate('+old.angle+'deg) scale('+scale+')'},{transform:'translate(0,0) rotate('+target+'deg) scale(1)'}],{duration:480,easing:'cubic-bezier(.2,.8,.25,1.12)'});
  if(inSlot&&!samePlace)el.animate([{scale:1},{scale:1.1,offset:.72},{scale:1}],{duration:480,easing:'ease-out'});
 });
}
function burst(n=30){
 if(reduced())return;
 const b=($('.board-wrap')||app).getBoundingClientRect();
 for(let i=0;i<n;i++){
  const d=document.createElement('i');d.className='spark';d.style.left=b.left+b.width/2+'px';d.style.top=b.top+b.height/2+'px';document.body.append(d);
  const a=Math.random()*6.28,r=120+Math.random()*200;
  d.animate([{transform:'translate(0,0) scale(1)',opacity:1},{transform:'translate('+Math.cos(a)*r+'px,'+Math.sin(a)*r+'px) scale(.3) rotate(240deg)',opacity:0}],{duration:900+Math.random()*500,easing:'cubic-bezier(.1,.7,.3,1)'}).onfinish=()=>d.remove();
 }
}
function tickCounts(){
 app.querySelectorAll('[data-count]').forEach(el=>{
  const to=Number(el.dataset.count),key=el.dataset.countKey,from=countShown.has(key)?countShown.get(key):el.dataset.from!==undefined?Number(el.dataset.from):to;
  countShown.set(key,to);
  if(from===to||reduced()){el.textContent=to;return;}
  const t0=performance.now(),dur=Math.min(1000,350+Math.abs(to-from)*120);
  const step=now=>{const k=Math.min(1,(now-t0)/dur);el.textContent=Math.round(from+(to-from)*(1-Math.pow(1-k,3)));if(k<1)requestAnimationFrame(step);};
  requestAnimationFrame(step);
 });
}
function fx(prev){
 if(!state||demo)return;
 const revealed=state.phase==='result'&&(prev.phase!=='result'||prev.round!==state.round);
 const retried=state.phase==='resolve'&&state.attempt===2&&prev.attempt===1&&prev.round===state.round;
 if(revealed&&!reduced()){
  app.querySelectorAll('.slot .wordcard').forEach((c,i)=>c.animate([{scale:1},{scale:1.12,offset:.4},{scale:1}],{duration:520,delay:500+i*150,easing:'ease-out',fill:'backwards'}));
  if(state.result.score===6)setTimeout(()=>burst(36),700);
 }
 if(retried&&!reduced())app.querySelectorAll('.slot:not(.fixed)').forEach(s=>s.animate([{translate:'0'},{translate:'-9px'},{translate:'9px'},{translate:'-6px'},{translate:'6px'},{translate:'0'}],{duration:440}));
 if(state.phase==='over'&&prev.phase!=='over')setTimeout(()=>burst(50),500);
}

function render(){
 document.body.classList.remove('is-landing');
 const before=cardPositions();
 document.body.classList.toggle('landing-mode',!state);document.body.classList.toggle('practice-mode',demo);
 if(!state){landing();return;}
 const prev=lastSeen,focus=document.activeElement?.id,old=focus&&$('#'+focus)?.value,selection=focus&&$('#'+focus)?.selectionStart;
 renderView(app,(demo?'<div class="topbar"><div><h1>So Clover!</h1></div><button id="leave">Back to start</button></div>':top())+(state.phase==='lobby'?lobby():state.phase==='clues'?cluewriting():state.phase==='over'?ending():reconstruction()));
 bind();bindBoard();animateCards(before);
 if(focus&&$('#'+focus)&&(focus==='chatinput'||focus.startsWith('clue-'))){if(focus==='chatinput')$('#'+focus).value=old;$('#'+focus).focus();if(typeof selection==='number')$('#'+focus).setSelectionRange(selection,selection);}
 const log=$('#messages');if(log)log.scrollTop=log.scrollHeight;
 lastSeen={phase:state.phase,attempt:state.attempt,round:state.round};
 tickCounts();fx(prev);
}

function sampleArt(){return '<div class="sample-clover-art"><svg viewBox="0 0 600 600" aria-hidden="true"><path d="M300 300C-25 292 65 15 232 83Q329 120 300 300C308-25 585 65 517 232Q480 329 300 300C625 308 535 585 368 517Q271 480 300 300C292 625 15 535 83 368Q120 271 300 300Z" fill="var(--green)"/><path d="M300 300Q390 430 330 580" stroke="var(--green)" stroke-width="18" fill="none"/></svg><span class="art-leaf art-north">SKY</span><span class="art-leaf art-east">OCEAN</span><span class="art-leaf art-south">TRAVEL</span><span class="art-leaf art-west">HOME</span><div class="art-card a0">'+wordcard({uid:'art0',words:['MOON','CAT','COFFEE','BIRD']},0)+'</div><div class="art-card a1">'+wordcard({uid:'art1',words:['SUN','FISH','SAND','DOG']},0)+'</div><div class="art-card a2">'+wordcard({uid:'art2',words:['BOOK','TREE','TRAIN','NEST']},0)+'</div><div class="art-card a3">'+wordcard({uid:'art3',words:['CAR','SHARK','PLANE','LEAF']},0)+'</div></div>';}
const practiceCards=[{uid:'practice0',words:['MOON','CAT','COFFEE','BIRD']},{uid:'practice1',words:['SUN','FISH','SAND','DOG']},{uid:'practice2',words:['BOOK','TREE','TRAIN','NEST']},{uid:'practice3',words:['CAR','SHARK','PLANE','LEAF']},{uid:'practice4',words:['HAT','BEAR','GLASS','RAIN']}];
function startDemo(){
 demo=true;selected=null;selectedRot=0;seat={id:'practice-you'};
 state={code:'PRACTICE',host:'practice-you',you:1,phase:'resolve',players:[{id:'practice-author',name:'Clue writer',ready:true,score:null,online:true},{id:'practice-you',name:'You',ready:true,score:null,online:true},{id:'practice-friend',name:'Practice seat',ready:true,score:null,online:true}],extras:1,total:0,history:[],spectator:0,round:1,attempt:1,fixed:[false,false,false,false],placements:[{uid:'practice2',rot:1},{uid:'practice0',rot:3},{uid:'practice3',rot:2},{uid:'practice1',rot:1}],candidates:practiceCards,clues:['SKY','OCEAN','TRAVEL','HOME'],feedback:'Practice puzzle. Drag cards to swap them, or select a card and choose a space. Turn cards until the edge words match the clues.',chat:[]};
 render();
}
function demoAct(a){
 if(a.type==='place'){const prev=state.placements.findIndex(p=>p?.uid===a.uid);if(prev>=0)state.placements[prev]=prev===a.slot?null:state.placements[a.slot];state.placements[a.slot]={uid:a.uid,rot:a.rot};}
 else if(a.type==='rotate'){const p=state.placements[a.slot];if(p)p.rot=(p.rot+(a.direction??1)+4)%4;}
 else if(a.type==='remove')state.placements[a.slot]=null;
 else if(a.type==='submit'){const correct=state.placements.filter((p,i)=>p?.uid==='practice'+i&&p.rot===0).length;state.feedback=correct===4?'Solved. All four cards connect to their leaf clues.':correct+' of four cards are in the right place and orientation.';if(correct===4)setTimeout(()=>burst(30),200);}
 else if(a.type==='chat')return toast('This practice clover runs only in your browser.');
 queueMicrotask(render);
}
function saveView(){localStorage.setItem('soclover-view-prefs',JSON.stringify({boardTurns,motion}));document.body.dataset.motion=motion?'on':'off';}
try{const p=JSON.parse(localStorage.getItem('soclover-view-prefs'));if(p){boardTurns=Number.isInteger(p.boardTurns)?p.boardTurns:0;motion=p.motion!==false;}}catch{}
if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)motion=false;saveView();
$('#settings-btn').onclick=()=>{$('#theme-setting').value=theme;$('#motion-setting').checked=motion;$('#settings-dialog').showModal();};
$('#theme-setting').onchange=e=>{theme=e.target.value;const u=new URL(location);u.searchParams.set('theme',theme);history.replaceState(null,'',u);applyTheme();render();};
$('#motion-setting').onchange=e=>{motion=e.target.checked;saveView();};
$('#legal-btn').onclick=()=>$('#legal-dialog').showModal();
document.querySelectorAll('[data-close-dialog]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(document.body.classList.contains('side-open'))document.body.classList.remove('side-open');else if(selected&&state?.phase==='resolve'){selected=null;render();}}});

if(params.get('demo')==='1')startDemo();else render();
try{const s=!demo&&JSON.parse(sessionStorage.getItem('soclover-seat'));if(s&&!new URLSearchParams(location.search).has('room'))post('/api/'+s.code+'/resume',{token:s.token}).then(connect).catch(()=>sessionStorage.removeItem('soclover-seat'));}catch{}
