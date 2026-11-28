import {createRoom,join,act,view,waitingOn,ROLES,QUEST_SIZES,PLOT_DECK_SMALL,PLOT_DECK_LARGE} from './engine.js';
import {spriteSVG,figureSVG,SUIT} from './art/blitz/art.js';
import {ATHLETE_IDS} from './art/catalog.js';
import {cardSymbol,plotSymbol} from './symbols.js';

const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const styles=['coup','athlete','blitz','3d'];
const style=styles.includes(new URLSearchParams(location.search).get('style'))?new URLSearchParams(location.search).get('style'):'coup';
document.body.className=style==='3d'?'three':style;
document.querySelectorAll('#styles a').forEach(a=>a.classList.toggle('active',new URL(a.href).searchParams.get('style')===style));
const spriteResponse=await fetch('art/coup.svg');
if(spriteResponse.ok)$('sprites').innerHTML=(await spriteResponse.text())+spriteSVG();
else $('sprites').innerHTML=spriteSVG();

let state,demo,seat='demo-0',credentials,socket,reconnectTimer,showPrivate=true,scenario='base',orbit=0;
const names=['Morgan','Rowan','Ellis','Sage','Ash','Reed','Finley','River','Arden','Wren'];
const scenarios={
 base:{label:'Base council',count:7,roles:[],modules:[]},
 rogues:{label:'Rogues + Excalibur',count:7,roles:['rogues'],modules:['excalibur']},
 magic:{label:'Sorcerers + Excalibur',count:7,roles:['sorcerers'],modules:['excalibur']},
 messages:{label:'Messengers + Trapper',count:7,roles:['messengers'],modules:['trapper']},
 plots:{label:'Plots + Lady of the Lake',count:7,roles:[],modules:['plots','lady'],plotDeck:PLOT_DECK_LARGE},
 roles:{label:'Secrets of ten players',count:10,roles:['percival','morgana','mordred','oberon','cleric','untrustworthy'],modules:['lady']},
};
function error(message){$('error').textContent=message?.message??String(message);}
function clearError(){$('error').textContent='';}
function startDemo(key='base'){
 clearTimeout(reconnectTimer);if(socket){socket.onclose=null;socket.close();socket=null;}credentials=null;scenario=key;const cfg=scenarios[key];
 demo=createRoom('DEMO',names[0],'demo-0');for(let i=1;i<cfg.count;i++)join(demo,names[i],`demo-${i}`);
 if(cfg.roles.length||cfg.modules.length)act(demo,'demo-0',{type:'configure',roles:cfg.roles,modules:cfg.modules,plotDeck:cfg.plotDeck??[]});
 act(demo,'demo-0',{type:'start'});seat=waitingOn(demo)||demo.players[demo.leader].id;showPrivate=true;state=view(demo,seat);render();clearError();
}
async function post(url,body){const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const result=await response.json();if(!response.ok)throw Error(result.error||'Request failed.');return result;}
function connect(c){
 clearTimeout(reconnectTimer);credentials=c;demo=null;seat=c.id;showPrivate=false;sessionStorage.setItem('avalon-seat',JSON.stringify(c));
 if(socket){socket.onclose=null;socket.close();}
 socket=new WebSocket(`${location.protocol==='https:'?'wss:':'ws:'}//${location.host}/api/${c.code}/socket?token=${encodeURIComponent(c.token)}`);
 socket.onmessage=event=>{if(event.data==='pong')return;const message=JSON.parse(event.data);if(message.type==='error')error(message.message);if(message.type==='state'){state=message.state;$('connect').hidden=true;render();}};
 socket.onclose=event=>{if(event.code===4001)return error('This seat was opened in another tab. Refresh here to resume it.');error('Connection lost. Reconnecting to your seat…');reconnectTimer=setTimeout(()=>connect(c),2000);};
 socket.onerror=()=>error('Connection interrupted. Your seat will reconnect.');
}
function command(action){
 clearError();try{
  if(demo){act(demo,seat,action);state=view(demo,seat);render();}
  else if(socket?.readyState===WebSocket.OPEN)socket.send(JSON.stringify(action));
  else throw Error('Wait for the table to reconnect.');
 }catch(reason){error(reason);}
}
setInterval(()=>{if(socket?.readyState===WebSocket.OPEN)socket.send('ping');},25000);
$('connect-toggle').onclick=()=>{$('connect').hidden=!$('connect').hidden;};
$('return-demo').onclick=()=>{sessionStorage.removeItem('avalon-seat');$('connect').hidden=true;startDemo();};
$('create-form').onsubmit=async event=>{event.preventDefault();try{const data=new FormData(event.currentTarget);connect(await post('/api/create',{name:data.get('name')}));}catch(reason){error(reason);}};
$('join-form').onsubmit=async event=>{event.preventDefault();try{const data=new FormData(event.currentTarget);connect(await post(`/api/${String(data.get('code')).trim().toUpperCase()}/join`,{name:data.get('name')}));}catch(reason){error(reason);}};
$('rules-toggle').onclick=()=>$('rules').showModal();$('close-rules').onclick=()=>$('rules').close();

function art(index,roleKey=null){
 if(style==='athlete')return `<svg viewBox="-65 -135 130 140" aria-hidden="true">${globalThis.MAArt.racer(ATHLETE_IDS[index%ATHLETE_IDS.length],{bob:false})}</svg>`;
 if(style==='blitz')return figureSVG(index%2===0,SUIT[index%4],'council-figure');
 return `<svg viewBox="0 0 ${roleKey?'100 120':'80 96'}" aria-hidden="true"><use href="#${roleKey?`r-${roleKey}`:`m${index%6}`}" width="${roleKey?100:80}" height="${roleKey?120:96}"/></svg>`;
}
function roleArt(roleKey){return ['assassin','morgana','evilRogue','evilSorcerer','evilMessenger','mordred','minion','brute','lunatic','revealer','trickster','oberon'].includes(roleKey)?'assassin':['percival','cleric','goodRogue','goodSorcerer'].includes(roleKey)?'captain':'duke';}
const person=id=>state.players.find(p=>p.id===id)?.name??'—';
const phaseLabels={lobby:'Gather the council',team:'The Leader assembles a Team',vote:'The council votes',quest:'The Quest is under way','charge-vote':'Charge holders cast the first votes',watch:'The Leader assigns the Watch',trap:'One card is set aside',excalibur:'Excalibur changes the outcome',lady:'The Lady examines an allegiance','plot-window':'A Plot card opportunity','plot-distribute':'The Leader distributes Plot cards','plot-immediate':'A Plot takes effect',recruitment:'The Assassin attempts recruitment',assassination:'One final accusation',over:'The council’s fate is decided'};
function fieldHTML(field){
 if(field.multiple)return `<fieldset class="checklist" data-name="${esc(field.name)}"><legend>${esc(field.label)}</legend>${field.options.map(option=>`<label><input type="checkbox" name="${esc(field.name)}" value="${esc(JSON.stringify(option.value))}">${esc(option.label)}</label>`).join('')}</fieldset>`;
 return `<label>${esc(field.label)}<select name="${esc(field.name)}">${field.options.map(option=>`<option value="${esc(JSON.stringify(option.value))}">${esc(option.label)}</option>`).join('')}</select></label>`;
}
phaseLabels['loyalty-check']='An allegiance is privately examined';
function formsHTML(){
 if(!state.forms.length)return `<p class="wait">Waiting for ${esc(demo?person(waitingOn(demo)):state.phase==='quest'?'the remaining Team members':state.phase==='vote'?'the remaining votes':'another player')}.</p>${demo?'<button id="wait-player">View waiting player</button>':''}`;
 return state.forms.map((form,index)=>`<form class="command" data-form="${index}">${form.fields.map(fieldHTML).join('')}<button>${form.type==='quest'?cardSymbol(form.card):form.type==='loyalty-report'?cardSymbol(form.report):form.type==='plot'?plotSymbol(state.players.find(p=>p.id===seat).plots.find(c=>c.id===form.card).kind):''}${esc(form.label)}</button></form>`).join('');
}
function lobbyHTML(){
 if(state.phase!=='lobby')return '';
 const host=seat===state.host;
 return `<section class="lobby"><span class="eyebrow">Before the reveal</span><h2>Build your game</h2><p>The base game is selected by default. Add role groups and modules below. Quotas follow the number of joined players, with a minimum setup of five. Any included Evil character may also serve as Assassin.</p><form id="config"><h3>Optional roles</h3><div class="options">${state.roleOptions.map(option=>`<label><input type="checkbox" name="role" value="${option.id}" ${state.config.roles.includes(option.id)?'checked':''} ${host?'':'disabled'}>${esc(option.name)}</label>`).join('')}</div><h3>Expansion modules</h3><div class="options">${state.modules.map(option=>`<label><input type="checkbox" name="module" value="${option.id}" ${state.config.modules.includes(option.id)?'checked':''} ${host?'':'disabled'}>${esc(option.name)}</label>`).join('')}</div><label>Assassin role<select name="assassinRole" ${host?'':'disabled'}><option value="assassin">Separate Assassin</option>${Object.entries(ROLES).filter(([,r])=>r.team==='evil'&&r.name!=='Assassin'&&r.name!=='Minion of Mordred').map(([id,r])=>`<option value="${id}" ${state.config.assassinRole===id?'selected':''}>${esc(r.name)} also serves as Assassin</option>`).join('')}</select></label><details><summary>Plot deck inventory</summary><p class="lobby-note">The printed rulebook does not list each Plot card’s count. The reference deck follows an online implementation and is not certified as the physical edition. You can replace it here. Five or six players need seven cards; seven or more need fifteen.</p><textarea name="plotDeck" aria-label="Plot deck JSON">${esc(JSON.stringify(state.config.plotDeck.length?state.config.plotDeck:state.players.length<=6?PLOT_DECK_SMALL:PLOT_DECK_LARGE))}</textarea><button type="button" id="reference-deck">Use reference deck for current player count</button></details>${host?'<button class="configure">Save game settings</button>':'<p>Only the host can change the game settings.</p>'}</form></section>`;
}
function render(){
 const current=state.players.findIndex(p=>p.id===seat),name=person(seat),successes=state.history.filter(h=>h.success).length,fails=state.history.filter(h=>!h.success).length;
 let html=`<section class="topline"><div><span class="eyebrow">${demo?'Interactive prototype · local demo':`Private table · ${esc(state.code)}`}</span><h1>${esc(phaseLabels[state.phase]??state.phase)}</h1><span class="roominfo">${state.players.length} players · ${state.config.roles.length+state.config.modules.length?'Expanded game':'Base game'}${demo?' · switch seats to play every decision':` · playing as ${esc(name)}`}</span></div>`;
 if(demo)html+=`<div class="demobar"><label>Scenario <select id="scenario">${Object.entries(scenarios).map(([key,cfg])=>`<option value="${key}" ${scenario===key?'selected':''}>${esc(cfg.label)}</option>`).join('')}</select></label><button id="demo-step">Play next demo action</button><button id="demo-reset">Reset demo</button></div>`;
 html+='</section><div class="workspace"><section class="council"><div class="camera"><label>Orbit the council <input id="orbit" type="range" min="-35" max="35" value="'+orbit+'"></label><span>Drag empty table to orbit</span></div><div class="board-space" style="--orbit:'+orbit+'deg">';
 html+=`<div class="quest-track">${Array.from({length:5},(_,i)=>{const result=state.history.find(h=>h.quest===i+1);return `<div class="quest ${result?(result.success?'good':'evil'):state.quest===i+1?'current':''}"><span class="number">${i+1}</span><strong>${result?(result.success?'SUCCESS':'FAIL'):state.questSizes[i]??'—'}</strong><small>${result?'Quest resolved':'on the Team'}${i===3&&state.players.length>=7?' · 2 Fails':''}</small></div>`;}).join('')}</div>`;
 html+=`<div class="roster">${state.players.map((p,i)=>{const angle=(i/state.players.length*360-90)*Math.PI/180,x=Math.cos(angle)*39,y=Math.sin(angle)*39;const team=state.team.includes(p.id);const roleLabel=p.role?state.roleNames[p.role]:null;const submitted=state.submissions.includes(p.id);return `<${demo?'button':'div'} class="seat ${p.id===seat?'selected':''} ${state.leader===p.id?'leader':''} ${team?'team':''}" style="--tilt:${(i%3-1)*2}deg;--x:${x.toFixed(1)}%;--y:${y.toFixed(1)}%" ${demo?`data-seat="${esc(p.id)}" aria-label="View ${esc(p.name)}’s seat"`:''}><span class="seat-art">${art(i)}</span><span class="seat-name">${esc(p.name)}${p.id===seat?' · you':''}</span><span class="seat-meta">${roleLabel?esc(roleLabel):submitted?'Card committed':state.voted.includes(p.id)?'Vote cast':team?'On the Team':'Council member'}${state.watch===p.id?' · Watch':''}</span>${team?'<span class="pick">T</span>':''}</${demo?'button':'div'}>`;}).join('')}</div></div>`;
 html+=`<div class="evidence"><h2>${state.phase==='over'?`${esc(state.winner==='good'?'Good':'Evil')} prevails`:state.team.length?'The proposed Team':'The round table'}</h2><p>${state.phase==='over'?esc(state.reason):state.team.length?state.team.map(id=>esc(person(id))).join(' · '):state.phase==='lobby'?'Share your room code, choose any expansions, and deal the roles.':`The Leader is ${esc(person(state.leader))}. Discuss what you know, conceal what you must, and choose who to trust.`}</p>${state.phase==='over'&&state.partialWinners.length?`<p>Partial Rogue victory: ${state.partialWinners.map(id=>esc(person(id))).join(', ')}.</p>`:''}${state.faceup.map(item=>`<span class="tally">${esc(person(item.id))}: ${esc(item.card)}</span>`).join('')}${Object.entries(state.votes).map(([id,vote])=>`<span class="tally ${vote?'approve':'reject'}">${esc(person(id))} ${vote?'approves':'rejects'}</span>`).join('')}<div class="stats"><span>${successes} SUCCESS</span><span>${fails} FAIL</span><span>${state.rejects}/5 REJECTED</span>${state.lady?`<span>LADY: ${esc(person(state.lady))}</span>`:''}</div></div></section>`;
 html+='<aside class="sidebar">';
 if(state.private)html+=`<section class="private-card"><span class="eyebrow">Your allegiance</span>${showPrivate?`<div class="portrait">${art(current,roleArt(state.private.role))}</div><h2>${esc(state.private.roleName)}</h2><span class="alignment">${state.private.team}${state.private.assassin?' · also the Assassin':''}</span><ul>${state.private.information.length?state.private.information.map(info=>`<li>${esc(info)}</li>`).join(''):'<li>You have no additional private knowledge.</li>'}</ul>${state.private.messagesUsed?`<p class="reveal">${state.private.messagesUsed}${state.private.role==='evilMessenger'?'':'/2'} Message cards used</p>`:''}`:'<h2>Keep your role secret</h2><p>Your role and private knowledge are visible only to this seat.</p>'}<button id="private-toggle" class="reveal">${showPrivate?'Conceal private information':'Reveal my role'}</button></section>`;
 html+=`<section class="actions"><span class="eyebrow">${esc(name)}’s decision</span><h2>${state.forms.length?'Your move':'The council deliberates'}</h2>${formsHTML()}${state.players[current]?.plots.length?`<div class="plotlist">Held Plot cards: ${state.players[current].plots.map(c=>esc(c.name)).join(', ')}</div>`:''}</section></aside></div>`;
 html+=lobbyHTML();html+=`<details class="log"><summary>Council record</summary><ol>${state.log.map(line=>`<li>${esc(line)}</li>`).join('')}</ol></details>`;
 $('app').innerHTML=html;
 decorateCards();
 bind();
}
function decorateCards(){
 const alignment=document.querySelector('.alignment');
 if(alignment)alignment.insertAdjacentHTML('afterbegin',cardSymbol(state.private.team));
 document.querySelectorAll('.quest-track .quest').forEach((element,index)=>{const result=state.history.find(h=>h.quest===index+1);if(result)element.insertAdjacentHTML('afterbegin',cardSymbol(result.success?'success':'fail'));});
 const shownCards=[...document.querySelectorAll('.evidence .tally')];
 state.faceup.forEach((item,index)=>shownCards[index]?.insertAdjacentHTML('afterbegin',cardSymbol(item.card)));
 if(state.history.length)document.querySelector('.evidence').insertAdjacentHTML('beforeend',`<div class="public-quests"><h3>Public Quest record</h3>${state.history.map(result=>`<div class="quest-record"><strong>Quest ${result.quest}</strong><span class="quest-record-result">${cardSymbol(result.success?'success':'fail')}${result.success?'Success':'Fail'}</span><span class="revealed-cards">${result.cards.map(kind=>cardSymbol(kind)).join('')}</span></div>`).join('')}<p>Message tokens: ${state.goodMessages} Good · ${state.evilMessages} Evil</p></div>`);
 const held=state.players.filter(player=>player.plots.length);
 if(state.pendingPlots.length)document.querySelector('.evidence').insertAdjacentHTML('beforeend',`<div class="public-plots"><h3>Drawn Plot cards</h3>${state.pendingPlots.map(card=>`<span class="plot-card">${plotSymbol(card.kind)}${esc(card.name)}</span>`).join(' ')}</div>`);
 if(held.length)document.querySelector('.evidence').insertAdjacentHTML('beforeend',`<div class="public-plots"><h3>Public Plot cards</h3>${held.map(player=>`<p><strong>${esc(player.name)}</strong> ${player.plots.map(card=>`<span class="plot-card">${plotSymbol(card.kind)}${esc(card.name)}</span>`).join(' ')}</p>`).join('')}</div>`);
 const owned=document.querySelector('.plotlist');
 if(owned)owned.innerHTML=`Held Plot cards: ${state.players.find(player=>player.id===seat).plots.map(card=>`<span class="plot-card">${plotSymbol(card.kind)}${esc(card.name)}</span>`).join(' ')}`;
}
function bind(){
 document.querySelectorAll('[data-seat]').forEach(button=>button.onclick=()=>{seat=button.dataset.seat;state=view(demo,seat);render();clearError();});
 if($('private-toggle'))$('private-toggle').onclick=()=>{showPrivate=!showPrivate;render();};
 if($('scenario'))$('scenario').onchange=event=>startDemo(event.target.value);
 if($('demo-reset'))$('demo-reset').onclick=()=>startDemo(scenario);
 if($('demo-step'))$('demo-step').onclick=stepDemo;
 if($('wait-player'))$('wait-player').onclick=()=>{seat=waitingOn(demo)||seat;state=view(demo,seat);render();};
 document.querySelectorAll('form.command').forEach(element=>element.onsubmit=event=>{
  event.preventDefault();const form=state.forms[Number(element.dataset.form)],action={...form};delete action.fields;delete action.label;
  for(const field of form.fields){if(field.multiple)action[field.name]=[...element.querySelectorAll(`input[name="${field.name}"]:checked`)].map(input=>JSON.parse(input.value));else action[field.name]=JSON.parse(element.elements[field.name].value);}
  command(action);
 });
 if($('config'))$('config').onsubmit=event=>{event.preventDefault();try{const form=event.currentTarget,data=new FormData(form);command({type:'configure',roles:data.getAll('role'),modules:data.getAll('module'),assassinRole:data.get('assassinRole'),plotDeck:JSON.parse(data.get('plotDeck'))});}catch(reason){error(reason);}};
 if($('reference-deck'))$('reference-deck').onclick=()=>{document.querySelector('textarea[name="plotDeck"]').value=JSON.stringify(state.players.length<=6?PLOT_DECK_SMALL:PLOT_DECK_LARGE);};
 if($('orbit'))$('orbit').oninput=event=>{orbit=Number(event.target.value);document.querySelector('.board-space').style.setProperty('--orbit',orbit+'deg');};
 if(style==='3d'){
  const table=document.querySelector('.board-space');let start=null;
  table.onpointerdown=event=>{if(event.target.closest('button'))return;start={x:event.clientX,value:orbit};table.setPointerCapture(event.pointerId);};
  table.onpointermove=event=>{if(!start)return;orbit=Math.max(-35,Math.min(35,start.value+(event.clientX-start.x)/5));table.style.setProperty('--orbit',orbit+'deg');$('orbit').value=orbit;};
  table.onpointerup=()=>{start=null;};table.onpointercancel=()=>{start=null;};
 }
}
function stepDemo(){
 if(!demo)return;const id=waitingOn(demo);if(!id){return error('The demo is complete. Reset it to play again.');}seat=id;state=view(demo,seat);let form=state.forms[0];
 if(!form)return;
 if(state.phase==='plot-window')form=state.forms.find(f=>f.type==='plot-pass')??form;
 if(state.phase==='quest')form=state.forms.find(f=>f.card==='success')??form;
 const action={...form};delete action.fields;delete action.label;
 for(const field of form.fields){action[field.name]=field.multiple?field.options.slice(0,QUEST_SIZES[demo.players.length][demo.quest]+(demo.config.modules.includes('trapper')?1:0)).map(o=>o.value):field.options[0]?.value;}
 if(action.type==='propose'&&demo.config.modules.includes('excalibur'))action.excalibur=action.team.find(t=>t!==seat);
 command(action);
}

const saved=sessionStorage.getItem('avalon-seat');
if(saved){try{const c=JSON.parse(saved);connect(await post(`/api/${c.code}/resume`,{token:c.token}));}catch(reason){sessionStorage.removeItem('avalon-seat');startDemo();error(reason);}}
else startDemo();
