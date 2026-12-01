import {mountLanding} from './landing.js';
import {renderView} from './view.js';
const $=s=>document.querySelector(s),app=$('#app'),params=new URLSearchParams(location.search);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const NUM=['1','2','3','4'];
const BUY_NOTICE='Not affiliated with Repos Production. Made using AI assistance. Please support the original creators and buy the game here: <a href="https://www.rprod.com/en/games/so-clover" target="_blank" rel="noopener">www.rprod.com/en/games/so-clover</a>';
const ICONS={
 clover:'<path d="M12 12C8 11 6 8 8 6s5 0 4 6zM12 12c1-4 4-6 6-4s0 5-6 4zM12 12c4 1 6 4 4 6s-5 0-4-6zM12 12c-1 4-4 6-6 4s0-5 6-4zM12 12l3 9"/>',
 soundOn:'<path d="M4 9h4l5-4v14l-5-4H4zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
 soundOff:'<path d="M4 9h4l5-4v14l-5-4H4zM17 9.5l5 5M22 9.5l-5 5"/>',
 motionOn:'<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
 motionOff:'<path d="M12 3v4M12 17v4M3 12h4M17 12h4M4 4l16 16"/>',
 help:'<path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7v.5M12 17.5v.01"/>',
 gear:'<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
 link:'<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
 exit:'<path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M15 8l4 4-4 4M19 12H9"/>',
 close:'<path d="M6 6l12 12M18 6 6 18"/>',
 rotL:'<path d="M4 4v5h5M4.6 9A8 8 0 1 1 6 17"/>',
 rotR:'<path d="M20 4v5h-5M19.4 9A8 8 0 1 0 18 17"/>',
 bell:'<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"/>',
};
const icon=n=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+ICONS[n]+'</svg>';
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));

let state=null,seat=null,ws=null,leaving=false,retry=0,reconnectTimer=null,toastTimer=null,selected=null,selectedRot=0,dragging=false,dragUid=null,dragRot=0,draft=['','','',''],boardTurns=0,motion=true,sound=true,demo=false,practiceNote='',tab='chat',seenChat=null;
let lastSeen={phase:null,attempt:null,round:null},nudgeSeen,nudgeCount=0,nudgeTimer=null,actx=null;
const countShown=new Map();
const reduced=()=>!motion||matchMedia('(prefers-reduced-motion: reduce)').matches||!Element.prototype.animate;

function inkOn(hex){const l=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(c=>c<=.03928?c/12.92:((c+.055)/1.055)**2.4),L=.2126*l[0]+.7152*l[1]+.0722*l[2];return (L+.05)/.0568>1.05/(L+.05)?'#10131a':'#ffffff';}
const tint=c=>'--pc:'+c+';--pc-ink:'+inkOn(c);
const dot=p=>'<span class="dot" style="'+tint(p.color)+'">'+esc(p.name.slice(0,1).toUpperCase())+'</span>';

function toast(t){clearTimeout(toastTimer);const el=$('#toast');el.hidden=true;void el.offsetWidth;el.textContent=t;el.hidden=false;toastTimer=setTimeout(()=>el.hidden=true,4500);}
function send(a){if(demo)return demoAct(a);if(ws?.readyState===1)ws.send(JSON.stringify(a));else toast('Reconnecting.');}
async function post(p,b){const r=await fetch(p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}),v=await r.json();if(!r.ok)throw Error(v.error||'Unable to connect.');return v;}
function setConn(text,on){const el=$('#conn');el.title=text;el.setAttribute('aria-label',text);el.classList.toggle('on',on);}

async function connect(s){
 demo=false;seat=s;nudgeSeen=undefined;nudgeCount=0;seenChat=null;sessionStorage.setItem('soclover-seat',JSON.stringify(s));leaving=false;clearTimeout(reconnectTimer);
 if(ws){ws.onclose=null;ws.close();}
 ws=new WebSocket((location.protocol==='https:'?'wss:':'ws:')+'//'+location.host+'/api/'+s.code+'/socket?token='+encodeURIComponent(s.token));
 setConn('Connecting',false);
 ws.onopen=()=>{retry=0;setConn('Connected',true);};
 ws.onmessage=e=>{
  if(e.data==='pong')return;
  const m=JSON.parse(e.data);
  if(m.type==='error')toast(m.message);
  if(m.type==='state'){
   if(m.state.phase==='clues'&&state?.phase!=='clues')draft=['','','',''];
   state=m.state;seenChat??=state.chat.length;onNudge(state.nudge);
   if(!dragging)render();
  }
 };
 ws.onclose=e=>{setConn('Disconnected',false);if(leaving)return;if(e.code===4001){toast('This seat is open in another tab.');return;}reconnectTimer=setTimeout(()=>connect(seat),Math.min(1000*2**retry++,15000));};
 ws.onerror=()=>{};
}
setInterval(()=>{if(ws?.readyState===1)ws.send('ping');},25000);

/* Nudges: the nudged player's screen shakes and a bell plays. */
function captain(){return (state.spectator+1)%state.players.length;}
function nudgeTarget(){
 const p=state.players;let i=-1;
 if(state.phase==='clues')i=p.findIndex(x=>!x.ready);
 else if(state.phase==='resolve')i=captain();
 else if(state.phase==='lobby'||state.phase==='result')i=p.findIndex(x=>x.id===state.host);
 return i===state.you?-1:i;
}
function onNudge(n){
 if(nudgeSeen===undefined){nudgeSeen=n?.id??0;return;}
 if(!n||n.id<=nudgeSeen)return;
 nudgeSeen=n.id;
 if(n.to===state.you&&n.from!==state.you){bell();shake();toast((state.players[n.from]?.name||'Someone')+' nudged you'+(n.count>1?' ×'+n.count:''));}
}
function bell(){
 if(!sound)return;
 try{
  actx??=new (window.AudioContext||window.webkitAudioContext)();actx.resume?.();const t=actx.currentTime;
  [880,1318,1760].forEach((f,i)=>{const o=actx.createOscillator(),g=actx.createGain();o.type='sine';o.frequency.value=f;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.22/(i+1),t+.01);g.gain.exponentialRampToValueAtTime(.0008,t+1.3);o.connect(g).connect(actx.destination);o.start(t);o.stop(t+1.4);});
 }catch{}
}
function shake(){
 if(reduced())return;
 for(const el of [$('.masthead'),app])el.animate([{translate:'0'},{translate:'-12px'},{translate:'11px'},{translate:'-9px'},{translate:'7px'},{translate:'-4px'},{translate:'0'}],{duration:560,easing:'ease-out'});
}
function nudgeLabel(){return icon('bell')+'<span>Nudge '+esc(state.players[nudgeTarget()]?.name||'')+'</span>'+(nudgeCount>1?'<span class="count-pill">×'+nudgeCount+'</span>':'');}

function landing(){
 let saved;try{saved=JSON.parse(sessionStorage.getItem('soclover-seat'));}catch{}
 mountLanding({root:app,title:'So Clover!',image:sampleArt(),room:params.get('room'),resume:saved?.code,notice:BUY_NOTICE,onCreate:()=>enter(false),onJoin:()=>enter(true),onPreview:startDemo,onResume:()=>post('/api/'+saved.code+'/resume',{token:saved.token}).then(connect).catch(e=>toast(e.message))});
}
async function enter(joining){
 const name=$('#name').value.trim(),code=$('#code').value.trim().toUpperCase();
 if(!name)throw Error('Enter your name.');
 if(joining&&!/^[A-Z]{4}$/.test(code))throw Error('Enter a four-letter room code.');
 draft=['','','',''];selected=null;
 connect(await post(joining?'/api/'+code+'/join':'/api/create',{name}));
}

/* Sidebar: players, then Chat and Log. */
function status(p,i){
 const ph=state.phase;
 if(ph==='lobby')return p.id===state.host?'Host':'';
 if(ph==='clues')return p.ready?'Ready':'Writing';
 if((ph==='resolve'||ph==='result')&&i===state.spectator)return ph==='result'?'+'+state.result.score:'Spectator';
 if(ph==='resolve'&&i===captain())return 'Checks';
 return p.score===null?'':p.score+' pts';
}
function playersPanel(){
 const playing=state.phase!=='lobby',current=state.phase==='resolve'||state.phase==='result'?state.spectator:-1;
 return '<section class="panel players-panel"><div class="panel-head"><h2>Players</h2>'+(playing?'<span class="score"><b class="count" data-count="'+state.total+'" data-count-key="total">'+state.total+'</b> / '+state.players.length*6+'</span>':'<span class="muted">'+state.players.length+' / 6</span>')+'</div><ol class="roster">'+state.players.map((p,i)=>'<li class="player'+(i===current?' current':'')+(p.online?'':' offline')+'" style="'+tint(p.color)+'">'+dot(p)+'<span class="pname">'+esc(p.name)+(i===state.you?' <small class="you">you</small>':'')+'</span><span class="status">'+status(p,i)+'</span><span class="online" title="'+(p.online?'Online':'Offline')+'" aria-label="'+(p.online?'Online':'Offline')+'"></span></li>').join('')+'</ol></section>';
}
function activity(){
 const chat=state.chat||[],mute=state.phase==='resolve'&&state.you===state.spectator,unread=tab!=='chat'&&chat.length>seenChat;
 const feed=chat.slice(-60).map(m=>{const p=state.players[m.p];return '<p class="msg" style="'+tint(p?.color||'#9aa7a0')+'"><b>'+esc(p?.name||'Gone')+'</b> '+esc(m.text)+'</p>';}).join('')||'<p class="empty">No messages</p>';
 const log=state.history.map(h=>{const p=state.players[h.player];return '<p class="msg" style="'+tint(p.color)+'"><b>'+esc(p.name)+'</b> +'+h.score+' · '+h.correct+'/4 · '+(h.attempt===1?'first try':'second try')+'</p>';}).join('')||'<p class="empty">No clovers yet</p>';
 return '<section class="panel activity"><div class="segmented" role="tablist" aria-label="Activity"><button role="tab" data-tab="chat" aria-selected="'+(tab==='chat')+'">Chat'+(unread?'<i class="unread" aria-label="New messages"></i>':'')+'</button><button role="tab" data-tab="log" aria-selected="'+(tab==='log')+'">Log</button></div>'
  +'<div class="tab-body"'+(tab==='chat'?'':' hidden')+'><div class="feed" id="messages">'+feed+'</div><form id="chat" class="chat-form"><input id="chatinput" maxlength="300" autocomplete="off" aria-label="Message" placeholder="'+(mute?'Spectator stays silent':'Message')+'" '+(mute?'disabled':'')+'><button class="primary" '+(mute?'disabled':'')+'>Send</button></form></div>'
  +'<div class="tab-body"'+(tab==='log'?'':' hidden')+'><div class="feed">'+log+'</div></div></section>';
}

/* Turn banner: who is up, the one thing to do, and the action buttons. */
function banner(){
 const ph=state.phase,n=state.players.length,host=seat.id===state.host,me=state.you,t=ph!=='over'&&!demo?nudgeTarget():-1;
 const nudge=t>=0?'<button id="nudge" class="secondary">'+nudgeLabel()+'</button>':'';
 let title,sub='',actions='';
 const owner=state.players[state.spectator];
 const whose=()=>dot(owner)+'<span>'+(demo?'Practice clover':state.spectator===me?'Your clover':esc(owner.name)+'’s clover')+'</span>';
 if(ph==='lobby'){title='Lobby';sub=n<3?'Need 3 to 6 players':host?'Ready to start':'Waiting for the host';if(host)actions='<button class="primary" data-action="start" '+(n<3?'disabled':'')+'>Start</button>';}
 else if(ph==='clues'){
  const ready=state.players.filter(p=>p.ready).length;
  if(state.players[me].ready){title='Clues sealed';sub='Waiting for '+state.players.filter(p=>!p.ready).map(p=>esc(p.name)).join(', ');}
  else{title='Write your clues';sub=ready+' of '+n+' ready';actions='<button class="primary" type="submit" form="cluesform">Seal clues</button>';}
 }
 else if(ph==='resolve'){
  title=whose();
  const fixed=state.fixed.filter(Boolean).length,full=state.placements.every(Boolean),cap=state.players[captain()];
  sub=demo?practiceNote||'Rebuild the clover':state.you===state.spectator?'You are the Spectator. Stay silent.':selected?'Pick a space':state.attempt===2?'Last try · '+fixed+' right':cap&&captain()!==me?esc(cap.name)+' checks':'Attempt 1 of 2';
  if(demo)actions='<button id="demo-reset" class="secondary">Shuffle</button><button id="demo-solve" class="secondary">Solution</button>';
  if(captain()===me)actions+='<button class="primary" data-action="submit" '+(full?'':'disabled')+'>Check</button>';
 }
 else if(ph==='result'){
  const r=state.result;title=whose()+'<span class="gain">+<span class="count" data-count="'+r.score+'" data-count-key="result-'+state.round+'" data-from="0">'+r.score+'</span></span>';
  sub=r.correct+'/4 correct · '+(r.attempt===1?'first try':'second try');
  if(host||me===state.spectator)actions='<button class="primary" data-action="next">'+(state.round===n?'Final score':'Next clover')+'</button>';
 }
 else{title='Final score <span class="count" data-count="'+state.total+'" data-count-key="final" data-from="0">'+state.total+'</span> / '+n*6;if(host)actions='<button class="primary" data-action="restart">New game</button>';}
 return '<div class="turn-banner"><div class="turn-text"><h1>'+title+'</h1>'+(sub?'<p>'+sub+'</p>':'')+'</div><div class="turn-actions">'+nudge+actions+'</div></div>';
}

function lobby(){
 const mine=state.players[state.you];
 return '<section class="panel lobby-panel"><h2>Your colour</h2><div class="swatches" role="radiogroup" aria-label="Your colour">'+state.palette.map((c,i)=>{
  const owner=state.players.find(p=>p.color===c),own=owner===mine,taken=owner&&!own;
  return '<button class="swatch'+(own?' mine':'')+'" data-color="'+c+'" style="'+tint(c)+'" role="radio" aria-checked="'+own+'" aria-label="'+(taken?'Taken by '+esc(owner.name):'Colour '+(i+1))+'" title="'+(taken?esc(owner.name):'')+'" '+(taken?'disabled':'')+'>'+(taken?esc(owner.name.slice(0,1).toUpperCase()):'')+'</button>';
 }).join('')+'</div><label class="field">Decoy cards<select id="lobby-extras" '+(seat.id===state.host?'':'disabled')+'>'+[1,2,3].map(n=>'<option '+(n===state.extras?'selected':'')+' value="'+n+'">'+n+'</option>').join('')+'</select></label><p class="muted">3 to 6 players'+(seat.id===state.host?'':' · only the host changes the settings')+'</p></section>';
}
function leafMark(){return '<svg viewBox="0 0 60 60" aria-hidden="true"><path d="M30 30C5 29 8 5 23 11Q34 15 30 30C31 5 56 8 49 23Q45 34 30 30C55 31 52 56 37 49Q26 45 30 30C29 55 4 52 11 37Q15 26 30 30Z" fill="currentColor"/></svg>';}
function wordcard(c,rot=0){return '<div class="wordcard" data-card="'+esc(c.uid)+'" data-card-rot="'+rot+'" style="--rot:'+rot+'">'+c.words.map((w,i)=>'<span class="word e'+i+'" style="--letters:'+Math.max(4,w.length)+'">'+esc(w)+'</span>').join('')+'<span class="card-center" aria-hidden="true">'+leafMark()+'</span></div>';}

function board(cards,clues,writer,interactive=false,marks=null){
 const edit=interactive&&(demo||state.you!==state.spectator);
 return '<div class="board-shell" style="--writer:'+writer+'"><div class="board-tools"><button class="icon-button" data-board-turn="-1" aria-label="Turn view left" title="Turn view left">'+icon('rotL')+'</button><button class="icon-button" data-board-turn="1" aria-label="Turn view right" title="Turn view right">'+icon('rotR')+'</button></div>'
 +'<div class="board-wrap" style="--board-angle:'+boardTurns*90+'deg"><svg class="clover-shape" viewBox="0 0 600 600" aria-hidden="true"><path d="M300 300C-25 292 65 15 232 83Q329 120 300 300C308-25 585 65 517 232Q480 329 300 300C625 308 535 585 368 517Q271 480 300 300C292 625 15 535 83 368Q120 271 300 300Z"/><path d="M300 300Q390 430 330 580" class="stem"/></svg>'
 +['north','east','south','west'].map((d,i)=>'<div class="clue-label '+d+'"><small>'+NUM[i]+'</small><strong>'+esc(clues?.[i]||'')+'</strong></div>').join('')
 +'<div class="clover-grid">'+cards.map((c,i)=>{
   const fixed=interactive&&state.fixed?.[i],cls=(fixed?' fixed':'')+(marks?(marks[i]?' ok':' miss'):'')+(c&&selected===c.uid?' selected-slot':'');
   return '<div class="slot'+cls+'" data-slot="'+i+'" style="--i:'+i+'"'+(edit&&!fixed?' tabindex="0" role="group" aria-label="Space '+(i+1)+(c?', '+esc(c.words.join(', ')):', empty')+'"':'')+'>'
    +(c?wordcard(c,c.rot):'<button class="empty" data-place="'+i+'" aria-label="Place in space '+(i+1)+'" '+(edit?'':'disabled')+'>'+(edit&&selected?'Place':'')+'</button>')
    +(edit&&c&&!fixed?'<div class="slot-actions"><button data-rotate="'+i+'" data-direction="-1" aria-label="Turn card '+(i+1)+' left" title="Turn left">'+icon('rotL')+'</button><button data-rotate="'+i+'" data-direction="1" aria-label="Turn card '+(i+1)+' right" title="Turn right">'+icon('rotR')+'</button><button data-remove="'+i+'" aria-label="Return card '+(i+1)+'" title="Return">'+icon('close')+'</button></div>':'')+'</div>';
  }).join('')+'</div></div></div>';
}

function cluewriting(){
 const mine=state.players[state.you];
 if(mine.ready)return '<section class="panel sealed"><h2>Your clues</h2><div class="chips" style="--writer:'+mine.color+'">'+(draft.some(Boolean)?draft.map(c=>'<span>'+esc(c)+'</span>').join(''):'<span>Sealed</span>')+'</div></section>';
 return board(state.privateBoard,draft,mine.color)+'<form id="cluesform" class="panel clue-form" novalidate>'+state.pairs.map((p,i)=>'<label class="clue-entry"><span class="clue-num">'+NUM[i]+'</span><span class="pair">'+esc(p[0])+' + '+esc(p[1])+'</span><input id="clue-'+i+'" data-clue="'+i+'" maxlength="40" autocomplete="off" spellcheck="false" placeholder="One word" value="'+esc(draft[i])+'"></label>').join('')+'<p id="clue-err" class="form-error" role="alert"></p></form>';
}
function validateClues(){
 for(let i=0;i<4;i++){
  const c=draft[i].trim(),keys=state.pairs[i].map(w=>w.toLocaleLowerCase());
  if(!c)return {i,msg:'Clue '+NUM[i]+' is empty.'};
  if(/\s/.test(c))return {i,msg:'Clue '+NUM[i]+': one word only.'};
  if(keys.includes(c.toLocaleLowerCase()))return {i,msg:'Clue '+NUM[i]+' is a keyword.'};
 }
 return null;
}
function reconstruction(){
 const resolving=state.phase==='resolve',spectator=!demo&&state.you===state.spectator,writer=state.players[state.spectator].color;
 const placed=state.placements.map(p=>{const c=p&&state.candidates.find(c=>c.uid===p.uid);return c?{...c,rot:p.rot}:null;});
 let out=board(resolving?placed:state.solution,state.clues,writer,resolving,resolving?null:state.fixed);
 if(resolving){
  const inPool=state.candidates.filter(c=>!state.placements.some(p=>p?.uid===c.uid)).length;
  const turns=selected&&!spectator?'<div class="turns"><button class="icon-button" id="rotate-selection-left" aria-label="Turn selected card left" title="Turn left">'+icon('rotL')+'</button><button class="icon-button" id="rotate-selection" aria-label="Turn selected card right" title="Turn right">'+icon('rotR')+'</button></div>':'';
  out+='<section class="panel pool-panel"><div class="panel-head"><h2>Cards</h2><span class="muted">'+inPool+' left</span>'+turns+'</div><div class="pool" id="pool">'+state.candidates.map(c=>{
   const used=state.placements.some(p=>p?.uid===c.uid);
   return used?'<div class="pool-card used" aria-hidden="true"></div>':'<button class="pool-card '+(selected===c.uid?'selected':'')+'" data-pool="'+esc(c.uid)+'" draggable="'+(!spectator)+'" '+(spectator?'disabled':'')+' aria-label="Card '+esc(c.words.join(', '))+'">'+wordcard(c,selected===c.uid?selectedRot:0)+'</button>';
  }).join('')+'</div></section>';
 }
 return out;
}
function ending(){
 return '<section class="panel final"><h2>Scores</h2><ol class="roster">'+state.players.map((p,i)=>'<li class="player" style="'+tint(p.color)+'">'+dot(p)+'<span class="pname">'+esc(p.name)+(i===state.you?' <small class="you">you</small>':'')+'</span><span class="status">'+p.score+' pts</span></li>').join('')+'</ol></section>';
}
function stage(){
 const ph=state.phase;
 return ph==='lobby'?lobby():ph==='clues'?cluewriting():ph==='over'?ending():reconstruction();
}

/* Top bar: room code, connection, settings, Copy invite and Exit. */
function gearMenu(){
 if(state.phase==='lobby')return '<label class="field">Decoy cards<select id="extras">'+[1,2,3].map(n=>'<option '+(n===state.extras?'selected':'')+' value="'+n+'">'+n+'</option>').join('')+'</select></label>';
 return '<button class="secondary danger" data-menu-action="restart">New game</button>';
}
function closeMenu(){$('#gear-pop').hidden=true;$('#gear-btn').setAttribute('aria-expanded','false');}
function chrome(){
 const inRoom=!!state&&!demo;
 document.body.classList.toggle('landing',!state);
 $('#room').hidden=!inRoom;if(inRoom)$('#room-code').textContent=state.code;
 $('#copy').hidden=!inRoom;$('#leave').hidden=!state;
 const host=inRoom&&seat.id===state.host;$('#host-menu').hidden=!host;
 if(!host)closeMenu();else if(!$('#gear-pop').hidden)$('#gear-pop').innerHTML=gearMenu();
 $('#sound-btn').innerHTML=icon(sound?'soundOn':'soundOff');$('#sound-btn').setAttribute('aria-pressed',String(sound));$('#sound-btn').title=sound?'Sound on':'Sound off';
 $('#motion-btn').innerHTML=icon(motion?'motionOn':'motionOff');$('#motion-btn').setAttribute('aria-pressed',String(motion));$('#motion-btn').title=motion?'Animations on':'Animations off';
}
$('#sound-btn').onclick=()=>{sound=!sound;saveView();chrome();};
$('#motion-btn').onclick=()=>{motion=!motion;saveView();chrome();};
$('#rules-btn').onclick=()=>$('#rules-dialog').showModal();
document.querySelectorAll('[data-close-dialog]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
$('#gear-btn').onclick=e=>{e.stopPropagation();const pop=$('#gear-pop');if(!pop.hidden)return closeMenu();pop.innerHTML=gearMenu();pop.hidden=false;$('#gear-btn').setAttribute('aria-expanded','true');};
$('#gear-pop').onclick=e=>{e.stopPropagation();if(e.target.closest('[data-menu-action=restart]')){closeMenu();if(confirm('Return everyone to the lobby?'))send({type:'restart'});}};
$('#gear-pop').onchange=e=>{if(e.target.id==='extras')send({type:'options',extras:Number(e.target.value)});};
app.addEventListener('change',e=>{if(e.target.id==='lobby-extras')send({type:'options',extras:Number(e.target.value)});});
document.addEventListener('click',()=>{if(!$('#gear-pop').hidden)closeMenu();});
$('#copy').onclick=async()=>{const u=new URL(location);u.search='';u.searchParams.set('room',state.code);u.searchParams.set('mode','join');try{await navigator.clipboard.writeText(u.href);toast('Invite copied');}catch{toast(u.href);}};
$('#leave').onclick=()=>{leaving=true;clearTimeout(reconnectTimer);ws?.close();demo=false;state=null;lastSeen={phase:null,attempt:null,round:null};countShown.clear();setConn('Not connected',false);render();};

function bind(){
 app.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>{if(b.dataset.action==='restart'&&!confirm('Return everyone to the lobby?'))return;send({type:b.dataset.action});});
 app.querySelectorAll('[data-color]').forEach(b=>b.onclick=()=>send({type:'color',color:b.dataset.color}));
 app.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;render();});
 if($('#nudge'))$('#nudge').onclick=()=>{send({type:'nudge'});nudgeCount++;$('#nudge').innerHTML=nudgeLabel();clearTimeout(nudgeTimer);nudgeTimer=setTimeout(()=>{nudgeCount=0;const b=$('#nudge');if(b&&state)b.innerHTML=nudgeLabel();},1500);};
 if($('#cluesform')){
  $('#cluesform').oninput=e=>{if(e.target.dataset.clue!==undefined){const edge=Number(e.target.dataset.clue);draft[edge]=e.target.value;const leaf=app.querySelectorAll('.clue-label strong')[edge];if(leaf)leaf.textContent=e.target.value;e.target.closest('.clue-entry').classList.remove('bad');$('#clue-err').textContent='';}};
  $('#cluesform').onsubmit=e=>{e.preventDefault();const bad=validateClues();if(bad){$('#clue-err').textContent=bad.msg;const entry=$('#clue-'+bad.i).closest('.clue-entry');entry.classList.remove('bad');void entry.offsetWidth;entry.classList.add('bad');$('#clue-'+bad.i).focus();return;}send({type:'clues',clues:draft.map(c=>c.trim())});};
 }
 if($('#chat'))$('#chat').onsubmit=e=>{e.preventDefault();const t=$('#chatinput').value;if(!t.trim())return;send({type:'chat',text:t});$('#chatinput').value='';};
 app.querySelectorAll('[data-pool]').forEach(b=>b.onclick=()=>{if(selected===b.dataset.pool){selected=null;}else{selected=b.dataset.pool;selectedRot=0;}render();});
 if($('#rotate-selection'))$('#rotate-selection').onclick=()=>turnSelected(1);
 if($('#rotate-selection-left'))$('#rotate-selection-left').onclick=()=>turnSelected(-1);
 app.querySelectorAll('[data-place]').forEach(b=>b.onclick=()=>{if(!selected)return toast('Pick a card first.');const uid=selected,placedAt=state.placements.findIndex(p=>p?.uid===uid);placeCard(uid,Number(b.dataset.place),placedAt>=0?state.placements[placedAt].rot:selectedRot);});
 app.querySelectorAll('[data-rotate]').forEach(b=>b.onclick=()=>send({type:'rotate',slot:Number(b.dataset.rotate),direction:Number(b.dataset.direction)}));
 app.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{selected=null;send({type:'remove',slot:Number(b.dataset.remove)});});
 if($('#demo-reset'))$('#demo-reset').onclick=startDemo;
 if($('#demo-solve'))$('#demo-solve').onclick=()=>{state.placements=[0,1,2,3].map(i=>({uid:'practice'+i,rot:0}));practiceNote='Solved';render();};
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

/* Drag and drop: pool to space, space to space (swap), space back to the pool. Click-to-place still works. */
function clearOver(){app.querySelectorAll('.drag-over').forEach(x=>x.classList.remove('drag-over'));}
function startDrag(e,uid,rot,el){dragging=true;dragUid=uid;dragRot=rot;selected=uid;selectedRot=rot;e.dataTransfer.setData('text/plain',uid);e.dataTransfer.effectAllowed='move';el.classList.add('dragging');}
function endDrag(){dragging=false;dragUid=null;clearOver();render();}
function bindBoard(){
 app.querySelectorAll('[data-board-turn]').forEach(b=>b.onclick=()=>{boardTurns+=Number(b.dataset.boardTurn);saveView();const board=$('.board-wrap');if(board)board.style.setProperty('--board-angle',boardTurns*90+'deg');});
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
 const b=($('.board-wrap')||app).getBoundingClientRect(),colors=state?.players?.map(p=>p.color)||['#2fc95a'];
 for(let i=0;i<n;i++){
  const d=document.createElement('i');d.className='spark';d.style.left=b.left+b.width/2+'px';d.style.top=b.top+b.height/2+'px';d.style.background=colors[i%colors.length];document.body.append(d);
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
 chrome();
 if(!state){landing();return;}
 const before=cardPositions();
 const prev=lastSeen,focus=document.activeElement?.id,old=focus&&$('#'+focus)?.value,selection=focus&&$('#'+focus)?.selectionStart;
 if(tab==='chat'&&state.chat)seenChat=state.chat.length;
 renderView(app,'<div class="table'+(demo?' practice':'')+'"><section class="stage">'+banner()+stage()+'</section>'+(demo?'':'<aside class="sidebar">'+playersPanel()+activity()+'</aside>')+'</div>');
 bind();bindBoard();animateCards(before);
 if(focus&&$('#'+focus)&&(focus==='chatinput'||focus.startsWith('clue-'))){if(focus==='chatinput')$('#'+focus).value=old;$('#'+focus).focus();if(typeof selection==='number')$('#'+focus).setSelectionRange(selection,selection);}
 const log=$('#messages');if(log)log.scrollTop=log.scrollHeight;
 lastSeen={phase:state.phase,attempt:state.attempt,round:state.round};
 tickCounts();fx(prev);
}

function sampleArt(){return '<div class="sample-clover-art"><svg viewBox="0 0 600 600" aria-hidden="true"><path class="leaf" d="M300 300C-25 292 65 15 232 83Q329 120 300 300C308-25 585 65 517 232Q480 329 300 300C625 308 535 585 368 517Q271 480 300 300C292 625 15 535 83 368Q120 271 300 300Z"/><path class="stem" d="M300 300Q390 430 330 580"/></svg><span class="art-leaf art-north">SKY</span><span class="art-leaf art-east">OCEAN</span><span class="art-leaf art-south">TRAVEL</span><span class="art-leaf art-west">HOME</span><div class="art-card a0">'+wordcard({uid:'art0',words:['MOON','CAT','COFFEE','BIRD']},0)+'</div><div class="art-card a1">'+wordcard({uid:'art1',words:['SUN','FISH','SAND','DOG']},0)+'</div><div class="art-card a2">'+wordcard({uid:'art2',words:['BOOK','TREE','TRAIN','NEST']},0)+'</div><div class="art-card a3">'+wordcard({uid:'art3',words:['CAR','SHARK','PLANE','LEAF']},0)+'</div></div>';}
const practiceCards=[{uid:'practice0',words:['MOON','CAT','COFFEE','BIRD']},{uid:'practice1',words:['SUN','FISH','SAND','DOG']},{uid:'practice2',words:['BOOK','TREE','TRAIN','NEST']},{uid:'practice3',words:['CAR','SHARK','PLANE','LEAF']},{uid:'practice4',words:['HAT','BEAR','GLASS','RAIN']}];
function startDemo(){
 demo=true;selected=null;selectedRot=0;practiceNote='';seat={id:'practice-you'};
 state={code:'PRACTICE',host:'practice-you',you:1,phase:'resolve',players:[{id:'practice-author',name:'Clue writer',color:'#2fc95a',ready:true,score:null,online:true},{id:'practice-you',name:'You',color:'#ff3d8b',ready:true,score:null,online:true},{id:'practice-friend',name:'Friend',color:'#1fb6ff',ready:true,score:null,online:true}],extras:1,total:0,history:[],spectator:0,round:1,attempt:1,fixed:[false,false,false,false],placements:[{uid:'practice2',rot:1},{uid:'practice0',rot:3},{uid:'practice3',rot:2},{uid:'practice1',rot:1}],candidates:practiceCards,clues:['SKY','OCEAN','TRAVEL','HOME'],chat:[]};
 render();
}
function demoAct(a){
 if(a.type==='place'){const prev=state.placements.findIndex(p=>p?.uid===a.uid);if(prev>=0)state.placements[prev]=prev===a.slot?null:state.placements[a.slot];state.placements[a.slot]={uid:a.uid,rot:a.rot};}
 else if(a.type==='rotate'){const p=state.placements[a.slot];if(p)p.rot=(p.rot+(a.direction??1)+4)%4;}
 else if(a.type==='remove')state.placements[a.slot]=null;
 else if(a.type==='submit'){const correct=state.placements.filter((p,i)=>p?.uid==='practice'+i&&p.rot===0).length;practiceNote=correct===4?'Solved':correct+' of 4 right';if(correct===4)setTimeout(()=>burst(30),200);}
 queueMicrotask(render);
}
function saveView(){try{localStorage.setItem('soclover-view-prefs',JSON.stringify({boardTurns,motion,sound}));}catch{}document.body.dataset.motion=motion?'on':'off';}
try{const p=JSON.parse(localStorage.getItem('soclover-view-prefs'));if(p){boardTurns=Number.isInteger(p.boardTurns)?p.boardTurns:0;motion=p.motion!==false;sound=p.sound!==false;}}catch{}
if(matchMedia('(prefers-reduced-motion: reduce)').matches)motion=false;saveView();
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(!$('#gear-pop').hidden)closeMenu();else if(selected&&state?.phase==='resolve'){selected=null;render();}}});

if(params.get('demo')==='1')startDemo();else render();
try{const s=!demo&&JSON.parse(sessionStorage.getItem('soclover-seat'));if(s&&!params.has('room'))post('/api/'+s.code+'/resume',{token:s.token}).then(connect).catch(()=>sessionStorage.removeItem('soclover-seat'));}catch{}
