const PAPER='#efe4c8',BONE='#f6ecd0',GOLD='#e0b43a',STEEL='#aebccb';
const TEAMS={
 good:{main:'#1d3a6e',alt:'#3f72b8',deep:'#122648',dot:'#2f66b5',accent:GOLD},
 evil:{main:'#2c1720',alt:'#8a1f30',deep:'#150a10',dot:'#a3202b',accent:'#d2392f'},
};
const SEAT_TONES=[['#2f5d50','#1c3b33'],['#3a4f7a','#243252'],['#7a3b3b','#4f2323'],['#6b5a2e','#443a1c'],['#4a3d63','#2e2542'],['#35626b','#1f3f46']];

export const AVALON_DEFS=`<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${[['good',TEAMS.good.dot,TEAMS.good.deep],['evil',TEAMS.evil.dot,TEAMS.evil.deep],['seat','#b8913a','#2c2a22']].map(([k,dot,ink])=>`<pattern id="avHt-${k}" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><circle cx="2.5" cy="2.5" r="1.55" fill="${dot}"/></pattern><pattern id="avLn-${k}" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><circle cx="2" cy="2" r=".9" fill="${ink}"/></pattern>`).join('')}<radialGradient id="avFadeG" cx=".5" cy=".42" r=".6"><stop offset="0" stop-color="#fff"/><stop offset=".55" stop-color="#999"/><stop offset="1" stop-color="#000"/></radialGradient><mask id="avFadeM" maskContentUnits="objectBoundingBox"><rect width="1" height="1" fill="url(#avFadeG)"/></mask><linearGradient id="avLineG" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient><mask id="avFadeL" maskContentUnits="objectBoundingBox"><rect width="1" height="1" fill="url(#avLineG)"/></mask></defs></svg>`;

const frame=(pattern,inner)=>`<svg viewBox="0 0 100 120" aria-hidden="true"><rect width="100" height="120" fill="${PAPER}"/><rect width="100" height="120" fill="url(#avHt-${pattern})" mask="url(#avFadeM)"/>${inner}<rect width="100" height="120" fill="url(#avLn-${pattern})" opacity=".35" mask="url(#avFadeL)"/></svg>`;
const BODY=c=>`<path d="M6 120C9 97 28 88 50 88C72 88 91 97 94 120Z" fill="${c}"/>`;
const HEAD=c=>`<rect x="44" y="68" width="12" height="22" fill="${c}"/><ellipse cx="50" cy="58" rx="15" ry="18" fill="${c}"/>`;
const EYES=(c=BONE,y=56)=>`<g fill="${c}"><ellipse cx="43.5" cy="${y}" rx="2.6" ry="1.6"/><ellipse cx="56.5" cy="${y}" rx="2.6" ry="1.6"/></g>`;
const star=(x,y,r,c)=>`<path d="${Array.from({length:10},(_,i)=>{const a=-Math.PI/2+i*Math.PI/5,k=i%2?r*.42:r;return `${i?'L':'M'}${(x+Math.cos(a)*k).toFixed(1)} ${(y+Math.sin(a)*k).toFixed(1)}`;}).join('')}Z" fill="${c}"/>`;
const mirror=d=>`<g transform="translate(100 0) scale(-1 1)">${d}</g>`;
const COWL=c=>`<path d="M28 64C26 32 38 20 50 20C62 20 74 32 72 64C70 78 60 80 50 80C40 80 30 78 28 64Z" fill="${c}"/>`;
const VOID='<ellipse cx="50" cy="58" rx="13" ry="14" fill="#0b0508"/>';
const dagger=(x,y,rot,blade,hilt)=>`<g transform="translate(${x} ${y}) rotate(${rot})"><path d="M-3 0L0 -34L3 0Z" fill="${blade}"/><rect x="-7" y="0" width="14" height="3.4" fill="${hilt}"/><rect x="-1.6" y="3" width="3.2" height="10" fill="${hilt}"/></g>`;
const orb=(x,y,r,c)=>`<circle cx="${x}" cy="${y}" r="${r*1.6}" fill="${c}" opacity=".28"/><circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/><circle cx="${x-r*.3}" cy="${y-r*.3}" r="${r*.35}" fill="${BONE}"/>`;
const wings=(c)=>`<path d="M33 44C25 41 20 35 17 27C26 29 32 33 36 39Z" fill="${c}"/>${mirror(`<path d="M33 44C25 41 20 35 17 27C26 29 32 33 36 39Z" fill="${c}"/>`)}`;
const seal=(x,y,c)=>`<circle cx="${x}" cy="${y}" r="5.5" fill="${c}"/><circle cx="${x}" cy="${y}" r="3" fill="none" stroke="${BONE}" stroke-width="1"/>`;
const servantCap=t=>`<path d="M34 50C34 32 66 32 66 50Z" fill="${t.deep}"/><rect x="32" y="48" width="36" height="5" rx="2" fill="${t.deep}"/>`;
const tabard=(t,left,right)=>`<path d="M38 92L50 100L50 120H34Z" fill="${left}"/><path d="M62 92L50 100L50 120H66Z" fill="${right}"/><rect x="48.5" y="102" width="3" height="14" fill="${GOLD}"/><rect x="44" y="107" width="12" height="3" fill="${GOLD}"/>`;
const knight=(t,evil)=>
 (evil?`<path d="M10 120L20 82 50 96 80 82 90 120Z" fill="${t.alt}"/>`:'')
 +BODY(STEEL)+`<path d="M30 92Q50 104 70 92" stroke="${t.deep}" stroke-width="1.2" fill="none"/>`
 +HEAD(t.main)
 +`<path d="M33 52C33 28 67 28 67 52Z" fill="${evil?t.deep:STEEL}"/><rect x="32" y="48" width="6" height="20" fill="${evil?t.deep:STEEL}"/><rect x="62" y="48" width="6" height="20" fill="${evil?t.deep:STEEL}"/><rect x="48.5" y="30" width="3" height="20" fill="${t.deep}"/>`
 +`<path d="M50 30C46 8 70 2 80 14C68 14 58 20 54 32Z" fill="${evil?t.accent:BONE}"/>`
 +EYES(evil?t.accent:BONE,56)
 +`<path d="M6 70h30v22c0 14-8 22-15 26-7-4-15-12-15-26z" fill="${t.main}" stroke="${t.deep}" stroke-width="1.5"/>`
 +(evil?`<path d="M21 70l-4 10 6 6-5 10 5 8" stroke="${t.accent}" stroke-width="2" fill="none"/>`:`<path d="M21 74v38M10 86h22" stroke="${GOLD}" stroke-width="3.4"/>${star(21,98,5,GOLD)}`)
 +`<path d="M82 30h5v62h-5z" fill="${evil?t.alt:BONE}"/><rect x="76" y="92" width="17" height="4" fill="${GOLD}"/><rect x="82.6" y="96" width="3.8" height="12" fill="${GOLD}"/>`;
const rogue=t=>{const evil=t===TEAMS.evil;return `<path d="M20 120C24 98 36 88 50 88C64 88 76 98 80 120Z" fill="${t.deep}"/>`+BODY(t.main)+HEAD(t.main)
 +`<path d="M30 62C28 36 40 22 58 14L52 28C62 30 72 40 70 62L64 66H36Z" fill="${t.deep}"/><ellipse cx="50" cy="58" rx="13" ry="14" fill="${t.main}"/>`
 +`<path d="M33 52Q50 44 67 52L65 60Q50 53 35 60Z" fill="${t.accent}"/><g fill="${t.deep}"><ellipse cx="43.5" cy="55.5" rx="3" ry="1.5"/><ellipse cx="56.5" cy="55.5" rx="3" ry="1.5"/></g>`
 +`<path d="M56 16C70 8 82 12 86 22C74 18 66 20 60 28Z" fill="${evil?t.accent:BONE}"/>`
 +`<path d="M43 69q7 6 14 0" stroke="${BONE}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`
 +dagger(82,76,8,BONE,GOLD)
 +`<circle cx="22" cy="100" r="9" fill="${GOLD}"/><circle cx="22" cy="100" r="5.5" fill="none" stroke="${t.deep}" stroke-width="1.4"/>${star(14,88,4,GOLD)}`
 +`<path d="M40 100c-3 8 1 14 10 14s13-6 10-14z" fill="${t.deep}"/><path d="M44 100h12" stroke="${GOLD}" stroke-width="2"/>`;};
const sorcerer=t=>{const evil=t===TEAMS.evil,c=evil?'#e0472f':GOLD;return `<g fill="none" stroke="${c}" stroke-width="1.5"><circle cx="50" cy="52" r="42"/><circle cx="50" cy="52" r="35" stroke-dasharray="3 4"/></g>`
 +star(50,6,4,c)+star(92,52,4,c)+star(8,52,4,c)
 +BODY(t.main)+COWL(t.main)+VOID
 +`<g fill="${c}"><ellipse cx="44" cy="56" rx="3" ry="1.8"/><ellipse cx="56" cy="56" rx="3" ry="1.8"/></g>`
 +(evil?`<path d="M34 34C26 28 24 18 28 8C32 18 36 24 42 28Z" fill="${t.alt}"/>${mirror(`<path d="M34 34C26 28 24 18 28 8C32 18 36 24 42 28Z" fill="${t.alt}"/>`)}`:`<path d="M38 30L42 18 50 26 58 18 62 30Z" fill="${GOLD}"/>`)
 +`<path d="M30 112C30 100 38 94 50 94S70 100 70 112" fill="${t.deep}"/>`
 +(evil?`<path d="M50 112C38 106 42 96 50 90C52 98 62 98 60 106C58 110 54 112 50 112Z" fill="${c}"/><path d="M50 112C46 108 48 102 51 98C53 103 56 105 54 109Z" fill="${BONE}"/>`:orb(50,104,10,c));};
const messenger=(t,kind)=>{const evil=kind==='evil',senior=kind==='senior';
 return BODY(t.main)+`<path d="M18 94L82 120" stroke="${evil?t.alt:BONE}" stroke-width="5"/><rect x="62" y="102" width="22" height="16" rx="2" fill="${evil?t.deep:t.alt}" stroke="${GOLD}" stroke-width="1.4"/>`
 +HEAD(t.main)
 +(evil?COWL(t.main)+VOID+`<g fill="${t.accent}"><ellipse cx="44" cy="56" rx="3" ry="1.8"/><ellipse cx="56" cy="56" rx="3" ry="1.8"/></g>`:EYES())
 +(evil?wings(t.deep):`<path d="M33 48C33 32 67 32 67 48Z" fill="${t.deep}"/><rect x="31" y="46" width="38" height="5" rx="2" fill="${t.deep}"/>${wings(BONE)}<path d="M60 34C70 20 82 18 92 26C80 24 72 30 66 40Z" fill="${senior?BONE:GOLD}"/>`)
 +(senior?`<path d="M36 66C36 80 42 86 50 90C58 86 64 80 64 66C56 72 44 72 36 66Z" fill="${BONE}"/>`:'')
 +(evil
  ?`<g transform="rotate(-8 30 100)"><rect x="12" y="88" width="34" height="24" rx="2" fill="${t.deep}" stroke="${t.alt}" stroke-width="1.6"/><path d="M12 88l17 13 17-13" stroke="${t.alt}" stroke-width="1.6" fill="none"/>${seal(29,101,t.accent)}</g>`
  :senior
  ?`<g transform="rotate(-10 28 100)"><rect x="12" y="92" width="34" height="14" rx="7" fill="${BONE}" stroke="${t.deep}" stroke-width="1.4"/><path d="M18 96h22M18 101h22" stroke="#b8aa84" stroke-width="1"/>${seal(40,99,'#a3202b')}</g>`
  :`<g transform="rotate(-8 28 100)"><rect x="10" y="88" width="34" height="24" rx="2" fill="${BONE}" stroke="${t.deep}" stroke-width="1.4"/><path d="M10 88l17 13 17-13" stroke="${t.deep}" stroke-width="1.4" fill="none"/>${seal(27,101,'#a3202b')}</g>`);};

const G=TEAMS.good,E=TEAMS.evil;
const ROLE_ART={
 servant:['good',()=>`<path d="M84 22V120" stroke="${G.alt}" stroke-width="3.2" stroke-linecap="round"/><path d="M84 6l5 16h-10z" fill="${GOLD}"/>`+BODY(G.main)+tabard(G,G.alt,G.alt)+HEAD(G.main)+servantCap(G)+EYES()],
 untrustworthy:['good',()=>dagger(78,42,24,BONE,GOLD)+BODY(G.main)+tabard(G,G.alt,E.alt)+HEAD(G.main)+servantCap(G)+`<g fill="${BONE}"><ellipse cx="43.5" cy="56" rx="2.8" ry="1.8"/><ellipse cx="56.5" cy="56" rx="2.8" ry="1.8"/></g><g fill="${G.deep}"><circle cx="45" cy="56" r="1"/><circle cx="58" cy="56" r="1"/></g><path d="M42 68q10 6 18-1" stroke="${BONE}" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M27 95l8 8" stroke="${E.accent}" stroke-width="2.4"/>`],
 minion:['evil',()=>`<path d="M14 10V120" stroke="${E.alt}" stroke-width="3.2"/><path d="M14 12L36 20 14 30Z" fill="${E.accent}"/>`+BODY(E.main)+`<path d="M8 100L16 82 34 92 28 106ZM92 100L84 82 66 92 72 106Z" fill="${E.alt}"/>`+HEAD(E.main)+`<path d="M32 50C32 22 68 22 68 50Z" fill="${E.deep}"/><ellipse cx="50" cy="50" rx="26" ry="5" fill="${E.deep}"/><rect x="48.5" y="50" width="3" height="14" fill="${E.deep}"/>`+EYES(E.accent,57)],
 merlin:['good',()=>`<path d="M84 22V120" stroke="${G.alt}" stroke-width="3.2" stroke-linecap="round"/><circle cx="84" cy="14" r="12" fill="none" stroke="${GOLD}" stroke-width="1.2" stroke-dasharray="2 3"/>${orb(84,14,6.5,GOLD)}`+BODY(G.main)+star(22,108,3.4,GOLD)+star(76,112,3,GOLD)+HEAD(G.main)+`<path d="M35 66C35 84 43 100 50 112C57 100 65 84 65 66C58 73 42 73 35 66Z" fill="${BONE}"/><path d="M45 80v18M50 76v30M55 80v18" stroke="#c9bd9b" stroke-width="1"/><path d="M39 67q11 7 22 0" stroke="#c9bd9b" stroke-width="1.2" fill="none"/>`+`<ellipse cx="50" cy="42" rx="28" ry="5.5" fill="${G.deep}"/><path d="M36 42C44 32 45 17 60 4C62 19 62 31 65 42Z" fill="${G.deep}"/><rect x="36" y="35" width="29" height="4" fill="${GOLD}"/>${star(52,27,3,GOLD)}${star(57,16,2.4,GOLD)}`+EYES(BONE,56)],
 assassin:['evil',()=>dagger(24,60,-38,BONE,GOLD)+dagger(76,60,38,BONE,GOLD)+BODY(E.main)+`<path d="M26 104L36 62 50 82 64 62 74 104Z" fill="${E.deep}"/>`+HEAD(E.main)+`<path d="M31 62C28 28 40 18 50 18C60 18 72 28 69 62Z" fill="${E.deep}"/><rect x="35" y="46" width="30" height="14" rx="5" fill="#0b0508"/><g fill="${E.accent}"><path d="M38 52l8 2-8 2z"/><path d="M62 52l-8 2 8 2z"/></g><path d="M33 60h34v6c-4 8-30 8-34 0z" fill="${E.alt}"/>`],
 percival:['good',()=>BODY(STEEL)+`<path d="M34 94l32 0M30 102l40 0M28 110l44 0" stroke="${G.deep}" stroke-width="1" opacity=".5"/>`+HEAD(G.main)+`<path d="M33 52C33 28 67 28 67 52Z" fill="${STEEL}"/><rect x="32" y="48" width="6" height="20" fill="${STEEL}"/><rect x="62" y="48" width="6" height="20" fill="${STEEL}"/><path d="M50 30C46 8 70 2 80 14C68 14 58 20 54 32Z" fill="${BONE}"/>`+EYES()+`<circle cx="76" cy="98" r="18" fill="${GOLD}" opacity=".3"/><path d="M64 84h24c0 11-5 18-12 18s-12-7-12-18z" fill="${GOLD}"/><path d="M76 102v8M68 112h16" stroke="${GOLD}" stroke-width="3.4" stroke-linecap="round"/><path d="M68 90h16" stroke="${BONE}" stroke-width="1.4"/>`+`<path d="M32 100l10-10 10 10-10 10z" fill="${G.main}"/>${star(42,100,3.2,GOLD)}`],
 mordred:['evil',()=>`<path d="M8 120L18 76 50 94 82 76 92 120Z" fill="${E.alt}"/>`+BODY(E.deep)+`<path d="M2 116C2 94 16 86 34 90L32 120ZM98 116C98 94 84 86 66 90L68 120Z" fill="${E.main}" stroke="${E.alt}" stroke-width="1.4"/>`+HEAD(E.deep)+`<path d="M33 54C33 26 67 26 67 54Z" fill="${E.main}"/><path d="M34 40C20 38 14 24 20 10C24 24 30 28 38 30Z" fill="${E.alt}"/>${mirror(`<path d="M34 40C20 38 14 24 20 10C24 24 30 28 38 30Z" fill="${E.alt}"/>`)}<rect x="37" y="49" width="26" height="4" fill="${E.accent}"/><path d="M33 40L38 30 44 40 50 28 56 40 62 30 67 40Z" fill="${GOLD}" opacity=".9"/>`+`<path d="M15 24h6v72h-6z" fill="${BONE}"/><rect x="6" y="96" width="24" height="5" fill="${GOLD}"/><rect x="16" y="101" width="4" height="14" fill="${GOLD}"/>`],
 oberon:['evil',()=>`<g stroke="${E.alt}" stroke-width="3.6" stroke-linecap="round" fill="none"><path d="M38 26C30 20 25 12 24 2M33 20C27 20 21 17 17 11M29 12C24 10 20 8 15 3"/>${mirror('<path d="M38 26C30 20 25 12 24 2M33 20C27 20 21 17 17 11M29 12C24 10 20 8 15 3"/>')}</g>`+BODY(E.main)+`<path d="M22 112l8-14 8 12-8 6zM70 108l8-14 8 14-8 6z" fill="${E.alt}"/>`+COWL(E.main)+VOID+`<ellipse cx="50" cy="55" rx="3.4" ry="2.2" fill="${GOLD}"/><path d="M84 66v18" stroke="${E.alt}" stroke-width="2"/><circle cx="84" cy="96" r="17" fill="${GOLD}" opacity=".28"/><rect x="76" y="84" width="16" height="22" rx="3" fill="${GOLD}" stroke="${E.deep}" stroke-width="1.6"/><path d="M84 88v14M78 95h12" stroke="${E.deep}" stroke-width="1.2"/>`],
 morgana:['evil',()=>`<path d="M22 120C12 80 20 34 50 28C80 34 88 80 78 120Z" fill="${E.deep}"/>`+BODY(E.alt)+`<path d="M40 90L50 106 60 90" stroke="${BONE}" stroke-width="1.8" fill="none"/>`+HEAD(E.main)+`<path d="M29 54C29 36 38 30 50 30S71 36 71 54C62 46 56 40 50 38C44 40 38 46 29 54Z" fill="${E.deep}"/><path d="M30 56C30 82 26 100 22 118L35 118C38 100 38 80 36 60ZM70 56C70 82 74 100 78 118L65 118C62 100 62 80 64 60Z" fill="${E.deep}"/>`+EYES(E.accent,56)+`<path d="M45 68q5 3 10 0" stroke="${E.accent}" stroke-width="2.2" fill="none" stroke-linecap="round"/><path d="M34 38L38 26 44 36 50 18 56 36 62 26 66 38Z" fill="${GOLD}"/><circle cx="50" cy="29" r="5" fill="${BONE}"/><circle cx="52.5" cy="28" r="4.2" fill="${E.deep}"/><circle cx="50" cy="42" r="2" fill="${E.accent}"/>`],
 goodLancelot:['good',()=>knight(G,false)],
 evilLancelot:['evil',()=>knight(E,true)],
 lunatic:['evil',()=>`<path d="M50 6L58 26 76 16 68 36 90 38 72 50 86 68 64 62 68 86 50 72 32 86 36 62 14 68 28 50 10 38 32 36 24 16 42 26Z" fill="${E.alt}"/>`+BODY(E.main)+`<path d="M24 100L76 120M76 100L24 120" stroke="${BONE}" stroke-width="4"/>`+HEAD(E.main)+`<g fill="none" stroke="${BONE}" stroke-width="1.5"><circle cx="43" cy="54" r="5"/><circle cx="57" cy="54" r="5"/><path d="M43 52a2 2 0 1 1-2 2M57 52a2 2 0 1 1-2 2"/></g><circle cx="43" cy="54" r="1.2" fill="${BONE}"/><circle cx="57" cy="54" r="1.2" fill="${BONE}"/><path d="M38 66Q50 80 62 66Q50 70 38 66Z" fill="${BONE}"/><path d="M44 68v4M50 69v5M56 68v4" stroke="${E.main}" stroke-width="1"/>`],
 brute:['evil',()=>`<g transform="translate(-2 14) scale(.78)"><path d="M14 120L8 58C0 50 4 28 20 22C36 28 38 50 30 58L26 120Z" fill="#7a5530" stroke="${E.deep}" stroke-width="1.6"/><path d="M6 36L-2 30 8 28ZM32 32L40 28 36 40ZM2 52L-4 56 6 58ZM36 50L44 54 34 58Z" fill="${BONE}"/></g><path d="M0 120C0 94 24 84 50 84C76 84 100 94 100 120Z" fill="${E.main}"/><circle cx="16" cy="96" r="9" fill="${E.alt}"/><circle cx="84" cy="96" r="9" fill="${E.alt}"/><path d="M16 88l-3-9 6 5ZM84 88l3-9-6 5Z" fill="${BONE}"/><rect x="43" y="72" width="14" height="14" fill="${E.main}"/><ellipse cx="50" cy="62" rx="15" ry="16" fill="${E.main}"/><path d="M33 53h34v4l-17 4-17-4z" fill="${E.deep}"/><g fill="${E.accent}"><circle cx="43" cy="59" r="1.8"/><circle cx="57" cy="59" r="1.8"/></g><path d="M40 72h20v3l-4-3-4 3-4-3-4 3z" fill="${BONE}"/><path d="M58 44L64 62" stroke="${BONE}" stroke-width="1.6"/>`],
 revealer:['evil',()=>`<g stroke="${GOLD}" stroke-width="2" stroke-linecap="round" opacity=".8"><path d="M18 84L2 70M18 84L2 90M18 84L8 100M18 84L12 62"/></g><circle cx="18" cy="84" r="16" fill="${GOLD}" opacity=".3"/><path d="M18 56v10" stroke="${E.alt}" stroke-width="2"/><rect x="10" y="66" width="16" height="22" rx="3" fill="${GOLD}" stroke="${E.deep}" stroke-width="1.6"/>`+BODY(E.main)+COWL(E.main)+VOID+`<path d="M38 52Q50 38 62 52Q50 66 38 52Z" fill="${BONE}"/><circle cx="50" cy="52" r="6" fill="${E.accent}"/><circle cx="50" cy="52" r="2.6" fill="${E.deep}"/><path d="M34 110Q50 96 66 110" stroke="${GOLD}" stroke-width="2" fill="none"/>`],
 cleric:['good',()=>`<path d="M84 34V120" stroke="${GOLD}" stroke-width="3.2" stroke-linecap="round"/><path d="M84 34C84 16 66 14 68 30" stroke="${GOLD}" stroke-width="3.2" fill="none" stroke-linecap="round"/>`+BODY(BONE)+`<path d="M38 90L34 120H46L48 92ZM62 90L66 120H54L52 92Z" fill="${G.alt}"/><rect x="48.4" y="98" width="3.2" height="16" fill="${GOLD}"/><rect x="44" y="103" width="12" height="3.2" fill="${GOLD}"/>`+HEAD(G.main)+`<path d="M36 46C36 28 44 14 50 4C56 14 64 28 64 46Z" fill="${G.alt}"/><path d="M36 42H64" stroke="${GOLD}" stroke-width="4"/><rect x="48.4" y="14" width="3.2" height="16" fill="${GOLD}"/><rect x="44" y="19" width="12" height="3.2" fill="${GOLD}"/>`+EYES()+`<path d="M44 68q6 4 12 0" stroke="${BONE}" stroke-width="1.6" fill="none" stroke-linecap="round"/>`],
 trickster:['evil',()=>`<path d="M35 46C32 30 24 22 12 22C14 32 22 40 30 50Z" fill="${E.alt}"/>${mirror(`<path d="M35 46C32 30 24 22 12 22C14 32 22 40 30 50Z" fill="${E.deep}"/>`)}<circle cx="12" cy="22" r="4" fill="${GOLD}"/><circle cx="88" cy="22" r="4" fill="${GOLD}"/>`+BODY(E.main)+`<path d="M6 120C9 97 28 88 50 88V120Z" fill="${E.alt}" opacity=".7"/><path d="M32 90L38 82 44 92 50 82 56 92 62 82 68 90 66 100H34Z" fill="${BONE}"/>`+HEAD(E.main)+`<path d="M50 40A15 18 0 0 0 50 76Z" fill="${BONE}"/><path d="M38 55q5-3 9 0" stroke="${E.deep}" stroke-width="2" fill="none"/><path d="M38 66q6 6 12 2" stroke="${E.deep}" stroke-width="1.8" fill="none"/><ellipse cx="56.5" cy="56" rx="2.6" ry="1.6" fill="${BONE}"/><path d="M52 66q6 6 10 0" stroke="${BONE}" stroke-width="1.8" fill="none"/><path d="M34 42Q50 34 66 42L64 46Q50 40 36 46Z" fill="${E.deep}"/>`+`<g transform="rotate(-14 78 100)"><rect x="66" y="82" width="16" height="22" rx="2" fill="${BONE}" stroke="${E.deep}" stroke-width="1.2"/><path d="M74 88l4 6-4 6-4-6z" fill="${E.accent}"/></g><g transform="rotate(10 82 100)"><rect x="74" y="84" width="16" height="22" rx="2" fill="${BONE}" stroke="${E.deep}" stroke-width="1.2"/><path d="M82 90l4 6-4 6-4-6z" fill="${E.deep}"/></g>`],
 troublemaker:['good',()=>`<circle cx="80" cy="96" r="11" fill="${G.deep}"/><path d="M80 85C78 78 84 76 88 74" stroke="${BONE}" stroke-width="1.8" fill="none"/>${star(89,72,5,GOLD)}`+BODY(G.main)+`<path d="M34 120L40 94 50 100 60 94 66 120Z" fill="${G.alt}"/>`+HEAD(G.main)+`<path d="M33 48C33 34 40 30 50 30S67 34 67 48C60 42 40 42 33 48Z" fill="${G.deep}"/><path d="M36 38L32 22 44 33ZM64 38L68 22 56 33Z" fill="${E.accent}"/><ellipse cx="54" cy="16" rx="14" ry="4" fill="none" stroke="${GOLD}" stroke-width="3" transform="rotate(-10 54 16)"/>`+EYES()+`<path d="M37 51l9 3M63 51l-9 3" stroke="${BONE}" stroke-width="2" stroke-linecap="round"/><path d="M40 67Q50 77 62 66Q50 71 40 67Z" fill="${BONE}"/>`],
 goodRogue:['good',()=>rogue(G)],
 evilRogue:['evil',()=>rogue(E)],
 goodSorcerer:['good',()=>sorcerer(G)],
 evilSorcerer:['evil',()=>sorcerer(E)],
 seniorMessenger:['good',()=>messenger(G,'senior')],
 juniorMessenger:['good',()=>messenger(G,'junior')],
 evilMessenger:['evil',()=>messenger(E,'evil')],
};

export const ROLE_KEYS=Object.keys(ROLE_ART);
export function roleSVG(key){
 const entry=ROLE_ART[key];
 if(!entry)throw Error(`No Avalon art for role: ${key}`);
 return frame(entry[0],entry[1]());
}

const SEAT_HEADS=[
 (m,d)=>`<path d="M34 54C32 30 40 24 50 24S68 30 66 54C60 42 40 42 34 54Z" fill="${d}"/><path d="M38 66C38 78 44 84 50 84S62 78 62 66C56 72 44 72 38 66Z" fill="${d}"/>`,
 (m,d)=>`<path d="M30 58C28 32 38 24 50 24S72 32 70 58L72 100H62L64 60C58 44 42 44 36 60L38 100H28Z" fill="${d}"/>`,
 (m,d)=>`<path d="M30 62C28 32 38 22 50 22S72 32 70 62L66 70H34Z" fill="${d}"/><ellipse cx="50" cy="58" rx="12" ry="14" fill="${m}"/>`,
 (m,d)=>`<path d="M36 69q14 9 28 0" stroke="${d}" stroke-width="3.4" fill="none" stroke-linecap="round"/><path d="M34 48C38 40 62 40 66 48" stroke="${d}" stroke-width="2" fill="none"/>`,
 (m,d)=>`<path d="M32 56C30 34 40 26 50 26S70 34 68 56C62 44 38 44 32 56Z" fill="${d}"/><path d="M32 54C28 70 30 86 28 100M68 54C72 70 70 86 72 100" stroke="${d}" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M36 40Q50 32 64 40" stroke="${GOLD}" stroke-width="2.6" fill="none"/>`,
 (m,d)=>`<path d="M33 48C33 32 67 32 67 48Z" fill="${d}"/><ellipse cx="50" cy="48" rx="28" ry="4.5" fill="${d}"/>`,
];
export function seatSVG(index){
 const [main,deep]=SEAT_TONES[index%SEAT_TONES.length];
 return frame('seat',BODY(main)+`<path d="M41 88L50 102 59 88Z" fill="${BONE}"/><circle cx="50" cy="106" r="3" fill="${GOLD}"/>`+HEAD(main)+SEAT_HEADS[index%SEAT_HEADS.length](main,deep)+EYES(BONE,57));
}
