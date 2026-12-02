import { RULESET, rulesFor, rulesSummary, ruleSummaryParts, nudgeTargets, planReceivedPlanting } from './rules.js?v=28';
import { BEANS, beanTypes } from './beans.js';
const $=id=>document.getElementById(id),app=$('app');
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let state=null,token=null,code=null,socket=null,reconnect=null,ping=null,retry=0,online=false,busy=false;
let lastReminder=null,lastCelebration=null,resultKey=null,viewingFinal=false,turnReveals={key:null,ids:[]};
// Optional theme hooks; a skin module fills these in when it is active.
const skin={};
let tableTab='talk',tradeOpen=false,acceptOffer=null,clockState=null,serverOffset=0;
let phaseHelperOpen=true,turnOrderOpen=true,nudgeTarget=null,skipTarget=null,drag=null,suppressCardClick=false;
const unreadTabs=new Set();
const phases=['Plant from hand','Reveal & trade','Plant new beans','Draw beans'];
const phaseIndex={hand:0,reveal:1,trade:1,plant:2,draw:3};
let selected=new Set(),wanted=[],target='',chosenPending=null,tab=new URLSearchParams(location.search).has('room')?'join':'create';
const stored=()=>{try{return JSON.parse(localStorage.getItem('bean-table-seats')||'{}');}catch{return {};}};
const saveSeat=(room,t,name)=>{const s=stored();s[room]={token:t,name};localStorage.setItem('bean-table-seats',JSON.stringify(s));sessionStorage.setItem('bean-table-seat-'+room,t);};
function forgetSeat(room,key){
  const seats=stored();if(seats[room]?.token===key){delete seats[room];localStorage.setItem('bean-table-seats',JSON.stringify(seats));}
  if(sessionStorage.getItem('bean-table-seat-'+room)===key)sessionStorage.removeItem('bean-table-seat-'+room);
}
let checkingSeats=false;
async function pruneSavedSeats(){
  if(state||checkingSeats)return;checkingSeats=true;
  try {await Promise.all(Object.entries(stored()).map(async([room,seat])=>{
    try {
      const res=await fetch(`/api/rooms/${room}/state`,{headers:{Authorization:`Bearer ${seat.token}`}});
      const data=await res.json();
      if(!res.ok&&['Room not found or expired.','Invalid session. Rejoin from the lobby.'].includes(data.error)){
        forgetSeat(room,seat.token);
        if(!state&&!stored()[room])document.querySelectorAll('[data-resume]').forEach(b=>{if(b.dataset.resume===room)b.remove();});
      }
    }catch{} // Keep seats on temporary network/server failures.
  }));if(!state&&!Object.keys(stored()).length)$('saved-seats')?.remove();}
  finally{checkingSeats=false;}
}
function toast(message,duration=6000){$('toast').textContent=message;$('toast').style.display='block';clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('toast').style.display='none',duration);}
function art(type,cls=''){const i=BEANS[type].art;return `<span class="art ${cls}" data-bean="${esc(type)}" style="background-position:${(i%4)*100/3}% ${Math.floor(i/4)*50}%" role="img" aria-label="Cartoon ${esc(BEANS[type].name)}"></span>`;}
function card(c,{zone='',order=null,required=false,plantable=false,request=false,marketAvailable=false}={}) {
  const b=BEANS[c.type],sel=selected.has(c.id)||chosenPending===c.id,tag=zone||request?'button':'div';
  const orderClass=order===0?' hand-front':order===1?' hand-next':'';
  return `<${tag} class="bean-card ${sel?'selected':''}${orderClass}${required?' must-plant':''}${marketAvailable?' market-available':''}" style="--bean-color:${b.color}" ${zone?`type="button" data-card="${esc(c.id)}" data-zone="${zone}" aria-pressed="${sel}"`:''} ${plantable?'data-drag-plant':''} ${request?`type="button" data-want-plus="${esc(c.type)}" ${wanted.length>=160?'disabled':''}`:''} ${marketAvailable?'title="Currently on the market"':''} aria-label="${request?'Request ':''}${esc(b.name)}, ${b.count} in full bean set.${marketAvailable?' Currently on the market.':''} ${b.thresholds.map(([n,v])=>`${n} beans for ${v} gold`).join('; ')}"><span class="card-top">${esc(b.name)}<b>${b.count}</b></span>${art(c.type,'card-art')}<span class="meter">${b.thresholds.map(([n,v])=>`<span><b>${n}</b><i>${v} ${coin()}</i></span>`).join('')}</span></${tag}>`;
}
function coin(){return '<span class="coin-icon" aria-hidden="true">●</span>';}
function beanCount(count){return `${count} ${count===1?'bean':'beans'}`;}
function miniBeans(types,remove='',emptyLabel='No beans · gift'){
  if(!types.length)return `<span class="gift-empty">${esc(emptyLabel)}</span>`;
  return `<div class="trade-beans">${types.map((item,i)=>{
    const t=item.type??item, tag=remove?'button':'div';
    return `<${tag} class="trade-bean" ${remove?`type="button" data-remove-${remove}="${remove==='give'?esc(item.id):i}" aria-label="Remove ${esc(BEANS[t].name)} from offer"`:''} title="${esc(BEANS[t].name)}">${art(t,'trade-art')}<span>${esc(BEANS[t].name)}</span>${remove?'<b aria-hidden="true">×</b>':''}</${tag}>`;
  }).join('')}</div>`;
}
function beanometer(f){
  return `<div class="field-meter" aria-label="Harvest values">${BEANS[f.type].thresholds.map(([n,v])=>`<span class="${f.count>=n?'reached':''}" title="${n} beans earn ${v} gold"><b>${n}</b><i>${v} ${coin()}</i></span>`).join('')}</div>`;
}
function fieldTooltip(field,id,index){
  return `<div class="field-tooltip" id="${id}" role="tooltip">
    <strong>${esc(BEANS[field.type].name)}</strong>
    <span>Field ${index+1} · ${beanCount(field.count)} · Worth ${field.value} gold now</span>
    ${beanometer(field)}
    ${fieldOutlook(field)}
  </div>`;
}
function fieldOutlook(field){
  const next=BEANS[field.type].thresholds.find(([n])=>n>field.count);
  const toDiscard=field.count-field.value;
  return `<span class="field-outlook">${next?`${beanCount(next[0]-field.count)} more for ${next[1]} gold`:'Top payout reached'} · Harvest now: ${field.value} gold, ${beanCount(toDiscard)} to discard</span>`;
}
function scatterBeans(count,width,height,seed){
  if(!count||width<=0||height<=0)return [];
  let hash=2166136261;
  for(const character of seed)hash=Math.imul(hash^character.codePointAt(0),16777619);
  const random=()=>{
    hash=(Math.imul(hash,1664525)+1013904223)>>>0;
    return hash/4294967296;
  };

  let columns=1,rows=count,best=0;
  for(let cols=1;cols<=count;cols++){
    const nextRows=Math.ceil(count/cols),space=Math.min(width/cols,height/nextRows);
    if(space>best){columns=cols;rows=nextRows;best=space;}
  }
  const cellWidth=width/columns,cellHeight=height/rows,gap=Math.min(4,best*.12);
  const slots=Array.from({length:columns*rows},(_,i)=>i);
  return Array.from({length:count},(_,i)=>{
    // Each bean stays inside its own randomly chosen slot, including its transparent edges.
    const j=i+Math.floor(random()*(slots.length-i));
    [slots[i],slots[j]]=[slots[j],slots[i]];
    const size=Math.min(75,best-gap)*(.79+random()*.21);
    const x=slots[i]%columns*cellWidth+gap/2+random()*(cellWidth-gap-size);
    const y=Math.floor(slots[i]/columns)*cellHeight+gap/2+random()*(cellHeight-gap-size);
    return {size,x,y};
  });
}
let fieldObserver=null;
function fitFields(){
  fieldObserver?.disconnect();
  const fit=plot=>{
    const positions=scatterBeans(plot.children.length,plot.clientWidth,plot.clientHeight,plot.dataset.plotKey);
    positions.forEach(({size,x,y},i)=>{
      Object.assign(plot.children[i].style,{width:size+'px',height:size+'px',left:x+'px',top:y+'px'});
    });
    plot.style.visibility='visible';
  };
  fieldObserver=new ResizeObserver(entries=>entries.forEach(e=>fit(e.target)));
  document.querySelectorAll('.planted-rows[data-plot-key]').forEach(plot=>{fit(plot);fieldObserver.observe(plot);});
}
function clearFieldPaper(image){
  const {data,width,height}=image;
  const queue=new Int32Array(width*height);
  let head=0,tail=0;
  const clear=index=>{
    const offset=index*4,r=data[offset],g=data[offset+1],b=data[offset+2];
    if(!data[offset+3]||r<232||g<217||b<194||r-g>21||g-b>34)return;
    data[offset+3]=0;
    queue[tail++]=index;
  };
  // Key only paper connected to the atlas perimeter so bright details inside a bean stay opaque.
  for(let x=0;x<width;x++){clear(x);clear((height-1)*width+x);}
  for(let y=1;y<height-1;y++){clear(y*width);clear(y*width+width-1);}
  while(head<tail){
    const index=queue[head++],x=index%width;
    if(x>0)clear(index-1);
    if(x<width-1)clear(index+1);
    if(index>=width)clear(index-width);
    if(index<width*(height-1))clear(index+width);
  }
}
async function loadPlantedArtwork(){
  try{
    const atlas=new Image();
    atlas.src='/assets/beans.png';
    await atlas.decode();
    const canvas=document.createElement('canvas');
    canvas.width=768;canvas.height=576;
    const ctx=canvas.getContext('2d');
    ctx.drawImage(atlas,0,0,canvas.width,canvas.height);
    const image=ctx.getImageData(0,0,canvas.width,canvas.height);
    clearFieldPaper(image);
    ctx.putImageData(image,0,0);
    document.documentElement.style.setProperty('--planted-atlas','url("'+canvas.toDataURL('image/png')+'")');
  }catch{}
}
function fieldScene(f,own=false,key=''){
  const planted=f.type&&f.count;
  const seed=esc([state?.game?.id,key,f.type,f.count].join(':'));
  const scene=`<div class="${own?'owner-plot-stage':'field-scene planted-field'}" role="img" aria-label="${f.count} ${f.type?esc(BEANS[f.type].name):'beans'} planted">${planted?`<div class="planted-rows" data-plot-key="${seed}">${Array.from({length:f.count},()=>`<span class="planted-bean" data-bean-type="${esc(f.type)}"><span class="bean-pillow" aria-hidden="true"></span><span class="planted-figure">${art(f.type,'planted-art')}<span class="bean-sleep-mask" aria-hidden="true"></span><span class="bean-blanket" aria-hidden="true"></span></span></span>`).join('')}</div>`:'<span class="empty-plot">Empty field</span>'}</div>`;
  return scene+(!own&&planted?`<div class="planted-label">${esc(BEANS[f.type].name)} · ${beanCount(f.count)}</div><div class="field-value">Now: ${f.value} ${coin()} gold</div>`:'');
}
function opponentField(field,player,index){
  const id=`opponent-field-${esc(player.id)}-${index}`;
  const planted=field.type&&field.count;
  return `<div class="mini-field${planted?' has-field-tooltip':''}" ${planted?`tabindex="0" aria-describedby="${id}"`:''}>${fieldScene(field,false,id)}${planted?fieldTooltip(field,id,index):''}</div>`;
}
function discardPile(g){return `<div class="discard-pile" aria-label="Discard pile: ${beanCount(g.discardCount)}">${g.discardTop?card({type:g.discardTop}):'<div class="empty-discard">Empty</div>'}</div>`;}
function beanReference(types=Object.keys(BEANS)){return `<div class="bean-reference-grid">${types.map(type=>card({type})).join('')}</div>`;}
function wallet(me){
  return `<section class="panel wallet"><div class="section-title"><h3>Your coins</h3><span><b>${me.gold} gold</b> · private until game end</span></div><div class="coin-cards" role="img" aria-label="${me.gold} gold, one per coin">${Array.from({length:me.gold},(_,i)=>`<span class="coin-card" title="Coin ${i+1}" aria-hidden="true">${coin()}</span>`).join('')}</div></section>`;
}
function playerChooser(id,label,targets,selected){
  return targets.length>1?`<select id="${id}" aria-label="${label}">${targets.map(p=>`<option value="${esc(p.id)}" ${p===selected?'selected':''}>${esc(p.name)}</option>`).join('')}</select>`:'';
}
function connectedVoters(votes){
  return (votes??[]).filter(id=>state.players.some(p=>p.id===id&&p.online));
}
function skipVoters(g,id){
  const votes=g.phase==='plant'?state.votes?.plantSkip?.[id]:state.votes?.skip;
  return connectedVoters(votes);
}
function tableControls(g){
  if(g.phase==='finished')return '';
  const active=g.players[g.active];
  const targets=nudgeTargets(g,state.you);
  const recipient=targets.find(p=>p.id===nudgeTarget)??targets[0];
  nudgeTarget=recipient?.id??null;
  const planting=g.phase==='plant';
  const skipPlayer=planting?(targets.find(p=>p.id===skipTarget)??targets[0]):active;
  skipTarget=planting?skipPlayer?.id??null:null;
  const skip=skipVoters(g,skipPlayer?.id),draw=connectedVoters(state.votes?.draw);
  const connected=state.players.filter(p=>p.online).length;
  const needed=state.majority??Math.floor(connected/2)+1;
  const skipLabel=skip.includes(state.you)?'Withdraw skip vote':skipPlayer?`Skip ${playerName(skipPlayer)}’s ${planting?'planting':'turn'}`:'Skip planting';
  return `<section class="panel table-controls"><h3>Table controls</h3>
    <p class="helper">Skip voting and drawing need ${needed} of ${connected} connected players. Skip voting is always open when this player is disconnected.</p>
    <div class="nudge-controls">${planting?playerChooser('skip-target','Player to skip',targets,skipPlayer):''}<button class="wide" data-vote="skip" data-skip-target="${esc(skipPlayer?.id??'')}" ${!skipPlayer||state.autoTurn&&!planting?'disabled':''}>${skipLabel} · ${skip.length}/${needed}</button></div>
    <button class="wide" data-vote="draw" ${online?'':'disabled'}>${draw.includes(state.you)?'Withdraw draw vote':'Vote to end as a draw'} · ${draw.length}/${needed}</button>
    <div class="nudge-controls">${playerChooser('nudge-target','Player to nudge',targets,recipient)}<button class="wide" id="remind-turn" ${recipient?`data-nudge-target="${esc(recipient.id)}"`:'disabled'}>Nudge${recipient?` ${playerName(recipient)}`:''}</button></div>
    <p class="helper" id="skip-timer" hidden></p>
    <p class="helper" id="nudge-timer" hidden></p></section>`;
}
function turnSteps(){
  return `<ol>
    <li><strong>Plant from hand</strong> — Plant the leftmost bean, then optionally the next. Skip only if your hand is empty. Keep your hand in order. Each field holds one bean type, and you can grow the same type in more than one field.</li>
    <li><strong>Reveal and trade</strong> — Reveal two beans. Every trade involves the active player. Offer beans from any hand position. The active player can also offer revealed beans. Planted and received beans stay out of trades. Both sides must agree, including for gifts. You can decline, withdraw, revise, and resend offers.</li>
    <li><strong>Plant new beans</strong> — Plant every received bean and untraded revealed bean in any order. These beans must go straight into fields. Everyone must finish planting before drawing.</li>
    <li><strong>Draw</strong> — In Base, the active player draws three. In Expansion, everyone draws one clockwise, starting with the active player. Add new beans to the back of your hand in draw order.</li>
  </ol>`;
}
function reminders(open=false){
  const settings=state?.settings;
  const rules=settings?rulesFor(settings.mode,settings.seats):null;
  const ending=rules?`This game ends after ${rules.deckPasses} deck passes.`:'The deck runs for three passes, or two in a three-player Expansion game.';
  return `<details class="panel rules-reminders" id="quick-turn-reminders" ${open?'open':''}><summary>Quick turn reminders</summary>
    ${turnSteps()}
    <p><strong>Most coins win.</strong> ${ending} If the final bean is revealed for trade, finish trading and planting before scoring. If it is drawn in the draw phase, score immediately. Ties go to the player farthest clockwise from the starting player.</p>
    <p>${rules?'Beans in this game.':'Beans by type.'} Each card shows how many copies are in the deck and how many planted beans earn each payout.</p>
    ${beanReference(rules?.types)}</details>`;
}
function roomFooter(){
  const {mode,seats}=state.settings,{setup,turn}=ruleSummaryParts(mode,seats);
  return `<footer class="status-footer"><span>Saved automatically · ${esc(turn)}</span><span class="status-footer-setup">${esc(setup)} · 2017</span></footer>`;
}
function footer(){return '<footer class="footer"><span>An unofficial, private Bohnanza adaptation. AI assisted creation and art.</span><span>Rules: Rio Grande · Version 5.0 · 2017</span></footer>';}
function landing(){
  fieldObserver?.disconnect();
  state=null;online=false;tradeOpen=false;tableTab='talk';$('room-toolbar').innerHTML='';$('trade-dialog').close();
  const presets=stored(),room=new URLSearchParams(location.search).get('room')||'';
  app.innerHTML=`<section class="landing"><div class="intro"><div class="eyebrow">A Bohnanza Copy</div><h1>Good beans.<br>Great company.</h1><p>Plant a little, bargain a lot. Gather your friends around a private table and turn a handful of beans into a small fortune.</p><div class="hero-cards">${['blue','garden','chili'].map(type=>card({type})).join('')}</div><div class="intro-foot"><div><strong>3–7 friends</strong>with optional expansion</div><div><strong>45 minutes</strong>Average time per game</div><div><strong>1.67</strong>BGG weight</div></div></div><section class="panel"><div class="tabs"><button data-tab="create" class="${tab==='create'?'active':''}">Create a table</button><button data-tab="join" class="${tab==='join'?'active':''}">Join friends</button></div><h2>${tab==='create'?'Pull up a chair.':'Your seat is waiting.'}</h2><p class="muted">${tab==='create'?'Set the table. We’ll take care of the beans.':'Enter your invitation and take your place.'}</p><form id="room-form"><label for="player-name">Your name</label><input id="player-name" maxlength="24" autocomplete="nickname" placeholder="What should we call you?" required>${tab==='create'?'':`<label for="room-code">Room code</label><input id="room-code" value="${esc(room)}" placeholder="Enter 4 letters, e.g. BEAN" maxlength="20" required autocapitalize="characters" spellcheck="false">`}<label for="room-password">Room password (optional)</label><input id="room-password" type="password" autocomplete="${tab==='create'?'new-password':'current-password'}" placeholder="Leave blank for no password"><p class="helper">${tab==='create'?'No password length or character rules. Leave blank for a link-only room; anyone with its link can join. Share a password separately if you set one.':'If the host set a password, enter it exactly. Otherwise leave this blank.'}</p><button class="wide primary" type="submit">${tab==='create'?'Create private table':'Join the table'} →</button><p id="form-error" class="error" hidden></p></form>${Object.keys(presets).length?`<div class="saved" id="saved-seats"><div class="eyebrow">YOUR SAVED SEATS</div>${Object.entries(presets).map(([r,s])=>`<button class="quiet small" data-resume="${r}">${esc(s.name)} · ${r.slice(0,6)} ↗</button>`).join('')}</div>`:''}</section></section>${reminders()}${footer()}`;
  pruneSavedSeats();
  document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;landing();});
  document.querySelectorAll('[data-resume]').forEach(b=>b.onclick=()=>restore(b.dataset.resume,presets[b.dataset.resume].token));
  $('room-form').onsubmit=async e=>{
    e.preventDefault();const button=e.target.querySelector('button[type=submit]');button.disabled=true;$('form-error').hidden=true;
    try {
      const name=$('player-name').value.trim(),password=$('room-password').value;
      const room=$('room-code')?.value.trim().toUpperCase();
      const result=await request(tab==='create'?'/api/create':`/api/rooms/${room}/join`,{name,password,...(tab==='create'?{settings:{ruleset:RULESET,mode:'base',seats:4}}:{})});
      token=result.token;code=result.code;state=result.state;saveSeat(code,token,name);history.replaceState(null,'',`/?room=${code}`);render();connect();
    }catch(err){$('form-error').textContent=err.message;$('form-error').hidden=false;button.disabled=false;}
  };
}
async function request(path,data,auth=false) {
  const headers={'Content-Type':'application/json'};if(auth)headers.Authorization=`Bearer ${token}`;
  const res=await fetch(path,{method:data===undefined?'GET':'POST',headers,body:data===undefined?undefined:JSON.stringify(data)});
  let b;try{b=await res.json();}catch{throw Error('The server could not respond. Check your connection and try again.');}
  if(!res.ok)throw Error(res.status>=500?'The server had a temporary problem. Please try again.':b.error||'Request failed.');return b;
}
async function restore(room,key) {
  try {
    if(!/^(?:[A-Z]{4}|[A-F0-9]{20})$/.test(room))throw Error('Enter a four-letter room code (older 20-character codes also work).');
    code=room;token=key;state=(await request(`/api/rooms/${code}/state`,undefined,true)).state;
    saveSeat(code,token,state.players.find(p=>p.id===state.you)?.name||'Player');history.replaceState(null,'',`/?room=${code}`);render();connect();
  } catch(e){state=null;if(['Room not found or expired.','Invalid session. Rejoin from the lobby.'].includes(e.message)){forgetSeat(room,key);landing();}toast(e.message);}
}
function receiveState(next,connectionChanged=false){
  const previous=state;
  if(previous&&(next.revision<previous.revision||
    next.revision===previous.revision&&next.serverNow<previous.serverNow))return;
  const newChat=previous?.chat.at(-1)?.id!==next.chat.at(-1)?.id;
  const samePresence=previous?.players.length===next.players.length&&
    next.players.every((p,i)=>p.id===previous.players[i].id&&p.online===previous.players[i].online);
  if(!connectionChanged&&previous?.revision===next.revision&&!newChat&&samePresence){
    state=next;
    return;
  }
  const g=next.game,old=previous?.game;
  if(!g||!old||g.id!==old.id){
    unreadTabs.clear();
  }else{
    const updates={
      talk:newChat,
      log:JSON.stringify(g)!==JSON.stringify(old)||JSON.stringify(next.marketKept)!==JSON.stringify(previous.marketKept),
      controls:next.voteSequence!==previous.voteSequence||JSON.stringify(next.votes)!==JSON.stringify(previous.votes)
    };
    for(const [id,updated] of Object.entries(updates))if(updated&&id!==tableTab)unreadTabs.add(id);
  }
  soundForUpdate(previous,next);
  trackReveals(next.game);
  skin.beforeRender?.(previous,next);
  state=next;
  render();
  skin.afterUpdate?.(previous,next);
}
function connect() {
  clearTimeout(reconnect);clearInterval(ping);if(socket){socket.onclose=null;socket.close();}
  socket=new WebSocket(`${location.protocol==='https:'?'wss:':'ws:'}//${location.host}/api/rooms/${code}/socket`,['bean-table',token]);
  socket.onopen=()=>{socket.send(JSON.stringify({type:'ping'}));};
  socket.onmessage=e=>{
    let msg;try{msg=JSON.parse(e.data);}catch{return;}
    if(msg.type==='state'){const reconnected=!online;online=true;retry=0;receiveState(msg.state,reconnected);}
  };
  socket.onclose=e=>{
    online=false;clearInterval(ping);if(state)render();
    if(e.code===1008){toast('Your room may have closed or your seat was removed. Return home to restore a saved seat or create a new room.');return;}
    reconnect=setTimeout(connect,Math.min(1000*2**retry++,10000));
  };
  socket.onerror=()=>{};
  ping=setInterval(()=>{if(socket?.readyState===WebSocket.OPEN)socket.send(JSON.stringify({type:'ping'}));},30000);
}
async function action(a) {
  if(busy||!state)return;busy=true;
  const room=code,key=token,stillHere=()=>state&&code===room&&token===key;
  try {
    const res=await request(`/api/rooms/${room}/action`,{id:crypto.randomUUID(),revision:state.revision,action:a},true);
    if(!stillHere())return;
    receiveState(res.state);
    return true;
  }catch(e){
    if(!stillHere())return;
    toast(e.message);
    try{
      const res=await request(`/api/rooms/${room}/state`,undefined,true);
      if(stillHere())receiveState(res.state);
    }catch{}
  }
  finally{busy=false;}
}
function playerColor(id){return state?.players.find(p=>p.id===id)?.color??'#318fd3';}
function playerName(p,showFullName=false){
  const name=esc(p?.name??'Player');
  return `<span class="player-name" style="--player-color:${esc(playerColor(p?.id))}"${showFullName?` title="${name}"`:''}>${name}</span>`;
}
function header(){
  return `${online?'':'<span class="connection bad">Reconnecting…</span>'}${state.game?'<time id="game-clock" aria-label="Elapsed game time">00:00:00</time>':''}<b class="room-code">${esc(code)}</b><button class="quiet small" id="invite">Copy invite link ↗</button>`;
}
function chat(){return `<section class="panel table-talk"><h3>Chat</h3><div class="chat-list" id="chat-list">${state.chat.length?state.chat.map(m=>`<p style="--player-color:${esc(m.color??state.players.find(p=>p.id===m.player)?.color??'#888888')}"><b>${playerName({id:m.player,name:m.name})}:</b> ${esc(m.text)}</p>`).join(''):'<p class="muted">Say hello to your table.</p>'}</div><form id="chat-form" class="chat-form"><input id="chat-message" aria-label="Message to room" placeholder="Make your pitch…" maxlength="400" autocomplete="off" required><button type="submit" aria-label="Send chat">↑</button></form></section>`;}
function sloganName(p){const slogan=state.players.find(q=>q.id===p.id)?.slogan;return `${playerName(p)}${slogan?` <span class="player-slogan">· ${esc(slogan)}</span>`:''}`;}
function sloganEditor(){return `<form id="slogan-form" class="slogan-inline"><input id="slogan-input" aria-label="Your slogan, up to 50 characters" maxlength="50" value="${esc(state.players.find(p=>p.id===state.you)?.slogan??'')}" placeholder="Your slogan…"><button class="quiet small" type="submit" aria-label="Update slogan" title="Update slogan">↻</button></form>`;}
function tableBox(g){
  const entries=g.logEntries??g.log.map(text=>({text}));
  return `<section class="panel table-box" data-pane="${tableTab}"><div class="table-tabs" role="tablist" aria-label="Table activity">${[['talk','Chat'],['log','Game state'],['controls','Controls']].map(([id,label])=>`<button type="button" role="tab" id="tab-${id}" aria-controls="panel-${id}" aria-selected="${tableTab===id}" data-table-tab="${id}">${label}${tableTab!==id&&unreadTabs.has(id)?'<span class="tab-dot" role="img" aria-label="New activity"></span>':''}</button>`).join('')}</div><div class="table-pane" role="tabpanel" id="panel-talk" aria-labelledby="tab-talk" ${tableTab==='talk'?'':'hidden'}>${chat()}</div><div class="table-pane" role="tabpanel" id="panel-log" aria-labelledby="tab-log" ${tableTab==='log'?'':'hidden'}><div class="log">${[...entries].reverse().map(e=>`<p style="--player-color:${esc(state.players.find(p=>p.id===e.actor)?.color??'#888888')}">${logText(e.text)}${e.gold>0?` ${coin()}`:''}</p>`).join('')}</div></div><div class="table-pane" role="tabpanel" id="panel-controls" aria-labelledby="tab-controls" ${tableTab==='controls'?'':'hidden'}>${tableControls(g)}</div></section>`;
}
function phaseHelper(g,active){
  const current=phaseIndex[g.phase];
  return `<details class="panel phase-helper" id="phase-helper" ${phaseHelperOpen?'open':''}><summary><span>Turn phases</span><span class="phase-active">${current===undefined?'Game finished':playerName(active)}</span></summary><ol>${phases.map((label,i)=>`<li class="phase-step" ${i===current?'aria-current="step"':''}><b>0${i+1}</b> ${label}</li>`).join('')}</ol></details>`;
}
function turnOrder(g){
  const players=[...g.players.slice(g.active),...g.players.slice(0,g.active)];
  return `<details class="panel phase-helper turn-order" id="turn-order" ${turnOrderOpen?'open':''}>
    <summary>Turn order</summary>
    <ol>${players.map((p,i)=>{
      const connected=p.id===state.you?online:state.players.find(seat=>seat.id===p.id)?.online;
      const presence=connected?'Connected':'Disconnected';
      return `<li ${i===0&&g.phase!=='finished'?`aria-current="step" style="--turn-color:${esc(playerColor(p.id))}"`:''}><b>${i+1}</b> ${esc(p.name)} <span class="presence-dot${connected?' connected':''}" role="img" aria-label="${presence}" title="${presence}"></span></li>`;
    }).join('')}</ol>
  </details>`;
}
function logText(text){
  const names=[...state.players].sort((a,b)=>b.name.length-a.name.length);let out='',i=0;
  while(i<text.length){const p=names.find(p=>p.name&&text.startsWith(p.name,i)&&(i===0||!/\w/.test(text[i-1])));if(p){out+=playerName(p);i+=p.name.length;}else out+=esc(text[i++]);}return out;
}
function formatGameTime(seconds){
  return [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
}
function updateTimers(){
  const now=Date.now()+serverOffset;
  const reminder=$('remind-turn'),g=state?.game;
  const button=document.querySelector('[data-vote="skip"]');
  if(button&&g){
    const id=button.dataset.skipTarget,offline=state.players.some(p=>p.id===id&&!p.online);
    const auto=state.autoTurn&&g.phase!=='plant';
    const remaining=offline?0:Math.max(0,Math.ceil(((state.skipEligibleAt??now)-now)/1000));
    button.disabled=!id||!online||!!auto||(remaining>0&&!skipVoters(g,id).includes(state.you));
    const timer=$('skip-timer');
    timer.hidden=!id||!!auto||!remaining;
    timer.textContent=timer.hidden?'':`Skip vote unlocks in ${Math.floor(remaining/60)}:${String(remaining%60).padStart(2,'0')}`;
  }
  if(reminder&&g){
    const remaining=Math.max(0,Math.ceil(((state.reminderEligibleAt??now)-now)/1000));
    reminder.disabled=!reminder.dataset.nudgeTarget||remaining>0;
    const timer=$('nudge-timer');
    if(timer){timer.hidden=!remaining;timer.textContent=remaining?`You can nudge again in ${remaining} ${remaining===1?'second':'seconds'}`:'';}
  }
  const clock=$('game-clock');
  if(clock&&g?.startedAt){
    const seconds=Math.max(0,Math.floor(((g.finishedAt??now)-g.startedAt)/1000));
    clock.textContent=formatGameTime(seconds);
  }
}
function lobbySettings(){
  const host=state.you===state.host,locked=!host||!!state.waitingForResults?.length,{mode,seats}=state.settings;
  return `<section class="panel lobby-settings"><h3>Game settings</h3><div class="form-row"><div><label for="lobby-mode">Rio Grande rules</label><select id="lobby-mode" ${locked?'disabled':''}><option value="base" ${mode==='base'?'selected':''} ${state.players.length>5?'disabled':''}>Base game · 3–5 players</option><option value="expanded" ${mode==='expanded'?'selected':''}>Expansion · 3–7 players</option></select></div><div><label for="lobby-seats">Players</label><select id="lobby-seats" ${locked||state.lobbyTable?'disabled':''}>${Array.from({length:mode==='base'?3:5},(_,i)=>i+3).map(n=>`<option value="${n}" ${n===seats?'selected':''} ${n<state.players.length?'disabled':''}>${n}</option>`).join('')}</select></div></div><p class="helper">${esc(rulesSummary(mode,seats))}</p><p class="helper">${beanTypes(mode,seats).map(t=>`${esc(BEANS[t].name)} × ${BEANS[t].count}`).join(' · ')}</p><p class="helper">${host?'Changes apply to everyone immediately. Kick players before reducing the size below the number seated.':'The host can change these settings until the game starts.'}</p></section>`;
}
function lobby(){
  const me=state.players.find(p=>p.id===state.you),host=state.host===state.you;
  return `${state.waitingForResults?.length?`<p class="helper">Still viewing results: ${state.waitingForResults.map(esc).join(', ')}</p>`:''}<div class="lobby"><section class="panel"><div class="section-title"><h3>Current Table</h3><span>${state.players.length} / ${state.settings.seats} seated · clockwise order</span></div>${Array.from({length:state.settings.seats},(_,i)=>{const p=state.players[i];return p?`<div class="seat"><div class="seat-name"><span class="avatar">${i+1}</span><div><strong>${sloganName(p)}</strong> ${p.id===state.you?'<span class="muted">(you)</span>':''}<div class="helper">${p.id===state.host?'Host · ':''}${p.online?'Connected':'Away'}</div></div></div><div><span class="badge ${p.online?'online':''}">${p.online?'CONNECTED':'AWAY'}</span>${host&&p.id!==state.you&&!state.waitingForResults?.length?` <button class="quiet small danger" data-kick="${p.id}" aria-label="Remove ${esc(p.name)}">✕</button>`:''}</div></div>`:`<div class="seat seat-empty"><div class="seat-name"><span class="avatar">${i+1}</span>Waiting for a friend…</div></div>`;}).join('')}${host?`<p class="helper">Starting player is chosen randomly. Seat order stays clockwise.</p><button class="wide" id="start" ${state.players.length===state.settings.seats&&!state.waitingForResults?.length?'':'disabled'}>Start the game →</button><p class="helper">The host can start when every seat is filled and everyone has returned to the lobby. Seating order also determines the tie-breaker.</p>`:'<p class="helper">The host can start when the lobby is full.</p>'}</section><div class="sidebar">${lobbySettings()}${chat()}${sloganEditor()}</div></div>`;
}
function marketBeans(g,isActive,active){
  return g.reveal.map(c=>{
    const kept=(state.marketKept??[]).includes(c.id), selectable=isActive&&g.phase==='trade';
    return `<div class="market-bean ${kept?'kept':''}">${card(c,{zone:selectable?'reveal':''})}${isActive?`<button type="button" class="quiet small keep-bean" data-keep="${esc(c.id)}" aria-pressed="${kept}">${kept?'★ Saved · unsave':'☆ Save for me'}</button>`:kept?`<span class="keep-label">★ ${playerName(active)} plans to keep</span>`:''}</div>`;
  }).join('')+tradedAway(g).map(({card:c,to})=>`<div class="market-bean traded-away">${card(c)}<span class="keep-label traded-label">⇄ Traded to ${playerName(to)}</span></div>`).join('');
}
// Market beans revealed this turn that the active player already traded or gave away.
function tradedAway(g){
  if(!['reveal','trade'].includes(g.phase)||turnReveals.key!==`${g.id}:${g.turn}`)return [];
  const active=g.players[g.active];
  return turnReveals.ids.filter(id=>!g.reveal.some(c=>c.id===id)).map(id=>{
    const to=g.players.find(p=>p.id!==active.id&&p.pending.some(c=>c.id===id));
    return to?{card:{id,type:id.replace(/-\d+$/,'')},to}:null;
  }).filter(Boolean);
}
function trackReveals(g){
  if(!g)return;
  const key=`${g.id}:${g.turn}`;
  if(turnReveals.key!==key)turnReveals={key,ids:[]};
  for(const c of g.reveal)if(!turnReveals.ids.includes(c.id))turnReveals.ids.push(c.id);
}
function finalDrawWarning(g,rules){
  if(g.phase==='finished'||g.awaitingShuffle||g.exhaustions<rules.deckPasses-1)return false;
  const drawsPerTurn=2+rules.drawCount;
  const used={hand:0,reveal:g.drawIndex,trade:2,plant:2,draw:2+g.drawIndex}[g.phase];
  // The current seat may already have revealed or drawn some of its cards.
  return g.deckCount<=2*g.players.length*drawsPerTurn-used;
}
function marketPanel(g,isActive,active){
  const rules=rulesFor(g.mode,g.players.length),passes=rules.deckPasses;
  const warning=finalDrawWarning(g,rules);
  return `<section class="market"><div class="market-piles"><div class="market-heading"><h3 class="market-title">The Market</h3><h3 class="market-turn">Turn ${g.turn}</h3></div><div class="pile-label draw-label">Draw pile: ${Math.min(g.exhaustions+1,passes)} / ${passes}</div><div class="pile-label discard-label">Discard pile: ${g.discardCount}</div><div class="deck-card${warning?' final-draw-warning':''}" aria-label="${beanCount(g.deckCount)} left in draw pile${warning?' · Final pile, two turns per player or fewer remain':''}">${coin()}<strong>${g.deckCount}</strong><small>BEANS LEFT</small></div>${discardPile(g)}</div>${g.reveal.length||tradedAway(g).length?`<div class="market-reveals">${marketBeans(g,isActive,active)}</div>`:''}</section>`;
}
function handStrip(g,me,isActive,layout){
  const cards=me.hand.map((c,i)=>{
    const plantable=g.phase==='hand'&&isActive&&i===0&&g.planted<2;
    return card(c,{zone:g.phase==='trade'||plantable?'hand':'',order:i,plantable,required:plantable&&!g.planted});
  }).join('')||'<p class="muted">Your hand is empty.</p>';
  return `<div class="hand-strip"><div class="hand-directions"><b>← Front <span>(Plant Next)</span></b><b><span>(Plant Last)</span> Back →</b></div><div class="cards ${layout}">${cards}</div></div>`;
}
function plantingCard(zone,id){
  const g=state?.game;
  if(!g)return null;
  const me=g.players.find(p=>p.id===state.you);
  if(zone==='pending'&&g.phase==='plant')return me.pending.find(c=>c.id===id);
  if(zone==='hand'&&g.phase==='hand'&&g.players[g.active].id===state.you&&g.planted<2&&me.hand[0]?.id===id)return me.hand[0];
  return null;
}
function plantInField(zone,id,field){
  const c=plantingCard(zone,id),f=state?.game?.players.find(p=>p.id===state.you)?.fields[field];
  if(c&&f&&(!f.type||f.type===c.type)){
    return action(zone==='pending'?{type:'plantReceived',card:id,field}:{type:'plantHand',expectedCard:id,field});
  }
}
function startPlantDrag(e){
  const source=e.target.closest('[data-drag-plant]');
  if(drag||!e.isPrimary||e.button!==0||!source)return;
  drag={source,pointer:e.pointerId,x:e.clientX,y:e.clientY,zone:source.dataset.zone,id:source.dataset.card};
}
function movePlantDrag(e){
  if(drag?.pointer!==e.pointerId)return;
  if(!drag.ghost){
    if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6)return;
    const rect=drag.source.getBoundingClientRect();
    if(!rect.width)return;
    drag.offsetX=drag.x-rect.left;drag.offsetY=drag.y-rect.top;
    drag.ghost=drag.source.cloneNode(true);
    drag.ghost.classList.add('drag-bean');
    drag.ghost.setAttribute('aria-hidden','true');drag.ghost.tabIndex=-1;
    drag.ghost.style.width=rect.width+'px';
    drag.source.classList.add('drag-origin');
    document.body.append(drag.ghost);
    app.setPointerCapture(e.pointerId);
  }
  e.preventDefault();
  drag.clientX=e.clientX;drag.clientY=e.clientY;
  drag.ghost.style.transform=`translate3d(${e.clientX-drag.offsetX}px,${e.clientY-drag.offsetY}px,0)`;
  highlightPlantTargets();
  if(!drag.scrollFrame)drag.scrollFrame=requestAnimationFrame(scrollPlantDrag);
}
function scrollPlantDrag(){
  drag.scrollFrame=null;
  const edge=Math.min(64,window.innerHeight/8);
  const speed=drag.clientY<edge?-(edge-drag.clientY):Math.max(0,drag.clientY-window.innerHeight+edge);
  if(!speed)return;
  const previous=window.scrollY;
  window.scrollBy(0,Math.sign(speed)*Math.min(20,Math.ceil(Math.abs(speed)/4)));
  if(window.scrollY!==previous){
    highlightPlantTargets();
    drag.scrollFrame=requestAnimationFrame(scrollPlantDrag);
  }
}
function highlightPlantTargets(){
  const c=plantingCard(drag.zone,drag.id);
  const fields=state?.game?.players.find(p=>p.id===state.you)?.fields;
  const hit=document.elementFromPoint(drag.clientX,drag.clientY)?.closest('[data-field]');
  document.querySelectorAll('[data-field]').forEach(el=>{
    const f=fields?.[Number(el.dataset.field)],valid=!!(c&&f&&(!f.type||f.type===c.type));
    el.classList.toggle('drop-ready',valid);
    el.classList.toggle('drop-over',valid&&el===hit);
  });
}
function finishPlantDrag(e){
  if(drag?.pointer!==e.pointerId)return;
  const {source,ghost,zone,id,scrollFrame}=drag;drag=null;
  if(scrollFrame)cancelAnimationFrame(scrollFrame);
  if(!ghost)return;
  ghost.remove();source.classList.remove('drag-origin');
  document.querySelectorAll('.drop-ready,.drop-over').forEach(el=>el.classList.remove('drop-ready','drop-over'));
  suppressCardClick=true;setTimeout(()=>{suppressCardClick=false;},0);
  if(e.type!=='pointerup')return;
  const field=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-field]');
  if(field)plantInField(zone,id,Number(field.dataset.field));
}
function game(){
  const g=state.game,me=g.players.find(p=>p.id===state.you),active=g.players[g.active],isActive=active.id===state.you;
  const legal=new Set([...me.hand,...(isActive?g.reveal:[])].map(c=>c.id));selected=new Set([...selected].filter(id=>legal.has(id)));
  if(!me.pending.some(c=>c.id===chosenPending))chosenPending=null;
  const title={hand:isActive?(g.planted===0&&me.hand.length?'Plant your first bean':g.planted===1&&me.hand.length?'Plant one more, or start trading':'Ready to turn over beans'):`${active.name} is planting`,reveal:isActive?'Turn over the market beans':`${active.name} is revealing beans`,trade:isActive?'Let’s make a deal':`Trade with ${active.name}`,plant:`Waiting for ${g.players.filter(p=>p.pending.length).map(p=>p.name).join(', ')} to plant`,draw:isActive?'Draw beans to finish the turn':`${active.name} is finishing the draw`,finished:'A fine harvest'}[g.phase];
  let next='';
  if(isActive&&g.phase==='hand')next=`<button data-action="beginTradeAndReveal" ${g.planted||!me.hand.length?'':'disabled'}>Reveal both beans & trade →</button>`;
  if(isActive&&g.phase==='reveal')next=`<button data-action="drawOne" ${g.awaitingShuffle&&!g.discardCount?'disabled':''}>Reveal bean ${g.drawIndex+1} / 2 →</button>`;
  if(isActive&&g.phase==='draw')next=`<button data-action="drawRemaining" ${g.awaitingShuffle&&!g.discardCount?'disabled':''}>${g.mode==='base'?`Draw ${beanCount(3-g.drawIndex)} & end turn`:'Draw for everyone & end turn'} →</button>`;
  if(isActive&&g.phase==='trade')next='<button data-action="endTrade">End trading →</button>';
  const hint=g.phase==='hand'&&isActive&&g.planted<2&&me.hand.length?'Drag the front bean to an empty or matching field, or select it and choose Plant Here':g.phase==='plant'&&me.pending.length?'Drag any received bean to a field, or select it and choose Plant Here · Harvest first if you need space':'';
  const canAutoPlant=g.phase==='plant'&&planReceivedPlanting(me.fields.map(f=>f.type),me.pending);
  const result=g.phase==='finished'?`<section class="final-board-bar"><h2>Final game state</h2><p>${g.outcome==='agreed-draw'?'The table stopped by agreement; no final harvest was performed.':'Fields are shown as they stood before final scoring; gold totals include the final harvest.'}</p><button id="show-results">Scores & awards</button><button data-action="returnLobby">Return to lobby</button></section>`:'';
  return `${result}<div class="table-layout"><div class="game-main"><div class="opponents">${g.players.filter(p=>p.id!==me.id).map(p=>`<article class="opponent ${p.id===active.id?'current':''}"><div class="opponent-title"><strong>${sloganName(p)}</strong><span class="muted">${beanCount(p.handCount)} in hand</span></div><div class="mini-fields">${(g.phase==='finished'?g.finalFields?.find(q=>q.id===p.id)?.fields??p.fields:p.fields).map((f,i)=>opponentField(f,p,i)).join('')}</div>${p.pending.length?`<div class="pending-note">To plant: ${summary(p.pending.map(c=>c.type))}</div>`:''}${p.gold!==undefined?`<div class="pending-note">${p.gold} gold</div>`:''}</article>`).join('')}</div>${g.phase!=='finished'?`<div class="action-banner"><div class="state-message"><strong>${logText(title)}</strong>${hint?`<p class="phase-hint">${esc(hint)}</p>`:''}${g.finalTurn?'<p><b>Final draw pile exhausted · Finish trading and planting</b></p>':''}${g.awaitingShuffle?'<p><b>Deck and discard empty: harvest a field to make beans available for the next draw</b></p>':''}</div><div class="turn-actions">${next}<button class="quiet" data-action="undo" ${g.canUndo?'':'disabled'} title="Undo your latest planting or harvest · Drawing closes post-trade undo">Undo ↶</button></div></div>`:''}<div class="section-title own-heading"><h3>Your bean plots</h3><div class="own-meta">${sloganEditor()}<span aria-hidden="true">·</span><span class="gold">${me.gold} gold · ${playerName(me)}${g.starting===g.players.indexOf(me)?' · starting player':''}</span></div></div><div class="my-fields">${(g.phase==='finished'?g.finalFields?.find(q=>q.id===me.id)?.fields??me.fields:me.fields).map((f,i)=>{
    const plantCard=g.phase==='plant'?me.pending.find(c=>c.id===chosenPending):g.phase==='hand'&&isActive&&g.planted<2&&selected.has(me.hand[0]?.id)?me.hand[0]:null;
    const mayPlant=plantCard&&(!f.type||f.type===plantCard.type)&&g.phase!=='finished';
    return `<section class="field" data-field="${i}" aria-label="Field ${i+1}"><div class="field-top"><span>${f.type?esc(BEANS[f.type].name):'Empty'}</span><span>${f.count} ${f.count===1?'bean':'beans'}</span></div>${fieldScene(f,true,`${me.id}:${i}`)}<div class="field-bottom"><div class="field-details">${f.type?beanometer(f):''}</div><div class="field-actions"><button class="small" data-plant="${i}" ${mayPlant?'':'disabled'}>Plant Here</button><button class="${f.value>0?'harvest-gold':'quiet'} small" data-harvest="${i}" ${f.canHarvest&&g.phase!=='finished'?'':'disabled'} title="${f.count===1&&!f.canHarvest?'Protected while another field has more than one bean':'Harvest the whole field'}">${f.value>0?'Harvest':'Dig Up'}</button></div></div></section>`;
  }).join('')}</div>${me.pending.length?`<section class="received"><div class="section-title${canAutoPlant?' with-auto-plant':''}"><h3>${g.phase==='plant'?'You must plant':'Beans to plant'}</h3>${canAutoPlant?'<button class="small" data-action="autoPlant">Auto-plant</button>':`<span>${g.phase==='plant'?'Choose any order':'Wait until phase 3 · no re-trading'}</span>`}</div><div class="cards">${me.pending.map(c=>card(c,{zone:g.phase==='plant'?'pending':'',plantable:g.phase==='plant',required:g.phase==='plant'})).join('')}</div></section>`:''}<section><div class="section-title"><h3>Your hand</h3><span>${beanCount(me.handCount)} · private to you</span></div>${handStrip(g,me,isActive,'table-hand')}</section>${g.phase==='trade'?trade(g,me,isActive):''}</div><aside class="sidebar">${marketPanel(g,isActive,active)}${phaseHelper(g,active)}${turnOrder(g)}${tableBox(g)}${wallet(me)}</aside></div>`;
}
function summary(types){const counts={};for(const t of types)counts[t]=(counts[t]||0)+1;return Object.entries(counts).map(([t,n])=>`${n} ${esc(BEANS[t].name)}`).join(', ')||'nothing (gift)';}
function offerKind(offer){
  return !offer.give.length?'request':!offer.want.length?'gift':'trade';
}
function tradePlayerName(p){
  return playerName(p?.id===state.you?{id:p.id,name:'You'}:p);
}
function tradeDirection(giver,receiver){
  return `${tradePlayerName(giver)} ${giver?.id===state.you?'give':'gives'} → ${tradePlayerName(receiver)}`;
}
function trade(g,me,isActive){
  const targets=g.players.filter(p=>p.id!==me.id&&(isActive||p.id===g.players[g.active].id));
  if(!targets.some(p=>p.id===target))target=targets[0]?.id;

  return `<section class="trade-panel"><div class="trade-players">${targets.map(p=>`<button class="quiet small" data-trade-player="${esc(p.id)}">Trade with ${playerName(p)}</button>`).join('')}</div>${g.offers.length?`<h3 class="offers-title">Open offers</h3><div class="open-offers">${g.offers.map(o=>{
    const from=g.players.find(p=>p.id===o.from),to=g.players.find(p=>p.id===o.to);
    const sides=[{giver:from,receiver:to,beans:o.give,emptyLabel:'No beans offered'},{giver:to,receiver:from,beans:o.want}];
    if(o.to===me.id)sides.reverse();
    return `<div class="offer"><h4>Proposal from ${tradePlayerName(from)} to ${tradePlayerName(to)}</h4><div class="trade-sides">${sides.map(({giver,receiver,beans,emptyLabel})=>`<div><b>${tradeDirection(giver,receiver)}</b>${miniBeans(beans,'',emptyLabel)}</div>`).join('')}</div>${o.to===me.id?`<button class="small" data-accept="${o.id}">Review ${offerKind(o)}</button><button class="decline-offer small" data-cancel="${o.id}">Decline</button>`:o.from===me.id?`<button class="quiet small" data-revise="${o.id}">Revise / reoffer</button><button class="decline-offer small" data-cancel="${o.id}">Cancel offer</button>`:''}</div>`;
  }).join('')}</div>`:''}</section>`;
}
function tradeFieldPreviews(fields){
  const beans=fields.map((field,i)=>{
    if(!field.type||!field.count)return '';
    const id=`trade-field-details-${i}`;
    return `<figure class="trade-field-preview has-field-tooltip" data-field-preview="${i}" tabindex="0" aria-describedby="${id}">
      ${art(field.type,'trade-field-art')}
      ${fieldTooltip(field,id,i)}
      <figcaption>${field.count} ${field.count===1?'bean':'beans'}</figcaption>
    </figure>`;
  }).join('');
  return `<section class="trade-fields" aria-labelledby="trade-fields-heading">
    <h4 id="trade-fields-heading">Current beans in fields</h4>
    <div class="trade-field-previews">${beans||'<span class="muted">No beans planted.</span>'}</div>
  </section>`;
}
function tradeContents(){
  const g=state.game,me=g.players.find(p=>p.id===state.you),active=g.players[g.active],isActive=active.id===me.id;
  const other=g.players.find(p=>p.id===target),o=g.offers.find(o=>o.id===acceptOffer);
  const gives=[...me.hand,...(isActive?g.reveal:[])].filter(c=>selected.has(c.id));
  const typeKey=types=>[...types].sort().join(',');
  const canAccept=o&&typeKey(gives.map(c=>c.type))===typeKey(o.want);
  const kind=o?offerKind(o):null;
  const requests=o?o.want:beanTypes(g.mode,g.players.length);
  const kept=new Set(state.marketKept??[]);
  const marketTypes=new Set(!isActive&&!o?g.reveal.filter(c=>!kept.has(c.id)).map(c=>c.type):[]);
  const requestCards=requests.length
    ? `<div class="request-grid">${requests.map(type=>card({type},{request:!o,marketAvailable:marketTypes.has(type)})).join('')}</div>`
    : miniBeans(requests);
  return `<div class="dialog-head"><h2>${kind?`Review ${kind}`:'Make a trade'}</h2><button id="trade-close" class="quiet" aria-label="Close trade">✕</button></div>
  <div class="trade-builder">
    <section>
      <h3>${tradeDirection(me,other)}</h3>
      <div class="trade-summary"><h4>You give</h4>${miniBeans(gives,'give')}</div>
      <h4>Your hand</h4>${handStrip(g,me,isActive,'trade-hand')}
      ${isActive&&g.reveal.length?`<h4 class="trade-market-title">Market <span>(trade/give away or plant these beans at the end of your trading phase)</span></h4><div class="cards trade-market">${marketBeans(g,isActive,active)}</div>`:''}
      ${tradeFieldPreviews(me.fields)}
    </section>
    <section>
      <h3>${tradeDirection(other,me)}</h3>
      <div class="trade-summary"><h4>${kind==='request'?'You receive':kind==='gift'?'You get':'You want'}</h4>${o?miniBeans(o.give,'','No beans received'):miniBeans(wanted,'want')}</div>
      ${o?`<h4>${kind==='request'?'Beans to donate':'You must select'}</h4>${requestCards}<p class="helper">${kind==='gift'?'Accept to receive these beans. You must plant them.':`Select the requested beans from your hand${isActive?' or the market':''}${kind==='request'?' to donate them':''}.`}</p><div class="trade-review-actions"><button id="accept-confirm" class="wide" ${canAccept?'':'disabled'}>${kind==='request'?'Donate beans':kind==='gift'?'Accept this Gift':'Accept this Trade'}</button><button type="button" class="decline-offer wide" data-cancel="${o.id}">${kind==='trade'?'Decline this trade':`Decline ${kind}`}</button></div>`:`<p class="helper">Click beans to request them. Click again to add another copy, or click a bean in either summary to remove it. Leave one side empty for a gift.${marketTypes.size?' Market beans are yellow.':''}</p>${requestCards}<button class="primary wide" id="offer" ${gives.length+wanted.length?'':'disabled'}>Send offer →</button>`}
    </section>
  </div>`;
}
function scrollHand(event,contain=false){
  if(event.ctrlKey)return;
  const row=event.currentTarget;
  const delta=Math.abs(event.deltaX)>Math.abs(event.deltaY)?event.deltaX:event.deltaY;
  const canMove=delta<0?row.scrollLeft>0:row.scrollLeft<row.scrollWidth-row.clientWidth-1;
  if(!delta||!contain&&!canMove)return;
  const unit=event.deltaMode===1?16:event.deltaMode===2?row.clientWidth:1;
  event.preventDefault();
  row.scrollLeft+=delta*unit;
}
function syncTrade(){
  const dialog=$('trade-dialog');
  if(!tradeOpen||state?.game?.phase!=='trade'||(acceptOffer!==null&&!state.game.offers.some(o=>o.id===acceptOffer))){tradeOpen=false;if(dialog.open)dialog.close();return;}
  const scroll=dialog.scrollTop,focused=document.activeElement;
  const selection=focused?.closest?.('#trade-dialog')?Object.entries(focused.dataset)[0]:null;
  const positions=[...dialog.querySelectorAll('.cards,.trade-beans')].map(el=>[el.scrollLeft,el.scrollTop]);
  dialog.innerHTML=tradeContents();if(!dialog.open)dialog.showModal();
  dialog.querySelectorAll('.trade-hand').forEach(row=>row.addEventListener('wheel',event=>scrollHand(event,true),{passive:false}));
  dialog.scrollTop=scroll;
  dialog.querySelectorAll('.cards,.trade-beans').forEach((el,i)=>{if(positions[i])[el.scrollLeft,el.scrollTop]=positions[i];});
  if(selection){
    const [key,value]=selection;
    [...dialog.querySelectorAll('button,[data-field-preview]')].find(el=>el.dataset[key]===value)?.focus({preventScroll:true});
  }
  $('trade-close').onclick=()=>{tradeOpen=false;dialog.close();};dialog.oncancel=()=>{tradeOpen=false;};
}
function render(){
  if(!state)return;
  const handScroll=document.querySelector('.table-hand')?.scrollLeft??0;
  const preserve=['chat-message','slogan-input'];const values=Object.fromEntries(preserve.map(id=>[id,$(id)?.value]));
  const focus=document.activeElement?.id,start=document.activeElement?.selectionStart,end=document.activeElement?.selectionEnd;
  if(clockState!==state){clockState=state;serverOffset=state.serverNow?state.serverNow-Date.now():0;}
  $('room-toolbar').innerHTML=header();
  const {mode,seats}=state.settings;
  $('room-mode').textContent=`${mode==='base'?'Base':'Expansion'} with ${seats} players`;
  $('home').hidden=false;
  app.innerHTML=(state.game?game():lobby())+reminders($('quick-turn-reminders')?.open)+roomFooter();
  const hand=document.querySelector('.table-hand');
  if(hand){
    hand.scrollLeft=handScroll;
    hand.addEventListener('wheel',scrollHand,{passive:false});
  }
  syncTrade();updateTimers();fitFields();
  $('phase-helper')?.addEventListener('toggle',e=>{phaseHelperOpen=e.currentTarget.open;});
  $('turn-order')?.addEventListener('toggle',e=>{turnOrderOpen=e.currentTarget.open;});
  for(const [id,value] of Object.entries(values))if(value!==undefined&&$(id))$(id).value=value;
  if(focus&&$(focus)){$(focus).focus();if(typeof start==='number')try{$(focus).setSelectionRange(start,end);}catch{}}
  if(state.reminder&&state.reminder.id!==lastReminder){lastReminder=state.reminder.id;if(state.game?.phase!=='finished'&&state.reminder.turn===state.game?.turn&&Date.now()+serverOffset-state.reminder.at<10000)turnReminder(state.reminder.from,state.reminder.phase==='plant');}
  if(state.celebration&&state.celebration.id!==lastCelebration){lastCelebration=state.celebration.id;if(Date.now()+serverOffset-state.celebration.at<3000)celebrate(state.celebration);}
  syncResults();
  $('show-results')?.addEventListener('click',()=>{viewingFinal=false;syncResults();});
  $('invite').onclick=()=>copy(`${location.origin}/?room=${code}`,state.passwordProtected?'Invite link copied. Send the password separately.':'Invite link copied. No password needed.');
  $('home').onclick=()=>{clearTimeout(reconnect);clearInterval(ping);if(socket){socket.onclose=null;socket.close();}socket=null;online=false;state=null;unreadTabs.clear();tableTab='talk';phaseHelperOpen=true;turnOrderOpen=true;nudgeTarget=null;tradeOpen=false;syncTrade();syncResults();$('home').hidden=true;$('room-mode').textContent='';$('room-toolbar').innerHTML='';history.pushState(null,'','/');landing();};
  $('slogan-form').onsubmit=async e=>{e.preventDefault();if(await action({type:'slogan',text:$('slogan-input').value}))toast('Slogan updated.',2500);};
  $('chat-form').onsubmit=async e=>{e.preventDefault();const text=$('chat-message').value;$('chat-message').value='';await action({type:'chat',text});};
  const chatList=$('chat-list');chatList.scrollTop=chatList.scrollHeight;
  $('ready')?.addEventListener('click',()=>action({type:'ready',ready:!state.players.find(p=>p.id===state.you).ready}));
  const changeLobby=()=>{
    const mode=$('lobby-mode').value,seats=Math.min(Number($('lobby-seats').value),mode==='base'?5:7);
    action({type:'settings',settings:{ruleset:RULESET,mode,seats}});
  };
  $('lobby-mode')?.addEventListener('change',changeLobby);
  $('lobby-seats')?.addEventListener('change',changeLobby);
  $('start')?.addEventListener('click',()=>action({type:'start'}));
  document.querySelectorAll('[data-kick]').forEach(b=>b.onclick=async()=>{if(await ask('Remove this player from the lobby?'))action({type:'kick',player:b.dataset.kick});});
  document.querySelectorAll('[data-action]').forEach(b=>b.onclick=async()=>{
    if(b.dataset.action==='endTrade'&&state.game.offers.length&&!await ask('End trading and cancel all open offers?'))return;
    selected.clear();chosenPending=null;wanted=[];action({type:b.dataset.action});
  });
  document.querySelectorAll('[data-card]').forEach(b=>b.onclick=()=>{
    if(suppressCardClick)return;
    const id=b.dataset.card;
    if(b.dataset.zone==='pending'){chosenPending=chosenPending===id?null:id;selected.clear();}
    else if(state.game.phase==='hand'){selected.has(id)?selected.clear():selected=new Set([id]);}
    else{selected.has(id)?selected.delete(id):selected.add(id);}
    render();
  });
  document.querySelectorAll('[data-plant]').forEach(b=>b.onclick=()=>{
    const pending=state.game.phase==='plant';
    plantInField(pending?'pending':'hand',pending?chosenPending:[...selected][0],Number(b.dataset.plant));
  });
  document.querySelectorAll('[data-harvest]').forEach(b=>b.onclick=()=>{
    action({type:'harvest',field:Number(b.dataset.harvest)});
  });
  document.querySelectorAll('[data-table-tab]').forEach(b=>b.onclick=()=>{tableTab=b.dataset.tableTab;unreadTabs.delete(tableTab);render();});
  document.querySelectorAll('[data-trade-player]').forEach(b=>b.onclick=()=>{target=b.dataset.tradePlayer;selected.clear();wanted=[];acceptOffer=null;tradeOpen=true;render();});
  document.querySelectorAll('[data-want-plus]').forEach(b=>b.onclick=()=>{if(wanted.length<160)wanted.push(b.dataset.wantPlus);render();});
  document.querySelectorAll('[data-remove-want]').forEach(b=>b.onclick=()=>{wanted.splice(Number(b.dataset.removeWant),1);render();});
  document.querySelectorAll('[data-remove-give]').forEach(b=>b.onclick=()=>{selected.delete(b.dataset.removeGive);render();});
  $('accept-confirm')?.addEventListener('click',async()=>{const o=state.game.offers.find(o=>o.id===acceptOffer);if(o&&await action({type:'accept',offer:o.id,give:[...selected]})){tradeOpen=false;selected.clear();render();}});
  $('offer')?.addEventListener('click',async()=>{if(await action({type:'offer',to:target,give:[...selected],want:[...wanted]})){selected.clear();wanted=[];tradeOpen=false;render();}});
  document.querySelectorAll('[data-accept]').forEach(b=>b.onclick=()=>{
    const o=state.game.offers.find(o=>o.id===Number(b.dataset.accept));target=o.from;acceptOffer=o.id;selected.clear();tradeOpen=true;render();
  });
  document.querySelectorAll('[data-keep]').forEach(b=>b.onclick=()=>action({type:'keepMarket',card:b.dataset.keep,keep:!(state.marketKept??[]).includes(b.dataset.keep)}));
  document.querySelectorAll('[data-vote]').forEach(b=>b.onclick=async()=>{
    const kind=b.dataset.vote,g=state.game;
    if(kind==='draw'){
      const yes=!connectedVoters(state.votes?.draw).includes(state.you);
      if(!yes||await ask('Vote to end this game as a draw without final scoring?'))action({type:'vote',kind,yes});
      return;
    }
    const to=b.dataset.skipTarget,scope=g.phase==='plant'?'plant':'turn';
    const name=g.players.find(p=>p.id===to)?.name;
    if(!name)return;
    const yes=!skipVoters(g,to).includes(state.you);
    const message=scope==='plant'?`Vote to plant ${name}’s received beans automatically? This may harvest or dig up one of their fields.`:`Vote to complete ${name}’s turn legally without trades? This may harvest or dig up one of their fields.`;
    if(!yes||await ask(message))action({type:'vote',kind,yes,to,scope,turn:g.turn});
  });
  $('skip-target')?.addEventListener('change',e=>{skipTarget=e.currentTarget.value;render();});
  $('nudge-target')?.addEventListener('change',e=>{nudgeTarget=e.currentTarget.value;render();});
  $('remind-turn')?.addEventListener('click',async e=>{
    const to=e.currentTarget.dataset.nudgeTarget;
    if(to&&await action({type:'remindTurn',to}))toast('Nudge sent.',2500);
  });
  document.querySelectorAll('[data-revise]').forEach(b=>b.onclick=async()=>{
    const o=state.game.offers.find(o=>o.id===Number(b.dataset.revise));
    if(o&&await action({type:'cancel',offer:o.id})){target=o.to;selected=new Set(o.give.map(c=>c.id));wanted=[...o.want];tradeOpen=true;acceptOffer=null;render();toast('Old offer withdrawn. Edit the proposal and send it again; acceptance is still required.');}
  });
  if(state.game?.phase==='finished'){document.querySelectorAll('#app button,#app input').forEach(b=>{if(b.id!=='show-results'&&b.dataset.action!=='returnLobby'&&b.dataset.rules===undefined&&b.dataset.tableTab===undefined)b.disabled=true;});}
  document.querySelectorAll('[data-cancel]').forEach(b=>b.onclick=()=>action({type:'cancel',offer:Number(b.dataset.cancel)}));
  skin.afterRender?.(state);
}
const NUDGE_MESSAGES=[
  "Any day now, deadweight.",
  "We’re all aging waiting for you to figure this out.",
  "It’s your turn, not your life story. Hurry up.",
  "Do you need a map, or are you actually going to go?",
  "I’d say take your time, but clearly it wouldn't help.",
  "Your turn. Try not to embarrass yourself again.",
  "Go ahead, let's see how you manage to ruin this one.",
  "It’s your move, assuming the gears in your head haven't completely rusted over.",
  "You're holding everyone back. Go.",
  "Stop stalling and just get your failure over with.",
  "It's on you. Don't waste my time.",
  "Don't strain your last two brain cells, it's your move.",
  "Clock's ticking, genius. Your go.",
  "It's your turn. Impress me, though I won't hold my breath.",
  "The wheel is turning but the hamster is dead",
  "Take all the time you need. Watching you struggle is the best part of the game anyway.",
  "It’s on you. Try to make a move that doesn't lower the collective IQ of this room.",
  "Your turn. Do us all a favor and make it as brief as your attention span.",
  "We are all painfully aware that it is your turn, even if you aren't.",
  "Whenever you're done buffering, you can take your turn.",
  "It’s your move. Please disappoint us quickly so we can move on.",
  "You're stalling like you actually have a strategy. Just go."
];
function turnReminder(from,planting=false){
  playSound('turn');
  const stack=$('turn-reminders'),notice=document.createElement('div');notice.className='turn-reminder';notice.setAttribute('role','status');
  const label=document.createElement('small');label.textContent=`${from} nudged you · ${planting?'Plant your received beans':'It’s your turn'}`;
  const message=document.createElement('strong');message.textContent=NUDGE_MESSAGES[Math.floor(Math.random()*NUDGE_MESSAGES.length)];
  notice.append(label,message);stack.append(notice);
  setTimeout(()=>{notice.classList.add('fading');setTimeout(()=>notice.remove(),250);},5000);
}
const STAT_DEFS=[
  {key:'trades',title:'The Legume Mogul',description:'most completed two-way trades',unit:'trades',image:'mogul',icon:'🤝'},
  {key:'given',title:'The Spiller',description:'most beans given away for free',unit:'beans given',image:'spiller',icon:'🫘'},
  {key:'received',title:'The Freeloader',description:'most beans received for free',unit:'beans received',image:'freeloader',icon:'🎁'},
  {key:'wasted',title:'The Efficient Farmer',description:'fewest beans wasted',unit:'beans wasted',image:'farmer',icon:'🗑️'}
];
function personalStats(g){
  const me=g.players.find(p=>p.id===state.you);
  const players=me?[me,...g.players.filter(p=>p!==me)]:g.players;
  return `<div class="stats-scroll" role="region" aria-labelledby="personal-stats-heading" tabindex="0">
    <table class="stats-table" style="--stats-player-color:${esc(playerColor(state.you))}">
      <thead><tr><th scope="col">Stat</th>${players.map(p=>`<th scope="col"${p===me?' class="stat-you"':''}><span class="stat-player">${esc(p.name)}${p===me?'<small>You</small>':''}</span></th>`).join('')}</tr></thead>
      <tbody>${STAT_DEFS.map(d=>`<tr><th scope="row"><span class="stat-label"><span aria-hidden="true">${d.icon}</span>${esc(d.description.replace(/^(most|fewest) /,''))}</span></th>${players.map(p=>`<td${p===me?' class="stat-you"':''}>${p.stats?.[d.key]??0}</td>`).join('')}</tr>`).join('')}</tbody>
    </table>
  </div>`;
}
function resultsContent(g){
  const draw=g.outcome==='agreed-draw',ranking=g.ranking??g.players.map(p=>({id:p.id,score:p.gold}));
  const duration=Number.isFinite(g.startedAt)&&Number.isFinite(g.finishedAt)
    ? Math.max(0,Math.floor((g.finishedAt-g.startedAt)/1000)) : null;
  return `<div class="results-heading"><div class="results-title-row"><h2 tabindex="-1" autofocus>${draw?'Game ended as a draw.':'The final harvest'}</h2>${duration===null?'':`<time class="results-duration" datetime="PT${duration}S"><span>Game time</span> ${formatGameTime(duration)}</time>`}</div><p>${draw?'Gold held when play stopped; no final harvest or ranked winner.':'All places shown. Equal gold uses the starting-player distance tie-breaker.'}</p></div><div class="results-overview"><ol class="scoreboard" aria-label="Final scores">${ranking.map((r,i)=>`<li class="score-row ${r.id===g.winner?'winner':''}"><span>${draw?'—':`${i+1}.`}</span><span>${playerName(g.players.find(p=>p.id===r.id))}</span><span>${r.score} ${coin()} gold</span></li>`).join('')}</ol>
  <section class="results-honours"><h3>Bean honours</h3>${!g.statsComplete?'<p class="helper">This game began before statistics were added. These counts cover only actions recorded since the update.</p>':''}
  <div class="awards">${STAT_DEFS.map(d=>{const scores=g.players.map(p=>p.stats?.[d.key]??0),best=d.key==='wasted'?Math.min(...scores):Math.max(...scores),winners=g.players.filter((p,i)=>scores[i]===best);return `<article class="award"><img src="/assets/award-${d.image}.png" alt="${esc(d.title)} bean illustration"><div><h4>${d.title}</h4><p>(${d.description})</p><strong>${winners.map(p=>playerName(p,true)).join(' ')}</strong><p>${best} ${d.unit}</p></div></article>`;}).join('')}</div></section></div>
  <section class="stats-page"><h3 id="personal-stats-heading">Personal stats</h3>${personalStats(g)}</section>
  <div class="results-actions"><button id="congratulate" class="quiet congratulate">Congratulate!</button><button id="see-final" class="quiet">See final game state</button><button id="results-lobby">Return to Lobby</button></div>`;
}
function celebrate(c){
  const ctx=soundsEnabled&&audioContext?.state==='running'?audioContext:null;
  const button=$('congratulate');
  if(button){button.querySelector('.celebrate-count')?.remove();const badge=Object.assign(document.createElement('span'),{className:'celebrate-count',textContent:'×'+c.count});button.append(badge);setTimeout(()=>badge.remove(),2000);}
  if(skin.celebrate?.(c,ctx))return;
  const streamers=c.count%2===0;
  if(soundsEnabled){const a=new Audio(streamers?'/assets/audio/confetti-pop-sound-effect.mp3':'/assets/audio/confetti-pop.mp3');a.volume=.2;a.play().catch(()=>{});}
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  // A manual popover sits in the top layer, above the open results dialog.
  const layer=document.createElement('div');layer.className='celebrate-layer';layer.popover='manual';layer.setAttribute('aria-hidden','true');document.body.append(layer);try{layer.showPopover();}catch{}
  const width=innerWidth,height=innerHeight,colors=['#ffcb62','#f282ad','#70d6a0','#68b3ff'];
  for(let i=0;i<48;i++){
    const flake=document.createElement('i'),early=i%4===0,dir=i%8===0?-1:1;
    const origin=early?width*(dir<0?.1:.9):Math.random()*width,drift=early?dir*width*.26:(Math.random()-.5)*width*.14;
    const sway=16+Math.random()*27,phase=Math.random()*Math.PI*2,spin=(Math.random()-.5)*980;
    flake.style.background=colors[(i+c.count)%colors.length];layer.append(flake);
    const frames=Array.from({length:21},(_,f)=>{const p=f/20;return {transform:`translate(${origin+drift*p+sway*Math.sin(p*Math.PI*7+phase)}px,${height*(early?.77:1.07)*p}px) rotate(${p*spin}deg)`,opacity:p===1?0:1};});
    flake.animate(frames,{duration:early?1750+Math.random()*450:2900+Math.random()*1000,delay:i%13*21,fill:'both'}).finished.then(()=>flake.remove(),()=>flake.remove());
  }
  if(streamers){
    const canvas=document.createElement('canvas'),scale=Math.min(devicePixelRatio||1,2),ink=canvas.getContext('2d');
    canvas.width=width*scale;canvas.height=height*scale;
    if(ink){ink.scale(scale,scale);ink.lineCap='round';ink.lineJoin='round';layer.append(canvas);
      const list=Array.from({length:14},(_,i)=>{const left=(i+c.count)%2===0;return {x:left?-8:width+8,y:height*(.48+Math.random()*.3),vx:(left?1:-1)*Math.min(width,950)*(.36+Math.random()*.45),vy:-height*(.46+Math.random()*.47),phase:Math.random()*Math.PI*2,thickness:2+Math.random()*3,points:[]};});
      const start=performance.now();let previous=start;
      const frame=now=>{const age=(now-start)/1000;if(!layer.isConnected||age>=4)return;const dt=Math.min((now-previous)/1000,.05);previous=now;
        ink.clearRect(0,0,width,height);ink.globalAlpha=Math.min(1,(4-age)*2);
        list.forEach((r,i)=>{const time=age-i*.026;if(time<0)return;r.vx+=(Math.sin(time*7+r.phase)*235-r.vx*.7)*dt;r.vy+=(height*.64-r.vy*.36)*dt;r.x+=r.vx*dt;r.y+=r.vy*dt;
          r.points.unshift({x:r.x,y:r.y,time:age});while(r.points.at(-1)?.time<age-.36)r.points.pop();
          ink.strokeStyle=colors[i%colors.length];ink.lineWidth=r.thickness;ink.beginPath();
          r.points.forEach((pt,j)=>{const curl=Math.sin(time*9-j*.5+r.phase)*Math.min(j*1.3,13);j?ink.lineTo(pt.x+curl,pt.y+curl*.4):ink.moveTo(pt.x,pt.y);});ink.stroke();});
        requestAnimationFrame(frame);};
      requestAnimationFrame(frame);}
  }
  setTimeout(()=>layer.remove(),4250);
}
function syncResults(){
  const dialog=$('game-results'),g=state?.game;
  if(g?.phase!=='finished'){if(dialog.open)dialog.close();resultKey=null;viewingFinal=false;return;}
  const key=`${code}:${g.id??g.turn}`;
  if(resultKey!==key){resultKey=key;viewingFinal=false;dialog.innerHTML=resultsContent(g);
    dialog.oncancel=e=>e.preventDefault();
    $('see-final').onclick=()=>{viewingFinal=true;dialog.close();$('show-results')?.focus();};
    $('results-lobby').onclick=()=>action({type:'returnLobby'});
    $('congratulate').onclick=()=>action({type:'congratulate'});
  }
  if(!viewingFinal&&!dialog.open)dialog.showModal();
}
async function copy(text,message){try{await navigator.clipboard.writeText(text);toast(message);}catch{toast('Clipboard unavailable. Copy the room code shown on screen.');}}
let audioContext=null,soundsEnabled=true;
function readPreference(key,fallback){try{return localStorage.getItem(key)??fallback;}catch{return fallback;}}
function savePreference(key,value){try{localStorage.setItem(key,value);}catch{}}
const SKINS=['classic','pixel16'],DEFAULT_SKIN='pixel16';
function currentSkin(){const s=readPreference('bean-skin',DEFAULT_SKIN);return SKINS.includes(s)?s:DEFAULT_SKIN;}
// The classic table stays the default; other skins restyle the same markup and load their effects on demand.
async function applySkin(){
  const name=currentSkin();
  document.querySelectorAll('input[name="skin"]').forEach(r=>r.checked=r.value===name);
  document.documentElement.dataset.skin=name;
  skin.deactivate?.();
  for(const key of Object.keys(skin))delete skin[key];
  if(name!=='classic'){
    try{const m=await import(`./skins/${name}.js?v=2`);if(currentSkin()===name)m.activate(skin,{BEANS,esc});}
    catch{toast('That theme could not load. Showing the classic table.');document.documentElement.dataset.skin='classic';}
  }
  render();
}
function applyPreferences(){
  document.documentElement.dataset.theme=readPreference('bean-theme','light');soundsEnabled=readPreference('bean-sounds','on')==='on';
  const dark=document.documentElement.dataset.theme==='dark';$('theme-toggle').textContent=dark?'☀':'☾';$('theme-toggle').setAttribute('aria-label',dark?'Switch to light mode':'Switch to dark mode');$('theme-toggle').setAttribute('aria-pressed',String(dark));
  $('sound-toggle').textContent=soundsEnabled?'♫':'♪̸';$('sound-toggle').setAttribute('aria-label',soundsEnabled?'Mute sounds':'Enable sounds');$('sound-toggle').setAttribute('aria-pressed',String(!soundsEnabled));
}
const soundFiles={
  notification:'notification.mp3', tap:'tap.mp3', snore:'snore.wav',
  dig:'sad.mp3', cash:'kaching.mp3', turn:'yourturn.mp3', plant:'dirt.ogg'
};
const loggedSounds={dealMarket:'draw',dealTurn:'draw',dig:'dig',cash:'cash',plant:'plant'};
const soundBuffers=new Map();
const plantingSounds=new Set();
let plantingSoundGeneration=0;
let themeSoundGeneration=0,themeSoundSource=null;

async function unlockAudio(){
  if(!soundsEnabled)return;
  try{
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(Audio){
      audioContext??=new Audio();
      if(audioContext.state!=='running')await audioContext.resume();
    }
  }catch{}
}
function playDrawPop(ctx,start){
  const oscillator=ctx.createOscillator(),gain=ctx.createGain();
  const duration=.105;
  oscillator.type='sine';
  oscillator.frequency.setValueAtTime(370,start);
  oscillator.frequency.exponentialRampToValueAtTime(105,start+duration);
  gain.gain.setValueAtTime(.001,start);
  gain.gain.exponentialRampToValueAtTime(.17,start+.008);
  gain.gain.exponentialRampToValueAtTime(.001,start+duration);
  oscillator.connect(gain).connect(ctx.destination);
  oscillator.onended=()=>{oscillator.disconnect();gain.disconnect();};
  oscillator.start(start);oscillator.stop(start+duration);
}
async function playSound(kind,delay=0){
  const ctx=audioContext, file=soundFiles[kind];
  if(!soundsEnabled||ctx?.state!=='running')return;
  if(kind==='draw'){playDrawPop(ctx,ctx.currentTime+delay);return;}
  if(!file)return;
  if(kind==='dig'){
    // Let the trumpet play without a dirt clip carrying over from a recent planting.
    plantingSoundGeneration++;
    for(const source of plantingSounds)source.stop();
    plantingSounds.clear();
  }
  if(skin.playSound?.(kind,ctx,ctx.currentTime+delay))return;
  const generation=plantingSoundGeneration;
  const themeCue=kind==='snore';
  const themeGeneration=themeSoundGeneration;
  const start=ctx.currentTime+delay;
  if(!soundBuffers.has(kind)){
    const buffer=fetch(`/assets/audio/${file}?v=20`).then(response=>{
      if(!response.ok)throw Error('Sound unavailable');
      return response.arrayBuffer();
    }).then(bytes=>ctx.decodeAudioData(bytes));
    soundBuffers.set(kind,buffer);
  }
  try{
    const buffer=await soundBuffers.get(kind);
    if(!soundsEnabled||ctx.state!=='running'||(kind==='plant'&&generation!==plantingSoundGeneration))return;
    if(themeCue&&themeGeneration!==themeSoundGeneration)return;
    const source=ctx.createBufferSource();
    const gain=ctx.createGain();
    source.buffer=buffer;
    gain.gain.value=kind==='tap' ? .18 : themeCue ? .075 : .5;
    source.connect(gain).connect(ctx.destination);
    source.onended=()=>{
      if(themeSoundSource===source)themeSoundSource=null;
      plantingSounds.delete(source);source.disconnect();gain.disconnect();
    };
    source.start(Math.max(start,ctx.currentTime));
    if(kind==='plant')plantingSounds.add(source);
    if(themeCue)themeSoundSource=source;
  }catch{
    soundBuffers.delete(kind);
  }
}
function soundForUpdate(before,after){
  const old=before?.game,g=after.game;
  if(!before||!g)return;
  const sameGame=old&&old.id===g.id;
  const sounds=[];
  if(sameGame){
    for(const entry of g.logEntries??[]){
      const sound=loggedSounds[entry.sound];
      if(entry.sequence>(old.logSequence??0)&&sound&&(sound!=='draw'||!sounds.includes('draw')))sounds.push(sound);
    }
    const seenOffers=new Set((old.offers??[]).map(offer=>offer.id));
    for(const offer of g.offers??[]){
      if(offer.to===after.you&&!seenOffers.has(offer.id))sounds.push('notification');
    }
  }else if(g.turn===1&&g.phase==='hand')sounds.push('draw');
  const isMyTurn=g.phase!=='finished'&&g.players?.[g.active]?.id===after.you;
  if(isMyTurn&&(!sameGame||g.turn!==old.turn))sounds.push('turn');
  sounds.forEach((sound,i)=>playSound(sound,i*.19));
}
function ask(message){return new Promise(resolve=>{const d=$('confirm-action');$('confirm-message').textContent=message;d.showModal();const finish=value=>{d.close();resolve(value);};$('confirm-yes').onclick=()=>finish(true);$('confirm-no').onclick=()=>finish(false);d.oncancel=e=>{e.preventDefault();finish(false);};});}
$('rules-open').onclick=()=>$('rules').showModal();$('rules-close').onclick=()=>$('rules').close();
$('settings-open').onclick=()=>{document.querySelectorAll('input[name="skin"]').forEach(r=>r.checked=r.value===currentSkin());$('settings').showModal();};
$('settings-close').onclick=()=>$('settings').close();
document.querySelectorAll('input[name="skin"]').forEach(r=>r.onchange=()=>{savePreference('bean-skin',r.value);applySkin();});
applyPreferences();applySkin();
$('theme-toggle').onclick=async()=>{
  const theme=document.documentElement.dataset.theme==='dark'?'light':'dark';
  const generation=++themeSoundGeneration;
  themeSoundSource?.stop();themeSoundSource=null;
  savePreference('bean-theme',theme);applyPreferences();
  if(theme==='light')return;
  await unlockAudio();
  if(generation===themeSoundGeneration)playSound('snore');
};
$('sound-toggle').onclick=async()=>{savePreference('bean-sounds',soundsEnabled?'off':'on');applyPreferences();if(soundsEnabled){await unlockAudio();playSound('tap');}};
document.addEventListener('click',async event=>{
  const button=event.target.closest('button:not(:disabled)');
  if(!button)return;
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
    button.animate?.([{scale:'.95',filter:'brightness(1.16)'},{scale:'1',filter:'none'}],{duration:170,easing:'ease-out'});
  }
  if(button.id!=='sound-toggle'&&button.id!=='theme-toggle'){
    await unlockAudio();
    playSound('tap');
  }
},true);
document.addEventListener('pointerup',unlockAudio,{passive:true});document.addEventListener('keydown',unlockAudio);
app.addEventListener('pointerdown',startPlantDrag);
app.addEventListener('lostpointercapture',finishPlantDrag);
window.addEventListener('pointermove',movePlantDrag,{passive:false});
window.addEventListener('pointerup',finishPlantDrag);
window.addEventListener('pointercancel',finishPlantDrag);
setInterval(updateTimers,250);
$('full-turn-steps').innerHTML=turnSteps();
loadPlantedArtwork();
setInterval(pruneSavedSeats,30000);
window.addEventListener('focus',pruneSavedSeats);
const initialRoom=new URLSearchParams(location.search).get('room')?.toUpperCase();
landing();if(initialRoom&&(sessionStorage.getItem('bean-table-seat-'+initialRoom)||stored()[initialRoom]))restore(initialRoom,sessionStorage.getItem('bean-table-seat-'+initialRoom)||stored()[initialRoom].token);
