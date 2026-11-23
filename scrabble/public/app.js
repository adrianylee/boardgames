import {renderView,quiet} from './view.js';
import {mountLanding} from './landing.js';
import {VALUES,PREMIUM,scoreMove} from './rules.js';
const $=s=>document.querySelector(s),app=$('#app'),hdr=$('#hdr');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let s=null,seat=null,ws=null,retry=0,retryTimer=null,leaving=false,staged=[],selected=null,exchange=false,exchangeIds=new Set(),demo=false,toastTimer=null,submitting=false;
let tab='log',seenChat=0,rackOrder=[],lastCells=new Set(),conn={state:'off',text:'Not connected'},drag=null,scorePops=new Map();

function toast(t){const el=$('#toast');clearTimeout(toastTimer);el.textContent=t;el.classList.add('show');toastTimer=setTimeout(()=>el.classList.remove('show'),5000);}
function setConn(state,text){conn={state,text};renderHdr();}
function send(a){if(demo){toast('Sample table. Open a real room to submit turns and play with friends.');return;}if(ws?.readyState===1){ws.send(JSON.stringify(a));if(a.type==='play'){submitting=true;render();}}else toast('Reconnecting to your table.');}
async function post(url,b){const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}),v=await r.json();if(!r.ok)throw Error(v.error||'Request failed.');return v;}

function resetTurnState(){staged=[];selected=null;exchange=false;exchangeIds.clear();}
function trackChanges(previous){
 const pops=[];if(!previous)return pops;
 const fresh=new Set();s.board.forEach((t,i)=>{if(t&&!previous.board[i])fresh.add(i);});
 if(fresh.size)lastCells=fresh;else if(s.board.filter(Boolean).length<previous.board.filter(Boolean).length)lastCells=new Set();
 for(const p of s.players){const before=previous.players.find(q=>q.id===p.id);if(before&&p.score>before.score)pops.push({id:p.id,delta:p.score-before.score});}
 return pops;
}
function connect(credentials){
 seat=credentials;sessionStorage.setItem('scrabble-seat',JSON.stringify(seat));clearTimeout(retryTimer);leaving=false;demo=false;
 if(ws){ws.onclose=null;ws.close();}
 ws=new WebSocket((location.protocol==='https:'?'wss:':'ws:')+'//'+location.host+'/api/'+seat.code+'/socket?token='+encodeURIComponent(seat.token));
 setConn('wait','Connecting');
 ws.onopen=()=>{retry=0;setConn('ok','Live connection');};
 ws.onmessage=e=>{
  if(e.data==='pong')return;
  const m=JSON.parse(e.data);
  if(m.type==='error'){submitting=false;toast(m.message);render();}
  if(m.type==='state'){
   submitting=false;const previous=s&&s.code===m.state.code?s:null;s=m.state;
   if(!previous)seenChat=(s.chat||[]).length;
   const pops=trackChanges(previous);
   if(s.phase!=='playing'||previous?.turn!==s.turn||staged.some(p=>!currentRack().some(t=>t.id===p.tileId)))resetTurnState();
   for(const {id,delta} of pops){scorePops.set(id,delta);setTimeout(()=>{if(scorePops.get(id)===delta){scorePops.delete(id);if(s)render();}},1500);}
   render();pops.forEach(({id})=>bump(id));
  }
 };
 ws.onclose=e=>{setConn('off','Connection lost');if(leaving)return;if(e.code===4001){toast('This seat was opened in another tab.');return;}retryTimer=setTimeout(()=>connect(seat),Math.min(15000,1000*2**retry++));};
 ws.onerror=()=>{};
}
setInterval(()=>{if(ws?.readyState===1)ws.send('ping');},25000);

function art(){
 const tiles={'2,1':'C','2,2':'A','2,3':'N','2,4':'D','2,5':'Y','3,4':'O','4,4':'T'};
 const premium={TW:['0,0','0,6','6,0','6,6'],DW:['1,1','1,5','5,1','5,5'],TL:['0,3','6,3','3,0','3,6'],DL:['1,3','5,3','3,2','4,2','3,5','4,5','6,1','6,5','0,1','0,5']};
 const type=Object.fromEntries(Object.entries(premium).flatMap(([k,v])=>v.map(c=>[c,k])));
 let n=0,cells='';
 for(let r=0;r<7;r++)for(let c=0;c<7;c++){const k=r+','+c,l=tiles[k];cells+=l?'<div class="t" style="--d:'+(120+(n++)*90)+'ms">'+l+'<small>'+VALUES[l]+'</small></div>':'<div class="c '+(type[k]||'')+'"></div>';}
 return '<div class="hero-board"><div class="hero-grid">'+cells+'</div></div>';
}
function landing(){mountLanding({root:app,title:'Scrabble',image:art(),room:new URLSearchParams(location.search).get('room'),resume:seat?.code,onCreate:()=>enter(false),onJoin:()=>enter(true),onResume:()=>connect(seat),onPreview:previewTable});}
async function enter(joining){try{const name=$('#name').value.trim(),code=$('#code').value.trim().toUpperCase();if(!name)throw Error('Enter your name.');if(joining&&!/^[A-Z]{4}$/.test(code))throw Error('Use a four-letter room code.');connect(await post(joining?'/api/'+code+'/join':'/api/create',{name}));}catch(e){toast(e.message);}}
function previewTable(){
 demo=true;
 s={code:'DEMO',me:'demo',host:'demo',players:[{id:'demo',name:'You',score:24,rack:'CANDY?S'.split('').map((letter,i)=>({id:i+1,letter,value:VALUES[letter],blank:letter==='?'})),rackCount:7,online:true},{id:'sample',name:'Margot',score:31,rackCount:7,online:true}],board:Array(225).fill(null),phase:'playing',turn:0,bagCount:69,log:['A sample table. Pick a tile, then a square.'],history:[],chat:[],challengeMode:true};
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
function turnText(){
 if(s.phase==='lobby')return 'Waiting to start';
 if(s.phase==='over')return 'Game over';
 if(s.phase==='adjudicate')return 'Dictionary check';
 if(s.phase==='review')return 'Review '+s.players[s.pending.player].name+'’s word';
 return s.players[s.turn]?.id===s.me?'Your turn':s.players[s.turn]?.name+'’s turn';
}
function renderHdr(){
 renderView(hdr,s?'<span class="pill">'+(demo?'Sample table':'Table <b>'+esc(s.code)+'</b>')+'</span>'+(s.phase==='lobby'?'':'<span class="pill"><b>'+s.bagCount+'</b> in the bag</span>')+'<span class="pill turn" id="turn">'+esc(turnText())+'</span><span class="sp"></span><span class="conn" id="connection" data-state="'+conn.state+'">'+esc(conn.text)+'</span>'+(demo?'':'<button class="hbtn" id="copy">Copy invite</button>')+'<button class="hbtn" id="leave">'+(demo?'Back to start':'Leave table')+'</button>':'');
}

const LEGEND=[['--pink','Triple word'],['--orange','Double word'],['--blue','Triple letter'],['--aqua','Double letter'],['--mint','Your new tiles']];
function boardCol(){
 const cells=s.board.slice(),rack=currentRack();
 for(const p of staged){const t=rack.find(t=>t.id===p.tileId);if(t)cells[p.row*15+p.col]={letter:t.blank?p.letter:t.letter,value:t.value,blank:t.blank,staged:true,motionId:p.tileId};}
 const pending=new Set(s.pending?.placed||[]);
 const squares=cells.map((t,i)=>{
  const p=PREMIUM[i],r=Math.floor(i/15),c=i%15,star=i===112;
  const cls='sq'+(t?' tile':'')+(t?.blank?' blank':'')+(t?.staged?' fresh':'')+(t&&!t.staged&&pending.has(i)?' pending':'')+(t&&!t.staged&&!pending.has(i)&&lastCells.has(i)?' last':'')+(star?' star':'');
  const label='Row '+(r+1)+', column '+(c+1)+': '+(t?t.letter+(t.blank?' blank':''):p||(star?'centre star':'empty'));
  return '<button class="'+cls+'" '+(t?.staged?'data-motion-key="tile-'+t.motionId+'" ':'')+'data-cell="'+i+'" data-premium="'+(p||(star?'ST':''))+'" aria-label="'+label+'">'+(t?'<span class="l">'+esc(t.letter)+'</span><small>'+t.value+'</small>':star?'<i>★</i>':p?'<i>'+p+'</i>':'')+'</button>';
 }).join('');
 return '<section class="boardcol"><div class="frame"><div class="board" id="board" role="grid" aria-label="Scrabble board">'+squares+'</div></div><div class="legend">'+LEGEND.map(([c,n])=>'<span style="--c:var('+c+')">'+n+'</span>').join('')+'</div></section>';
}
function rackCard(){
 let result=null,error='';try{result=moveResult();}catch(e){error=e.message;}
 const rack=currentRack(),my=mine(),stagedIds=new Set(staged.map(p=>p.tileId));
 const tiles=rack.map(t=>'<button data-motion-key="'+(stagedIds.has(t.id)?'ghost-':'tile-')+t.id+'" class="rt'+(t.blank?' blank':'')+(selected===t.id?' selected':'')+(stagedIds.has(t.id)?' staged':'')+(exchangeIds.has(t.id)?' exch':'')+'" data-tile="'+t.id+'" aria-label="Tile '+(t.blank?'blank':esc(t.letter))+' worth '+t.value+' points" '+(my?'':'disabled')+'><span class="l">'+(t.blank?'?':esc(t.letter))+'</span><small>'+t.value+'</small></button>').join('');
 let controls;
 if(my&&exchange)controls='<button class="btn primary" id="confirmexchange" '+(exchangeIds.size?'':'disabled')+'>Exchange '+exchangeIds.size+' tile'+(exchangeIds.size===1?'':'s')+'</button><button class="btn" id="cancelexchange">Cancel</button>';
 else if(my)controls='<button class="btn primary" id="submit" '+(result?'':'disabled')+'>Play word'+(result?' · '+result.score:'')+'</button><button class="btn" id="recall" '+(staged.length?'':'disabled')+'>Recall</button><button class="btn" id="shuffle">Shuffle</button><button class="btn" id="exchange" '+(s.bagCount>0?'':'disabled title="The bag is empty"')+'>Exchange</button><button class="btn" data-action="pass">Pass</button>';
 else controls='<span class="wait">'+(submitting?'Checking OSPD…':s.phase==='playing'?'Waiting for '+esc(s.players[s.turn]?.name)+'…':'Word review in progress.')+'</span>';
 const hint=exchange?'Pick the tiles you want to trade back into the bag.':my?'Pick a tile, then a square. Or drag it onto the board. Click a placed tile to take it back.':'Keep your letters to yourself. Premiums count only when a tile is newly played.';
 return '<section class="card" id="rackcard"><div class="racktop"><span class="eyebrow">'+(my?'Your letters':'Your private letters')+'</span><span id="preview" class="'+(result?'good':error?'bad':'')+'">'+(result?'+'+result.score+(result.bingo?' · BINGO':''):esc(error))+'</span></div><div id="previewWords">'+(result?result.words.map(w=>'<span>'+esc(w.text)+' <b>'+w.score+'</b></span>').join(''):'')+'</div><div id="rack">'+tiles+'</div><div id="controls">'+controls+'</div><p class="hint" id="hint">'+hint+'</p></section>';
}
function reviewCard(){
 const pd=s.pending;if(!pd)return '<section class="card" id="review" hidden></section>';
 const author=s.players[pd.player],iAmAuthor=author.id===s.me,others=s.players.filter(p=>p.id!==author.id);
 let body;
 if(s.phase==='adjudicate'){
  const by=s.players.find(p=>p.id===s.challenge?.by)?.name;
  body='<p class="rv-note">'+esc(by)+' challenged. Check every listed word in your agreed dictionary.</p>'+(s.host===s.me?'<div class="rv-actions"><button class="btn primary" data-valid="true">All words are valid</button><button class="btn" data-valid="false">At least one is invalid</button></div>':'<p class="rv-note">The host will record your group verdict.</p>');
 }else if(iAmAuthor)body='<p class="rv-note">Your opponents can accept or challenge. Your rack refills after review. '+pd.accepted.length+' of '+others.length+' accepted.</p>';
 else body='<div class="rv-actions"><button class="btn primary" data-action="accept" '+(pd.accepted.includes(s.me)?'disabled':'')+'>'+(pd.accepted.includes(s.me)?'Accepted':'Accept play')+'</button><button class="btn" data-action="challenge">Challenge</button></div>';
 return '<section class="card" id="review"><div class="rv-eyebrow">'+(s.phase==='adjudicate'?'Dictionary check':'Word review')+'</div><div class="rv-title">'+esc(author.name)+' proposes <b>'+pd.score+'</b> points</div><div class="rv-words">'+pd.words.map(w=>'<span>'+esc(w.text)+' <small>'+w.score+'</small></span>').join('')+'</div>'+(pd.bingo?'<p class="rv-note">All seven tiles. +50 bonus.</p>':'')+body+'</section>';
}
function playerRows(){
 const cur=s.phase==='playing'?s.turn:s.pending?s.pending.player:-1;
 return s.players.map((p,i)=>'<div class="pl p'+i%4+(cur===i?' cur':'')+'" data-pid="'+esc(p.id)+'"><span class="dot'+(p.online?'':' off')+'" title="'+(p.online?'Online':'Offline')+'">'+esc(([...p.name][0]||'?').toUpperCase())+'</span><span class="who"><b>'+esc(p.name)+'</b>'+(p.id===s.me?'<em>YOU</em>':'')+'<small>'+(s.phase==='lobby'?(p.id===s.host?'Host':'Seated'):p.rackCount+' tiles'+(p.skip?' · skips next turn':''))+'</small></span><strong class="sc">'+p.score+'</strong>'+(scorePops.has(p.id)?'<span class="score-pop">+'+scorePops.get(p.id)+'</span>':'')+'</div>').join('');
}
function rulesHtml(){return '<p>Form connected words in one row or column. The opening word covers the centre star. New tiles use premiums, every cross-word scores, and all seven tiles earn 50 points.</p><p>Words are checked with Merriam-Webster’s OSPD lookup before a play is committed. Internet access is required, and an unavailable lookup never silently accepts a word. <a href="https://scrabble.merriam.com/finder/" target="_blank" rel="noopener">Open the dictionary</a>.</p><p>In table mode opponents accept or challenge, and the host records your agreed verdict. A failed challenger skips their next turn. House mode trusts words without validation. Two complete scoreless rounds end the game.</p>';}
function tabsCard(){
 const chat=s.chat||[],unread=tab==='chat'?0:Math.max(0,chat.length-seenChat);
 const tabBtn=(id,name,extra='')=>'<button class="'+(tab===id?'on':'')+'" data-tab="'+id+'" role="tab" aria-selected="'+(tab===id)+'">'+name+extra+'</button>';
 return '<section class="card" id="tabscard"><div class="tabs" role="tablist">'+tabBtn('log','Word ledger')+tabBtn('chat','Table talk',unread?'<span class="badge">'+unread+'</span>':'')+tabBtn('rules','Rules')+'</div>'
  +'<div id="log" '+(tab==='log'?'':'hidden')+'>'+s.log.slice(-8).reverse().map((l,i)=>'<p'+(i===0?' class="new"':'')+'>'+esc(l)+'</p>').join('')+'</div>'
  +'<div id="chatpane" '+(tab==='chat'?'':'hidden')+'><div id="chatlog">'+chat.slice(-12).map(m=>'<p><b class="c'+(m.p%4)+'">'+esc(s.players[m.p]?.name)+'</b> '+esc(m.text)+'</p>').join('')+'</div><form id="chatform"><input id="chatinput" maxlength="300" placeholder="A word between friends" aria-label="Chat" autocomplete="off"><button class="btn">Send</button></form></div>'
  +'<div id="rulespane" class="rules" '+(tab==='rules'?'':'hidden')+'>'+rulesHtml()+'</div></section>';
}
function finalCard(){
 const winners=(s.winners||[]).map(id=>s.players.find(p=>p.id===id)?.name),ranked=s.players.map((p,i)=>({p,i})).sort((a,b)=>b.p.score-a.p.score);
 const rows=ranked.map(({p,i})=>{const left=p.rack||[],sum=left.reduce((n,t)=>n+t.value,0);return '<div class="pl p'+i%4+(s.winners?.includes(p.id)?' cur':'')+'" data-pid="'+esc(p.id)+'"><span class="dot">'+esc(([...p.name][0]||'?').toUpperCase())+'</span><span class="who"><b>'+esc(p.name)+'</b>'+(p.id===s.me?'<em>YOU</em>':'')+'<small>'+(left.length?'left with '+esc(left.map(t=>t.blank?'?':t.letter).join(' '))+' · −'+sum:'played every tile')+'</small></span><strong class="sc">'+p.score+'</strong></div>';}).join('');
 return '<section class="card final" id="final"><div class="eyebrow">Final scores</div><div class="win">'+esc(winners.join(' & '))+(winners.length>1?' win!':' wins!')+'</div><div class="rows">'+rows+'</div><p class="hint">Scores include unplayed rack deductions and any finishing transfer.</p>'+(s.me===s.host?'<button class="btn primary" data-action="restart">Open the next table</button>':'<p class="hint">Waiting for the host to open the next table.</p>')+'</section>';
}
function lobby(){
 const host=s.me===s.host,mode=s.dictionaryMode||'ospd';
 const options=[['ospd','OSPD · official online lookup'],['table','Table dictionary · challenge mode'],['house','House mode · trust submitted words']];
 return '<div class="stage"><div class="stage-head"><div class="eyebrow">Table '+esc(s.code)+'</div><h1>Settle in. Find your people.</h1></div><section class="card"><span class="eyebrow">At the table</span><div id="players">'+playerRows()+'</div></section><section class="card stack"><span class="eyebrow">Dictionary</span><label for="dictionarymode">Word validation</label><select class="sel" id="dictionarymode" '+(host?'':'disabled')+'>'+options.map(([v,n])=>'<option value="'+v+'" '+(mode===v?'selected':'')+'>'+n+'</option>').join('')+'</select><p class="hint">OSPD checks every formed word before committing the play. It requires an internet connection.</p>'+(host?'<button class="btn primary" data-action="start" '+(s.players.length<2?'disabled':'')+'>Start game</button>':'<p class="wait">Waiting for the host.</p>')+'<details><summary>Rules and dictionary</summary>'+rulesHtml()+'</details></section></div>';
}
function game(){
 const over=s.phase==='over';
 return boardCol()+'<aside>'+(over?finalCard():rackCard())+reviewCard()+(over?'':'<section class="card"><span class="eyebrow">At the table</span><div id="players">'+playerRows()+'</div></section>')+tabsCard()+'</aside>';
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
  o.innerHTML='<div class="picker-card" role="dialog" aria-modal="true" aria-label="Choose a letter for the blank"><div class="picker-title">A blank can be any letter.</div><div class="picker-grid">'+'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(l=>'<button data-l="'+l+'">'+l+'</button>').join('')+'</div><button class="btn picker-cancel">Cancel</button></div>';
  document.body.appendChild(o);
  const done=v=>{document.removeEventListener('keydown',key,true);o.remove();resolve(v);};
  const key=e=>{if(e.key==='Escape')done(null);else if(/^[a-z]$/i.test(e.key)&&!e.ctrlKey&&!e.metaKey&&!e.altKey)done(e.key.toUpperCase());};
  document.addEventListener('keydown',key,true);
  let pressed=false;o.onpointerdown=()=>{pressed=true;};
  o.onclick=e=>{if(!pressed&&e.detail!==0)return;pressed=false;const b=e.target.closest('[data-l]');if(b||e.target===o||e.target.closest('.picker-cancel'))done(b?b.dataset.l:null);};
  o.querySelector('button').focus();
 });
}
function bump(id){const row=app.querySelector('[data-pid="'+id+'"]');if(row&&!quiet())row.animate([{transform:'scale(1)'},{transform:'scale(1.04)'},{transform:'scale(1)'}],{duration:500});}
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
 document.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>send({type:b.dataset.action}));
 document.querySelectorAll('[data-valid]').forEach(b=>b.onclick=()=>send({type:'verdict',valid:b.dataset.valid==='true'}));
 document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;if(tab==='chat')seenChat=(s.chat||[]).length;render();if(tab==='chat')$('#chatinput')?.focus();});
 const mode=$('#dictionarymode');if(mode){mode.value=s.dictionaryMode||'ospd';mode.onchange=e=>send({type:'configure',dictionaryMode:e.target.value});}
 if($('#copy'))$('#copy').onclick=async()=>{const u=new URL(location);u.searchParams.set('room',s.code);u.searchParams.set('mode','join');try{await navigator.clipboard.writeText(u.href);toast('Invite copied. Table '+s.code);}catch{toast(u.href);}};
 $('#leave').onclick=()=>{leaving=true;clearTimeout(retryTimer);if(!demo)ws?.close();s=null;demo=false;resetTurnState();setConn('off','Not connected');render();};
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
 renderHdr();
 if(!s){app.dataset.view='landing';landing();return;}
 const log=$('#chatlog'),stick=!log||log.scrollTop+log.clientHeight>=log.scrollHeight-8;
 app.dataset.view=s.phase==='lobby'?'lobby':'table';
 renderView(app,s.phase==='lobby'?lobby():game());bind();
 const after=$('#chatlog');if(after&&stick)after.scrollTop=after.scrollHeight;
 if(tab==='chat')seenChat=(s.chat||[]).length;
}
render();
try{const saved=JSON.parse(sessionStorage.getItem('scrabble-seat'));if(saved&&!new URLSearchParams(location.search).has('room'))post('/api/'+saved.code+'/resume',{token:saved.token}).then(connect).catch(()=>sessionStorage.removeItem('scrabble-seat'));}catch{}
