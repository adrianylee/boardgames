import {renderView} from './view.js';
import {mountLanding} from './landing.js';
import {celebrate} from './celebrate.js';
const $=s=>document.querySelector(s),app=$('#app'),bar=$('#bar');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const quiet=()=>document.body.classList.contains('quiet-motion')||matchMedia('(prefers-reduced-motion: reduce)').matches;
const NUDGE_WINDOW=1500,CHEER_WINDOW=2000,PALETTE=['#ff3d8b','#ff7a1a','#ffc400','#2fc95a','#1fb6ff','#8a5cff','#ff4d4d','#00d1c1','#c04dff','#a3d900','#ff9f1c','#3d7bff','#ff66c4','#00c46a','#ffd60a','#6b5bff'];
const svg=(d,extra='')=>'<svg viewBox="0 0 24 24" aria-hidden="true" class="icon"'+extra+'><path d="'+d+'"/></svg>';
const ICON={
 dial:svg('M3.5 17a8.5 8.5 0 0 1 17 0M12 17 7.5 10.5M12 17h.01'),
 bell:svg('M12 3a6 6 0 0 0-6 6v4l-2 3h16l-2-3V9a6 6 0 0 0-6-6zm-2 15a2 2 0 0 0 4 0'),
 sound:svg('M4 9v6h4l5 4V5L8 9H4zm12.5-.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12'),
 mute:svg('M4 9v6h4l5 4V5L8 9H4zm12 1 5 5m0-5-5 5'),
 motion:svg('M4 12c2.5-5 5.5-5 8 0s5.5 5 8 0M4 6h3M4 18h3'),
 still:svg('M4 12h16M4 6h3M4 18h3'),
 help:svg('M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zm-2.6-11.4A2.7 2.7 0 0 1 12 7.8c1.5 0 2.7 1 2.7 2.3 0 2-2.7 2.1-2.7 3.9m0 3h.01'),
 gear:svg('M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm7.4-3a7.4 7.4 0 0 0-.1-1.3l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-2.2-1.3L14.3 3h-4l-.4 2.5a7.6 7.6 0 0 0-2.2 1.3l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.6l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 0 0 2.2 1.3l.4 2.5h4l.4-2.5a7.6 7.6 0 0 0 2.2-1.3l2.4 1 2-3.4-2-1.6c.1-.4.1-.9.1-1.3z'),
 link:svg('M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.2 1.2M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2'),
 exit:svg('M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 16l-4-4 4-4M6 12h10'),
 quiet:svg('M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 11.5 5.4M19 11a7 7 0 0 1-.6 2.8M12 18v3M3 3l18 18'),
 eye:svg('M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'),
 left:svg('M15 18l-6-6 6-6'),right:svg('M9 18l6-6-6-6'),
 party:svg('M4 20 9 7l8 8-13 5zM14 4l1 2m4 3 2-1m-4-4 1-2m-3 7 4-4'),
 send:svg('M4 12 20 4l-6 16-3-7-7-1z'),
};
let state=null,seat=null,leaving=false,preview=0,dialTimer=null,draggingDial=false,landed=false,menuOpen=false;
let chatTab='table',seen=null,chatDraft='',clueDraft='',pressed='',nudgeMark=null,cheerMark=null,shownScores={},lastChatCount=0;
const params=new URLSearchParams(location.search);
const pref=(key,fallback)=>{try{return localStorage.getItem(key)??fallback;}catch{return fallback;}};
const settings={sound:pref('Wavelength-sound','on')!=='off',motion:pref('Wavelength-motion','on')!=='off'};
document.body.classList.toggle('quiet-motion',!settings.motion);
function toggle(key){settings[key]=!settings[key];try{localStorage.setItem('Wavelength-'+key,settings[key]?'on':'off');}catch{}document.body.classList.toggle('quiet-motion',!settings.motion);render();}
function notice(text,kind=''){const box=$('#notices'),n=document.createElement('div');n.className='notice '+kind;n.textContent=text;box.append(n);while(box.children.length>3)box.firstChild.remove();setTimeout(()=>{n.classList.add('leaving');setTimeout(()=>n.remove(),quiet()?0:260);},4500);}
async function post(url,b){let r;try{r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b),signal:AbortSignal.timeout(8000)});}catch{throw Object.assign(Error('Can’t reach the server. Check your connection.'),{status:0});}const v=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(Error(v.error||'Request failed.'),{status:r.status});return v;}

// Connection. A socket the server refuses looks like any network drop (close 1006), so every reconnect
// first asks /resume whether the seat still exists, and a silent half-open socket is caught by pings.
const link={ws:null,status:'idle',retry:0,timer:null,lastSeen:0,pingAt:0,probeAt:0};
const LABELS={idle:'Not connected',connecting:'Connecting',live:'Connected',reconnecting:'Reconnecting',elsewhere:'Open in another tab'};
function setStatus(status){link.status=status;const dot=$('#conn-dot');if(dot){dot.dataset.conn=status;dot.title=dot.ariaLabel=LABELS[status];}}
function send(a){if(link.ws?.readyState===1)link.ws.send(JSON.stringify(a));else notice('Reconnecting. Try again in a moment.');}
function saveSeat(credentials){seat=credentials;sessionStorage.setItem('wavelength-seat',JSON.stringify(seat));const u=new URL(location);u.searchParams.delete('room');u.searchParams.delete('mode');history.replaceState(null,'',u);}
function dropSocket(){clearTimeout(link.timer);const old=link.ws;link.ws=null;if(old){old.onopen=old.onmessage=old.onclose=old.onerror=null;try{old.close();}catch{}}}
function openSocket(){dropSocket();const ws=new WebSocket((location.protocol==='https:'?'wss:':'ws:')+'//'+location.host+'/api/'+seat.code+'/socket?token='+encodeURIComponent(seat.token));link.ws=ws;
 setStatus(link.status==='live'||link.status==='reconnecting'?'reconnecting':'connecting');
 link.timer=setTimeout(()=>{if(link.ws===ws&&ws.readyState!==1){dropSocket();schedule();}},8000);
 ws.onopen=()=>{clearTimeout(link.timer);link.retry=0;link.lastSeen=Date.now();setStatus('live');};
 ws.onmessage=e=>{link.lastSeen=Date.now();if(e.data==='pong')return;const msg=JSON.parse(e.data);if(msg.type==='error')notice(msg.message);if(msg.type==='state')onState(msg.state);if(msg.type==='nudge')onNudge(msg);if(msg.type==='celebrate')onCelebrate(msg);};
 ws.onclose=e=>{link.ws=null;if(leaving)return;if(e.code===4001){setStatus('elsewhere');render();return;}schedule();};
 ws.onerror=()=>{};}
function schedule(delay){clearTimeout(link.timer);setStatus('reconnecting');const wait=delay??Math.min(500*2**link.retry++,8000)*(.8+Math.random()*.4);link.timer=setTimeout(reconnect,wait);}
async function reconnect(){if(!seat||leaving||link.resuming)return;clearTimeout(link.timer);link.resuming=true;try{const fresh=await post('/api/'+seat.code+'/resume',{token:seat.token});if(!leaving){saveSeat(fresh);openSocket();}}catch(e){if(e.status===403||e.status===404)seatGone(e.message);else schedule();}finally{link.resuming=false;}}
function seatGone(reason){dropSocket();sessionStorage.removeItem('wavelength-seat');seat=null;state=null;setStatus('idle');render();notice(reason+' Start a new room or ask for a fresh invite.');}
function connect(credentials){leaving=false;saveSeat(credentials);link.retry=0;shownScores={};seen=null;openSocket();}
function wake(){if(!seat||leaving||link.status==='elsewhere')return;if(link.ws?.readyState===1){link.probeAt=Date.now();link.ws.send('ping');setTimeout(()=>{if(link.ws?.readyState===1&&link.lastSeen<link.probeAt){link.retry=0;reconnect();}},3000);}else{link.retry=0;reconnect();}}
setInterval(()=>{const ws=link.ws,now=Date.now();if(ws?.readyState!==1)return;const waiting=link.pingAt>link.lastSeen;if(waiting&&now-link.pingAt>10000){link.retry=0;reconnect();}else if(!waiting&&now-link.lastSeen>8000){link.pingAt=now;ws.send('ping');}},5000);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')wake();});addEventListener('online',wake);addEventListener('pageshow',e=>{if(e.persisted)wake();});

// Table talk events. Presses are never replayed, so a reload never shakes or showers anyone.
let audio=null;addEventListener('pointerdown',()=>{try{audio??=new AudioContext();audio.resume();}catch{}},{once:true});
function bell(){if(!settings.sound)return;try{audio??=new AudioContext();audio.resume();const t=audio.currentTime;[0,.22].forEach(d=>{const o=audio.createOscillator(),g=audio.createGain();o.type='sine';o.frequency.value=1046;g.gain.setValueAtTime(0,t+d);g.gain.linearRampToValueAtTime(.15,t+d+.01);g.gain.exponentialRampToValueAtTime(.001,t+d+.55);o.connect(g).connect(audio.destination);o.start(t+d);o.stop(t+d+.6);});}catch{}}
function shake(){if(quiet())return;app.animate([{transform:'none'},{transform:'translate(-9px,3px) rotate(-.4deg)'},{transform:'translate(9px,-3px) rotate(.4deg)'},{transform:'translate(-7px,2px) rotate(-.3deg)'},{transform:'translate(7px,-2px) rotate(.3deg)'},{transform:'none'}],{duration:550,easing:'linear'});}
const CONFETTI=['#ff3d8b','#ffc400','#1fb6ff','#2fc95a','#8a5cff','#ff7a1a'];
const burst=(seed,ribbons,sound)=>celebrate({seed,ribbons,colors:CONFETTI,sound:settings.sound?sound:null});
const myIndex=()=>state?state.players.findIndex(p=>p.id===state.me):-1;
const nameAt=i=>state?.players[i]?.name??'Someone';
const fadeTimers={};
function fadeLater(kind,window){clearTimeout(fadeTimers[kind]);render();fadeTimers[kind]=setTimeout(render,window+50);}
function onNudge(e){if(!state)return;const me=myIndex();if(e.from===me){nudgeMark={key:pressed,count:e.count,until:Date.now()+NUDGE_WINDOW};fadeLater('nudge',NUDGE_WINDOW);}if(e.to.includes(me)){bell();shake();notice(nameAt(e.from)+' nudged you'+(e.count>1?' ×'+e.count:'')+'.','nudged');}}
function onCelebrate(e){const ribbons=e.n%2===0&&state?.phase==='over';burst(e.n,ribbons,ribbons?'confetti-pop-sound-effect.mp3':'confetti-pop.mp3');cheerMark={n:e.n,until:Date.now()+CHEER_WINDOW};fadeLater('cheer',CHEER_WINDOW);if(e.n===1&&e.from!==myIndex())notice(nameAt(e.from)+(state.phase==='over'?' sends congratulations.':' cheers.'));}
// Every screen sees the same state change, so a local burst on bullseye or game end is already in sync.
function autoCelebrate(prev,next){if(!prev||prev.code!==next.code)return;const shown=s=>s.phase==='reveal'||s.phase==='over',afterScreen=900;
 if(next.phase==='over'&&prev.phase!=='over')setTimeout(()=>{burst(next.round,true,'confetti-pop-sound-effect.mp3');setTimeout(()=>burst(next.round+1,false),700);},afterScreen);
 else if(next.phase==='reveal'&&next.result?.bullseye&&!(shown(prev)&&prev.round===next.round))setTimeout(()=>burst(next.round,true,'confetti-pop-sound-effect.mp3'),afterScreen);}
function onState(next){const prev=state;state=next;if(!seen)seen={table:maxId('table'),team:maxId('team'),log:maxId('log')};if(state.mode!=='versus'&&chatTab==='team')chatTab='table';if(state.me!==state.host)menuOpen=false;autoCelebrate(prev,next);if(!draggingDial){preview=state.needle??0;render();}}
const maxId=ch=>ch==='log'?state.history.length:Math.max(0,...(state.chat||[]).filter(m=>m.channel===ch).map(m=>m.id));

const RADIO_ART='<svg viewBox="0 0 500 420" class="landing-art"><g fill="none" stroke="#ffd9cc" stroke-width="3"><circle cx="250" cy="200" r="170"/><circle cx="250" cy="200" r="130"/><circle cx="250" cy="200" r="90"/></g><rect x="70" y="150" width="360" height="230" rx="28" fill="#fff" stroke="#1d2433" stroke-width="4"/><rect x="98" y="178" width="304" height="70" rx="10" fill="#1d2433"/><path d="M114 222H386M146 192v36M186 200v28M226 200v28M266 192v36M306 200v28M346 200v28" stroke="#13c4b5" stroke-width="3"/><path d="M290 186v54" stroke="#ff3b30" stroke-width="6" stroke-linecap="round"/><circle cx="345" cy="315" r="40" fill="#e8431f"/><circle cx="345" cy="315" r="24" fill="none" stroke="#fff" stroke-width="4"/><g stroke="#ffc21a" stroke-width="6" stroke-linecap="round">'+Array.from({length:6},(_,i)=>'<path d="M110 '+(282+i*14)+'H270"/>').join('')+'</g></svg>';
const CREDIT='Not affiliated with CMYK. Made using AI assistance. Please support the original creators and buy the game here: <a href="https://www.wavelength.zone/" target="_blank" rel="noopener">wavelength.zone</a>';
function landing(){mountLanding({root:app,title:'Wavelength',image:RADIO_ART,credit:CREDIT,room:params.get('room'),resume:seat?.code,onCreate:()=>enter(false),onJoin:()=>enter(true),onResume:()=>{leaving=false;link.retry=0;reconnect();}});}
async function enter(joining){const name=$('#name').value.trim(),code=$('#code').value.trim().toUpperCase();if(!name)throw Error('Enter your name first.');if(joining&&!/^[A-Z]{4}$/.test(code))throw Error('Enter a four-letter room code.');connect(await post(joining?'/api/'+code+'/join':'/api/create',{name}));}

// Top bar: brand and room on the left; settings, Copy invite and Exit on the right.
const iconButton=(id,icon,label,extra='')=>'<button class="icon-button" id="'+id+'" aria-label="'+label+'" title="'+label+'"'+extra+'>'+icon+'</button>';
function topbar(){const s=state,host=s&&s.me===s.host;
 return '<header class="topbar"><div class="brand"><span class="brand-tile">'+ICON.dial+'</span><span class="brand-name">Wavelength</span>'+(s?'<span class="room-code" title="Room code">'+s.code+'</span><i id="conn-dot" class="conn" data-conn="'+link.status+'" title="'+LABELS[link.status]+'" aria-label="'+LABELS[link.status]+'" role="img"></i>':'')+'</div><div class="bar-actions">'
 +iconButton('sound-toggle',settings.sound?ICON.sound:ICON.mute,'Sound',' aria-pressed="'+settings.sound+'"')
 +iconButton('motion-toggle',settings.motion?ICON.motion:ICON.still,'Animations',' aria-pressed="'+settings.motion+'"')
 +iconButton('rules-open',ICON.help,'Rules')
 +(host?'<div class="menu-wrap">'+iconButton('menu-toggle',ICON.gear,'Host options',' aria-expanded="'+menuOpen+'" aria-controls="host-menu"')+(menuOpen?hostMenu():'')+'</div>':'')
 +(s?'<button class="secondary" id="copy" title="Copy invite link">'+ICON.link+'<span class="copy-label">Copy invite</span></button>'+iconButton('leave',ICON.exit,'Exit'):'')+'</div></header>';}
function hostMenu(){const s=state;if(s.phase==='lobby')return '<div class="menu panel" id="host-menu"><b class="menu-title">Mode</b><div class="segmented" role="group" aria-label="Mode"><button data-mode="versus" aria-pressed="'+(s.mode==='versus')+'">Two teams</button><button data-mode="coop" aria-pressed="'+(s.mode==='coop')+'">Co-op</button></div><label class="check"><input type="checkbox" id="extreme" '+(s.lessExtreme?'checked':'')+'> Fewer edge targets</label></div>';
 return '<div class="menu panel" id="host-menu"><button class="danger" data-action="restart">Reset game</button></div>';}

const teamName=t=>state.mode==='coop'?'Team':t===0?'Left team':'Right team';
const dot=p=>'<span class="pdot" style="--player:'+p.color+'"></span>';
const byId=id=>state.players.find(p=>p.id===id);
function badge(key){return nudgeMark&&nudgeMark.key===key&&Date.now()<nudgeMark.until?'<span class="press-count">×'+nudgeMark.count+'</span>':'';}
function nudgeButton(){const s=state,w=s.waiting||[];if(s.phase==='over'||!w.length||w.includes(s.me))return '';const who=w.length===1?byId(w[0])?.name:s.mode==='coop'?'guessers':teamName(byId(w[0])?.team);return '<button class="secondary nudge" data-nudge="">'+ICON.bell+'<span>Nudge '+esc(who)+'</span>'+badge('nudge:')+'</button>';}
function cheerButton(label){const n=cheerMark&&Date.now()<cheerMark.until?'<span class="celebrate-count">×'+cheerMark.n+'</span>':'';return '<button class="secondary congrats" data-celebrate>'+ICON.party+'<span>'+label+'</span>'+n+'</button>';}
const canStart=s=>s.mode==='coop'?s.players.length>=2:[0,1].every(t=>s.players.filter(p=>p.team===t).length>=2);

// Turn banner: who is the Psychic, the one action, and the buttons for it.
function banner(){const s=state,me=byId(s.me),psychic=s.psychic===s.me,P=byId(s.psychic),r=s.result;
 let title,sub,acts='';
 if(s.phase==='lobby'){const ready=canStart(s);title=s.me===s.host?'Start the game':'Waiting for host';sub=(s.mode==='coop'?'Co-op · 7 cards':'Two teams · first to 10')+(ready?'':' · '+(s.mode==='coop'?'Need 2 players':'Need 2 per team'));
  acts=s.me===s.host?'<button class="primary" data-action="start" '+(ready?'':'disabled')+'>Start</button>':nudgeButton();}
 else{
  const guesser=!psychic&&(s.mode==='coop'||me.team===s.active),opponent=s.mode==='versus'&&me.team!==s.active;
  const who=dot(P)+'<b>'+esc(P?.name)+'</b> is the Psychic';
  const turn=s.mode==='versus'?' · <span class="team-pill" style="--team:var(--team-'+(s.phase==='side'?1-s.active:s.active)+')">'+teamName(s.phase==='side'?1-s.active:s.active)+'</span>':'';
  sub='Round '+s.round+' · '+who+turn;
  title={spectrum:'Pick a card',clue:'Give a clue',guess:'Move the dial',side:'Left or right?',ready:'Reveal'}[s.phase];
  if(s.phase==='guess'&&guesser)acts='<button class="primary" data-action="lock">Lock dial</button>';
  if(s.phase==='side'&&opponent)acts='<button class="primary" data-side="left">'+ICON.left+'Left</button><button class="primary" data-side="right">Right'+ICON.right+'</button>';
  if(s.phase==='ready'&&psychic)acts='<button class="primary" data-action="reveal">Reveal</button>';
  if(psychic&&['guess','side'].includes(s.phase))acts+='<span class="quiet-chip" title="Psychic stays quiet until the reveal">'+ICON.quiet+'Stay quiet</span>';
  if(s.phase==='reveal'){title=s.mode==='coop'?'+'+r.points:'+'+r.points+' '+teamName(r.team)+(r.opponent?' · +1 '+teamName(1-r.team):'');
   sub=(r.bullseye?'Bullseye · ':'')+(s.mode==='coop'?s.remaining+' cards left':s.suddenRemaining!==null?'Sudden death':'Round '+s.round);
   acts=cheerButton('Cheer')+((psychic||s.me===s.host)?'<button class="primary" data-action="next">Next round</button>':'');}
  if(s.phase==='over'){title=s.mode==='coop'?s.scores[0]+' points':teamName(s.winner)+' wins';sub=s.mode==='coop'?'Game over':s.scores[0]+' – '+s.scores[1];acts=cheerButton('Congratulate')+(s.me===s.host?'<button class="primary" data-action="restart">New game</button>':'');}
  if(!['reveal','over'].includes(s.phase)||!(psychic||s.me===s.host))acts+=nudgeButton();}
 return '<section class="panel turn-banner" data-phase="'+s.phase+'"><div class="turn-text"><h1 data-motion-key="title-'+s.round+'-'+s.phase+'">'+title+'</h1><p>'+sub+'</p></div><div class="turn-actions">'+acts+'</div></section>';}

function wedge(lo,hi,cls){lo=Math.max(0,lo);hi=Math.min(180,hi);if(hi<lo)return '';let points='300,300 ';for(let v=lo;v<=hi;v+=.6){points+=(300-260*Math.cos(v*Math.PI/180))+','+(300-260*Math.sin(v*Math.PI/180))+' ';}points+=(300-260*Math.cos(hi*Math.PI/180))+','+(300-260*Math.sin(hi*Math.PI/180));return '<polygon class="'+cls+'" points="'+points+'"/>';}
function dial(){const t=state.target,visible=Number.isFinite(t),open=state.phase==='reveal'||state.phase==='over',ticks=Array.from({length:37},(_,i)=>{const v=i*5,r=i%3?273:281,a=v*Math.PI/180;return '<path d="M'+(300-266*Math.cos(a))+' '+(300-266*Math.sin(a))+'L'+(300-r*Math.cos(a))+' '+(300-r*Math.sin(a))+'"/>';}).join('');
 const bands=visible?'<g id="bands-'+(open?'open':'peek')+'-'+state.round+'" class="bands '+(open?'opening':'peek')+(open&&state.result?.bullseye?' bullseye':'')+'">'+wedge(t-15,t+15,'b2')+wedge(t-9,t+9,'b3')+wedge(t-3,t+3,'b4')+'</g>':'<g id="bands-hidden" class="hidden-bands"><path d="M90 300A210 210 0 0 1 510 300M145 300A155 155 0 0 1 455 300M200 300A100 100 0 0 1 400 300"/></g>';
 const screen=open?'<g clip-path="url(#dial-upper)"><path id="screen-'+state.round+'" class="screen" d="M40 300A260 260 0 0 1 560 300Z"/></g>':'';
 return '<svg class="dial" id="dial" viewBox="0 0 600 330" role="img" aria-label="Dial, target '+(visible?'visible':'hidden')+'"><defs><clipPath id="dial-upper"><rect x="0" y="0" width="600" height="300"/></clipPath></defs><path class="rim" d="M14 300A286 286 0 0 1 586 300Z"/><g class="ticks">'+ticks+'</g><path class="face" d="M40 300A260 260 0 0 1 560 300Z"/>'+bands+screen+'<g class="needle" id="needle" style="transform:rotate('+preview+'deg);transform-origin:300px 300px"><path d="M300 291L58 300L300 309Z"/></g><circle class="hub" cx="300" cy="300" r="30"/><circle class="hub-ring" cx="300" cy="300" r="18"/>'+'</svg>';}

function board(){const s=state,psychic=s.psychic===s.me,me=byId(s.me),guesser=s.phase==='guess'&&!psychic&&(s.mode==='coop'||me.team===s.active);
 const score=(k,label,v,team)=>'<div class="score'+(team!==undefined&&s.active===team&&s.phase!=='over'?' active':'')+'" style="--team:var(--team-'+(team??0)+')"><span>'+label+'</span><strong data-score="'+k+'">'+v+'</strong></div>';
 const scores=s.mode==='coop'?score('a','Score',s.scores[0])+score('b','Cards left',s.remaining):score('a','Left team',s.scores[0],0)+score('b','Right team',s.scores[1],1);
 let controls='';
 if(s.phase==='spectrum'&&psychic)controls='<div class="cards">'+s.options.map((o,i)=>'<button class="card-pick" data-spectrum="'+i+'"><span>'+esc(o[0])+'</span>'+ICON.dial+'<span>'+esc(o[1])+'</span></button>').join('')+'</div>';
 if(s.phase==='clue'&&psychic)controls='<form id="clueform" class="clue-form"><input id="clueinput" maxlength="120" placeholder="Your clue" aria-label="Your clue" value="'+esc(clueDraft)+'" required autocomplete="off"><button class="primary">Send</button></form>';
 if(guesser)controls='<div class="dial-controls"><span>'+ICON.left+'</span><input id="slider" type="range" min="0" max="180" step=".1" value="'+preview+'" aria-label="Dial"><span>'+ICON.right+'</span></div>';
 return '<section class="panel board"><div class="scores">'+scores+'</div>'+dial()+'<div class="spectrum" data-motion-key="spectrum-'+s.round+'-'+(s.spectrum?1:0)+'"><span>'+esc(s.spectrum?.[0])+'</span>'+(s.clue?'<q class="clue">'+esc(s.clue)+'</q>':Number.isFinite(s.target)&&!['reveal','over'].includes(s.phase)?'<span class="peek">'+ICON.eye+'Only you see this</span>':'<span></span>')+'<span>'+esc(s.spectrum?.[1])+'</span></div>'+(controls?'<div class="board-controls" data-motion-key="controls-'+s.round+'-'+s.phase+'">'+controls+'</div>':'')+'</section>';}

function setup(){const s=state,me=byId(s.me);
 const swatches=PALETTE.map((c,i)=>{const owner=s.players.find(p=>p.color===c),mine=owner?.id===s.me,taken=owner&&!mine;return '<button class="swatch" style="--player:'+c+'" data-color="'+c+'" aria-pressed="'+mine+'" '+(taken?'disabled aria-label="Taken by '+esc(owner.name)+'" title="'+esc(owner.name)+'"':'aria-label="Colour '+(i+1)+'"')+'>'+(taken?esc(owner.name[0].toUpperCase()):'')+'</button>';}).join('');
 return '<section class="panel setup"><div class="you">'+dot(me)+'<b>'+esc(me.name)+'</b></div><h2>Colour</h2><div class="swatches">'+swatches+'</div>'+(s.mode==='versus'?'<h2>Team</h2><div class="segmented team-pick" role="group" aria-label="Team">'+[0,1].map(t=>'<button data-team="'+t+'" aria-pressed="'+(me.team===t)+'" style="--team:var(--team-'+t+')"><span class="team-chip"></span>'+teamName(t)+'</button>').join('')+'</div>':'')+'</section>';}

function playerRow(p){const s=state,live=s.phase!=='lobby',up=live&&s.waiting?.includes(p.id);
 return '<li class="player'+(up?' up':'')+(p.online?'':' offline')+'" style="--player:'+p.color+'">'+dot(p)+'<span class="pname">'+esc(p.name)+'</span>'+(p.id===s.me?'<span class="tag">you</span>':'')+(live&&p.id===s.psychic?'<span class="tag psychic">Psychic</span>':'')+'<i class="online" title="'+(p.online?'Online':'Offline')+'"></i>'+(p.id!==s.me?'<button class="bell" data-nudge="'+esc(p.id)+'" aria-label="Nudge '+esc(p.name)+'" title="Nudge '+esc(p.name)+'">'+ICON.bell+badge('nudge:'+p.id)+'</button>':'')+'</li>';}
function players(){const s=state,live=s.phase!=='lobby';
 const team=t=>{const members=s.players.filter(p=>s.mode==='coop'||p.team===t);return '<div class="team'+(live&&s.active===t&&s.mode==='versus'&&s.phase!=='over'?' active':'')+'" style="--team:var(--team-'+t+')"><div class="team-head"><span class="team-chip"></span><b>'+teamName(t)+'</b>'+(live?'<strong>'+s.scores[t]+'</strong>':'<small>'+members.length+'</small>')+'</div><ul>'+members.map(playerRow).join('')+'</ul></div>';};
 return '<section class="panel players" aria-label="Players">'+team(0)+(s.mode==='versus'?team(1):'')+'</section>';}

function activity(){const s=state,tabs=s.mode==='versus'?['table','team','log']:['table','log'],tab=tabs.includes(chatTab)?chatTab:'table',chat=s.chat||[],mine=myIndex();
 const unread=ch=>ch==='log'?s.history.length>(seen?.log??0):chat.some(m=>m.channel===ch&&m.id>(seen?.[ch]??0)&&m.p!==mine);
 const head='<div class="tabs" role="tablist" aria-label="Activity">'+tabs.map(ch=>'<button role="tab" id="tab-'+ch+'" aria-selected="'+(tab===ch)+'" tabindex="'+(tab===ch?0:-1)+'" data-chat-tab="'+ch+'">'+{table:'Table',team:'Team',log:'Log'}[ch]+(ch!==tab&&unread(ch)?'<i class="unread" aria-label="unread"></i>':'')+'</button>').join('')+'</div>';
 let body;
 if(tab==='log'){const rows=s.history.map((r,i)=>'<li data-motion-key="h'+(i+1)+'" style="--team:var(--team-'+(s.mode==='coop'?0:r.team)+')"><b>+'+r.points+(s.mode==='versus'?' '+teamName(r.team):'')+(r.opponent?' · +1 '+teamName(1-r.team):'')+'</b><span>“'+esc(r.clue)+'” · '+esc(r.spectrum?.join(' – '))+(r.bullseye?' · Bullseye':'')+'</span></li>').reverse().join('');body='<ul class="feed log" id="messages">'+(rows||'<li class="empty">No rounds yet</li>')+'</ul>';}
 else{const list=chat.filter(m=>m.channel===tab).slice(-60);body='<div class="feed" id="messages" role="log" aria-live="polite">'+(list.length?list.map(m=>{const p=s.players[m.p];return '<p data-motion-key="m'+m.id+'" class="'+(m.p===mine?'mine':'')+'" style="--player:'+(p?.color||'#999')+'"><b>'+esc(p?.name)+'</b>'+esc(m.text)+'</p>';}).join(''):'<p class="empty">'+(tab==='team'?'Only your team sees this':'No messages yet')+'</p>')+'</div><form class="chat" id="chatform"><input id="chatinput" maxlength="300" autocomplete="off" aria-label="'+(tab==='team'?'Team chat':'Table chat')+'" placeholder="'+(tab==='team'?'Message your team':'Message the table')+'" value="'+esc(chatDraft)+'"><button class="primary" aria-label="Send">Send</button></form>';}
 return '<section class="panel activity">'+head+body+'</section>';}

function table(){const s=state;return (link.status==='elsewhere'?'<div class="elsewhere panel" role="alert"><span>Open in another tab.</span><button class="primary" id="play-here">Play here</button></div>':'')+'<div class="table-grid"><div class="stage">'+banner()+(s.phase==='lobby'?setup():board())+'</div><aside class="sidebar">'+players()+activity()+'</aside></div>';}

function bind(){
 $('#sound-toggle').onclick=()=>toggle('sound');$('#motion-toggle').onclick=()=>toggle('motion');$('#rules-open').onclick=()=>$('#rules-dialog').showModal();
 if($('#menu-toggle'))$('#menu-toggle').onclick=e=>{e.stopPropagation();menuOpen=!menuOpen;render();};
 if(!state)return;
 const all=sel=>document.querySelectorAll(sel);
 all('[data-action]').forEach(b=>b.onclick=()=>{if(b.dataset.action==='restart'&&state.phase!=='over'&&!confirm('End this game and return everyone to the lobby?'))return;if(b.dataset.action==='restart')menuOpen=false;if(b.dataset.action==='lock'){clearTimeout(dialTimer);send({type:'dial',value:preview});}send({type:b.dataset.action});});
 all('[data-team]').forEach(b=>b.onclick=()=>send({type:'team',team:Number(b.dataset.team)}));
 all('[data-color]').forEach(b=>b.onclick=()=>send({type:'color',color:b.dataset.color}));
 all('[data-mode]').forEach(b=>b.onclick=()=>send({type:'configure',mode:b.dataset.mode,lessExtreme:state.lessExtreme}));
 if($('#extreme'))$('#extreme').onchange=e=>send({type:'configure',mode:state.mode,lessExtreme:e.target.checked});
 all('[data-spectrum]').forEach(b=>b.onclick=()=>send({type:'spectrum',index:Number(b.dataset.spectrum)}));
 all('[data-side]').forEach(b=>b.onclick=()=>send({type:'side',side:b.dataset.side}));
 all('[data-nudge]').forEach(b=>b.onclick=()=>{pressed='nudge:'+b.dataset.nudge;send(b.dataset.nudge?{type:'nudge',to:b.dataset.nudge}:{type:'nudge'});});
 all('[data-celebrate]').forEach(b=>b.onclick=()=>send({type:'celebrate'}));
 const tabs=[...all('[data-chat-tab]')].map(b=>b.dataset.chatTab);
 all('[data-chat-tab]').forEach(b=>b.onclick=()=>{chatTab=b.dataset.chatTab;render();$('#chatinput')?.focus();});
 if($('.tabs'))$('.tabs').onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();chatTab=tabs[(tabs.indexOf(chatTab)+(e.key==='ArrowRight'?1:tabs.length-1))%tabs.length];render();$('#tab-'+chatTab)?.focus();}};
 $('#copy').onclick=async()=>{const u=new URL(location);u.searchParams.set('room',state.code);u.searchParams.set('mode','join');try{await navigator.clipboard.writeText(u.href);notice('Invite copied · '+state.code);}catch{notice(u.href);}};
 $('#leave').onclick=()=>{leaving=true;menuOpen=false;dropSocket();state=null;setStatus('idle');render();};
 if($('#play-here'))$('#play-here').onclick=()=>{link.retry=0;reconnect();};
 if($('#clueform')){$('#clueinput').oninput=e=>{clueDraft=e.target.value;};$('#clueform').onsubmit=e=>{e.preventDefault();send({type:'clue',text:$('#clueinput').value});clueDraft='';};}
 if($('#chatform')){$('#chatinput').oninput=e=>{chatDraft=e.target.value;};$('#chatform').onsubmit=e=>{e.preventDefault();const text=$('#chatinput').value;if(!text.trim())return;send({type:'chat',text,channel:chatTab==='team'?'team':'table'});chatDraft='';$('#chatinput').value='';};}
 const me=byId(state.me),canDial=state.phase==='guess'&&state.me!==state.psychic&&(state.mode==='coop'||me.team===state.active);
 function setDial(v,immediate=false){$('#dial')?.classList.add('dial-dragging');preview=Math.max(0,Math.min(180,v));if($('#needle'))$('#needle').style.transform='rotate('+preview+'deg)';if($('#slider'))$('#slider').value=preview;clearTimeout(dialTimer);const value=preview;dialTimer=setTimeout(()=>{if(state.phase==='guess')send({type:'dial',value});},immediate?0:120);}
 const finishDial=()=>{$('#dial')?.classList.remove('dial-dragging');draggingDial=false;clearTimeout(dialTimer);if(state.phase==='guess')send({type:'dial',value:preview});else render();};
 if($('#slider')){$('#slider').onpointerdown=e=>{draggingDial=true;e.currentTarget.setPointerCapture(e.pointerId);};$('#slider').onpointerup=e=>{preview=Number(e.currentTarget.value);finishDial();};$('#slider').onlostpointercapture=()=>{if(draggingDial){draggingDial=false;render();}};$('#slider').oninput=e=>setDial(Number(e.target.value));$('#slider').onchange=e=>{preview=Number(e.target.value);finishDial();};$('#slider').onpointercancel=()=>{draggingDial=false;render();};}
 if(canDial&&$('#dial')){let dragging=false;const el=$('#dial');el.classList.add('can-drag');const update=e=>{const r=el.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*600-300,y=(e.clientY-r.top)/r.height*330-300;const a=Math.atan2(-y,-x)*180/Math.PI;setDial(a<0?(x<0?0:180):a);};el.onpointerdown=e=>{dragging=true;draggingDial=true;el.setPointerCapture(e.pointerId);update(e);};el.onpointermove=e=>{if(dragging)update(e);};el.onpointerup=e=>{update(e);dragging=false;finishDial();};el.onpointercancel=()=>{dragging=false;draggingDial=false;render();};}
}
document.addEventListener('click',e=>{if(menuOpen&&!e.target.closest('.menu-wrap')){menuOpen=false;render();}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&menuOpen){menuOpen=false;render();$('#menu-toggle')?.focus();}});
// After each render: count changed scores up, keep the chat scrolled to the newest line, mark the open tab read.
function afterRender(){
 app.querySelectorAll('[data-score]').forEach(el=>{const k=el.dataset.score,to=Number(el.textContent),from=shownScores[k];shownScores[k]=to;if(from===undefined||from===to||quiet())return;const start=performance.now(),tick=now=>{const p=Math.min(1,(now-start)/600);if(el.isConnected&&shownScores[k]===to){el.textContent=String(Math.round(from+(to-from)*(1-(1-p)**3)));if(p<1)requestAnimationFrame(tick);}};requestAnimationFrame(tick);el.animate([{transform:'scale(1)'},{transform:'scale(1.35)',offset:.35},{transform:'scale(1)'}],{duration:750,easing:'cubic-bezier(.2,.9,.3,1.2)'});});
 const box=$('#messages'),count=box&&chatTab!=='log'?box.querySelectorAll('[data-motion-key]').length:0;if(box&&chatTab!=='log'&&count!==lastChatCount)box.scrollTo({top:box.scrollHeight,behavior:quiet()||!lastChatCount?'auto':'smooth'});lastChatCount=count;
 if(seen&&state){const tab=state.mode==='versus'||chatTab!=='team'?chatTab:'table';seen[tab]=maxId(tab);}}
function render(){const focus=document.activeElement?.id,old=focus&&$('#'+focus)?.value,selection=focus&&$('#'+focus)?.selectionStart;
 renderView(bar,topbar());
 if(!state){lastChatCount=0;if(!landed){landed=true;document.body.classList.add('is-landing');landing();}bind();return;}
 landed=false;document.body.classList.remove('is-landing');renderView(app,table());bind();afterRender();
 if(focus==='slider'&&$('#slider'))$('#slider').focus();
 else if(focus&&$('#'+focus)&&['clueinput','chatinput'].includes(focus)){$('#'+focus).value=old;$('#'+focus).focus();if(typeof selection==='number')$('#'+focus).setSelectionRange(selection,selection);}
 else if(focus&&$('#'+focus)&&document.activeElement===document.body)$('#'+focus).focus();}
render();
try{const saved=JSON.parse(sessionStorage.getItem('wavelength-seat')),invite=params.get('room')?.toUpperCase();if(saved&&(!invite||invite===saved.code)){seat=saved;reconnect();}}catch{}
