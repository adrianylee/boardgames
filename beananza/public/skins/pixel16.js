// 16-bit skin for Beananza: generates the pixel sprites on canvas, exposes them to pixel16.css as custom properties,
// and plays small effects from state diffs. The skin never changes game state or rules.
const PAL={K:'#2a1a12',W:'#fff8e8',w:'#d9cfb8',B:'#3a5fb0',R:'#c8321f',O:'#f08a24',Y:'#f8d040',G:'#4caa3c',g:'#2f7a2a',L:'#8fdc6a',P:'#f37ab0',C:'#7a4a2c',D:'#4a2a18',S:'#b9c86a',s:'#eef4f8',T:'#c9a24a'};
const mix=(hex,t,to)=>{const a=hex.match(/\w\w/g).map(h=>parseInt(h,16)),b=to.match(/\w\w/g).map(h=>parseInt(h,16));return '#'+a.map((v,i)=>Math.round(v+(b[i]-v)*t).toString(16).padStart(2,'0')).join('');};
const cv=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return [c,c.getContext('2d')];};
function stamp(x,ox,x0,y0,rows,pal=PAL,W=16,H=16){rows.forEach((r,j)=>[...r].forEach((ch,i)=>{const c=pal[ch];if(ch==='.'||!c)return;const X=x0+i,Y=y0+j;if(X<0||X>=W||Y<0||Y>=H)return;x.fillStyle=c;x.fillRect(ox+X,Y,1,1);}));}
// Beans are drawn as shapes in a 16-unit space on a large canvas, then sampled to a GRID×GRID sprite and outlined.
// Accessories hang off `top`, the body's upper edge in that frame, so they bob, squash and lean with the bean.
const GRID=32,INK='#2a1a12';
const oval=(c,x,y,rx,ry)=>{c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);};
const inkLine=(c,w)=>{c.lineWidth=w;c.lineJoin='round';c.lineCap='round';c.strokeStyle=INK;};
const wave=(c,x0,y0,x1,y1,amp,ph)=>{c.beginPath();for(let t=0;t<=1.001;t+=.1){const x=x0+(x1-x0)*t,y=y0+(y1-y0)*t,o=Math.sin(t*9+ph)*amp,nx=y1-y0,ny=x0-x1,l=Math.hypot(nx,ny)||1;const X=x+nx/l*o,Y=y+ny/l*o;t?c.lineTo(X,Y):c.moveTo(X,Y);}c.stroke();};
const EYE_X=[5.2,9.8];
const ACCESSORY={
  blue:(c,{top,p})=>{c.fillStyle='#fff8e8';c.beginPath();c.ellipse(7.5,top+.4,3.3,2.6,0,Math.PI,0);c.fill();inkLine(c,p);c.stroke();
    c.fillStyle='#3a5fb0';c.fillRect(4.2,top-.2,6.6,1.2);c.strokeRect(4.2,top-.2,6.6,1.2);c.fillStyle='#fff8e8';c.fillRect(7.1,top,.8,.6);},
  chili:(c,{top,f,p})=>{const tips=f?[3.2,3.0,3.8,2.9]:[2.6,3.6,4.2,2.4];
    [3.8,6.2,8.6,11].forEach((x,i)=>{const base=top+.9,tip=base-tips[i];
      c.beginPath();c.moveTo(x-1.5,base);c.quadraticCurveTo(x-1.3,tip+1.4,x,tip);c.quadraticCurveTo(x+1.4,tip+1.8,x+1.5,base);c.closePath();c.fillStyle='#c8321f';c.fill();inkLine(c,p);c.stroke();
      c.beginPath();c.moveTo(x-.8,base-.1);c.quadraticCurveTo(x-.6,tip+2.2,x,tip+1.3);c.quadraticCurveTo(x+.8,tip+2.4,x+.8,base-.1);c.closePath();c.fillStyle='#f08a24';c.fill();
      c.fillStyle='#f8d040';oval(c,x,base-.7,.45,.75);c.fill();});},
  stink:(c,{cy})=>{c.fillStyle='#7f8a52';[[6,cy-1.4],[10.6,cy+2],[8.4,cy+3.1]].forEach(([x,y])=>{oval(c,x,y,.45,.35);c.fill();});},
  green:(c,{top,p})=>{c.beginPath();c.moveTo(7.4,top+.8);c.lineTo(7.1,top-.8);inkLine(c,p);c.stroke();
    c.save();c.translate(8.2,top-1);c.rotate(-.5);c.beginPath();c.moveTo(-3,0);c.quadraticCurveTo(0,-3.4,3.2,0);c.quadraticCurveTo(0,2.2,-3,0);c.closePath();c.fillStyle='#4caa3c';c.fill();inkLine(c,p);c.stroke();
    c.beginPath();c.moveTo(-2.4,0);c.lineTo(2.6,0);c.moveTo(0,0);c.lineTo(-.8,-1);c.moveTo(1.2,0);c.lineTo(.6,-.9);c.strokeStyle='#8fdc6a';c.lineWidth=p;c.stroke();c.restore();},
  blackeyed:(c,{ey,p})=>{c.beginPath();c.moveTo(2.4,ey-2.3);c.lineTo(13.2,ey-2.9);inkLine(c,Math.max(p,.8));c.stroke();
    c.fillStyle=INK;oval(c,EYE_X[0],ey,1.8,1.6);c.fill();c.fillStyle='#5a4335';oval(c,EYE_X[0]-.3,ey-.4,.6,.4);c.fill();},
  red:(c,{cy,p})=>{const y=cy+2.9;c.fillStyle='#fff8e8';c.fillRect(2.4,y,11.2,1.5);inkLine(c,p);c.strokeRect(2.4,y,11.2,1.5);c.fillStyle='#c8321f';for(let x=3.2;x<13;x+=1.6)c.fillRect(x,y,.8,1.5);
    c.beginPath();c.moveTo(10.4,y+1.5);c.lineTo(10.2,Math.min(y+3.3,15.6));c.lineTo(11.8,Math.min(y+3.3,15.6));c.lineTo(11.6,y+1.5);c.closePath();c.fill();c.stroke();},
  garden:(c,{top})=>{c.fillStyle='#4caa3c';c.fillRect(3.6,top,8,1);for(const x of [4.6,7.5,10.4]){c.fillStyle='#f37ab0';for(let a=0;a<5;a++){const t=a/5*Math.PI*2;oval(c,x+Math.cos(t)*.9,top-.4+Math.sin(t)*.9,.7,.7);c.fill();}
    c.fillStyle='#f8d040';oval(c,x,top-.4,.55,.55);c.fill();}},
  cocoa:(c,{top,p})=>{const y=top-4.2;c.fillStyle='#7a4a2c';c.fillRect(5,y,6,4.6);inkLine(c,p);c.strokeRect(5,y,6,4.6);c.strokeStyle='#4a2a18';c.lineWidth=p;
    c.beginPath();for(const x of [7,9]){c.moveTo(x,y);c.lineTo(x,y+4.6);}c.moveTo(5,y+2.3);c.lineTo(11,y+2.3);c.stroke();c.fillStyle='#a2683f';[5.3,7.3,9.3].forEach(x=>c.fillRect(x,y+.3,1.4,.5));},
  wax:(c,{top,f,p})=>{const y=top-2.2;c.fillStyle='#fff8e8';c.fillRect(6.3,y,2.6,2.6);inkLine(c,p);c.strokeRect(6.3,y,2.6,2.6);c.fillStyle='#f4e3b5';c.fillRect(6.3,y+1.2,.8,1.4);
    c.fillStyle=INK;c.fillRect(7.5,y-.6,.2,.6);},
  coffee:(c,{top,f,p})=>{const y=top-2.6;c.fillStyle='#fff8e8';c.beginPath();c.moveTo(4.4,y);c.lineTo(9.8,y);c.lineTo(9.4,y+3);c.lineTo(4.8,y+3);c.closePath();c.fill();inkLine(c,p);c.stroke();
    c.beginPath();c.arc(10,y+1.4,.9,-.9,.9);c.stroke();c.fillStyle='#4a2a18';c.fillRect(4.7,y,4.8,.7);
  }
};
// Flames, steam and smell are light effects: drawn after pixelation, without the ink outline that would swallow them.
const GLOW={
  stink:(c,{top,cy,f})=>{c.strokeStyle='#cfdc7a';c.lineWidth=1.1;c.lineCap='round';
    for(const [x,d] of [[1.2,1],[13.8,-1]])for(let k=0;k<2;k++)wave(c,x+k*.5*d,cy-5.6+k*.6,x+k*.5*d,cy-.4+k*.6,.6,f*3+k);
    wave(c,5.8,top-2.2,9.4,top-2.2,.55,f*3);},
  wax:(c,{top,f})=>{const lean=f?.4:-.3,base=top-2.6;c.beginPath();c.moveTo(6.7,base);c.quadraticCurveTo(6.2+lean,base-1.1,7.6+lean,base-2.4);c.quadraticCurveTo(9+lean,base-1.1,8.5,base);c.closePath();c.fillStyle='#f08a24';c.fill();
    c.fillStyle='#f8d040';oval(c,7.6+lean*.5,base-.8,.6,.9);c.fill();c.fillStyle='#fff6da';oval(c,7.6+lean*.4,base-.5,.3,.4);c.fill();},
  coffee:(c,{top,f})=>{c.strokeStyle='#ffffff';c.lineWidth=1;c.lineCap='round';[5.8,8].forEach(x=>wave(c,x,top-2.9,x,top-4.6,.4,f*3+x));}
};
function beanFrame(col,type,f,blink){
  const S=GRID*8,[c,x]=cv(S,S);x.scale(S/16,S/16);
  const p=16/GRID,cy=10.5+f*.5,ry=4.9-f*.5,rx=5.6,top=cy-ry,ey=cy+.1;
  const body=()=>oval(x,7.5,cy,rx,ry);
  body();x.fillStyle=col;x.fill();
  x.save();body();x.clip();
  x.fillStyle=mix(col,.32,'#000000');oval(x,9.6,cy+3.4,rx*1.05,ry*.95);x.fill();
  x.fillStyle=mix(col,.16,'#000000');oval(x,9,cy+2.4,rx*1.05,ry*.9);x.fill();
  x.fillStyle=col;oval(x,7,cy-.6,rx*.92,ry*.82);x.fill();
  x.fillStyle=mix(col,.25,'#ffffff');oval(x,5.4,cy-2.2,2.2,1.2);x.fill();
  x.fillStyle=mix(col,.45,'#ffffff');oval(x,4.6,cy-2.4,1,.7);x.fill();
  x.restore();
  x.fillStyle=INK;
  if(blink)EYE_X.forEach(ex=>x.fillRect(ex-.8,ey+.4,1.6,.6));
  else{EYE_X.forEach(ex=>{oval(x,ex,ey,.7,1.05);x.fill();});x.fillStyle='#ffffff';EYE_X.forEach(ex=>x.fillRect(ex-.45,ey-.75,.5,.5));}
  x.beginPath();x.arc(7.5,ey+1,.9,.2*Math.PI,.8*Math.PI);inkLine(x,p);x.stroke();
  x.fillStyle=mix(col,.45,'#ff6b9a');[3.9,11.1].forEach(ex=>{oval(x,ex,ey+1.3,.9,.55);x.fill();});
  ACCESSORY[type]?.(x,{top,cy,ey,f,p});
  const sprite=pixelate(c,true);
  if(GLOW[type]){const [g,gx]=cv(S,S);gx.scale(S/16,S/16);GLOW[type](gx,{top,cy,f});sprite.getContext('2d').drawImage(pixelate(g,false),0,0);}
  if(type==='soy')soyGlasses(sprite.getContext('2d'),Math.round(ey*2),blink);
  return sprite;
}
const LENS=['.###.','#ooo#','#ooo#','#ooo#','.###.'];
function soyGlasses(x,eyeRow,blink){
  const top=eyeRow-2,paint=(col,row,color)=>{x.fillStyle=color;x.fillRect(col,row,1,1);};
  for(const left of [8,17])LENS.forEach((line,j)=>[...line].forEach((ch,i)=>{if(ch==='#')paint(left+i,top+j,INK);else if(ch==='o')paint(left+i,top+j,'#eef4f8');}));
  for(let col=13;col<=16;col++)paint(col,top+1,INK);
  for(const left of [8,17]){if(blink){for(let i=1;i<=3;i++)paint(left+i,top+2,INK);}else{paint(left+2,top+2,INK);paint(left+2,top+3,INK);paint(left+1,top+1,'#ffffff');}}
}
function pixelate(hi,outline){
  const [c,x]=cv(GRID,GRID),src=hi.getContext('2d').getImageData(0,0,hi.width,hi.height).data,out=x.createImageData(GRID,GRID),o=out.data,k=hi.width/GRID;
  for(let j=0;j<GRID;j++)for(let i=0;i<GRID;i++){const si=(Math.floor(j*k+k/2)*hi.width+Math.floor(i*k+k/2))*4,di=(j*GRID+i)*4;if(src[si+3]>110){o[di]=src[si];o[di+1]=src[si+1];o[di+2]=src[si+2];o[di+3]=255;}}
  const solid=(i,j)=>i>=0&&j>=0&&i<GRID&&j<GRID&&o[(j*GRID+i)*4+3]===255,edge=[];
  for(let j=0;j<GRID;j++)for(let i=0;i<GRID;i++)if(solid(i,j)&&(!solid(i-1,j)||!solid(i+1,j)||!solid(i,j-1)||!solid(i,j+1)))edge.push((j*GRID+i)*4);
  if(outline)for(const di of edge){o[di]=0x2a;o[di+1]=0x1a;o[di+2]=0x12;}
  x.putImageData(out,0,0);return c;
}
const beanSheet=(col,type)=>{const [c,x]=cv(GRID*2,GRID);x.drawImage(beanFrame(col,type,0,false),0,0);x.drawImage(beanFrame(col,type,1,false),GRID,0);return c.toDataURL();};
// 12-frame idle loop: bob, one blink, a lean left and right.
const IDLE=[[0,0,0],[1,0,0],[0,0,0],[1,0,0],[0,1,0],[1,0,0],[0,0,0],[1,0,0],[0,0,-1],[0,0,1],[0,0,0],[1,1,0]];
function plotSheet(col,type){const [c,x]=cv(GRID*IDLE.length,GRID);IDLE.forEach(([f,bl,dx],k)=>{x.save();x.beginPath();x.rect(k*GRID,0,GRID,GRID);x.clip();x.drawImage(beanFrame(col,type,f,!!bl),k*GRID+dx*GRID/16,0);x.restore();});return c.toDataURL();}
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

// Chiptune replacements for the theme's two recorded cues, synthesized on the game's own AudioContext.
function chip(ctx,t,freq,dur,{type='square',vol=.07,to=null,attack=.005}={}){const o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.setValueAtTime(freq,t);if(to)o.frequency.exponentialRampToValueAtTime(to,t+dur);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+attack);g.gain.exponentialRampToValueAtTime(.0001,t+dur);o.connect(g).connect(ctx.destination);o.start(t);o.stop(t+dur+.02);}
function crunch(ctx,t,dur,{vol=.15,cut=900}={}){const b=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*dur),ctx.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*(1-i/d.length);const s=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();f.type='lowpass';f.frequency.value=cut;g.gain.value=vol;s.buffer=b;s.connect(f).connect(g).connect(ctx.destination);s.start(t);}
const SOUNDS={
  dig:(ctx,t)=>{crunch(ctx,t,.12,{cut:900,vol:.18});chip(ctx,t,110,.18,{type:'triangle',vol:.2,to:70});crunch(ctx,t+.2,.1,{cut:500,vol:.12});chip(ctx,t+.36,196,.12,{to:165});chip(ctx,t+.5,147,.3,{to:131});},
  snore:(ctx,t)=>{for(let k=0;k<3;k++)for(let r=0;r<3;r++)chip(ctx,t+k*.42+r*.05,4200,.025,{vol:.025});chip(ctx,t+.1,523,1.2,{type:'triangle',vol:.04});chip(ctx,t+.1,659,1.2,{type:'triangle',vol:.03});},
  pop:(ctx,t,big)=>{chip(ctx,t,big?660:880,.06,{vol:.06});chip(ctx,t+.05,big?990:1320,.1,{vol:.05});if(big)crunch(ctx,t,.08,{cut:3000,vol:.05});}
};
// Game-over confetti drawn on a canvas at a quarter of screen resolution, so every flake and streamer is a chunky pixel.
const CONFETTI=['#f8c53a','#f37ab0','#4caa3c','#3a5fb0','#d1453b','#fff6da'];
function pixelConfetti(parent,{seed=0,ribbons=true}={}){
  const P=4,W=Math.ceil(innerWidth/P),H=Math.ceil(innerHeight/P),[c,x]=cv(W,H);
  c.className='pxf-confetti';c.setAttribute('aria-hidden','true');parent.append(c);
  const flakes=Array.from({length:56},(_,i)=>{const early=i%4===0,dir=i%8===0?-1:1;return{early,ox:early?W*(dir<0?.1:.9):Math.random()*W,drift:early?dir*W*.26:(Math.random()-.5)*W*.14,sway:4+Math.random()*7,ph:Math.random()*6.3,spin:Math.floor(Math.random()*8),col:CONFETTI[(i+seed)%CONFETTI.length],dur:early?1.8+Math.random()*.4:2.9+Math.random(),delay:(i%13)*.021,long:Math.random()<.5};});
  const rib=ribbons?Array.from({length:12},(_,i)=>{const left=(i+seed)%2===0;return{x:left?-2:W+2,y:H*(.5+Math.random()*.3),vx:(left?1:-1)*Math.min(W,240)*(.36+Math.random()*.45),vy:-H*(.5+Math.random()*.45),ph:Math.random()*6.3,col:CONFETTI[i%CONFETTI.length],pts:[]};}):[];
  const start=performance.now();let acc=0,last=start;
  const frame=now=>{const age=(now-start)/1000;if(age>4.2||!c.isConnected){c.remove();return;}
    acc+=now-last;last=now;if(acc<66){requestAnimationFrame(frame);return;}acc=0;x.clearRect(0,0,W,H);
    for(const f of flakes){const p=(age-f.delay)/f.dur;if(p<0||p>=1)continue;
      const px=Math.round(f.ox+f.drift*p+f.sway*Math.sin(p*Math.PI*7+f.ph)),py=Math.round(H*(f.early?.77:1.07)*p)-3,q=(f.spin+Math.floor(p*12))%4;
      x.fillStyle=f.col;x.fillRect(px,py,f.long&&q%2?3:2,f.long&&q%2?2:(f.long?3:2));if(q===0){x.fillStyle='rgba(255,255,255,.6)';x.fillRect(px,py,1,1);}}
    rib.forEach((r,i)=>{const t=age-i*.026;if(t<0)return;r.vx+=(Math.sin(t*7+r.ph)*60-r.vx*.7)*.066;r.vy+=(H*.64-r.vy*.36)*.066;r.x+=r.vx*.066;r.y+=r.vy*.066;
      r.pts.unshift([Math.round(r.x),Math.round(r.y)]);if(r.pts.length>7)r.pts.pop();x.fillStyle=r.col;r.pts.forEach(([px,py],j)=>x.fillRect(px+Math.round(Math.sin(t*9-j*.6+r.ph)*Math.min(j,3)),py,2,2));});
    requestAnimationFrame(frame);};
  requestAnimationFrame(frame);
}

export function activate(skin,{BEANS}){
  const root=document.documentElement;
  const timers=new Set(),listeners=[],avatars={};
  let alive=true,flight=null,typed={key:null,at:0};
  const setVar=(name,url)=>{root.style.setProperty(name,`url("${url}")`);VARS.push(name);};
  for(const [t,B] of Object.entries(BEANS)){setVar('--px-'+t,beanSheet(B.color,t));setVar('--px-p-'+t,plotSheet(B.color,t));}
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

  skin.playSound=(kind,ctx,when)=>{const play=SOUNDS[kind];if(!play||kind==='pop')return false;play(ctx,when);return true;};
  skin.celebrate=({count},ctx)=>{const big=count%2===0;if(ctx)SOUNDS.pop(ctx,ctx.currentTime,big);if(!reduced()){const host=document.createElement('div');host.popover='manual';host.className='pxf-host';layer.append(host);try{host.showPopover();}catch{}pixelConfetti(host,{seed:count,ribbons:big});later(()=>host.remove(),4400);}return true;};
  skin.deactivate=()=>{
    alive=false;
    timers.forEach(clearTimeout);timers.clear();
    listeners.forEach(([t,f,o])=>document.removeEventListener(t,f,o));listeners.length=0;
    layer.remove();
    VARS.forEach(v=>root.style.removeProperty(v));VARS.length=0;
  };
}
