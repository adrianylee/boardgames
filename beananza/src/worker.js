export const PLAYER_COLORS=['#db596b','#318fd3','#b58b16','#8f67d7','#249b80','#e17b32','#d15da7'];
export function playerColor(players,random=Math.random){const free=PLAYER_COLORS.filter(c=>!players.some(p=>p.color===c));return free[Math.floor(random()*free.length)]??PLAYER_COLORS[0];}
import { tableAction, continueAutoTurn, tidyControls, settleVotes, majority, SKIP_DELAY_MS } from './table-controls.js';
import { RULESET, NUDGE_COOLDOWN_MS } from '../public/rules.js';
import { act, newGame, settingsValid, viewGame, requireThat, result } from './engine.js';
import { verify, seatLate, trackResult, flushResults, localRequest } from '../../shared/party/server.js';
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const random=()=>crypto.getRandomValues(new Uint32Array(1))[0]/4294967296;
const hex=bytes=>[...bytes].map(v=>v.toString(16).padStart(2,'0')).join('');
const secret=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const digest=async s=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))));
async function passwordHash(password,salt) {
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
  return hex(new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',salt:new TextEncoder().encode(salt),iterations:100000,hash:'SHA-256'},key,256)));
}
function same(a,b) { if(a.length!==b.length)return false;let x=0;for(let i=0;i<a.length;i++)x|=a.charCodeAt(i)^b.charCodeAt(i);return x===0; }
function cleanName(name) { requireThat(typeof name==='string','Enter your name.'); const n=name.trim();requireThat(n.length>=1&&n.length<=24&&!/[\u0000-\u001f\u007f]/.test(n),'Use a name between 1 and 24 characters.');return n; }
async function body(request) { const raw=await request.text();requireThat(raw.length<=16384,'Request too large.');return JSON.parse(raw); }
function originAllowed(request) { const origin=request.headers.get('Origin');return !origin||origin===new URL(request.url).origin; }
export function chooseStartingPlayer(count,rng=random){return Math.floor(rng()*count);}
function beginGame(next) {
  next.game=newGame(next.players,next.settings,chooseStartingPlayer(next.players.length),random);next.game.id=crypto.randomUUID();next.game.startedAt=Date.now();next.players.forEach(q=>q.inLobby=false);next.started=true;next.votes=null;next.autoTurn=null;next.reminder=null;next.celebration=null;next.marketKept=[];
}
// Table settings and bean colours chosen in the hub lobby (ticket.o, ticket.r[i].c); more than five players need the expansion.
export function partyTable(t) {
  const seats=t.r.length,mode=t.o?.mode==='expanded'||seats>5?'expanded':'base';
  const settings={mode,seats,ruleset:RULESET};settingsValid(settings);
  const players=[];
  for(const p of t.r)players.push({id:p.p,name:p.n,color:PLAYER_COLORS.includes(p.c?.color)&&!players.some(q=>q.color===p.c.color)?p.c.color:null,tokenHash:'',ready:false,recent:[]});
  for(const p of players)p.color??=playerColor(players);
  return {settings,players};
}
// A setup table has no empty seats: each latecomer takes the next seat, and six or more players always need the expansion.
export const partyOpen=room=>!room.started;
export function partyJoin(room,name,id) {
  requireThat(room.players.length<7,'This table is full.');
  room.players.push({id,name,color:playerColor(room.players),tokenHash:'',ready:false,recent:[]});
  room.settings.seats=room.players.length;if(room.settings.seats>5)room.settings.mode='expanded';
  room.players.forEach(q=>q.ready=false);
}
export function roomCode() {
  let code='';
  while(code.length<4){
    const bytes=crypto.getRandomValues(new Uint8Array(8));
    for(const b of bytes){if(b<234)code+=String.fromCharCode(65+b%26);if(code.length===4)break;}
  }
  return code;
}
export default {
  async fetch(request,env) {
    const url=new URL(request.url);
    if(!url.pathname.startsWith('/api/'))return env.ASSETS.fetch(request);
    try {
      requireThat(originAllowed(request),'Cross-origin requests are not allowed.');
      if(url.pathname==='/api/party/seat'&&request.method==='POST') {
        const ticket=await verify(env.PARTY_SECRET,(await body(request)).token);
        return env.ROOMS.get(env.ROOMS.idFromName(ticket.c)).fetch(new Request(new URL('/party',url),{method:'POST',body:JSON.stringify(ticket)}));
      }
      if(/^\/api\/(create|rooms\/[^/]+\/join)$/.test(url.pathname)&&!localRequest(request))return json({error:'Play this game from the hub lobby.'},403);
      if(url.pathname==='/api/create'&&request.method==='POST') {
        const b=await body(request);b.settings??={mode:'base',seats:4};settingsValid(b.settings);cleanName(b.name);
        requireThat(b.password===undefined||typeof b.password==='string','Password must be text.');
        for(let attempt=0;attempt<12;attempt++) {
          const code=roomCode();
          const response=await env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(new Request(new URL('/init',url),{method:'POST',body:JSON.stringify({...b,code})}));
          if(response.status!==409)return response;
        }
        return json({error:'Could not allocate a room code. Please try again.'},503);
      }
      const match=url.pathname.match(/^\/api\/rooms\/([A-Z]{4}|[A-F0-9]{20})\/(join|state|action|socket)$/);
      requireThat(match,'Room route not found.');
      return env.ROOMS.get(env.ROOMS.idFromName(match[1])).fetch(request);
    } catch(e) {return json({error:e.message},400);}
  }
};
export const EMPTY_GRACE_MS=60000, PRESENCE_TIMEOUT_MS=90000;
export class BeanRoom {
  constructor(ctx,env) {
    this.ctx=ctx;this.env=env;this.room=null;this.queue=Promise.resolve();this.attempts=new Map();
    ctx.blockConcurrencyWhile(async()=>{
      this.room=await ctx.storage.get('room')??null;
      if(!this.room)return;
      const g=this.room.game;
      if(g){
        g.startedAt??=this.room.turnClock?.startedAt??this.room.updated??Date.now();
        if(g.phase==='finished')g.finishedAt??=this.room.updated??Date.now();
      }
      tidyControls(this.room);
      for(const p of this.room.players)if(!p.color)p.color=playerColor(this.room.players);
      await ctx.storage.put('room',this.room);
    });
  }
  serial(fn) {const result=this.queue.then(fn);this.queue=result.catch(()=>{});return result;}
  async save(next,exclude=null) {
    tidyControls(next);for(const p of next.players)if(!p.color)p.color=playerColor(next.players);
    next.updated=Date.now();
    if(next.party)trackResult({party:next.party,state:next},s=>result(s.game),{join:partyJoin,open:partyOpen});
    await this.ctx.storage.put('room',next);this.room=next;
    if(next.party){await flushResults(next,this.env);await this.ctx.storage.put('room',next);}
    await this.syncPresence(exclude);
  }
  liveSockets(exclude=null) {
    const now=Date.now();
    return this.ctx.getWebSockets().filter(ws=>{
      const info=ws.deserializeAttachment();
      return ws!==exclude&&ws.readyState===1&&this.room?.players.some(p=>p.id===info?.pid)&&now-(info.seen??info.created??0)<PRESENCE_TIMEOUT_MS;
    });
  }
  onlinePlayers(exclude=null) {
    return new Set(this.liveSockets(exclude).map(ws=>ws.deserializeAttachment().pid));
  }
  // The lobby's Start is the only Start: once every seat is filled and online, the table opens by itself (also after a rematch).
  async autoStart(exclude=null) {
    const r=this.room;
    if(!r?.party?.auto||r.game||r.players.length!==r.settings.seats)return false;
    const online=this.onlinePlayers(exclude);
    if(!r.players.every(p=>online.has(p.id)))return false;
    const next=structuredClone(r);beginGame(next);next.revision++;await this.save(next,exclude);return true;
  }
  async updatePresence(exclude=null) {
    if(await this.autoStart(exclude)){this.broadcast(exclude);return;}
    const votes=this.room?.votes;
    if(votes?.skip?.length||votes?.draw?.length||Object.keys(votes?.plantSkip??{}).length) {
      const next=structuredClone(this.room);
      if(settleVotes(next,this.onlinePlayers(exclude),random,Date.now())) {
        continueAutoTurn(next,random);
        this.markFinished(next);
        next.revision++;
        await this.save(next,exclude);
        this.broadcast(exclude);
        return;
      }
    }
    await this.syncPresence(exclude);
    this.broadcast(exclude);
  }
  markFinished(next) {
    if(next.game?.phase==='finished'&&this.room.game?.phase!=='finished') {
      next.game.finishedAt=Date.now();
      next.players.forEach(p=>{p.ready=false;p.inLobby=false;});
    }
  }
  async syncPresence(exclude=null) {
    if(!this.room)return;
    const live=this.liveSockets(exclude),old=this.room.emptySince;
    if(live.length)delete this.room.emptySince;
    else this.room.emptySince??=Date.now();
    if(old!==this.room.emptySince)await this.ctx.storage.put('room',this.room);
    const at=live.length?Math.min(...live.map(ws=>{const i=ws.deserializeAttachment();return (i.seen??i.created)+PRESENCE_TIMEOUT_MS;})):this.room.emptySince+EMPTY_GRACE_MS;
    await this.ctx.storage.setAlarm(Math.max(Date.now()+1,at));
  }
  async expireIfEmpty() {
    if(this.room&&this.room.emptySince!==undefined&&Date.now()-this.room.emptySince>=EMPTY_GRACE_MS&&!this.liveSockets().length){
      for(const ws of this.ctx.getWebSockets())try{ws.close(1008,'Room closed after everyone left');}catch{}
      await this.ctx.storage.deleteAll();this.room=null;return true;
    }
    return false;
  }
  public(pid,online=this.onlinePlayers()) {
    return {serverNow:Date.now(),skipEligibleAt:this.room.turnClock?this.room.turnClock.startedAt+SKIP_DELAY_MS:null,reminderEligibleAt:(this.room.reminderTimes?.[pid]??0)+NUDGE_COOLDOWN_MS,voteSequence:this.room.voteSequence??0,code:this.room.code,revision:this.room.revision,host:this.room.host,you:pid,settings:this.room.settings,lobbyTable:!!this.room.party,passwordProtected:!!this.room.passwordHash,
      players:this.room.players.map(p=>({id:p.id,name:p.name,color:p.color,inLobby:p.inLobby??false,slogan:p.slogan??'',ready:p.ready,online:online.has(p.id)})),
      game:this.room.players.find(p=>p.id===pid)?.inLobby?null:viewGame(this.room.game,pid),waitingForResults:this.room.game?.phase==='finished'?this.room.players.filter(p=>!p.inLobby).map(p=>p.name):[],marketKept:this.room.marketKept??[],votes:this.room.votes??{skip:[],draw:[]},autoTurn:this.room.autoTurn??null,majority:majority(online.size),reminder:this.room.reminder?.to===pid?this.room.reminder:null,celebration:this.room.celebration??null,chat:this.room.chat};
  }
  broadcast(exclude=null) {
    const online=this.onlinePlayers(exclude);
    for(const ws of this.ctx.getWebSockets()) {
      const pid=ws.deserializeAttachment()?.pid;
      if(!pid||ws===exclude)continue;
      try {if(!this.room?.players.some(p=>p.id===pid)){ws.close(1008,'Seat removed');continue;}ws.send(JSON.stringify({type:'state',state:this.public(pid,online)}));} catch{}
    }
  }
  async player(token) {
    requireThat(typeof token==='string'&&/^[a-f0-9]{64}$/.test(token),'Your session has expired or is missing.');
    const hash=await digest(token);const p=this.room.players.find(p=>same(p.tokenHash,hash));requireThat(p,'Invalid session. Rejoin from the lobby.');return p;
  }
  async fetch(request) {
    return this.serial(async()=>{
      try {
        const path=new URL(request.url).pathname;
        await this.expireIfEmpty();
        if(path==='/init') {
          if(this.room)return json({error:'Room already exists.'},409);const b=await body(request);const name=cleanName(b.name);b.settings??={mode:'base',seats:4};settingsValid(b.settings);
          const salt=secret(),token=secret(),id=crypto.randomUUID();
          await this.save({code:b.code,host:id,revision:1,settings:{mode:b.settings.mode,seats:b.settings.seats,ruleset:RULESET},players:[{id,name,color:playerColor([]),tokenHash:await digest(token),ready:false,recent:[]}],salt,passwordHash:b.password?await passwordHash(b.password,salt):null,game:null,chat:[]});
          return json({code:b.code,token,state:this.public(id)});
        }
        if(path==='/party') {
          const t=await body(request);
          if(!this.room) {
            const {settings,players}=partyTable(t);
            await this.save({code:t.c,host:t.r[0].p,revision:1,settings,players,salt:secret(),passwordHash:null,game:null,chat:[],party:{m:t.m,g:t.g,auto:t.a!==false,seq:0,reported:false,outbox:[]}});
          }
          if(this.room.party?.m!==t.m)return json({error:'That room code is busy. Return to the lobby and start again.'},409);
          const token=secret(),next=structuredClone(this.room);
          if(!next.players.some(p=>p.id===t.you)) {
            const no=seatLate({party:next.party,state:next},t,{join:partyJoin,open:partyOpen});
            if(no)return json({error:no},403);
            next.revision++;
          }
          next.players.find(p=>p.id===t.you).tokenHash=await digest(token);
          await this.save(next);
          return json({code:next.code,token,state:this.public(t.you)});
        }
        requireThat(this.room,'Room not found or expired.');
        if(path.endsWith('/socket')) {
          requireThat(request.headers.get('Upgrade')?.toLowerCase()==='websocket','Expected a WebSocket.');
          requireThat(this.ctx.getWebSockets().length<28,'Too many room connections. Close an old tab.');
          const protocols=(request.headers.get('Sec-WebSocket-Protocol')??'').split(',').map(s=>s.trim());
          requireThat(protocols[0]==='bean-table','Missing socket protocol.');
          const p=await this.player(protocols[1]);
          const old=this.ctx.getWebSockets().filter(s=>s.deserializeAttachment()?.pid===p.id);
          for(const s of old.slice(0,Math.max(0,old.length-1)))s.close(1000,'New session');
          const pair=new WebSocketPair();this.ctx.acceptWebSocket(pair[1]);pair[1].serializeAttachment({pid:p.id,created:Date.now(),count:0,window:Date.now(),seen:Date.now()});
          await this.updatePresence();
          return new Response(null,{status:101,webSocket:pair[0],headers:{'Sec-WebSocket-Protocol':'bean-table'}});
        }
        if(path.endsWith('/join')&&request.method==='POST') {
          if(this.room.party)return json({error:'This table belongs to a lobby. Ask the host for the lobby link.'},403);
          const b=await body(request),ip=request.headers.get('CF-Connecting-IP')??'local';
          // Persist per-room throttles so eviction cannot reset a password-guessing budget.
          const key=await digest(ip),now=Date.now();const limits=await this.ctx.storage.get('joinLimits')??{};
          for(const k of Object.keys(limits))if(now-limits[k].at>60000)delete limits[k];
          requireThat(Object.keys(limits).length<1000||limits[key],'Room is busy. Try again in a minute.');
          const l=limits[key]??{at:now,count:0};requireThat(l.count<8,'Too many join attempts. Wait one minute.');l.count++;limits[key]=l;await this.ctx.storage.put('joinLimits',limits);
          requireThat(b.password===undefined||typeof b.password==='string','Password must be text.');
          if(this.room.passwordHash)requireThat(same(await passwordHash(b.password??'',this.room.salt),this.room.passwordHash),'Incorrect room password.');
          requireThat(!this.room.game,'This game has started. Use your saved seat in the same browser.');
          requireThat(this.room.players.length<this.room.settings.seats,'This room is full.');
          const name=cleanName(b.name);requireThat(!this.room.players.some(p=>p.name.toLowerCase()===name.toLowerCase()),'That name is already seated. Use your saved seat to reclaim your seat.');
          const token=secret(),id=crypto.randomUUID(),next=structuredClone(this.room);
          next.players.push({id,name,color:playerColor(next.players),ready:false,tokenHash:await digest(token),recent:[]});next.revision++;await this.save(next);this.broadcast();
          return json({code:next.code,token,state:this.public(id)});
        }
        const p=await this.player(request.headers.get('Authorization')?.replace(/^Bearer /,''));
        if(path.endsWith('/state')&&request.method==='GET'){await this.syncPresence();return json({state:this.public(p.id)});}
        requireThat(path.endsWith('/action')&&request.method==='POST','Unknown request.');
        const b=await body(request);
        requireThat(typeof b.id==='string'&&b.id.length<=80,'Missing request id.');
        if(p.recent.includes(b.id))return json({state:this.public(p.id)});
        const action=b.action;requireThat(action&&typeof action.type==='string','Invalid action.');
        if(!['chat','congratulate'].includes(action.type))requireThat(b.revision===this.room.revision,'The table changed. Review the refreshed table and try again.');
        const next=structuredClone(this.room),me=next.players.find(q=>q.id===p.id);
        if(action.type==='slogan') {
          requireThat(typeof action.text==='string'&&action.text.length<=50&&!/[\u0000-\u001f\u007f]/.test(action.text),'Use a slogan of up to 50 characters on one line.');me.slogan=action.text.trim();
        } else if(action.type==='chat') {
          requireThat(typeof action.text==='string'&&action.text.trim().length>0&&action.text.length<=400,'Chat messages must contain 1–400 characters.');
          requireThat(Date.now()-(me.lastChat??0)>700,'Please wait a moment before sending another message.');me.lastChat=Date.now();
          next.chat.push({name:me.name,player:me.id,color:me.color,text:action.text.trim(),id:crypto.randomUUID()});next.chat=next.chat.slice(-80);
        } else if(action.type==='congratulate') {
          requireThat(next.game?.phase==='finished'&&!me.inLobby,'You can congratulate the table once the game ends.');
          const now=Date.now();requireThat(now-(me.lastCongratulation??0)>=150,'One cheer at a time.');me.lastCongratulation=now;
          const streak=next.celebration&&now-next.celebration.at<2000?next.celebration.count+1:1;
          next.celebration={id:crypto.randomUUID(),count:streak,from:me.name,at:now};
        } else if(['keepMarket','vote','remindTurn'].includes(action.type)) {
          tableAction(next,p.id,action,random,Date.now(),action.type==='vote'?this.onlinePlayers():null);
        } else if(action.type==='settings') {
          requireThat(p.id===next.host&&!next.game,'Only the host can change lobby settings before the game.');
          settingsValid(action.settings);
          const seats=next.party?next.players.length:action.settings.seats;
          requireThat(seats>=next.players.length,'Kick players before reducing the lobby size below the number seated.');
          if(next.party)settingsValid({...action.settings,seats});
          next.settings={ruleset:RULESET,mode:action.settings.mode,seats};next.players.forEach(q=>q.ready=false);
        } else if(action.type==='ready') {
          requireThat(!next.game||next.game.phase==='finished'&&me.inLobby,'Game already started.');me.ready=Boolean(action.ready);
        } else if(action.type==='start') {
          requireThat(p.id===next.host&&!next.game,'Only the host can start a lobby.');
          beginGame(next);
        } else if(action.type==='kick') {
          requireThat(p.id===next.host&&!next.game&&action.player!==p.id,'Seats can only be removed by the host before a game.');
          requireThat(!next.party,'Seats at a lobby table come from the lobby.');
          requireThat(next.players.some(q=>q.id===action.player),'Seat not found.');next.players=next.players.filter(q=>q.id!==action.player);
        } else if(action.type==='rematch'||action.type==='returnLobby') {
          requireThat(next.game?.phase==='finished','Finish the game before returning to the lobby.');
          me.inLobby=true;me.ready=false;
          if(next.players.every(q=>q.inLobby)){next.game=null;next.reminder=null;next.celebration=null;next.marketKept=[];}
        } else {
          requireThat(next.game,'The game has not started.');next.game=act(next.game,p.id,action,random);
        }
        if(action.type!=='slogan')continueAutoTurn(next,random);tidyControls(next);
        this.markFinished(next);
        me.recent.push(b.id);me.recent=me.recent.slice(-80);
        if(action.type!=='chat')next.revision++;
        await this.save(next);await this.autoStart();this.broadcast();return json({state:this.public(p.id)});
      } catch(e) {return json({error:e.message},400);}
    });
  }
  async webSocketMessage(ws,message) {
    return this.serial(async()=>{
      try {
        await this.expireIfEmpty();requireThat(this.room,'Room expired.');
        requireThat(typeof message==='string'&&message.length<=1024,'Invalid socket message.');
        const b=JSON.parse(message),info=ws.deserializeAttachment();
        if(Date.now()-info.window>60000){info.window=Date.now();info.count=0;}info.count++;requireThat(info.count<=90,'Too many messages.');
        requireThat(info.pid&&this.room.players.some(p=>p.id===info.pid),'Authenticate first.');
        requireThat(b.type==='ping','Unknown socket message.');
        const wasLive=Date.now()-(info.seen??info.created??0)<PRESENCE_TIMEOUT_MS;
        info.seen=Date.now();ws.serializeAttachment(info);
        if(wasLive)await this.syncPresence();else await this.updatePresence();
        ws.send(JSON.stringify({type:'pong'}));
      } catch {ws.close(1008,'Authentication failed');}
    });
  }
  async webSocketClose(ws,code,reason) {
    return this.serial(async()=>{try{ws.close(code,reason);}catch{}await this.updatePresence(ws);});
  }
  async webSocketError(ws) {
    return this.serial(async()=>{try{ws.close(1011,'Reconnect');}catch{}await this.updatePresence(ws);});
  }
  async alarm() {
    return this.serial(async()=>{if(!await this.expireIfEmpty())await this.updatePresence();});
  }
}
