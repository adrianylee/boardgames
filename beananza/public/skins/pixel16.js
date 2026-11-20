// 16-bit skin for Beananza: generates the pixel sprites on canvas, exposes them to pixel16.css as custom properties,
// and plays small effects from state diffs. The skin never changes game state or rules.
const PAL={K:'#2a1a12',W:'#fff8e8',w:'#d9cfb8',B:'#3a5fb0',R:'#c8321f',O:'#f08a24',Y:'#f8d040',G:'#4caa3c',g:'#2f7a2a',L:'#8fdc6a',P:'#f37ab0',C:'#7a4a2c',D:'#4a2a18',S:'#b9c86a',s:'#eef4f8',T:'#c9a24a'};
const mix=(hex,t,to)=>{const a=hex.match(/\w\w/g).map(h=>parseInt(h,16)),b=to.match(/\w\w/g).map(h=>parseInt(h,16));return '#'+a.map((v,i)=>Math.round(v+(b[i]-v)*t).toString(16).padStart(2,'0')).join('');};
const cv=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return [c,c.getContext('2d')];};
function stamp(x,ox,x0,y0,rows,pal=PAL,W=16,H=16){rows.forEach((r,j)=>[...r].forEach((ch,i)=>{const c=pal[ch];if(ch==='.'||!c)return;const X=x0+i,Y=y0+j;if(X<0||X>=W||Y<0||Y>=H)return;x.fillStyle=c;x.fillRect(ox+X,Y,1,1);}));}
const MOTIF={
  blue:(x,o,f)=>stamp(x,o,3,2+f,["....KK....","...KWWK...","..KWWWWK..",".KWWWWWWK.","KBBBBBBBBK"]),
  chili:(x,o,f)=>stamp(x,o,3,1+f,f?["...R..R...","..ROR.RO..",".ROYORROR.","ROYYOOYOOR","ROYYYYYYOR",".RRRRRRRR."]:["..R...R...",".RO..ROR..",".ROR.ROOR.","ROYORROYOR","ROYYOOYYOR",".RRRRRRRR."]),
  stink:(x,o,f)=>{const a=f?["S.",".S","S.",".S","S."]:[".S","S.",".S","S.",".S"];stamp(x,o,0,4,a);stamp(x,o,14,4,a);stamp(x,o,6,2+f,f?[".S.S","S.S."]:["S.S.",".S.S"]);},
  green:(x,o,f)=>stamp(x,o,6,1+f,["...GGG",".GGLLG","GGLGGg","GLGGg.",".Kg...",".K...."]),
  soy:(x,o,f)=>stamp(x,o,3,9+f,[".KKK..KKK.","K...KK...K",".KKK..KKK."]),
  blackeyed:(x,o,f)=>stamp(x,o,3,8+f,[".KKKKKKKKK",".KKK......",".KKK......",".KKK......"]),
  red:(x,o,f)=>stamp(x,o,2,13+f,["KWWRWWRWWRWK",".......KWRK.",".......KRWK."]),
  garden:(x,o,f)=>stamp(x,o,3,4+f,[".P..P..P.","PYPPYPPYP","GPGGPGGPG"]),
  cocoa:(x,o,f)=>stamp(x,o,5,1+f,["KKKKKK","KCDCDK","KDCDCK","KCDCDK","KKKKKK"]),
  wax:(x,o,f)=>stamp(x,o,6,f,f?[".Y..",".YO.","..O.",".KK.","KWWK","KWWK"]:["..Y.",".YO.",".OY.",".KK.","KWWK","KWWK"]),
  coffee:(x,o,f)=>stamp(x,o,4,f,f?[".s.s...",".s..s..","KKKKKK..","KWWWWKKK","KWWWWK.K","KWWWWKKK",".KKKK..."]:["..s.s..",".s.s...","KKKKKK..","KWWWWKKK","KWWWWK.K","KWWWWKKK",".KKKK..."]),
};
function drawBean(x,ox,f,col,motif,blink=false){
  const K=PAL.K,sh=mix(col,.32,'#000000'),hl=mix(col,.4,'#ffffff');
  const cx=7.5,cy=10.5+f*.5,rx=5.6,ry=4.9-f*.5,ins=(i,j)=>((i-cx)/rx)**2+((j-cy)/ry)**2<=1;
  for(let j=0;j<16;j++)for(let i=0;i<16;i++)if(ins(i,j)){const edge=!ins(i-1,j)||!ins(i+1,j)||!ins(i,j-1)||!ins(i,j+1);x.fillStyle=edge?K:((i-cx)*.5+(j-cy)>1.6?sh:col);x.fillRect(ox+i,j,1,1);}
  [[4,8],[5,8],[4,9]].forEach(([i,j])=>{j+=f;if(ins(i,j)&&ins(i-1,j)&&ins(i,j-1)){x.fillStyle=hl;x.fillRect(ox+i,j,1,1);}});
  const e=10+f;x.fillStyle=K;
  if(blink)[[4,e+1],[5,e+1],[10,e+1],[11,e+1],[7,e+2],[8,e+2]].forEach(([i,j])=>x.fillRect(ox+i,j,1,1));
  else [[5,e],[5,e+1],[10,e],[10,e+1],[7,e+2],[8,e+2]].forEach(([i,j])=>x.fillRect(ox+i,j,1,1));
  x.fillStyle=mix(col,.45,'#ff6b9a');[[4,e+2],[11,e+2]].forEach(([i,j])=>x.fillRect(ox+i,j,1,1));
  motif?.(x,ox,f);
}
const beanSheet=(col,motif)=>{const [c,x]=cv(32,16);drawBean(x,0,0,col,motif);drawBean(x,16,1,col,motif);return c.toDataURL();};
// 12-frame idle loop: bob, one blink, a lean left and right.
const IDLE=[[0,0,0],[1,0,0],[0,0,0],[1,0,0],[0,1,0],[1,0,0],[0,0,0],[1,0,0],[0,0,-1],[0,0,1],[0,0,0],[1,1,0]];
function plotSheet(col,motif){const [c,x]=cv(16*IDLE.length,16);IDLE.forEach(([f,bl,dx],k)=>{const [t,tx]=cv(16,16);drawBean(tx,0,f,col,motif,!!bl);x.save();x.beginPath();x.rect(k*16,0,16,16);x.clip();x.drawImage(t,k*16+dx,0);x.restore();});return c.toDataURL();}
function soilTile(){const [c,x]=cv(12,12);x.fillStyle='#6b4426';x.fillRect(0,0,12,12);x.fillStyle='#4f301b';[2,6,10].forEach(y=>x.fillRect(0,y,12,1));x.fillStyle='#8b5a33';[2,5,9].forEach((y,k)=>[1,5,8].forEach((xx,m)=>{if((k+m)%2===0)x.fillRect(xx+k,y-1,2,1);}));x.fillStyle='#3d2414';x.fillRect(0,11,12,1);x.fillRect(11,0,1,12);return c.toDataURL();}
function coinSheet(){const [c,x]=cv(32,8);[3.6,2.4,.8,2.4].forEach((rx,f)=>{const o=f*8,ins=(i,j)=>((i-3.5)/rx)**2+((j-3.5)/3.6)**2<=1;for(let j=0;j<8;j++)for(let i=0;i<8;i++)if(ins(i,j)){const edge=!ins(i-1,j)||!ins(i+1,j)||!ins(i,j-1)||!ins(i,j+1);x.fillStyle=edge?'#2a1a12':(i<3.5-rx*.3?'#fff2b0':i>3.5+rx*.35?'#c7891c':'#f8c53a');if(rx<1)x.fillStyle=edge?'#2a1a12':'#c7891c';x.fillRect(o+i,j,1,1);}});return c.toDataURL();}
function handPtr(){const [c,x]=cv(12,9);stamp(x,0,0,0,[".KKKK.......","KWWWWKKKKKK.","KWWWWWWWWWWK","KWWWWKKKKKK.","KWWWWWWK....","KWWWWWWK....","KwWWWWWK....",".KwwwwK.....","..KKKK......"],PAL,12,9);return c.toDataURL();}
function sparkSheet(){const [c,x]=cv(14,7);stamp(x,0,0,0,["...W...","...Y...","..YWY..","WYWWWYW","..YWY..","...Y...","...W..."],PAL,7,7);stamp(x,7,0,0,[".......",".......","...W...","..WYW..","...W...",".......","......."],PAL,7,7);return c.toDataURL();}
function skyStrip(cols){const [c,x]=cv(160,24);const bay=(i,j)=>[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5][(j%4)*4+(i%4)]/16;
  for(let j=0;j<24;j++){const t=j/23*(cols.length-1),k=Math.min(cols.length-2,Math.floor(t)),fr=t-k;for(let i=0;i<160;i++){x.fillStyle=fr>bay(i,j)?cols[k+1]:cols[k];x.fillRect(i,j,1,1);}}return c.toDataURL();}
function cloudStrip(top,under){const [c,x]=cv(160,24);[[12,4,22],[70,8,16],[118,3,26]].forEach(([cx,cy,w])=>{for(let k=0;k<w;k++)for(let j=0;j<5;j++){const d=Math.abs(k-w/2)/(w/2),h=Math.round(4-d*3.2);if(j>=5-h){x.fillStyle=j===4?under:top;x.fillRect((cx+k)%160,cy+j,1,1);}}});return c.toDataURL();}
function hillStrip(base,col,edge,amp,per,ph){const [c,x]=cv(160,24);for(let i=0;i<160;i++){const h=Math.round(base+amp*Math.sin((i/160)*Math.PI*2*per+ph)+amp*.4*Math.sin((i/160)*Math.PI*2*per*3));for(let j=24-h;j<24;j++){x.fillStyle=j===24-h?edge:col;x.fillRect(i,j,1,1);}}return c.toDataURL();}
// Award paintings resampled to 38px and posterized so they read as 16-bit portraits.
function pixelAward(src,done){const im=new Image();im.onload=()=>{const [m,mx]=cv(152,152);mx.imageSmoothingQuality='high';mx.drawImage(im,0,0,152,152);const [c,x]=cv(38,38);x.imageSmoothingQuality='high';x.drawImage(m,0,0,38,38);
  const d=x.getImageData(0,0,38,38);for(let i=0;i<d.data.length;i+=4)for(let k=0;k<3;k++)d.data[i+k]=Math.round(d.data[i+k]/42.5)*42.5;x.putImageData(d,0,0);done(c.toDataURL());};im.src=src;}
const hash=s=>{let h=7;for(const ch of s)h=(h*31+ch.charCodeAt(0))>>>0;return h;};
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const VARS=['--bob'];

export function activate(skin,{BEANS}){
  const root=document.documentElement;
  const timers=new Set(),listeners=[],avatars={};
  let alive=true,flight=null,typed={key:null,at:0};
  const setVar=(name,url)=>{root.style.setProperty(name,`url("${url}")`);VARS.push(name);};
  for(const [t,B] of Object.entries(BEANS)){setVar('--px-'+t,beanSheet(B.color,MOTIF[t]));setVar('--px-p-'+t,plotSheet(B.color,MOTIF[t]));}
  setVar('--px-soil',soilTile());setVar('--px-coin',coinSheet());setVar('--px-ptr',handPtr());setVar('--px-spark',sparkSheet());
  setVar('--px-sky',skyStrip(['#3a5aa8','#5b8fd6','#8cc4f0','#d4efff']));setVar('--px-sky-d',skyStrip(['#2a2357','#5a3b7a','#c4607a','#f3a06a']));
  setVar('--px-cloud',cloudStrip('#ffffff','#cfe6f7'));setVar('--px-cloud-d',cloudStrip('#e7b8c8','#a8789a'));
  setVar('--px-hill-near',hillStrip(5,'#4c963b','#7fd05c',2,3,0));setVar('--px-hill-far',hillStrip(10,'#7fbf8a','#a8dcae',3,2,1));
  setVar('--px-hill-near-d',hillStrip(5,'#2f5d3a','#3f7448',2,3,0));setVar('--px-hill-far-d',hillStrip(10,'#3d4e6a','#566c8a',3,2,1));
  for(const n of ['mogul','spiller','freeloader','farmer'])pixelAward(`/assets/award-${n}.png`,url=>{if(alive)setVar('--px-aw-'+n,url);});

  const layer=document.createElement('div');layer.id='px-fx';document.body.append(layer);
  const later=(fn,ms)=>{const t=setTimeout(()=>{timers.delete(t);fn();},ms);timers.add(t);};
  const listen=(type,fn,opts)=>{document.addEventListener(type,fn,opts);listeners.push([type,fn,opts]);};

  function spawn(cls,x,y,ms,html='',style=''){
    if(reduced())return null;
    const d=document.createElement('div');d.className='pxf '+cls;d.innerHTML=html;
    d.style.cssText=(x==null?'':`left:${x}px;top:${y}px;`)+style;layer.append(d);later(()=>d.remove(),ms);return d;
  }
  const rect=el=>el?.getBoundingClientRect?.()??null;
  const sparkles=(r,n=10)=>{if(r)for(let k=0;k<n;k++)spawn('pxf-spark',r.left+Math.random()*r.width,r.top+Math.random()*r.height,1200,'',`animation-delay:${Math.round(Math.random()*350)}ms`);};
  const dust=(r,n=8)=>{if(!r)return;const cx=r.left+r.width/2,cy=r.top+r.height*.55;for(let k=0;k<n;k++){const a=k/n*Math.PI*2;spawn('pxf-dust',cx,cy,600,'',`--dx:${Math.round(Math.cos(a)*r.width*.35)}px;--dy:${Math.round(Math.sin(a)*r.height*.3)}px`);}};
  const floatText=(t,r,cls='')=>{if(r)spawn('pxf-float '+cls,r.left+r.width/2,r.top+r.height/2,950,t);};
  const banner=(title,sub,mini)=>spawn('pxf-banner'+(mini?' mini':''),null,null,mini?1700:2100,`<div class="in"><b>${title}</b>${sub?`<small>${sub}</small>`:''}</div>`);
  const flash=()=>spawn('pxf-flash',null,null,600);
  const bubble=(r,ch)=>{if(r)spawn('pxf-bubble',r.right-24,r.top+10,1600,ch);};

  function avatarUrl(color){return avatars[color]??=beanSheet(color);}
  const avatarEl=color=>{const i=document.createElement('i');i.className='px-av';i.style.backgroundImage=`url("${avatarUrl(color)}")`;return i;};
  const colorOf=(state,id)=>state.players.find(p=>p.id===id)?.color??'#d15da7';

  // Fixed-position plot tooltips so the info window always stays on screen.
  function placeTip(host){
    const tip=host?.querySelector?.(':scope > .field-tooltip');if(!tip)return;
    const r=host.getBoundingClientRect();
    Object.assign(tip.style,{left:'0px',top:'0px',right:'auto',bottom:'auto'});
    const w=tip.offsetWidth,h=tip.offsetHeight,vw=innerWidth,vh=innerHeight;
    let top=r.bottom+8;if(top+h>vh-8)top=r.top-h-8;top=Math.max(8,Math.min(top,vh-h-8));
    const left=Math.max(8,Math.min(r.left+r.width/2-w/2,vw-w-8));
    Object.assign(tip.style,{left:Math.round(left)+'px',top:Math.round(top)+'px'});
  }
  const tipHost=e=>e.target.closest?.('.has-field-tooltip');
  listen('mouseover',e=>{const h=tipHost(e);if(h)placeTip(h);});
  listen('focusin',e=>{const h=tipHost(e);if(h)placeTip(h);});

  function typewriter(){
    const strong=document.querySelector('.state-message>strong'),hint=document.querySelector('.state-message>.phase-hint');
    if(!strong)return;
    const key=strong.textContent+'|'+(hint?.textContent??'');
    if(key!==typed.key)typed={key,at:Date.now()};
    if(reduced())return;
    const el=Date.now()-typed.at,tn=strong.textContent.length,td=tn*24,hn=hint?.textContent.length??0,hd=hn*12;
    if(el<td){strong.classList.add('px-type');strong.style.setProperty('--n',tn);strong.style.setProperty('--td',-el+'ms');}
    if(hint&&el<td+hd){hint.classList.add('px-type');hint.style.setProperty('--n',hn);hint.style.setProperty('--td',(td-el)+'ms');}
  }

  skin.afterRender=state=>{
    root.style.setProperty('--bob',`-${Date.now()%800}ms`);
    const now=Date.now();
    document.querySelectorAll('.planted-art[data-bean]').forEach((el,i)=>{
      const h=hash(el.dataset.bean+i),dur=2600+h%900;
      el.style.setProperty('--t',dur+'ms');el.style.setProperty('--d',`-${(now+h*37)%dur}ms`);
    });
    const g=state.game;
    if(g){
      const me=g.players.find(p=>p.id===state.you),others=g.players.filter(p=>p.id!==me.id);
      document.querySelectorAll('.opponents .opponent-title>strong').forEach((el,i)=>{if(others[i])el.prepend(avatarEl(colorOf(state,others[i].id)));});
      const order=[...g.players.slice(g.active),...g.players.slice(0,g.active)];
      document.querySelectorAll('.turn-order li').forEach((li,i)=>{if(order[i])li.prepend(avatarEl(colorOf(state,order[i].id)));});
      const ban=document.querySelector('.action-banner');
      if(ban){
        const who=g.phase==='finished'?g.winner??g.players[g.active].id:g.players[g.active].id;
        const port=document.createElement('div');port.className='px-port';
        const i=document.createElement('i');i.style.backgroundImage=`url("${avatarUrl(colorOf(state,who))}")`;port.append(i);ban.prepend(port);
      }
      typewriter();
    }
    placeTip(document.querySelector('.has-field-tooltip:hover,.has-field-tooltip:focus-within'));
  };

  skin.beforeRender=(prev,next)=>{
    flight=null;
    const pg=prev?.game,g=next.game;
    if(!pg||!g||pg.id!==g.id)return;
    const pm=pg.players.find(p=>p.id===prev.you),nm=g.players.find(p=>p.id===next.you);
    if(!pm||!nm)return;
    const k=nm.fields.findIndex((f,i)=>f.count>pm.fields[i].count);
    if(k<0)return;
    const before=[...pm.hand,...pm.pending],after=[...nm.hand,...nm.pending];
    const gone=before.find(c=>!after.some(d=>d.id===c.id));
    const el=gone&&document.querySelector(`[data-card="${gone.id}"]`);
    const r=rect(el);
    if(r)flight={rect:r,type:gone.type,k};
  };

  skin.afterUpdate=(prev,next)=>{
    const g=next.game;if(!g)return;
    const pg=prev?.game,same=!!pg&&pg.id===g.id,meId=next.you;
    const active=g.players[g.active],me=g.players.find(p=>p.id===meId);
    const fl=flight;flight=null;
    if(g.phase!=='finished'&&active.id===meId&&(!same||pg.turn!==g.turn||pg.active!==g.active)){flash();banner('YOUR TURN','Plant the front bean of your hand');}
    else if(same&&g.phase!=='finished'&&pg.active!==g.active)banner(`${active.name.replace(/[<>&]/g,'')}'s turn`,'',true);
    if(g.phase==='finished'&&(!same||pg.phase!=='finished')){flash();banner('HARVEST OVER','Counting gold and bean honours');}
    if(!same)return;

    const others=g.players.filter(p=>p.id!==meId);
    const fieldEl=(player,k)=>player.id===meId
      ?document.querySelector(`.my-fields .field[data-field="${k}"]`)
      :document.querySelectorAll('.opponents>.opponent')[others.indexOf(player)]?.querySelectorAll('.mini-field')[k];
    const cashed=(g.logEntries??[]).some(e=>e.sequence>(pg.logSequence??0)&&(e.sound==='cash'||e.sound==='dig'));
    g.players.forEach((p,pi)=>p.fields.forEach((f,k)=>{
      const pf=pg.players[pi]?.fields[k];if(!pf)return;
      const host=fieldEl(p,k);if(!host)return;
      if(f.count<pf.count&&cashed){
        const r=rect(host);sparkles(r,16);dust(r,10);
        floatText(pf.value?`+${pf.value} gold`:'Dug up',r,'big');
      }else if(f.count>pf.count){
        const beans=[...host.querySelectorAll('.planted-bean')].slice(pf.count);
        const delay=p.id===meId&&fl&&fl.k===k?420:0;
        beans.forEach((b,i)=>{b.classList.add('px-drop');b.style.setProperty('--dd',delay+i*110+'ms');});
        later(()=>dust(rect(host),6),delay+450);
      }
    }));

    const newReveal=g.reveal.map((c,i)=>[c,i]).filter(([c])=>!pg.reveal.some(d=>d.id===c.id));
    const mk=document.querySelectorAll('.market-reveals .market-bean:not(.traded-away)');
    newReveal.forEach(([,i],n)=>{const c=mk[i]?.querySelector('.bean-card');if(c){c.classList.add('px-flip');c.style.setProperty('--fd',n*140+'ms');}});

    const pm=pg.players.find(p=>p.id===meId);
    if(pm&&me){
      const flipNew=(sel,now,old)=>{
        const cards=document.querySelectorAll(sel);
        now.forEach((c,i)=>{if(!old.some(d=>d.id===c.id)){const el=cards[i];if(el){el.classList.add('px-flip');el.style.setProperty('--fd',(i%6)*90+'ms');}}});
      };
      flipNew('.table-hand>.bean-card',me.hand,pm.hand);
      flipNew('.received .cards>.bean-card',me.pending,pm.pending);
      if(me.gold>pm.gold){const w=document.querySelector('.wallet');if(w){w.classList.add('px-bounce');later(()=>w.classList.remove('px-bounce'),500);floatText(`+${me.gold-pm.gold}`,rect(w));}}
    }

    const seen=new Set(pg.offers.map(o=>o.id));
    for(const o of g.offers)if(o.to===meId&&!seen.has(o.id)){
      const from=g.players.find(p=>p.id===o.from),i=others.indexOf(from);
      bubble(rect(document.querySelectorAll('.opponents>.opponent')[i]),'!');
      banner(`Offer from ${from.name.replace(/[<>&]/g,'')}`,'Check the trade panel',true);
    }

    if(fl&&!reduced()){
      const target=rect(document.querySelector(`.my-fields .field[data-field="${fl.k}"] .owner-plot-stage`));
      if(target){
        const s=40,ax=fl.rect.left+fl.rect.width/2-s/2,ay=fl.rect.top+fl.rect.height/2-s/2,bx=target.left+target.width/2-s/2,by=target.top+target.height/2-s/2;
        const el=document.createElement('i');el.className='pxf pxf-bean';
        el.style.cssText=`left:0;top:0;width:${s}px;height:${s}px;background-image:var(--px-${fl.type})`;
        layer.append(el);
        const lift=Math.min(120,Math.hypot(bx-ax,by-ay)*.3),frames=[];
        for(let k=0;k<=10;k++){const t=k/10,x=ax+(bx-ax)*t,y=ay+(by-ay)*t-lift*4*t*(1-t);frames.push({transform:`translate(${Math.round(x/2)*2}px,${Math.round(y/2)*2}px)`});}
        el.animate(frames,{duration:420,easing:'steps(10,end)',fill:'both'});
        later(()=>el.remove(),520);
      }
    }
  };

  skin.deactivate=()=>{
    alive=false;
    timers.forEach(clearTimeout);timers.clear();
    listeners.forEach(([t,f,o])=>document.removeEventListener(t,f,o));listeners.length=0;
    layer.remove();
    VARS.forEach(v=>root.style.removeProperty(v));VARS.length=0;
  };
}
