const moving=new WeakMap();
const key=node=>node.nodeType===1?(node.id?'id:'+node.id:node.getAttribute('data-motion-key')||['data-cell','data-tile','data-slot','data-pool','data-play','data-action','data-remove','data-team','data-spectrum','data-side'].map(a=>node.hasAttribute(a)?a+':'+node.getAttribute(a):'').find(Boolean)):null;
const compatible=(a,b)=>a.nodeType===b.nodeType&&a.nodeName===b.nodeName&&key(a)===key(b);
function patch(old,next){
 if(old.nodeType!==1){if(old.nodeValue!==next.nodeValue)old.nodeValue=next.nodeValue;return;}
 for(const attr of [...old.attributes])if(!next.hasAttribute(attr.name))old.removeAttribute(attr.name);
 for(const attr of next.attributes)if(old.getAttribute(attr.name)!==attr.value)old.setAttribute(attr.name,attr.value);
 for(const event of ['onclick','oninput','onchange','onsubmit','onkeydown','ondragstart','ondragend','ondragover','ondrop','onpointerdown','onpointermove','onpointerup','onpointercancel','onlostpointercapture'])old[event]=null;
 if(old instanceof HTMLInputElement&&(old.type==='range'||old!==document.activeElement)&&old.value!==next.value)old.value=next.value;
 if(old instanceof HTMLInputElement&&['checkbox','radio'].includes(old.type))old.checked=next.checked;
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
export function renderView(root,html){
 const quiet=document.body.classList.contains('quiet-motion')||document.body.dataset.motion==='off'||matchMedia('(prefers-reduced-motion: reduce)').matches;
 const before=new Map();
 if(!quiet)root.querySelectorAll('[data-motion-key]').forEach(el=>before.set(el.dataset.motionKey,el.getBoundingClientRect()));
 root.querySelectorAll('[data-motion-key]').forEach(el=>moving.get(el)?.cancel());
 const template=document.createElement('template');template.innerHTML=html;
 const shell=root.cloneNode(false);shell.append(template.content);patch(root,shell);
 if(quiet)return;
 root.querySelectorAll('[data-motion-key]').forEach(el=>{
  const prior=before.get(el.dataset.motionKey),rect=el.getBoundingClientRect();
  if(prior){const x=prior.left-rect.left,y=prior.top-rect.top;if(Math.hypot(x,y)<1)return;const transform=getComputedStyle(el).transform;moving.set(el,el.animate([{transform:`translate(${x}px,${y}px) ${transform==='none'?'':transform}`},{transform}],{duration:300,easing:'cubic-bezier(.2,.75,.25,1)'}));}
  else el.animate([{opacity:0,translate:'0 10px'},{opacity:1,translate:'0 0'}],{duration:280,easing:'cubic-bezier(.2,.75,.25,1)'});
 });
}
