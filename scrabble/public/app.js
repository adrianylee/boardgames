import {renderView,quiet} from './view.js';
import {mountLanding} from './landing.js';
import {VALUES,PREMIUM,PLAYER_COLORS,scoreMove} from './rules.js';
const $=s=>document.querySelector(s),app=$('#app'),topbar=$('#topbar');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let s=null,seat=null,ws=null,retry=0,retryTimer=null,leaving=false,staged=[],selected=null,exchange=false,exchangeIds=new Set(),demo=false,toastTimer=null,submitting=false;
let tab='log',seenChat=0,rackOrder=[],lastCells=new Set(),conn={state:'off',text:'Not connected'},drag=null,scorePops=new Map(),menuOpen=false;
const MAX_RETRIES=6;
const MOTION_KEY='Scrabble-motion';
let motion=(()=>{try{return localStorage.getItem(MOTION_KEY)!=='off';}catch{return true;}})();
document.body.classList.toggle('quiet-motion',!motion);

const svg=d=>'<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+d+'</svg>';
const ICON={
 brand:svg('<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9 15.5l3-7.5 3 7.5M10.2 13h3.6"/>'),
 motion:svg('<path d="M3 12h4l2.5-6 5 12 2.5-6h4"/>'),
 still:svg('<path d="M3 12h4l2.5-6 5 12 2.5-6h4"/><path d="M4 4l16 16"/>'),
 rules:svg('<circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.4 2.4c-.6.3-1 .9-1 1.6v.4M12 17.2h.01"/>'),
 gear:svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
 link:svg('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
 exit:svg('<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 16l-4-4 4-4M6 12h10"/>'),
};
const MODES=[['ospd','OSPD'],['table','Challenge'],['house','House']];

function toast(t){const el=$('#toast');clearTimeout(toastTimer);el.textContent=t;el.classList.add('show');toastTimer=setTimeout(()=>el.classList.remove('show'),5000);}
function setConn(state,text){conn={state,text};renderTopbar();}
function send(a){if(demo){toast('Sample table only');return;}if(ws?.readyState===1){ws.send(JSON.stringify(a));if(a.type==='play'){submitting=true;render();}}else toast('Reconnecting');}
async function post(url,b){const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}),v=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(Error(v.error||'Request failed.'),{status:r.status});return v;}

function resetTurnState(){staged=[];selected=null;exchange=false;exchangeIds.clear();}
function trackChanges(previous){
 const pops=[];if(!previous)return pops;
 const fresh=new Set();s.board.forEach((t,i)=>{if(t&&!previous.board[i])fresh.add(i);});
 if(fresh.size)lastCells=fresh;else if(s.board.filter(Boolean).length<previous.board.filter(Boolean).length)lastCells=new Set();
 for(const p of s.players){const before=previous.players.find(q=>q.id===p.id);if(before&&p.score>before.score)pops.push({id:p.id,delta:p.score-before.score});}
 return pops;
}
const seatExpired=error=>[403,404,410].includes(error.status);
function leaveTable(forget=false){
 leaving=true;clearTimeout(retryTimer);if(!demo)ws?.close();ws=null;
 if(forget){seat=null;sessionStorage.removeItem('scrabble-seat');}
 s=null;demo=false;menuOpen=false;submitting=false;resetTurnState();setConn('off','Not connected');render();
}
function retrySocket(sock){
 if(leaving||ws!==sock||retryTimer||!seat||document.hidden)return;
 if(retry>=MAX_RETRIES){leaveTable();toast('Connection lost. Use Resume to try again.');return;}
 const checkSeat=retry===0;
 retryTimer=setTimeout(async()=>{
  retryTimer=null;
  const current=seat;
  if(!current||leaving||ws!==sock||document.hidden)return;
  retry++;
  if(checkSeat){
   try{await post('/api/'+current.code+'/resume',{token:current.token});}
   catch(error){
    if(seat===current&&ws===sock&&seatExpired(error)){leaveTable(true);toast(error.message);return;}
   }
  }
  if(seat===current&&ws===sock&&!leaving&&!document.hidden)connect(current);
 },Math.min(15000,1000*2**retry));
}
function connect(credentials){
 seat=credentials;sessionStorage.setItem('scrabble-seat',JSON.stringify(seat));clearTimeout(retryTimer);retryTimer=null;leaving=false;demo=false;
 if(ws){ws.onclose=null;ws.close();}
 const sock=ws=new WebSocket((location.protocol==='https:'?'wss:':'ws:')+'//'+location.host+'/api/'+seat.code+'/socket?token='+encodeURIComponent(seat.token));
 setConn('wait','Connecting');
 sock.onmessage=e=>{
  if(ws!==sock)return;
  if(e.data==='pong')return;
  const m=JSON.parse(e.data);
  if(m.type==='error'){submitting=false;toast(m.message);render();}
  if(m.type==='state'){
   if(conn.state!=='ok')setConn('ok','Connected');
   retry=0;submitting=false;const previous=s&&s.code===m.state.code?s:null;s=m.state;
   if(!previous)seenChat=(s.chat||[]).length;
   const pops=trackChanges(previous);
   if(s.phase!=='playing'||previous?.turn!==s.turn||staged.some(p=>!currentRack().some(t=>t.id===p.tileId)))resetTurnState();
   for(const {id,delta} of pops){scorePops.set(id,delta);setTimeout(()=>{if(scorePops.get(id)===delta){scorePops.delete(id);if(s)render();}},1500);}
   render();pops.forEach(({id})=>bump(id));
  }
 };
 sock.onclose=e=>{
  if(leaving||ws!==sock)return;
  setConn('off','Connection lost');
  if(e.code===4001){leaveTable();toast('This seat was opened in another tab.');return;}
  if(e.code===4002||e.code===4003){leaveTable(true);toast('This seat has closed. Start or join another table.');return;}
  retrySocket(sock);
 };
}
setInterval(()=>{if(ws?.readyState===1)ws.send('ping');},25000);
document.addEventListener('visibilitychange',()=>{if(ws?.readyState===3)retrySocket(ws);});
window.addEventListener('online',()=>{if(ws?.readyState===3)retrySocket(ws);});

function art(){
 const tiles={'2,1':'C','2,2':'A','2,3':'N','2,4':'D','2,5':'Y','3,4':'O','4,4':'T'};
 const premium={TW:['0,0','0,6','6,0','6,6'],DW:['1,1','1,5','5,1','5,5'],TL:['0,3','6,3','3,0','3,6'],DL:['1,3','5,3','3,2','4,2','3,5','4,5','6,1','6,5','0,1','0,5']};
 const type=Object.fromEntries(Object.entries(premium).flatMap(([k,v])=>v.map(c=>[c,k])));
 let n=0,cells='';
 for(let r=0;r<7;r++)for(let c=0;c<7;c++){const k=r+','+c,l=tiles[k];cells+=l?'<div class="t" style="--d:'+(120+(n++)*90)+'ms">'+l+'<small>'+VALUES[l]+'</small></div>':'<div class="c '+(type[k]||'')+'"></div>';}
 return '<div class="hero-board"><div class="hero-grid">'+cells+'</div></div>';
}
function landing(){mountLanding({root:app,title:'Scrabble',image:art(),room:new URLSearchParams(location.search).get('room'),resume:seat?.code,onCreate:()=>enter(false),onJoin:()=>enter(true),onResume:()=>{retry=0;connect(seat);},onPreview:previewTable});}
async function enter(joining){try{const name=$('#name').value.trim(),code=$('#code').value.trim().toUpperCase();if(!name)throw Error('Enter your name.');if(joining&&!/^[A-Z]{4}$/.test(code))throw Error('Use a four-letter room code.');retry=0;connect(await post(joining?'/api/'+code+'/join':'/api/create',{name}));}catch(e){toast(e.message);}}
function previewTable(){
 demo=true;
 s={code:'DEMO',me:'demo',host:'demo',players:[{id:'demo',name:'You',color:PLAYER_COLORS[0],score:24,rack:'CANDY?S'.split('').map((letter,i)=>({id:i+1,letter,value:VALUES[letter],blank:letter==='?'})),rackCount:7,online:true},{id:'sample',name:'Margot',color:PLAYER_COLORS[4],score:31,rackCount:7,online:true}],board:Array(225).fill(null),phase:'playing',turn:0,bagCount:69,log:[],history:[],chat:[],challengeMode:true};
 'READ'.split('').forEach((letter,i)=>s.board[7*15+6+i]={letter,value:VALUES[letter]});
 resetTurnState();seenChat=0;lastCells=new Set();conn={state:'ok',text:'Sample table'};render();
}

function currentRack(){
 const rack=s.players.find(p=>p.id===s.me)?.rack||[],pos=id=>{const i=rackOrder.indexOf(id);return i<0?1e9:i;};
 return rack.slice().sort((a,b)=>pos(a.id)-pos(b.id));
}
function mine(){return !submitting&&s.phase==='playing'&&s.players[s.turn]?.id===s.me;}
function moveResult(){
 if(!staged.length)return null;const rack=currentRack();
 return scoreMove(s.board,staged.map(p=>{const t=rack.find(t=>t.id===p.tileId);return {...p,letter:t.blank?p.letter:t.letter,value:t.value,blank:t.blank};}));
}
const byId=id=>s.players.find(p=>p.id===id);
const initial=p=>esc(([...p.name][0]||'?').toUpperCase());
const luminance=hex=>{const c=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.03928?v/12.92:((v+.055)/1.055)**2.4);return .2126*c[0]+.7152*c[1]+.0722*c[2];};
const onColor=hex=>luminance(hex)>.2?'#1a1030':'#fff';
const pc=p=>'--pc:'+esc(p?.color||PLAYER_COLORS[0])+';--on-pc:'+onColor(p?.color||PLAYER_COLORS[0]);
const possessive=p=>p.id===s.me?'Your':esc(p.name)+'’s';

function renderTopbar(){
 const host=s&&!demo&&s.me===s.host;
 const room=s?'<span class="room" title="'+esc(conn.text)+'"><span class="conn" data-state="'+conn.state+'"></span>'+(demo?'Sample':esc(s.code))+'</span>':'';
 const gear=host?'<div class="menuwrap"><button class="icon" id="gear" aria-label="Host options" title="Host options" aria-expanded="'+menuOpen+'" aria-controls="gearmenu">'+ICON.gear+'</button><div class="menu panel" id="gearmenu" '+(menuOpen?'':'hidden')+'><label for="dictionarymode">Dictionary</label><select id="dictionarymode" '+(s.phase==='lobby'?'':'disabled')+'>'+MODES.map(([v,n])=>'<option value="'+v+'" '+((s.dictionaryMode||'ospd')===v?'selected':'')+'>'+n+'</option>').join('')+'</select><button class="btn secondary" id="restart" '+(s.phase==='over'?'':'disabled')+'>New game</button></div></div>':'';
 renderView(topbar,'<div class="brand"><span class="brand-tile">'+ICON.brand+'</span><b>Scrabble</b>'+room+'</div><div class="tools">'
  +'<button class="icon" id="motion" aria-pressed="'+motion+'" aria-label="Animations" title="Animations '+(motion?'on':'off')+'">'+(motion?ICON.motion:ICON.still)+'</button>'
  +'<button class="icon" id="rulesbtn" aria-label="Rules" title="Rules">'+ICON.rules+'</button>'+gear
  +(s&&!demo?'<button class="btn secondary" id="copy" title="Copy invite">'+ICON.link+'<span>Copy invite</span></button>':'')
  +(s?'<button class="icon" id="leave" aria-label="Exit" title="Exit">'+ICON.exit+'</button>':'')+'</div>');
 $('#motion').onclick=()=>{motion=!motion;try{localStorage.setItem(MOTION_KEY,motion?'on':'off');}catch{}document.body.classList.toggle('quiet-motion',!motion);renderTopbar();};
 $('#rulesbtn').onclick=()=>$('#rules').showModal();
 if($('#gear'))$('#gear').onclick=e=>{e.stopPropagation();menuOpen=!menuOpen;renderTopbar();};
 if($('#gearmenu'))$('#gearmenu').onclick=e=>e.stopPropagation();
 const mode=$('#dictionarymode');if(mode){mode.value=s.dictionaryMode||'ospd';mode.onchange=e=>send({type:'configure',dictionaryMode:e.target.value});}
 if($('#restart'))$('#restart').onclick=()=>{menuOpen=false;send({type:'restart'});};
 if($('#copy'))$('#copy').onclick=async()=>{const u=new URL(location);u.searchParams.set('room',s.code);u.searchParams.set('mode','join');try{await navigator.clipboard.writeText(u.href);toast('Invite copied');}catch{toast(u.href);}};
 if($('#leave'))$('#leave').onclick=()=>leaveTable();
}
document.addEventListener('click',()=>{if(menuOpen){menuOpen=false;renderTopbar();}});

function turnBanner(){
 const words=w=>'<div class="words">'+w.map(x=>'<span>'+esc(x.text)+' <b>'+x.score+'</b></span>').join('')+'</div>';
 let who=null,title,sub='',actions='';
 const pd=s.pending,author=pd&&s.players[pd.player];
 if(s.phase==='over'){
  const winners=(s.winners||[]).map(byId).filter(Boolean);who=winners[0];
  title=winners.map(p=>p.id===s.me?'You':esc(p.name)).join(' & ')+(winners.length===1&&winners[0].id===s.me?' win':winners.length>1?' tie':' wins');
  sub='Game over';
  actions=s.me===s.host?'<button class="btn primary" id="newgame">New game</button>':'';
 }else if(s.phase==='review'){
  who=author;title=possessive(author)+' word · '+pd.score;sub=words(pd.words);
  const others=s.players.filter(p=>p.id!==author.id);
  if(author.id===s.me)actions='<span class="muted">'+pd.accepted.length+' of '+others.length+' accepted</span>';
  else{const ok=pd.accepted.includes(s.me);actions='<button class="btn secondary" data-action="challenge">Challenge</button><button class="btn primary" data-action="accept" '+(ok?'disabled':'')+'>'+(ok?'Accepted':'Accept')+'</button>';}
 }else if(s.phase==='adjudicate'){
  const by=byId(s.challenge?.by);who=by;title=(by?.id===s.me?'You':esc(by?.name))+' challenged';sub=words(pd.words);
  actions=s.host===s.me?'<button class="btn secondary" data-valid="false">Invalid</button><button class="btn primary" data-valid="true">Valid</button>':'<span class="muted">Host decides</span>';
 }else if(s.phase==='checking'||submitting){
  who=author||s.players[s.turn];title='Checking words';
 }else{
  who=s.players[s.turn];title=who.id===s.me?'Your turn':esc(who.name)+'’s turn';
  sub=who.id===s.me?(exchange?'Pick tiles to swap':previewHtml()||'Place tiles'):'';
 }
 return '<div class="turnbar panel" id="turnbar"><div class="turn-text"><span class="pdot" style="'+pc(who)+'"></span><div><h2 id="turn">'+title+'</h2>'+(sub?'<div class="sub">'+sub+'</div>':'')+'</div></div><div class="turn-actions">'+actions+'</div></div>';
}
function boardHtml(){
 const cells=s.board.slice(),rack=currentRack();
 for(const p of staged){const t=rack.find(t=>t.id===p.tileId);if(t)cells[p.row*15+p.col]={letter:t.blank?p.letter:t.letter,value:t.value,blank:t.blank,staged:true,motionId:p.tileId};}
 const pending=new Set(s.pending?.placed||[]),pendingColor=s.pending?s.players[s.pending.player]?.color:null,lastColor=byId(s.history?.at(-1)?.player)?.color;
 const squares=cells.map((t,i)=>{
  const p=PREMIUM[i],r=Math.floor(i/15),c=i%15,star=i===112,isPending=t&&!t.staged&&pending.has(i),isLast=t&&!t.staged&&!isPending&&lastCells.has(i)&&lastColor;
  const cls='sq'+(t?' tile':'')+(t?.blank?' blank':'')+(t?.staged?' fresh':'')+(isPending?' pending':'')+(isLast?' last':'')+(star?' star':'');
  const mark=isPending?' style="--mc:'+esc(pendingColor)+'"':isLast?' style="--mc:'+esc(lastColor)+'"':'';
  const label='Row '+(r+1)+', column '+(c+1)+': '+(t?t.letter+(t.blank?' blank':''):p||(star?'centre star':'empty'));
  return '<button class="'+cls+'"'+mark+' '+(t?.staged?'data-motion-key="tile-'+t.motionId+'" ':'')+'data-cell="'+i+'" data-premium="'+(p||(star?'ST':''))+'" aria-label="'+label+'">'+(t?'<span class="l">'+esc(t.letter)+'</span><small>'+t.value+'</small>':star?svg('<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>'):p?'<i>'+p+'</i>':'')+'</button>';
 }).join('');
 return '<div class="frame"><div class="board" id="board" role="grid" aria-label="Scrabble board">'+squares+'</div></div>';
}
function previewHtml(){
 let result=null,error='';try{result=moveResult();}catch(e){error=e.message;}
 return result?'<span id="preview" class="good">+'+result.score+(result.bingo?' · Bingo':'')+'</span><span id="previewWords">'+result.words.map(w=>'<span>'+esc(w.text)+' <b>'+w.score+'</b></span>').join('')+'</span>':error?'<span id="preview" class="bad">'+esc(error)+'</span>':'';
}
function rackPanel(){
 let result=null;try{result=moveResult();}catch{}
 const rack=currentRack(),my=mine(),stagedIds=new Set(staged.map(p=>p.tileId));
 const tiles=rack.map(t=>'<button data-motion-key="'+(stagedIds.has(t.id)?'ghost-':'tile-')+t.id+'" class="rt'+(t.blank?' blank':'')+(selected===t.id?' selected':'')+(stagedIds.has(t.id)?' staged':'')+(exchangeIds.has(t.id)?' exch':'')+'" data-tile="'+t.id+'" aria-label="Tile '+(t.blank?'blank':esc(t.letter))+' worth '+t.value+' points" '+(my?'':'disabled')+'><span class="l">'+(t.blank?'?':esc(t.letter))+'</span><small>'+t.value+'</small></button>').join('');
 let controls;
 if(my&&exchange)controls='<button class="btn secondary" id="cancelexchange">Cancel</button><button class="btn primary" id="confirmexchange" '+(exchangeIds.size&&exchangeIds.size<=s.bagCount?'':'disabled')+'>Swap '+exchangeIds.size+'</button>';
 else if(my)controls='<button class="btn secondary" id="recall" '+(staged.length?'':'disabled')+'>Recall</button><button class="btn secondary" id="shuffle">Shuffle</button><button class="btn secondary" id="exchange" '+(s.bagCount>0?'':'disabled title="The bag is empty"')+'>Exchange</button><button class="btn secondary" data-action="pass">Pass</button><button class="btn primary" id="submit" '+(result?'':'disabled')+'>Play'+(result?' '+result.score:'')+'</button>';
 else controls='<button class="btn secondary" id="shuffle">Shuffle</button>';
 return '<section class="panel rackpanel" id="rackcard"><div id="rack">'+tiles+'</div><div id="controls">'+controls+'</div></section>';
}
function finalPanel(){
 const ranked=s.players.slice().sort((a,b)=>b.score-a.score);
 return '<section class="panel final" id="final"><h3>Final scores</h3><div class="rows">'+ranked.map(p=>{const left=p.rack||[],sum=left.reduce((n,t)=>n+t.value,0);return '<div class="pl'+(s.winners?.includes(p.id)?' cur':'')+'" style="'+pc(p)+'" data-pid="'+esc(p.id)+'"><span class="dot">'+initial(p)+'</span><span class="who"><b>'+esc(p.name)+'</b>'+(p.id===s.me?'<em>You</em>':'')+'<small>'+(left.length?esc(left.map(t=>t.blank?'?':t.letter).join(' '))+' · −'+sum:'All tiles played')+'</small></span><strong class="sc">'+p.score+'</strong></div>';}).join('')+'</div></section>';
}
function playersPanel(){
 const cur=s.phase==='playing'||s.phase==='checking'?s.turn:s.pending?s.pending.player:-1;
 const rows=s.players.map((p,i)=>'<div class="pl'+(cur===i?' cur':'')+'" style="'+pc(p)+'" data-pid="'+esc(p.id)+'"><span class="dot">'+initial(p)+'</span><span class="who"><b>'+esc(p.name)+'</b>'+(p.id===s.me?'<em>You</em>':'')+'<small>'+(s.phase==='lobby'?(p.id===s.host?'Host':''):p.rackCount+' tiles'+(p.skip?' · skips next':''))+'</small></span><span class="online'+(p.online?'':' off')+'" title="'+(p.online?'Online':'Offline')+'"></span><strong class="sc">'+p.score+'</strong>'+(scorePops.has(p.id)?'<span class="score-pop">+'+scorePops.get(p.id)+'</span>':'')+'</div>').join('');
 return '<section class="panel players"><div class="panel-head"><h3>Players</h3>'+(s.phase==='lobby'?'<span class="muted">'+s.players.length+' / 4</span>':'<span class="muted">'+s.bagCount+' in bag</span>')+'</div><div id="players">'+rows+'</div></section>';
}
function activityPanel(){
 const chat=s.chat||[],unread=tab!=='chat'&&chat.length>seenChat;
 const tabBtn=(id,name,extra='')=>'<button class="'+(tab===id?'on':'')+'" data-tab="'+id+'" role="tab" aria-selected="'+(tab===id)+'">'+name+extra+'</button>';
 return '<section class="panel activity" id="tabscard"><div class="tabs" role="tablist">'+tabBtn('chat','Chat',unread?'<span class="unread" aria-label="Unread"></span>':'')+tabBtn('log','Log')+'</div>'
  +'<div id="log" class="feed" '+(tab==='log'?'':'hidden')+'>'+s.log.slice(-30).reverse().map(l=>'<p>'+esc(l)+'</p>').join('')+'</div>'
  +'<div id="chatpane" '+(tab==='chat'?'':'hidden')+'><div id="chatlog" class="feed">'+chat.slice(-60).map(m=>{const p=s.players[m.p];return '<p style="'+pc(p)+'"><b>'+esc(p?.name)+'</b> '+esc(m.text)+'</p>';}).join('')+'</div><form id="chatform"><input id="chatinput" maxlength="300" placeholder="Message" aria-label="Chat message" autocomplete="off"><button class="btn primary">Send</button></form></div></section>';
}
function lobby(){
 const host=s.me===s.host,me=byId(s.me),mode=MODES.find(([v])=>v===(s.dictionaryMode||'ospd'))[1];
 const swatches=PLAYER_COLORS.map(c=>{const owner=s.players.find(p=>p.color===c),own=owner?.id===s.me;return '<button class="swatch" data-color="'+c+'" style="'+pc({color:c})+'" aria-label="Colour '+c+(owner&&!own?' taken by '+esc(owner.name):'')+'" aria-pressed="'+own+'" '+(owner&&!own?'disabled':'')+'>'+(owner&&!own?initial(owner):'')+'</button>';}).join('');
 const actions=host?'<button class="btn primary" data-action="start" '+(s.players.length<2?'disabled':'')+'>Start game</button>':'<span class="muted">Waiting for host</span>';
 return '<div class="table-grid"><section class="stage"><div class="turnbar panel"><div class="turn-text"><span class="pdot" style="'+pc(me)+'"></span><div><h2 id="turn">Lobby</h2><div class="sub">Dictionary: '+mode+'</div></div></div><div class="turn-actions">'+actions+'</div></div><section class="panel lobby-panel"><h3>Your colour</h3><div class="swatches">'+swatches+'</div><label for="lobbydict">Dictionary</label><select id="lobbydict" '+(host?'':'disabled')+'>'+MODES.map(([v,n])=>'<option value="'+v+'" '+((s.dictionaryMode||'ospd')===v?'selected':'')+'>'+n+'</option>').join('')+'</select>'+(host?'':'<span class="muted">Only the host changes the settings.</span>')+'</section></section><aside class="sidebar">'+playersPanel()+activityPanel()+'</aside></div>';
}
function game(){
 return '<div class="table-grid"><section class="stage">'+turnBanner()+boardHtml()+(s.phase==='over'?finalPanel():rackPanel())+'</section><aside class="sidebar">'+playersPanel()+activityPanel()+'</aside></div>';
}

async function place(i){
 if(!mine()||exchange)return;
 const old=staged.find(p=>p.row*15+p.col===i);
 if(old){staged=staged.filter(p=>p!==old);selected=old.tileId;render();return;}
 if(s.board[i]||selected===null)return;
 const t=currentRack().find(t=>t.id===selected);if(!t)return;
 let letter=t.letter;
 if(t.blank){letter=await chooseBlank();if(!letter)return;}
 staged=staged.filter(p=>p.tileId!==t.id);staged.push({row:Math.floor(i/15),col:i%15,tileId:t.id,letter});
 selected=currentRack().find(t=>!staged.some(p=>p.tileId===t.id))?.id??null;render();
}
function chooseBlank(){
 return new Promise(resolve=>{
  const o=document.createElement('div');o.className='picker';
  o.innerHTML='<div class="picker-card panel" role="dialog" aria-modal="true" aria-label="Choose a letter for the blank"><h3>Blank letter</h3><div class="picker-grid">'+'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(l=>'<button data-l="'+l+'">'+l+'</button>').join('')+'</div><button class="btn secondary picker-cancel">Cancel</button></div>';
  document.body.appendChild(o);
  const done=v=>{document.removeEventListener('keydown',key,true);o.remove();resolve(v);};
  const key=e=>{if(e.key==='Escape')done(null);else if(/^[a-z]$/i.test(e.key)&&!e.ctrlKey&&!e.metaKey&&!e.altKey)done(e.key.toUpperCase());};
  document.addEventListener('keydown',key,true);
  let pressed=false;o.onpointerdown=()=>{pressed=true;};
  o.onclick=e=>{if(!pressed&&e.detail!==0)return;pressed=false;const b=e.target.closest('[data-l]');if(b||e.target===o||e.target.closest('.picker-cancel'))done(b?b.dataset.l:null);};
  o.querySelector('button').focus();
 });
}
function bump(id){const row=app.querySelector('[data-pid="'+id+'"]');if(row&&!quiet())row.animate([{transform:'scale(1)'},{transform:'scale(1.03)'},{transform:'scale(1)'}],{duration:500});}
function clearOver(){document.querySelectorAll('.sq.over').forEach(c=>c.classList.remove('over'));}
function cellAt(e){return document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-cell]');}
addEventListener('pointermove',e=>{
 if(!drag)return;
 if(!drag.moved){
  if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<7)return;
  drag.moved=true;const r=drag.el.getBoundingClientRect(),g=drag.el.cloneNode(true);
  g.removeAttribute('data-motion-key');g.removeAttribute('data-tile');g.classList.add('ghost');g.style.cssText='position:fixed;left:0;top:0;width:'+r.width+'px;height:'+r.height+'px;pointer-events:none;z-index:99;margin:0';
  document.body.appendChild(g);drag.ghost=g;drag.w=r.width;drag.h=r.height;
 }
 drag.ghost.style.transform='translate('+(e.clientX-drag.w/2)+'px,'+(e.clientY-drag.h/2)+'px) rotate(-6deg) scale(1.08)';
 clearOver();cellAt(e)?.classList.add('over');
});
addEventListener('pointerup',e=>{
 if(!drag)return;const d=drag;
 if(!d.moved){drag=null;return;}
 d.ghost.remove();clearOver();
 const cell=cellAt(e);
 if(cell){selected=d.id;const p=staged.find(p=>p.tileId===d.id);if(p)staged=staged.filter(x=>x!==p);place(Number(cell.dataset.cell));}
 setTimeout(()=>drag=null,0);
});
addEventListener('pointercancel',()=>{if(drag?.ghost)drag.ghost.remove();clearOver();drag=null;});

function bind(){
 app.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>send({type:b.dataset.action}));
 app.querySelectorAll('[data-valid]').forEach(b=>b.onclick=()=>send({type:'verdict',valid:b.dataset.valid==='true'}));
 const lobbyDict=$('#lobbydict');if(lobbyDict)lobbyDict.onchange=e=>send({type:'configure',dictionaryMode:e.target.value});
 app.querySelectorAll('[data-color]').forEach(b=>b.onclick=()=>send({type:'color',color:b.dataset.color}));
 app.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;if(tab==='chat')seenChat=(s.chat||[]).length;render();if(tab==='chat')$('#chatinput')?.focus();});
 if($('#newgame'))$('#newgame').onclick=()=>send({type:'restart'});
 app.querySelectorAll('[data-tile]').forEach(b=>{
  const id=Number(b.dataset.tile);
  b.onclick=()=>{
   if(drag?.moved||!mine())return;
   if(exchange){if(exchangeIds.has(id))exchangeIds.delete(id);else exchangeIds.add(id);}
   else{const p=staged.find(p=>p.tileId===id);if(p)staged=staged.filter(x=>x!==p);selected=selected===id?null:id;}
   render();
  };
  b.onpointerdown=e=>{if(!mine()||exchange||e.button)return;drag={id,el:b,x:e.clientX,y:e.clientY,moved:false,ghost:null};};
 });
 app.querySelectorAll('[data-cell]').forEach(b=>b.onclick=()=>place(Number(b.dataset.cell)));
 if($('#submit'))$('#submit').onclick=()=>send({type:'play',placements:staged});
 if($('#recall'))$('#recall').onclick=()=>{staged=[];selected=null;render();};
 if($('#shuffle'))$('#shuffle').onclick=()=>{const ids=currentRack().map(t=>t.id);for(let i=ids.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[ids[i],ids[j]]=[ids[j],ids[i]];}rackOrder=ids;render();};
 if($('#exchange'))$('#exchange').onclick=()=>{staged=[];selected=null;exchange=true;exchangeIds.clear();render();};
 if($('#cancelexchange'))$('#cancelexchange').onclick=()=>{exchange=false;exchangeIds.clear();render();};
 if($('#confirmexchange'))$('#confirmexchange').onclick=()=>send({type:'exchange',tileIds:[...exchangeIds]});
 if($('#chatform'))$('#chatform').onsubmit=e=>{e.preventDefault();const text=$('#chatinput').value.trim();if(!text)return;send({type:'chat',text});$('#chatinput').value='';};
}
function render(){
 document.body.classList.remove('is-landing');
 renderTopbar();
 if(!s){app.dataset.view='landing';landing();return;}
 const log=$('#chatlog'),stick=!log||log.scrollTop+log.clientHeight>=log.scrollHeight-8;
 app.dataset.view=s.phase==='lobby'?'lobby':'table';
 renderView(app,s.phase==='lobby'?lobby():game());bind();
 const after=$('#chatlog');if(after&&stick)after.scrollTop=after.scrollHeight;
 if(tab==='chat')seenChat=(s.chat||[]).length;
}
render();
try{
 const saved=JSON.parse(sessionStorage.getItem('scrabble-seat'));
 if(saved&&!new URLSearchParams(location.search).has('room')){
  seat=saved;
  post('/api/'+saved.code+'/resume',{token:saved.token}).then(value=>{if(seat===saved&&!ws)connect(value);}).catch(error=>{
   if(seat!==saved||ws)return;
   if(seatExpired(error))leaveTable(true);
   else render();
   toast(error.message);
  });
 }
}catch{}
