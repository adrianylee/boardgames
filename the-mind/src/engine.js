const requireThat=(ok,msg)=>{if(!ok)throw Error(msg);};
function shuffled(){const deck=Array.from({length:100},(_,i)=>i+1);for(let i=99;i>0;i--){const j=Math.floor(Math.random()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]];}return deck;}
export const COLORS=['#ff3d8b','#ff7a1a','#ffc400','#2fc95a','#1fb6ff','#8a5cff','#ff4d4d','#00d1c1','#c04dff','#a3d900','#ff9f1c','#3d7bff','#ff66c4','#00c46a','#ffd60a','#6b5bff'];
const freeColor=s=>COLORS.find(c=>!s.players.some(p=>p.color===c));
// Rooms saved before player colours existed get one on their next view or action.
function backfillColors(s){for(const p of s.players)if(!COLORS.includes(p.color))p.color=freeColor(s);}
export function createRoom(code,name,id){return {code,host:id,phase:'lobby',players:[{id,name,color:COLORS[0],hand:[],ready:false}],level:1,lives:0,stars:0,top:0,played:[],events:[],serial:0};}
export function join(s,name,id){requireThat(s.phase==='lobby','Join before the group starts.');requireThat(s.players.length<4,'The Mind seats two to four players.');s.players.push({id,name,color:freeColor(s),hand:[],ready:false});}
function event(s,type,data={}){s.events.push({id:++s.serial,type,...data});s.events=s.events.slice(-40);}
function focus(s){s.phase='focus';for(const p of s.players)p.ready=false;}
function deal(s){const deck=shuffled();for(const p of s.players){p.hand=deck.splice(0,s.level).sort((a,b)=>a-b);p.ready=false;}s.top=0;s.played=[];s.starVote=null;s.lastMistake=null;s.phase='focus';event(s,'deal',{level:s.level});}
function levelComplete(s){
 if(s.players.some(p=>p.hand.length))return;
 let reward=null;if([2,5,8].includes(s.level)){s.stars=Math.min(3,s.stars+1);reward='star';}if([3,6,9].includes(s.level)){s.lives=Math.min(5,s.lives+1);reward='life';}
 event(s,'complete',{level:s.level,reward});s.reward=reward;s.phase=s.level===s.maxLevel?'won':'level';
}
export function act(s,id,a){
 backfillColors(s);const p=s.players.find(p=>p.id===id);requireThat(p,'Seat not found.');
 if(a.type==='color'){requireThat(s.phase==='lobby','Pick a colour in the lobby.');requireThat(COLORS.includes(a.color),'Pick a colour from the palette.');requireThat(!s.players.some(q=>q.id!==id&&q.color===a.color),'That colour is taken.');p.color=a.color;return;}
 if(a.type==='restart'){requireThat(id===s.host,'Only the host can restart.');const next=createRoom(s.code,p.name,id);next.players=s.players.map(p=>({id:p.id,name:p.name,color:p.color,hand:[],ready:false}));for(const key of Object.keys(s))delete s[key];Object.assign(s,next);return;}
 if(a.type==='remove'){requireThat(s.phase==='lobby'&&id===s.host,'Only the host can remove seats before starting.');requireThat(a.id!==s.host,'The host cannot remove their own seat.');s.players=s.players.filter(p=>p.id!==a.id);return;}
 if(a.type==='start'){requireThat(s.phase==='lobby'&&id===s.host,'Only the host can begin from the lobby.');requireThat(s.players.length>=2,'The Mind needs two to four players.');s.level=1;s.maxLevel={2:12,3:10,4:8}[s.players.length];s.lives=s.players.length;s.stars=1;s.events=[];s.serial=0;deal(s);return;}
 if(a.type==='ready'){requireThat(s.phase==='focus','The group is not concentrating right now.');p.ready=true;if(s.players.every(p=>p.ready)){s.phase='play';event(s,'ready');}return;}
 if(a.type==='pause'){requireThat(s.phase==='play','Pause during a live level.');focus(s);event(s,'pause',{by:id});return;}
 if(a.type==='play'){
 requireThat(s.phase==='play','Wait until everyone is ready.');requireThat(p.hand.length>0,'You have no cards left this level.');requireThat(Number.isInteger(a.value)&&a.value===p.hand[0],'Your lowest card changed. Wait for the current hand.');const value=p.hand.shift();const lower=[];
 for(const q of s.players){const skipped=q.hand.filter(n=>n<value);if(skipped.length){lower.push({player:q.id,cards:skipped});q.hand=q.hand.filter(n=>n>value);}}
 s.top=value;s.played.push({value,player:id});event(s,'play',{value,by:id});
 if(lower.length){s.lives--;s.lastMistake={value,by:id,lower};event(s,'mistake',{value,by:id,lower,lives:s.lives});if(s.lives<=0){s.phase='lost';return;}focus(s);}
 levelComplete(s);return;
 }
 if(a.type==='star'){
 requireThat(s.phase==='play','Propose a star during a live level.');requireThat(s.stars>0,'No throwing stars remain.');s.starVote={by:id,yes:[id]};s.phase='star';event(s,'star-proposed',{by:id});return;
 }
 if(a.type==='vote'){
 requireThat(s.phase==='star'&&s.starVote,'No throwing star vote is open.');requireThat(typeof a.yes==='boolean','Choose agree or decline.');
 if(!a.yes){event(s,'star-declined',{by:id});s.starVote=null;focus(s);return;}
 if(!s.starVote.yes.includes(id))s.starVote.yes.push(id);
 if(s.players.every(p=>s.starVote.yes.includes(p.id))){
 s.stars--;const discards=s.players.filter(p=>p.hand.length).map(p=>({player:p.id,value:p.hand.shift()}));event(s,'star-used',{discards});s.lastStar=discards;s.starVote=null;focus(s);levelComplete(s);
 }return;
 }
 if(a.type==='next'){requireThat(s.phase==='level','Finish this level first.');requireThat(id===s.host,'The host begins the next level.');s.level++;deal(s);return;}
 throw Error('Unknown action.');
}
export function view(s,id,online=[]){backfillColors(s);return {code:s.code,host:s.host,me:id,phase:s.phase,players:s.players.map(p=>({id:p.id,name:p.name,color:p.color,ready:p.ready,online:online.includes(p.id),count:p.hand.length,hand:p.id===id||s.phase==='lost'?p.hand:null})),level:s.level,maxLevel:s.maxLevel,lives:s.lives,stars:s.stars,top:s.top,played:s.played,events:s.events,starVote:s.starVote,lastMistake:s.lastMistake,lastStar:s.lastStar,reward:s.reward};}
export function waitingOn(s){if(s.phase==='focus')return s.players.find(p=>!p.ready)?.id;if(s.phase==='star')return s.players.find(p=>!s.starVote.yes.includes(p.id))?.id;return s.host;}
// Lobby picks from the hub: each seat takes the colour it chose (the palette and uniqueness checks the lobby's own pick runs); an unpicked seat keeps a free one.
export function configure(s,o,roster=[]){
 const picks=s.players.map((_,i)=>roster[i]?.c?.color);
 picks.forEach((c,i)=>{if(c===undefined)return;requireThat(COLORS.includes(c),'Pick a colour from the palette.');requireThat(picks.indexOf(c)===i,'That colour is taken.');});
 s.players.forEach((p,i)=>{if(picks[i])p.color=picks[i];});
 s.players.forEach((p,i)=>{if(!picks[i]&&s.players.some((q,k)=>k!==i&&q.color===p.color))p.color=freeColor(s);});
}
// Party stats: a team succeeds by completing about 70% of the levels (8 of 12, 7 of 10, 6 of 8).
export const SUCCESS_LEVELS={2:8,3:7,4:6};
export function result(s){
 if(s.phase!=='won'&&s.phase!=='lost')return null;
 const reached=s.phase==='won'?s.maxLevel:s.level-1;
 return {kind:'coop',mode:null,players:s.players.map(p=>p.id),success:reached>=SUCCESS_LEVELS[s.players.length],reached,unit:'levels',goal:SUCCESS_LEVELS[s.players.length],of:s.maxLevel};
}
