import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,dirname,extname,sep,basename} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID,randomInt,createHash} from 'node:crypto';
import {createRoom,join,act,view,waitingOn} from './src/engine.js';
import {botToMove,botMove,safeMove} from './src/bot.js';
const root=dirname(fileURLToPath(import.meta.url)), args=process.argv.slice(2);
const port=Number(args[args.indexOf('--port')+1])||8943;
const rooms=new Map(), sockets=new Set();
const digest=t=>createHash('sha256').update(String(t)).digest('hex');
const clean=v=>String(v??'').replace(/\s+/g,' ').trim();
const response=(r,status,data)=>{r.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});r.end(JSON.stringify(data));};
async function body(req){let b='';for await(const chunk of req){b+=chunk;if(b.length>4096)throw Error('Request too large.');}return JSON.parse(b||'{}');}
function frame(text,opcode=1){const data=Buffer.from(text);let h;if(data.length<126)h=Buffer.from([128|opcode,data.length]);else if(data.length<65536){h=Buffer.alloc(4);h[0]=128|opcode;h[1]=126;h.writeUInt16BE(data.length,2);}else{h=Buffer.alloc(10);h[0]=128|opcode;h[1]=127;h.writeBigUInt64BE(BigInt(data.length),2);}return Buffer.concat([h,data]);}
function online(room){return [...new Set([...room.clients].filter(c=>!c.socket.destroyed).map(c=>c.id))];}
function stateFor(room,id){return {type:'state',state:{...view(room.state,id,online(room)),chat:room.chat.map(m=>({...m,p:room.state.players.findIndex(p=>p.id===m.from)})),nudge:room.nudge??null}};}
function send(c,data){if(!c.socket.destroyed)c.socket.write(frame(typeof data==='string'?data:JSON.stringify(data)));}
function broadcast(room){for(const c of room.clients)send(c,stateFor(room,c.id));armWindow(room);planBot(room);}
// Bots move a beat after the last change, only while someone is connected.
function planBot(room){
 if(room.planned===room.state)return;
 const id=botToMove(room.state,Infinity);if(!id||!online(room).length)return;
 const w=room.state.window;let delay=botMove(room.state,id).type==='lock'?350:700+Math.random()*800;if(w&&!w.ids.includes(id))delay=Math.max(delay,w.until-Date.now()+30);
 room.planned=room.state;clearTimeout(room.botTimer);
 room.botTimer=setTimeout(()=>{const cur=botToMove(room.state);if(cur){const next=structuredClone(room.state);try{act(next,cur,botMove(next,cur));}catch{act(next,cur,safeMove(next,cur));}room.state=next;}broadcast(room);},delay);
}
// A Psychic Probe window closes on the server clock, so the roll resolves even if nobody acts.
function armWindow(room){clearTimeout(room.windowTimer);const w=room.state.window;if(!w)return;room.windowTimer=setTimeout(()=>{if(room.state.window!==w)return;try{const next=structuredClone(room.state);act(next,waitingOn(next),{type:'resolve'});room.state=next;}catch{}broadcast(room);},Math.max(0,w.until-Date.now())+20);}
function seat(room,id){const token=randomUUID()+randomUUID();room.sessions.set(digest(token),id);return {code:room.state.code,id,token};}
const server=http.createServer(async(req,res)=>{
 try{
 const url=new URL(req.url,'http://'+req.headers.host);
 if(req.headers.origin&&req.headers.origin!==url.origin)return response(res,403,{error:'Origin rejected.'});
 if(url.pathname==='/api/health')return response(res,200,{ok:true,game:basename(root),rooms:rooms.size});
 if(url.pathname==='/api/create'&&req.method==='POST'){
 const b=await body(req),name=clean(b.name);if(!name||name.length>20)throw Error('Use a name of 1 to 20 characters.');
 let code;do{code=Array.from({length:4},()=>String.fromCharCode(65+randomInt(26))).join('');}while(rooms.has(code));
 const id=randomUUID(),room={state:createRoom(code,name,id),sessions:new Map(),clients:new Set(),chat:[],last:Date.now()};rooms.set(code,room);return response(res,200,seat(room,id));
 }
 const m=url.pathname.match(/^\/api\/([A-Z]{4})\/(join|resume)$/);
 if(m){if(req.method!=='POST')return response(res,405,{error:'POST required.'});const room=rooms.get(m[1]);if(!room)return response(res,404,{error:'Room not found. Local rooms close when the server restarts.'});
 const b=await body(req);if(m[2]==='resume'){const id=room.sessions.get(digest(b.token));if(!id||!room.state.players.some(p=>p.id===id))return response(res,403,{error:'Seat expired.'});return response(res,200,{code:m[1],id,token:b.token});}
 const name=clean(b.name);if(!name||name.length>20)throw Error('Use a name of 1 to 20 characters.');const id=randomUUID(),next=structuredClone(room.state);join(next,name,id);room.state=next;room.last=Date.now();const credentials=seat(room,id);broadcast(room);return response(res,200,credentials);
 }
 if(url.pathname.startsWith('/api/'))return response(res,404,{error:'Not found.'});
 const publicRoot=resolve(root,'public'), target=resolve(publicRoot,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
 if(!target.startsWith(publicRoot+sep))return response(res,403,{error:'Forbidden.'});
 const data=await readFile(target);res.writeHead(200,{'Content-Type':({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp'})[extname(target)]||'application/octet-stream','Cache-Control':'no-store'});res.end(data);
 }catch(e){if(e.code==='ENOENT')response(res,404,{error:'File not found.'});else response(res,400,{error:e.message});}
});
server.on('upgrade',(req,socket,head)=>{
 try{
 const url=new URL(req.url,'http://'+req.headers.host),m=url.pathname.match(/^\/api\/([A-Z]{4})\/socket$/),room=m&&rooms.get(m[1]);
 const id=room?.sessions.get(digest(url.searchParams.get('token')));
 if(!room||!id||!room.state.players.some(p=>p.id===id)||req.headers.upgrade?.toLowerCase()!=='websocket'||req.headers['sec-websocket-version']!=='13'||!req.headers['sec-websocket-key']||(req.headers.origin&&req.headers.origin!==url.origin)){socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');return;}
 const accept=createHash('sha1').update(req.headers['sec-websocket-key']+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
 socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+accept+'\r\n\r\n');
 for(const old of room.clients)if(old.id===id){send(old,{type:'error',message:'Seat opened in another tab.'});old.socket.end(frame(Buffer.from([15,161]),8));}
 const c={socket,id,buffer:Buffer.alloc(0),fragments:[],fragmentBytes:0,rate:0,rateAt:Date.now()};room.clients.add(c);sockets.add(socket);room.last=Date.now();broadcast(room);
 function message(text){
 try{
 if(text==='ping'){send(c,'pong');return;}
 const now=Date.now();if(now-c.rateAt>10000){c.rate=0;c.rateAt=now;}if(++c.rate>100)throw Error('Please slow down.');
 const a=JSON.parse(text);room.last=now;if(!a||typeof a.type!=='string')throw Error('Invalid action.');
 if(a.type==='sync')return send(c,stateFor(room,id));
 if(a.type==='chat'){const text=clean(a.text).slice(0,300);if(text){room.chat.push({id:randomUUID(),from:id,text});room.chat=room.chat.slice(-120);}return broadcast(room);}
 if(a.type==='nudge'){const to=waitingOn(room.state);room.nudge={id:randomUUID(),from:room.state.players.findIndex(p=>p.id===id),to:room.state.players.findIndex(p=>p.id===to),count:1};return broadcast(room);}
 if(a.type==='congrats')return;
 const next=structuredClone(room.state);act(next,id,a);room.state=next;for(const other of room.clients)if(!next.players.some(p=>p.id===other.id))other.socket.end(frame(Buffer.from([15,162]),8));broadcast(room);
 }catch(e){send(c,{type:'error',message:e.message});}
 }
 function consume(data){
 c.buffer=Buffer.concat([c.buffer,data]);
 while(c.buffer.length>=2){const b=c.buffer,fin=!!(b[0]&128),opcode=b[0]&15,masked=!!(b[1]&128);let len=b[1]&127,offset=2;
 if(!masked||(b[0]&112)){socket.destroy();return;}if(len===126){if(b.length<4)return;len=b.readUInt16BE(2);offset=4;}else if(len===127){if(b.length<10)return;const big=b.readBigUInt64BE(2);if(big>8192n){socket.destroy();return;}len=Number(big);offset=10;}
 if(len>8192){socket.destroy();return;}if(b.length<offset+4+len)return;const mask=b.subarray(offset,offset+4),payload=Buffer.from(b.subarray(offset+4,offset+4+len));for(let i=0;i<len;i++)payload[i]^=mask[i%4];c.buffer=b.subarray(offset+4+len);
 if(opcode===8){socket.end(frame(payload,8));return;}if(opcode===9){socket.write(frame(payload,10));continue;}if(opcode===10)continue;
 if(opcode!==1&&opcode!==0){socket.destroy();return;}c.fragments.push(payload);c.fragmentBytes+=len;if(c.fragmentBytes>8192){socket.destroy();return;}
 if(fin){message(Buffer.concat(c.fragments).toString('utf8'));c.fragments=[];c.fragmentBytes=0;}
 }
 }
 socket.on('data',consume);socket.on('error',()=>{});socket.on('close',()=>{room.clients.delete(c);sockets.delete(socket);const active=online(room);if(active.length&&!active.includes(room.state.host))room.state.host=active[0];broadcast(room);});if(head.length)consume(head);
 }catch{socket.destroy();}
});
setInterval(()=>{for(const [code,room]of rooms)if(!room.clients.size&&Date.now()-room.last>30*60*1000)rooms.delete(code);},60000).unref();
server.listen(port,'0.0.0.0',()=>console.log('Multiplayer prototype listening at http://localhost:'+port+' (same-LAN players use this computer IP). Local rooms are held in memory.'));
process.on('SIGTERM',()=>{for(const socket of sockets)socket.destroy();server.close();});
