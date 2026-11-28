import {ARTISTS,act,view,waitingOn} from './engine.js';
import {createDemoState} from './demo.js';
import {ARTWORKS} from './card-art.js';
import {ARTIST_COLORS,picture,cardContents,cardFace,artworkFor} from './card-presentation.js';
import {AUCTION_SYMBOLS,auctionSymbol} from './auction-symbols.js';
const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const COLORS=ARTIST_COLORS;
const NAMES={open:'Open auction',once:'One offer',hidden:'Hidden auction',fixed:'Fixed price',double:'Double auction'};
const STYLES=[['atrium','3D · Atrium'],['vault','3D · Night vault'],['salon','2D · Salon'],['comic','2D · Game night'],['desk','2.5D · Curator desk']];
let style=new URLSearchParams(location.search).get('style')||'salon';if(!STYLES.some(x=>x[0]===style))style='salon';document.body.dataset.style=style;
$('#styles').innerHTML=STYLES.map(([id,name])=>`<a href="?style=${id}${new URLSearchParams(location.search).get('demo')==='0'?'&demo=0':''}" class="${id===style?'active':''}">${name}</a>`).join('');
let session=null,socket=null,state,selected=null,demoState=null,demo=true,reconnectTimer,botTimer,method=0;
window.modernArtPicture=picture;
const card=(c,cls='lot')=>cardFace(c,cls);
function notify(t){$('#toast').textContent=t;$('#toast').style.display='block';setTimeout(()=>$('#toast').style.display='none',4000);}
function demoFixture(type='open'){
 const s=createDemoState(type);
 demoState=s;demo=true;session=null;selected=null;state=view(s,'p0');render();scheduleBots();
}
function send(a){try{if(demo){act(demoState,'p0',a);state=view(demoState,'p0');selected=null;render();scheduleBots();}else if(socket?.readyState===1){socket.send(JSON.stringify(a));}else notify('Reconnecting. Your seat is saved.');}catch(e){notify(e.message);}}
function scheduleBots(){clearTimeout(botTimer);botTimer=setTimeout(()=>{
 if(!demo||!demoState||['over','lobby'].includes(demoState.phase))return;const s=demoState,id=waitingOn(s);if(!id||id==='p0')return;const p=s.players.find(p=>p.id===id),a=s.auction;let command;
 if(s.phase==='offer')command={type:'offer',card:p.hand[0].id};else if(s.phase==='price')command={type:'price',amount:Math.min(18,p.cash)};else if(s.phase==='hidden')command={type:'bid',amount:Math.min(8+s.players.indexOf(p)*2,p.cash)};else command={type:'pass'};
 try{act(s,id,command);state=view(s,'p0');render();scheduleBots();}catch(e){notify('Demo: '+e.message);}
 },450);}
async function api(path,data){const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}),b=await r.json();if(!r.ok)throw Error(b.error);return b;}
function connect(){clearTimeout(reconnectTimer);const ws=new WebSocket(`${location.protocol==='https:'?'wss':'ws'}://${location.host}/api/${session.code}/socket?token=${encodeURIComponent(session.token)}`);socket=ws;
 ws.onmessage=e=>{const b=JSON.parse(e.data);if(b.type==='state'){state=b.state;selected=null;render();}else if(b.type==='error')notify(b.message);};ws.onclose=e=>{if(demo||socket!==ws)return;if(e.code===4001){notify('This seat opened in another tab.');return;}reconnectTimer=setTimeout(connect,1500);};ws.onerror=()=>{};}
async function enter(joining){try{const name=$('#name').value.trim(),code=$('#code').value.trim().toUpperCase();session=await api(joining?`/api/${code}/join`:'/api/create',{name});sessionStorage.setItem('modern-art-seat',JSON.stringify(session));demo=false;clearTimeout(botTimer);socket?.close();connect();}catch(e){notify(e.message);}}
function render(){
 const s=state,me=s.players[s.me],a=s.auction,myId=me?.id,active=s.waiting===myId;
 $('#roomBar').innerHTML=`<span class="room-label">${demo?'<span class="demo-badge">INTERACTIVE DEMO</span>':`ROOM <b>${esc(s.code)}</b>`} · ${demo?'Try a bid, then explore each auction method.':`${s.players.length}/5 collectors · Share this room code`}</span>${demo?'<button id="method" class="quiet">Try next auction</button>':'<span id="connection">'+(socket?.readyState===1?'Connected':'Connecting')+'</span>'}<button id="roomToggle" class="quiet">${demo?'Play with friends':'Room controls'}</button><div id="roomForms" class="room-forms" hidden><input id="name" maxlength="20" placeholder="Your name" aria-label="Your name"><input id="code" maxlength="4" placeholder="Room code" aria-label="Room code"><button id="createRoom">Create table</button><button id="joinRoom">Join table</button>${demo?'':'<button id="leaveRoom">Leave seat</button>'}</div>`;
 $('#roomToggle').onclick=()=>{$('#roomForms').hidden=!$('#roomForms').hidden;};$('#createRoom').onclick=()=>enter(false);$('#joinRoom').onclick=()=>enter(true);if($('#method'))$('#method').onclick=()=>demoFixture(['open','once','hidden','fixed','double'][++method%5]);if($('#leaveRoom'))$('#leaveRoom').onclick=()=>{sessionStorage.removeItem('modern-art-seat');socket?.close();demoFixture();};
 $('#roster').innerHTML='<h3>Museums</h3>'+s.players.map((p,i)=>`<div class="player ${s.waiting===p.id?'active':''}"><span class="avatar" style="background:${COLORS[i]};color:#172a2a">${esc(p.name[0])}</span><b>${esc(p.name)}${i===s.me?' · You':''}</b><small>${s.phase==='lobby'?'Waiting for the sale':`${p.handCount} works in hand · ${p.collection.length} owned`}</small><em>${p.cash===null?'Cash private':p.cash+'M'}</em><div class="mini-collection">${p.collection.map(c=>`<button class="collection-card" data-inspect="${c.id}" style="--c:${COLORS[c.artist]}" aria-label="Inspect ${esc(artworkFor(c).title)}, ${NAMES[c.type]}">${cardContents(c,{compact:true})}</button>`).join('')}</div></div>`).join('');
 $('#season').textContent=s.phase==='lobby'?'3–5 players':s.phase==='over'?'Sale complete':`SEASON ${s.round} OF 4`;
 $('#galleryTitle').textContent=({atrium:'The sculpture atrium',vault:'After hours at the vault',salon:'The evening sale',comic:'A very playful collection',desk:'At the curator’s desk'})[style];
 $('#artWall').innerHTML=ARTISTS.map((name,i)=>`<div class="wall-work" style="--tilt:${i%2?2:-2}deg"><div class="wall-frame" style="background:${COLORS[i]}">${picture({artist:i,id:`${i}-open-0`})}${auctionSymbol('open',true)}</div><p><strong>${name}</strong><span>${12+i} different artworks</span></p></div>`).join('');
 $('#market').innerHTML=ARTISTS.map((name,i)=>{const old=s.values.reduce((n,r)=>n+r[i],0);return `<div class="artist" style="--c:${COLORS[i]}"><b>${name}</b><strong>${s.counts[i]}<small>works this season</small></strong><div class="seasons">${Array.from({length:4},(_,j)=>`<i class="${s.values[j]?.[i]?'scored':''}">${s.values[j]?.[i]??'·'}</i>`).join('')}</div><small>${old}M value history</small></div>`;}).join('');
 $('#log').innerHTML=s.log.slice().reverse().map(l=>`<li>${esc(l.text)}</li>`).join('')||'<li>The collection awaits its first offer.</li>';
 let controls='',heading='',description='';
 if(s.phase==='lobby'){heading='Gather your collectors';description='The base game is ready. Invite three to five players. Choose the youngest collector to open the sale.';if(s.host===myId)controls=`<select id="first" aria-label="First auctioneer">${s.players.map((p,i)=>`<option value="${i}">${esc(p.name)} starts</option>`)}</select><button class="primary" id="start" ${s.players.length<3?'disabled':''}>Begin the sale</button>`;}
 else if(s.phase==='offer'){heading=active?'Your museum has the gavel':`${esc(s.players[s.turn].name)} has the gavel`;description=active?'Select a work from your catalogue, then offer it for auction.':'The next auction begins when the auctioneer offers a work.';if(active)controls='<button id="offer" class="primary" '+(!selected?'disabled':'')+'>Offer selected work</button>';}
 else if(s.phase==='over'){heading='The market has closed';description='Winning museum'+(s.winners.length>1?'s':'')+': '+s.players.filter(p=>s.winners.includes(p.id)).map(p=>esc(p.name)).join(', ');if(s.host===myId)controls='<button id="restart">New game</button>';}
 else if(s.phase==='double'){heading='One artist. Two works.';description=`${esc(s.players[a.candidate].name)} may add a non-double work by ${ARTISTS[a.cards[0].artist]}. The contributor becomes auctioneer.`;if(active)controls='<button class="primary" id="add" '+(!selected?'disabled':'')+'>Add selected work</button><button id="pass">Decline</button>';}
 else if(s.phase==='price'){heading='Name your price';description=`${esc(s.players[a.seller].name)} must be able to afford the price. If nobody buys, the auctioneer pays the bank.`;if(active)controls='<input id="amount" type="number" min="0" step="1" value="16" aria-label="Price in millions"><button class="primary" id="price">Set price</button>';}
 else{heading=NAMES[s.phase];const seller=esc(s.players[a.seller].name);description=s.phase==='hidden'?`${seller} offers the lot. Each museum locks one secret bid. All bids reveal together.`:s.phase==='fixed'?`${seller} asks ${a.price}M. ${esc(s.players[a.order[a.cursor]].name)} has first refusal.`:s.phase==='once'?`${seller} offers the lot. ${esc(s.players[a.order[a.cursor]].name)} may raise or pass. The auctioneer acts last.`:`${seller} offers the lot. Raise in any order. Every raise resets the passes.`;
 const canBid=s.phase==='open'||s.phase==='hidden'&&a.myBid===undefined||s.phase==='once'&&active;
 if(canBid)controls=`<input id="amount" type="number" min="${s.phase==='hidden'?0:a.high+1}" max="${me.cash}" step="1" value="${s.phase==='hidden'?12:a.high+1}" aria-label="Bid in millions"><button id="bid" class="primary">${s.phase==='hidden'?'Lock secret bid':'Raise bid'}</button>`;
 if(s.phase==='open'&&!a.passed.includes(s.me)||s.phase==='once'&&active)controls+='<button id="pass">Pass for now</button>';
 if(s.phase==='fixed'&&active)controls=`<button id="buy" class="primary" ${me.cash<a.price?'disabled':''}>Buy for ${a.price}M</button><button id="pass">Pass</button>`;
 if(s.phase==='hidden'&&a.myBid!==undefined)controls=`<span>Your bid of ${a.myBid}M is locked. ${a.submitted.length}/${s.players.length} ready.</span>`;
 }
 $('#auction').classList.toggle('has-double',a?.cards.length===2);
 $('#auction').innerHTML=`<div class="auction-lots">${a?a.cards.map(c=>card(c)).join(''):'<div class="lot empty-lot"><div class="picture" style="height:100%;background:#e6ddc8;font:45px Georgia">M<span style="color:#ac784c">A</span></div></div>'}</div><div class="auction-copy"><span class="eyebrow">${a?`LOT · ${ARTISTS[a.cards[0].artist]}`:'THE AUCTION ROOM'}</span><h3>${heading}</h3>${a&&['open','once'].includes(s.phase)?`<div class="current-bid">${a.high}M <span style="font:12px sans-serif">${a.high?'held by '+esc(s.players[a.winner].name):'No bids yet'}</span></div>`:''}<p>${description}</p><div class="controls">${controls}</div></div>`;
 const available=s.phase==='offer'&&s.turn===s.me||s.phase==='double'&&a.candidate===s.me;
 $('#handTitle').textContent=me?`${me.cash??'—'}M behind your screen`:'Works to offer';
 $('#hand').innerHTML=(me?.hand??[]).map(c=>`<button class="hand-card ${c.id===selected?'selected':''}" data-card="${c.id}" data-card-face="${c.id}" style="--c:${COLORS[c.artist]}" aria-label="${esc(artworkFor(c).title)}, ${esc(ARTISTS[c.artist])}, ${NAMES[c.type]}" ${!available?'disabled':''}>${cardContents(c)}</button>`).join('')||'<p>Your private catalogue arrives when the game starts.</p>';
 document.querySelectorAll('[data-card]').forEach(b=>b.onclick=()=>{selected=b.dataset.card;render();});
 document.querySelectorAll('[data-inspect]').forEach(button=>button.onclick=()=>showArtwork(button.dataset.inspect));
 for(const name of ['offer','add','pass','bid','price','buy','restart'])if($('#'+name))$('#'+name).onclick=()=>send({type:name,card:selected,amount:Number($('#amount')?.value)});
 if($('#start'))$('#start').onclick=()=>send({type:'start',first:Number($('#first').value)});
}
$('#rulesBtn').onclick=()=>$('#rules').showModal();$('#closeRules').onclick=()=>$('#rules').close();
$('#auctionLegend').innerHTML=Object.entries(AUCTION_SYMBOLS).map(([type,symbol])=>`<span>${auctionSymbol(type)}<small>${symbol.meaning}</small></span>`).join('');
function showArtwork(id){
 const artwork=ARTWORKS.find(art=>art.id===id);
 $('#artworkDetail').innerHTML=cardFace(artwork,'detail-card')+`<p>${AUCTION_SYMBOLS[artwork.type].meaning}.</p>`;
 $('#artworkDialog').showModal();
}
function renderCatalogue(){
 const value=$('#catalogArtist').value;
 const selectedArt=ARTWORKS.filter(art=>value==='all'||art.artist===Number(value));
 $('#catalogCount').textContent=`${selectedArt.length} different artworks`;
 $('#catalogGrid').innerHTML=selectedArt.map(art=>`<button class="catalog-card" data-inspect="${art.id}" data-card-face="${art.id}" style="--c:${COLORS[art.artist]}" aria-label="Inspect ${esc(art.title)}, ${NAMES[art.type]}">${cardContents(art)}</button>`).join('');
 $('#catalogGrid').querySelectorAll('[data-inspect]').forEach(button=>button.onclick=()=>showArtwork(button.dataset.inspect));
}
$('#catalogArtist').innerHTML='<option value="all">All five collections</option>'+ARTISTS.map((name,index)=>`<option value="${index}">${name}</option>`).join('');
$('#catalogArtist').onchange=renderCatalogue;
$('#catalogBtn').onclick=()=>{renderCatalogue();$('#catalogDialog').showModal();};
$('#closeCatalog').onclick=()=>$('#catalogDialog').close();
$('#closeArtwork').onclick=()=>$('#artworkDialog').close();
demoFixture();
try{const saved=JSON.parse(sessionStorage.getItem('modern-art-seat'));if(saved?.token){api(`/api/${saved.code}/resume`,{token:saved.token}).then(b=>{session=b;demo=false;clearTimeout(botTimer);connect();}).catch(()=>sessionStorage.removeItem('modern-art-seat'));}}catch{}
if(['atrium','vault'].includes(style))import('./scene.js').then(m=>m.startScene(style)).catch(e=>{console.error(e);$('#scene').style.display='none';$('#artWall').style.display='flex';$('#orbitHint').textContent='3D unavailable. Showing the full collection in 2D.';});
