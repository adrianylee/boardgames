export const SPECTRA = [
['Hot','Cold'],['Ordinary','Extraordinary'],['Quiet','Loud'],['Natural','Artificial'],['Overrated','Underrated'],['Serious','Silly'],['Boring','Exciting'],['Cheap','Expensive'],['Fragile','Indestructible'],['Easy to find','Hard to find'],['Rough','Smooth'],['Bad smell','Good smell'],['Old fashioned','Futuristic'],['Private','Public'],['Villain','Hero'],['Snack','Meal'],['Uncomfortable','Comfortable'],['Forgettable','Unforgettable'],['Tiny','Enormous'],['Safe','Dangerous'],['Bad date','Good date'],['Sad song','Happy song'],['Simple','Complicated'],['Beautiful','Ugly'],['Unpopular opinion','Popular opinion'],['Useful','Useless'],['Slow','Fast'],['Soft','Hard'],['Fiction','Fact'],['Messy','Tidy'],['Temporary','Permanent'],['Peaceful','Chaotic'],['Unhealthy','Healthy'],['Low energy','High energy'],['Shallow','Deep'],['Mysterious','Obvious']];
const assert=(ok,text)=>{if(!ok)throw Error(text);};
export const PALETTE=['#ff3d8b','#ff7a1a','#ffc400','#2fc95a','#1fb6ff','#8a5cff','#ff4d4d','#00d1c1','#c04dff','#a3d900','#ff9f1c','#3d7bff','#ff66c4','#00c46a','#ffd60a','#6b5bff'];
// Rooms saved before colours existed get the first free colour, in seat order.
export function colored(players){const used=new Set(players.map(p=>p.color).filter(Boolean));return players.map(p=>{if(p.color)return p;const color=PALETTE.find(c=>!used.has(c));used.add(color);return {...p,color};});}
export function createRoom(code,name,id){return {code,host:id,players:[{id,name,team:0,color:PALETTE[0]}],phase:'lobby',mode:'versus',lessExtreme:false,scores:[0,1],round:0,history:[],rotations:[0,0],suddenRemaining:null};}
export function join(s,name,id){assert(s.phase==='lobby','This game has already started.');assert(s.players.length<16,'This room has 16 seats.');s.players=colored(s.players);const used=s.players.map(p=>p.color);s.players.push({id,name,team:s.players.length%2,color:PALETTE.find(c=>!used.includes(c))});}
function members(s,team){return s.players.filter(p=>s.mode==='coop'||p.team===team);}
function newRound(s){
 const group=members(s,s.active);s.psychic=group[s.rotations[s.active]%group.length].id;s.rotations[s.active]++;
 s.round++;s.phase='spectrum';s.needle=0;s.clue='';s.side=null;s.result=null;
 const cards=[...SPECTRA];for(let i=cards.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[cards[i],cards[j]]=[cards[j],cards[i]];}
 s.options=cards.slice(0,2);s.spectrum=null;s.target=Math.random()*180;
 if(s.lessExtreme&&(s.target<15||s.target>165))s.target=Math.random()*180;
}
export function scoreNeedle(needle,target){const d=Math.abs(needle-target);return d<=3+1e-9?4:d<=9+1e-9?3:d<=15+1e-9?2:0;}
function finishRound(s){
 const raw=scoreNeedle(s.needle,s.target),points=s.mode==='coop'&&raw===4?3:raw;
 const opponent=s.mode==='versus'&&raw!==4&&((s.side==='left'&&s.target<s.needle)||(s.side==='right'&&s.target>s.needle))?1:0;
 s.scores[s.active]+=points;if(s.mode==='versus')s.scores[1-s.active]+=opponent;else{s.remaining--;if(raw===4)s.remaining++;}
 s.result={points,opponent,bullseye:raw===4,team:s.active,target:s.target,needle:s.needle,clue:s.clue,spectrum:s.spectrum};s.history.push(s.result);s.phase='reveal';
 if(s.mode==='coop'){if(s.remaining===0)s.phase='over';return;}
 if(s.suddenRemaining!==null){s.suddenRemaining--;if(s.suddenRemaining===0){if(s.scores[0]!==s.scores[1]){s.phase='over';s.winner=s.scores[0]>s.scores[1]?0:1;}else s.suddenRemaining=2;}}
 else if(Math.max(...s.scores)>=10){if(s.scores[0]!==s.scores[1]){s.phase='over';s.winner=s.scores[0]>s.scores[1]?0:1;}else s.suddenRemaining=2;}
}
export function act(s,id,a){
 s.players=colored(s.players);const p=s.players.find(x=>x.id===id);assert(p,'Seat not found.');
 if(a.type==='restart'){assert(id===s.host,'Only the host can reset the room.');const n=createRoom(s.code,p.name,id);n.players=s.players;for(const key of Object.keys(s))delete s[key];Object.assign(s,n);return;}
 if(a.type==='color'){assert(s.phase==='lobby','Pick colours before starting.');assert(PALETTE.includes(a.color),'Pick a colour from the palette.');assert(!s.players.some(x=>x.id!==id&&x.color===a.color),'That colour is taken.');p.color=a.color;return;}
 if(a.type==='team'){assert(s.phase==='lobby','Choose teams before starting.');assert(a.team===0||a.team===1,'Choose a team.');p.team=a.team;return;}
 if(a.type==='configure'){assert(s.phase==='lobby'&&id===s.host,'Only the host can change the options.');assert(['versus','coop'].includes(a.mode),'Choose a mode.');s.mode=a.mode;s.lessExtreme=!!a.lessExtreme;return;}
 if(a.type==='start'){
 assert(id===s.host&&s.phase==='lobby','Only the host can start from the lobby.');
 assert(s.mode==='coop'?s.players.length>=2:[0,1].every(t=>members(s,t).length>=2),'Need two players per team, or two in cooperative mode.');
 s.active=0;s.remaining=7;s.scores=s.mode==='coop'?[0,0]:[0,1];s.rotations=[0,0];s.history=[];s.round=0;s.suddenRemaining=null;delete s.winner;newRound(s);return;
 }
 if(a.type==='spectrum'){assert(s.phase==='spectrum'&&s.psychic===id,'Choose a spectrum before viewing the target.');assert(a.index===0||a.index===1,'Choose a card side.');s.spectrum=s.options[a.index];s.phase='clue';return;}
 if(a.type==='clue'){assert(s.phase==='clue'&&s.psychic===id,'Only the Psychic can send a clue.');const clue=String(a.text??'').trim();assert(clue.length>0&&clue.length<=120,'Give a clue of 1 to 120 characters.');s.clue=clue;s.phase='guess';return;}
 if(a.type==='dial'||a.type==='lock'){
 assert(s.phase==='guess'&&id!==s.psychic&&(s.mode==='coop'||p.team===s.active),'Only the guessing teammates can touch the dial.');
 if(a.type==='dial'){assert(Number.isFinite(a.value)&&a.value>=0&&a.value<=180,'Dial outside the spectrum.');s.needle=a.value;}else s.phase=s.mode==='coop'?'ready':'side';return;
 }
 if(a.type==='side'){assert(s.phase==='side'&&p.team!==s.active,'Only the opposing team can make this guess.');assert(a.side==='left'||a.side==='right','Choose left or right.');s.side=a.side;s.phase='ready';return;}
 if(a.type==='reveal'){assert(s.phase==='ready'&&s.psychic===id,'The Psychic opens the screen after guesses are locked.');finishRound(s);return;}
 if(a.type==='next'){
 assert(s.phase==='reveal'&&(id===s.host||id===s.psychic),'The host or Psychic starts the next round.');
 const extra=s.mode==='versus'&&s.suddenRemaining===null&&s.result.bullseye&&s.scores[s.active]<s.scores[1-s.active];if(!extra&&s.mode==='versus')s.active=1-s.active;newRound(s);return;
 }
 throw Error('Unknown action.');
}
export function view(s,id,online=[]){
 const visible=s.phase==='reveal'||s.phase==='over'||s.psychic===id&&s.phase!=='spectrum'&&s.phase!=='lobby';
 return {code:s.code,host:s.host,players:colored(s.players).map(p=>({...p,online:online.includes(p.id)})),me:id,phase:s.phase,mode:s.mode,lessExtreme:s.lessExtreme,scores:s.scores,round:s.round,active:s.active,psychic:s.psychic,needle:s.needle,clue:s.clue,spectrum:s.spectrum,target:visible?s.target:null,options:s.psychic===id&&s.phase==='spectrum'?s.options:null,side:s.side,result:s.result,history:s.history,remaining:s.remaining,winner:s.winner,suddenRemaining:s.suddenRemaining,waiting:waitingFor(s)};
}
export function waitingFor(s){if(['spectrum','clue','ready'].includes(s.phase))return [s.psychic];if(s.phase==='guess')return members(s,s.active).filter(p=>p.id!==s.psychic).map(p=>p.id);if(s.phase==='side')return members(s,1-s.active).map(p=>p.id);if(s.phase==='reveal')return [...new Set([s.psychic,s.host])];return [s.host];}
