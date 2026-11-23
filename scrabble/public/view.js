const moving=new WeakMap();
const KEYS=['data-cell','data-tile','data-action','data-valid','data-tab','data-pid'];
const key=node=>node.nodeType===1?(node.id?'id:'+node.id:node.getAttribute('data-motion-key')||KEYS.map(a=>node.hasAttribute(a)?a+':'+node.getAttribute(a):'').find(Boolean)):null;
const compatible=(a,b)=>a.nodeType===b.nodeType&&a.nodeName===b.nodeName&&key(a)===key(b);
const HANDLERS=['onclick','oninput','onchange','onsubmit','onkeydown','onpointerdown','onpointermove','onpointerup','onpointercancel','onlostpointercapture'];
function patch(old,next){
 if(old.nodeType!==1){if(old.nodeValue!==next.nodeValue)old.nodeValue=next.nodeValue;return;}
 for(const attr of [...old.attributes])if(!next.hasAttribute(attr.name))old.removeAttribute(attr.name);
 for(const attr of next.attributes)if(old.getAttribute(attr.name)!==attr.value)old.setAttribute(attr.name,attr.value);
 for(const event of HANDLERS)old[event]=null;
 if(old instanceof HTMLInputElement&&old!==document.activeElement&&old.value!==next.value)old.value=next.value;
 const available=[...old.childNodes],keyed=new Map(available.filter(n=>key(n)).map(n=>[key(n),n]));
 let cursor=old.firstChild;
 for(const child of [...next.childNodes]){
  let match=key(child)?keyed.get(key(child)):available.find(n=>!key(n)&&compatible(n,child));
  if(match&&!compatible(match,child))match=null;
  if(match){available.splice(available.indexOf(match),1);if(match!==cursor)old.insertBefore(match,cursor);patch(match,child);cursor=match.nextSibling;}
  else old.insertBefore(child,cursor);
 }
 for(const node of available)node.remove();
}
export const quiet=()=>document.body.classList.contains('quiet-motion')||matchMedia('(prefers-reduced-motion: reduce)').matches;
export function renderView(root,html){
 const calm=quiet(),before=new Map();
 if(!calm)root.querySelectorAll('[data-motion-key]').forEach(el=>before.set(el.dataset.motionKey,el.getBoundingClientRect()));
 root.querySelectorAll('[data-motion-key]').forEach(el=>moving.get(el)?.cancel());
 const template=document.createElement('template');template.innerHTML=html;
 const shell=root.cloneNode(false);shell.append(template.content);patch(root,shell);
 if(calm)return;
 root.querySelectorAll('[data-motion-key]').forEach(el=>{
  const prior=before.get(el.dataset.motionKey),rect=el.getBoundingClientRect();
  if(prior){
   const x=prior.left-rect.left,y=prior.top-rect.top,sx=rect.width?prior.width/rect.width:1,sy=rect.height?prior.height/rect.height:1;
   if(Math.hypot(x,y)<1&&Math.abs(sx-1)<.02)return;
   const rest=getComputedStyle(el).transform;
   moving.set(el,el.animate([{transformOrigin:'0 0',transform:`translate(${x}px,${y}px) scale(${sx},${sy}) ${rest==='none'?'':rest}`},{transformOrigin:'0 0',transform:rest}],{duration:380,easing:'cubic-bezier(.2,.8,.25,1)'}));
  }else el.animate([{opacity:0,translate:'0 14px',scale:.8},{opacity:1,translate:'0 0',scale:1}],{duration:340,easing:'cubic-bezier(.2,.8,.3,1.3)'});
 });
}
