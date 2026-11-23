export const VALUES={A:1,B:3,C:3,D:2,E:1,F:4,G:2,H:4,I:1,J:8,K:5,L:1,M:3,N:1,O:1,P:3,Q:10,R:1,S:1,T:1,U:1,V:4,W:4,X:8,Y:4,Z:10,'?':0};
const list=(s)=>s.split(' ').map(p=>p.split(',').map(Number));
const tw=list('0,0 0,7 0,14 7,0 7,14 14,0 14,7 14,14');
const dw=list('1,1 2,2 3,3 4,4 7,7 10,10 11,11 12,12 13,13 1,13 2,12 3,11 4,10 10,4 11,3 12,2 13,1');
const tl=list('1,5 1,9 5,1 5,5 5,9 5,13 9,1 9,5 9,9 9,13 13,5 13,9');
const dl=list('0,3 0,11 2,6 2,8 3,0 3,7 3,14 6,2 6,6 6,8 6,12 7,3 7,11 8,2 8,6 8,8 8,12 11,0 11,7 11,14 12,6 12,8 14,3 14,11');
export const PREMIUM=Array.from({length:225},()=>null);
for(const [type,coords]of [['TW',tw],['DW',dw],['TL',tl],['DL',dl]])for(const [r,c]of coords)PREMIUM[r*15+c]=type;
const check=(ok,msg)=>{if(!ok)throw Error(msg);};
export function scoreMove(board,placements){
 check(Array.isArray(placements)&&placements.length>0&&placements.length<=7,'Place one to seven tiles.');
 const next=board.slice(),fresh=new Set();
 for(const p of placements){check(Number.isInteger(p.row)&&Number.isInteger(p.col)&&p.row>=0&&p.row<15&&p.col>=0&&p.col<15,'Place inside the board.');const i=p.row*15+p.col;check(!next[i],'That square is occupied.');check(/^[A-Z]$/.test(p.letter),'Assign a letter to every blank.');check(p.value===0||p.value===VALUES[p.letter],'Invalid tile value.');fresh.add(i);next[i]={letter:p.letter,value:p.value,blank:!!p.blank};}
 const rows=new Set(placements.map(p=>p.row)),cols=new Set(placements.map(p=>p.col));check(rows.size===1||cols.size===1,'Place all new tiles in one row or column.');
 if(placements.length>1){const horizontal=rows.size===1,coords=placements.map(p=>horizontal?p.col:p.row).sort((a,b)=>a-b);const fixed=horizontal?placements[0].row:placements[0].col;for(let n=coords[0];n<=coords.at(-1);n++)check(next[horizontal?fixed*15+n:n*15+fixed],'Leave no gaps between new tiles.');}
 const any=board.some(Boolean);if(!any)check(fresh.has(112),'Your first word must cover the center star.');else check([...fresh].some(i=>[[Math.floor(i/15)-1,i%15],[Math.floor(i/15)+1,i%15],[Math.floor(i/15),i%15-1],[Math.floor(i/15),i%15+1]].some(([r,c])=>r>=0&&r<15&&c>=0&&c<15&&board[r*15+c])),'Connect your word to the existing tiles.');
 const words=[],seen=new Set();
 for(const p of placements)for(const [dr,dc]of [[0,1],[1,0]]){let r=p.row,c=p.col;while(r-dr>=0&&c-dc>=0&&next[(r-dr)*15+c-dc]){r-=dr;c-=dc;}const key=r+','+c+','+dr;let coords=[],text='',sum=0,mult=1;while(r<15&&c<15&&next[r*15+c]){const i=r*15+c,t=next[i],premium=fresh.has(i)?PREMIUM[i]:null;text+=t.letter;sum+=t.value*(premium==='DL'?2:premium==='TL'?3:1);if(premium==='DW')mult*=2;if(premium==='TW')mult*=3;coords.push(i);r+=dr;c+=dc;}if(coords.length>1&&!seen.has(key)){seen.add(key);words.push({text,score:sum*mult,coords});}}
 check(words.length>0,'A word must have at least two letters.');return {board:next,words,score:words.reduce((n,w)=>n+w.score,0)+(placements.length===7?50:0),bingo:placements.length===7,placed:[...fresh]};
}
export const PLAYER_COLORS=['#ff3d8b','#ff7a1a','#ffc400','#2fc95a','#1fb6ff','#8a5cff','#ff4d4d','#00d1c1','#c04dff','#a3d900','#ff9f1c','#3d7bff','#ff66c4','#00c46a','#ffd60a','#6b5bff'];
