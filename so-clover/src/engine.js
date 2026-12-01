import {CARDS} from './cards.js';
const need=(v,m)=>{if(!v)throw Error(m);};
const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
const card=id=>CARDS.find(c=>c.id===id);
export function wordAt(c,rotation,edge){return c.words[(edge-rotation+4)%4];}
export function pairs(board){const c=board.original.map(p=>card(p.card));const r=board.original.map(p=>p.rot);return [[wordAt(c[0],r[0],0),wordAt(c[1],r[1],0)],[wordAt(c[1],r[1],1),wordAt(c[3],r[3],1)],[wordAt(c[2],r[2],2),wordAt(c[3],r[3],2)],[wordAt(c[0],r[0],3),wordAt(c[2],r[2],3)]];}
export const COLORS=['#ff3d8b','#ff7a1a','#ffc400','#2fc95a','#1fb6ff','#8a5cff','#ff4d4d','#00d1c1','#c04dff','#a3d900','#ff9f1c','#3d7bff','#ff66c4','#00c46a','#ffd60a','#6b5bff'];
const freeColor=s=>COLORS.find(c=>!s.players.some(p=>p.color===c));
// Rooms saved before player colours existed get one on their next load.
function ensureColors(s){const seen=new Set();for(const p of s.players){if(!COLORS.includes(p.color)||seen.has(p.color))p.color=null;else seen.add(p.color);}for(const p of s.players)p.color??=freeColor(s);}
export function createRoom(code,name,id){return {code,host:id,players:[{id,name,color:COLORS[0],ready:false,score:null}],phase:'lobby',extras:1,total:0,history:[],spectator:0,round:0};}
export function join(s,name,id){ensureColors(s);need(s.phase==='lobby','This game has already started.');need(s.players.length<6,'A clover table holds six players.');s.players.push({id,name,color:freeColor(s),ready:false,score:null});}
function resolution(s){s.phase='resolve';s.attempt=1;s.placements=[null,null,null,null];s.fixed=[false,false,false,false];s.round=s.spectator+1;s.feedback=null;}
function getCurrent(s){return s.boards[s.spectator];}
function correct(board,p,slot){return !!p&&board.original[slot].uid===p.uid&&board.original[slot].rot===p.rot;}
// Hub lobby settings: decoy cards go through act() so its check runs; each roster seat's colour pick is set directly
// (a pick may sit on a default colour another seat holds), and unpicked seats take the colours left over.
export function configure(s,o,roster){
 act(s,s.host,{type:'options',extras:Number(o.extras??1)});
 const picks=roster.map(r=>r.c?.color),used=new Set();
 s.players.forEach((p,i)=>{if(COLORS.includes(picks[i])&&!used.has(picks[i])){p.color=picks[i];used.add(picks[i]);}else p.color=null;});
 for(const p of s.players)p.color??=freeColor(s);
}
export function act(s,id,a){
 const me=s.players.findIndex(p=>p.id===id);need(me>=0,'Seat not found.');ensureColors(s);
 if(a.type==='color'){need(s.phase==='lobby','Colours are chosen in the lobby.');need(COLORS.includes(a.color),'Choose a colour from the palette.');need(!s.players.some((p,i)=>i!==me&&p.color===a.color),'That colour is taken.');s.players[me].color=a.color;return;}
 if(a.type==='restart'){need(id===s.host,'Only the host can reset the game.');const fresh=createRoom(s.code,s.players[0].name,s.host);fresh.players=s.players.map(p=>({id:p.id,name:p.name,color:p.color,ready:false,score:null}));for(const k of Object.keys(s))delete s[k];Object.assign(s,fresh);return;}
 if(a.type==='options'){need(s.phase==='lobby'&&id===s.host,'Only the host can change the setup.');need(Number.isInteger(a.extras)&&a.extras>=1&&a.extras<=3,'Choose one to three extra cards.');s.extras=a.extras;return;}
 if(a.type==='start'){
 need(s.phase==='lobby'&&id===s.host,'Only the host can start the table.');need(s.players.length>=3,'So Clover needs three to six players.');const deck=shuffle(CARDS);
 s.boards=s.players.map(()=>{const original=Array.from({length:4},()=>({card:deck.pop().id,rot:Math.floor(Math.random()*4),uid:crypto.randomUUID()}));const extras=Array.from({length:s.extras},()=>({card:deck.pop().id,uid:crypto.randomUUID()}));return {original,candidates:shuffle([...original,...extras]).map(p=>({uid:p.uid,card:p.card})),clues:['','','','']};});
 s.players.forEach(p=>{p.ready=false;p.score=null;});s.phase='clues';s.total=0;s.history=[];s.spectator=0;s.round=0;return;
 }
 if(a.type==='clues'){
 need(s.phase==='clues'&&!s.players[me].ready,'Your clues are already sealed.');need(Array.isArray(a.clues)&&a.clues.length===4,'Write all four clues.');const clues=a.clues.map(c=>String(c??'').trim());need(clues.every(c=>c.length>0&&c.length<=40),'Each clue must be 1 to 40 characters.');need(clues.every(c=>!/\s/.test(c)),'A clue must be a single word. Join compound words or use a hyphen.');
 const ps=pairs(s.boards[me]);clues.forEach((c,i)=>need(!ps[i].some(w=>w.toLocaleLowerCase()===c.toLocaleLowerCase()),'A clue cannot be one of its keywords.'));
 s.boards[me].clues=clues;s.players[me].ready=true;if(s.players.every(p=>p.ready))resolution(s);return;
 }
 if(['place','rotate','remove','submit'].includes(a.type)){
 need(s.phase==='resolve','The team is not reconstructing a clover right now.');need(me!==s.spectator,'The Spectator must stay silent.');
 const board=getCurrent(s);
 if(a.type==='submit'){
 need(me===(s.spectator+1)%s.players.length,'The player to the Spectator’s left makes the final decision.');need(s.placements.every(Boolean),'Fill all four spaces before checking.');
 const matches=s.placements.map((p,i)=>correct(board,p,i)),count=matches.filter(Boolean).length;
 if(count===4||s.attempt===2){const score=count===4&&s.attempt===1?6:count;s.players[s.spectator].score=score;s.total+=score;s.fixed=matches;s.placements=s.placements.map((p,i)=>matches[i]?p:null);s.phase='result';s.result={player:s.spectator,score,correct:count,attempt:s.attempt};s.history.push(s.result);}
 else{s.attempt=2;s.fixed=matches;s.placements=s.placements.map((p,i)=>matches[i]?p:null);s.feedback='Correct cards stay in place. The rest return to the pool. One final attempt.';}
 return;
 }
 const slot=a.slot;need(Number.isInteger(slot)&&slot>=0&&slot<4,'Choose a clover space.');need(!s.fixed[slot],'That card is already correct.');
 if(a.type==='remove'){s.placements[slot]=null;return;}
 if(a.type==='rotate'){need(s.placements[slot],'Place a card before rotating it.');const direction=a.direction??1;need(direction===1||direction===-1,'Rotate one quarter turn left or right.');s.placements[slot].rot=(s.placements[slot].rot+direction+4)%4;return;}
 need(board.candidates.some(c=>c.uid===a.uid),'Choose a card from this pool.');need(Number.isInteger(a.rot)&&a.rot>=0&&a.rot<4,'Invalid orientation.');
 const previous=s.placements.findIndex(p=>p?.uid===a.uid);if(previous>=0){need(!s.fixed[previous],'That card is already correct.');s.placements[previous]=previous===slot?null:s.placements[slot];}s.placements[slot]={uid:a.uid,rot:a.rot};return;
 }
 if(a.type==='next'){need(s.phase==='result','Finish this clover first.');need(id===s.host||me===s.spectator,'The host or Spectator continues.');s.spectator++;if(s.spectator===s.players.length){s.phase='over';return;}resolution(s);return;}
 throw Error('Unknown action.');
}
function showCard(c){return {uid:c.uid,words:card(c.card).words};}
export function view(s,id,online=[]){
 ensureColors(s);
 const me=s.players.findIndex(p=>p.id===id),out={code:s.code,host:s.host,you:me,players:s.players.map(p=>({...p,online:online.includes(p.id)})),phase:s.phase,extras:s.extras,total:s.total,history:s.history,spectator:s.spectator,round:s.round,attempt:s.attempt,fixed:s.fixed,placements:s.placements,feedback:s.feedback,result:s.phase==='result'?s.result:null};
 if(s.phase==='lobby')out.palette=COLORS;
 if(s.phase==='clues'&&!s.players[me]?.ready){const b=s.boards[me];out.privateBoard=b.original.map(p=>({...showCard(p),rot:p.rot}));out.pairs=pairs(b);}
 if(['resolve','result'].includes(s.phase)){const b=getCurrent(s);out.clues=b.clues;out.candidates=b.candidates.map(showCard);if(s.phase==='result')out.solution=b.original.map(p=>({...showCard(p),rot:p.rot}));}
 return out;
}
export function canChat(s,id){const me=s.players.findIndex(p=>p.id===id);return me>=0&&!(s.phase==='resolve'&&me===s.spectator);}
export function waitingOn(s){if(s.phase==='clues')return s.players.find(p=>!p.ready)?.id;if(s.phase==='resolve')return s.players[(s.spectator+1)%s.players.length].id;return s.host;}
// Party stats: one clover per player, up to 6 points each. The game sets no pass mark, so a team succeeds with two thirds of the points.
export function result(s){
 if(s.phase!=='over')return null;
 const of=6*s.players.length,goal=Math.ceil(of*2/3);
 return {kind:'coop',mode:null,players:s.players.map(p=>p.id),success:s.total>=goal,reached:s.total,unit:'points',goal,of};
}
