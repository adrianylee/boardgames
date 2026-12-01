export const ARTISTS=['Magical Athlete','Sea Salt & Paper','Architects','Kaiten Party','Long Shot'];
export const TYPES=['open','double','fixed','hidden','once'];
export const DISTRIBUTION=[[2,2,3,2,3],[3,2,3,3,2],[3,2,3,3,3],[3,3,3,3,3],[4,3,3,3,3]];
export const DEALS={3:[10,6,6,0],4:[9,4,4,0],5:[8,3,3,0]};
const check=(v,m)=>{if(!v)throw Error(m);};
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
const next=(s,i)=>(i+1)%s.players.length;
const note=(s,text)=>{s.log.push({n:++s.event,text});s.log=s.log.slice(-100);};
export function deck(){return DISTRIBUTION.flatMap((row,artist)=>row.flatMap((n,t)=>Array.from({length:n},(_,k)=>({id:`${artist}-${TYPES[t]}-${k}`,artist,type:TYPES[t]}))));}
export function createRoom(code,name,id){return {code,host:id,players:[{id,name,cash:100,hand:[],collection:[]}],phase:'lobby',turn:0,round:0,counts:[0,0,0,0,0],values:[],log:[],event:0,auction:null};}
export function join(s,name,id){check(s.phase==='lobby','The game has already started.');check(s.players.length<5,'The table seats five.');check(!s.players.some(p=>p.id===id),'Seat already exists.');s.players.push({id,name,cash:100,hand:[],collection:[]});}
function take(s,i,id){const p=s.players[i],k=p.hand.findIndex(c=>c.id===id);check(k>=0,'Choose a card in your hand.');return p.hand.splice(k,1)[0];}
function deal(s){const n=DEALS[s.players.length][s.round-1];for(let k=0;k<n;k++)for(const p of s.players){check(s.deck.length,'Deck exhausted.');p.hand.push(s.deck.pop());}}
function chooseTurn(s,start){for(let k=0;k<s.players.length;k++){const i=(start+k)%s.players.length;if(s.players[i].hand.length){s.turn=i;s.phase='offer';return;}}throw Error('No cards remain.');}
function settleRound(s,last,exhausted=false){
 const ranking=s.counts.map((count,artist)=>({count,artist})).filter(x=>x.count>0).sort((a,b)=>b.count-a.count||a.artist-b.artist).slice(0,3);
 const row=[0,0,0,0,0];ranking.forEach((x,i)=>row[x.artist]=30-10*i);s.values.push(row);
 const prices=row.map((v,a)=>v?s.values.reduce((n,r)=>n+r[a],0):0),payouts=s.players.map(p=>p.collection.reduce((n,c)=>n+prices[c.artist],0));
 s.players.forEach((p,i)=>{p.cash+=payouts[i];p.collection=[];});s.lastRound={round:s.round,counts:[...s.counts],prices,payouts};s.auction=null;note(s,`Round ${s.round} closes. The bank buys all museum collections.`);
 if(s.round===4||exhausted){s.phase='over';const high=Math.max(...s.players.map(p=>p.cash));s.winners=s.players.filter(p=>p.cash===high).map(p=>p.id);return;}
 s.round++;s.counts=[0,0,0,0,0];deal(s);chooseTurn(s,next(s,last));
}
function played(s,c,actor){s.counts[c.artist]++;const empty=s.players.every(p=>p.hand.length===0);if(s.counts[c.artist]>=5||empty){settleRound(s,actor,empty);return true;}return false;}
function award(s,winner,price){const a=s.auction,buyer=s.players[winner];check(buyer.cash>=price,'Not enough money.');buyer.cash-=price;if(winner!==a.seller)s.players[a.seller].cash+=price;buyer.collection.push(...a.cards);s.lastSale={winner,price,seller:a.seller,cards:a.cards,bids:a.type==='hidden'?{...a.bids}:null};note(s,`${buyer.name} buys ${a.cards.length===2?'both works':'the work'} for ${price}M.`);const last=a.seller;s.auction=null;chooseTurn(s,next(s,last));}
function begin(s,c){const a=s.auction;a.type=c.type;a.order=Array.from({length:s.players.length},(_,i)=>(a.seller+1+i)%s.players.length);a.cursor=0;a.high=0;a.winner=a.seller;a.passed=[];a.bids={};s.phase=c.type==='fixed'?'price':c.type;}
function apply(s,id,a){
 const i=s.players.findIndex(p=>p.id===id);check(i>=0,'Seat not found.');check(a&&typeof a.type==='string','Choose an action.');
 if(a.type==='start'){check(s.phase==='lobby'&&id===s.host,'Only the host can start.');check(s.players.length>=3,'Invite at least three players.');s.round=1;s.deck=shuffle(deck());s.players.forEach(p=>{p.hand=[];p.collection=[];p.cash=100;});s.turn=Number.isInteger(a.first)&&a.first>=0&&a.first<s.players.length?a.first:0;deal(s);s.phase='offer';note(s,'The first auction season begins.');return;}
 if(a.type==='restart'){check(s.phase==='over'&&id===s.host,'Only the host can reopen a finished game.');const fresh=createRoom(s.code,s.players[0].name,s.players[0].id);fresh.host=s.host;fresh.players=s.players.map(p=>({...p,cash:100,hand:[],collection:[]}));Object.keys(s).forEach(k=>delete s[k]);Object.assign(s,fresh);return;}
 check(s.phase!=='lobby'&&s.phase!=='over','No action is available.');
 if(a.type==='offer'){check(s.phase==='offer'&&s.turn===i,'Wait for your auction turn.');const c=take(s,i,a.card);s.auction={seller:i,cards:[c],type:c.type};if(played(s,c,i))return;if(c.type==='double'){s.phase='double';s.auction.candidate=i;s.auction.checked=0;}else begin(s,c);return;}
 const x=s.auction;check(x,'No auction is pending.');
 if(a.type==='add'||(a.type==='pass'&&s.phase==='double')){check(s.phase==='double'&&x.candidate===i,'Wait for your chance to add a work.');if(a.type==='add'){const c=s.players[i].hand.find(c=>c.id===a.card);check(c&&c.artist===x.cards[0].artist&&c.type!=='double','Add a non-double work by the same artist.');take(s,i,a.card);x.cards.push(c);x.seller=i;if(played(s,c,i))return;begin(s,c);}else{if(++x.checked===s.players.length){award(s,x.seller,0);return;}x.candidate=next(s,i);}return;}
 if(a.type==='price'){check(s.phase==='price'&&x.seller===i,'Only the auctioneer sets the price.');check(Number.isSafeInteger(a.amount)&&a.amount>=0&&a.amount<=s.players[i].cash,'Choose an affordable whole-number price.');x.price=a.amount;s.phase='fixed';return;}
 if(a.type==='bid'){
 check(['open','once','hidden'].includes(s.phase),'This auction does not accept bids.');check(Number.isSafeInteger(a.amount)&&a.amount>=0&&a.amount<=s.players[i].cash,'Bid a whole number within your cash.');
 if(s.phase==='hidden'){check(!(id in x.bids),'Your secret bid is already locked.');x.bids[id]=a.amount;if(Object.keys(x.bids).length===s.players.length){const priority=[x.seller,...x.order.filter(j=>j!==x.seller)];const winner=priority.reduce((best,j)=>x.bids[s.players[j].id]>x.bids[s.players[best].id]?j:best,x.seller);award(s,winner,x.bids[s.players[winner].id]);}return;}
 if(s.phase==='once')check(x.order[x.cursor]===i,'Wait for your one offer.');check(a.amount>x.high,'Bid more than the current high bid.');x.high=a.amount;x.winner=i;x.passed=[];note(s,`${s.players[i].name} bids ${a.amount}M.`);if(s.phase==='once'&&++x.cursor===s.players.length)award(s,x.winner,x.high);return;
 }
 if(a.type==='pass'){
 check(['open','once','fixed'].includes(s.phase),'Pass is unavailable.');if(s.phase==='open'){check(!x.passed.includes(i),'You already accepted this high bid.');x.passed.push(i);if(s.players.every((_,j)=>j===x.winner&&x.high>0||x.passed.includes(j)))award(s,x.winner,x.high);return;}
 check(x.order[x.cursor]===i,'Wait for your turn.');x.cursor++;if(s.phase==='once'&&x.cursor===s.players.length)award(s,x.winner,x.high);else if(s.phase==='fixed'&&x.cursor===s.players.length-1)award(s,x.seller,x.price);return;
 }
 if(a.type==='buy'){check(s.phase==='fixed'&&x.order[x.cursor]===i&&i!==x.seller,'Wait for your chance to buy.');award(s,i,x.price);return;}
 throw Error('Unknown action.');
}
export function act(s,id,a){const draft=structuredClone(s);apply(draft,id,a);Object.keys(s).forEach(k=>delete s[k]);Object.assign(s,draft);}
export function waitingOn(s){if(s.phase==='lobby'||s.phase==='over')return s.host;if(s.phase==='offer')return s.players[s.turn].id;const a=s.auction;if(s.phase==='double')return s.players[a.candidate].id;if(s.phase==='price')return s.players[a.seller].id;if(['once','fixed'].includes(s.phase))return s.players[a.order[a.cursor]].id;if(s.phase==='hidden')return s.players.find(p=>!(p.id in a.bids))?.id;return s.players.find((p,i)=>!a.passed.includes(i)&&!(a.high&&i===a.winner))?.id;}
export function view(s,id){const i=s.players.findIndex(p=>p.id===id),a=s.auction;return {code:s.code,host:s.host,phase:s.phase,turn:s.turn,round:s.round,me:i,counts:s.counts,values:s.values,lastRound:s.lastRound,log:s.log,event:s.event,winners:s.winners,lastSale:s.lastSale,players:s.players.map((p,j)=>({id:p.id,name:p.name,cash:j===i||s.phase==='over'?p.cash:null,hand:j===i?p.hand:undefined,handCount:p.hand.length,collection:p.collection})),auction:a?{...a,bids:undefined,submitted:s.phase==='hidden'?Object.keys(a.bids):undefined,myBid:s.phase==='hidden'?a.bids[id]:undefined}:null,waiting:waitingOn(s)};}
// Party stats: every player is their own side, ranked by final money; the engine's winners (all tied for most) share 1st.
export function result(s){if(s.phase!=='over')return null;return {kind:'versus',mode:null,sides:s.players.map(p=>({players:[p.id],place:1+s.players.filter(q=>q.cash>p.cash).length})),scores:Object.fromEntries(s.players.map(p=>[p.id,p.cash]))};}
