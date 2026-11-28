import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {horseModel} from './vendor/horse.js';
export async function startScene(style){
 const canvas=document.querySelector('#scene'),night=style==='vault',renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false});renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
 const scene=new THREE.Scene();scene.background=new THREE.Color(night?0x152033:0xe1e2d9);const camera=new THREE.PerspectiveCamera(38,1,.1,100);camera.position.set(night?1:8,night?8:6,night?13:11);const controls=new OrbitControls(camera,canvas);controls.target.set(0,1,0);controls.minDistance=7;controls.maxDistance=21;controls.maxPolarAngle=Math.PI*.48;controls.enableDamping=true;controls.enablePan=false;
 scene.add(new THREE.AmbientLight(night?0x7395bf:0xffffff,night?.8:1.8));const key=new THREE.DirectionalLight(0xffe5c4,night?3:2.6);key.position.set(-4,9,6);key.castShadow=true;key.shadow.mapSize.set(1024,1024);scene.add(key);
 const mat=c=>new THREE.MeshStandardMaterial({color:c,roughness:.78});const box=(x,y,z,c,px,py,pz)=>{const mesh=new THREE.Mesh(new THREE.BoxGeometry(x,y,z),mat(c));mesh.position.set(px,py,pz);mesh.castShadow=mesh.receiveShadow=true;scene.add(mesh);return mesh;};
 const position=i=>night?{x:Math.sin((i-2)*.5)*4.7,z:Math.cos((i-2)*.5)*-3.2+1.2}:{x:-4.8+i*2.4,z:i%2?-.6:-1.7};
 if(night){
 const floor=new THREE.Mesh(new THREE.CylinderGeometry(6.6,6.6,.4,48),mat(0x253247));floor.position.y=-.22;floor.receiveShadow=true;scene.add(floor);
 box(11,5,.45,0x20293b,0,2.25,-4.4);
 const door=new THREE.Mesh(new THREE.CylinderGeometry(1.75,1.75,.25,48),mat(0x647386));door.rotation.x=Math.PI/2;door.position.set(0,2,-4.02);scene.add(door);
 const wheel=new THREE.Mesh(new THREE.TorusGeometry(.65,.065,8,24),mat(0xc29b63));wheel.position.set(0,2,-3.85);scene.add(wheel);
 for(let i=0;i<6;i++){const spoke=box(.07,1.3,.06,0xc29b63,0,2,-3.83);spoke.rotation.z=i*Math.PI/3;}
 for(let i=0;i<5;i++){const {x,z}=position(i),lamp=new THREE.SpotLight(0xffd39a,35,10,.45,.5,1);lamp.position.set(x,4,z+1.2);lamp.target.position.set(x,1,z);scene.add(lamp,lamp.target);}
 }else{
 box(13,.4,8,0xc5c7b7,0,-.22,0);box(13,4,.22,0xf1eee5,0,1.8,-3.8);box(.22,4,8,0xe6e2d4,-6.5,1.8,0);
 }
 const palette=[0xeca6b1,0x91c8c7,0xc5ce9b,0xefba77,0x9ab1d0],objects=[];
 async function svgTexture(inner,viewBox){const data=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="384" height="384"><style>.f0{fill:#fff1b7}.f1{fill:#e3ac4c}.f2{fill:#ae7956}.f3{fill:#596e72}.ink{fill:#132c2c}</style>${inner}</svg>`;return new THREE.TextureLoader().loadAsync('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(data));}
 const {ART:SUSHI}=await import('./vendor/sushi.js');
 for(let i=0;i<5;i++){
 const {x,z}=position(i),height=night?.7:1.1;
 box(1.7,height,1.5,night?0x3c4453:0xf8f5eb,x,height/2,z);box(1.8,.08,1.6,palette[i],x,height+.04,z);
 let obj;
 if(i===2){obj=window.ARCH_BUILDINGS.model(window.ARCH_BUILDINGS.ids[0],THREE);obj.scale.setScalar(1.25);}
 else if(i===4){obj=horseModel(THREE);obj.rotation.y=-.6;}
 else{const inner=i===0?window.MAArt.racer('longlegs',{bob:false}):i===1?window.ART.boat:SUSHI[Object.keys(SUSHI)[0]],tex=await svgTexture(inner,i===0?'-65 -180 130 190':i===1?'0 0 100 100':'0 0 100 80');tex.colorSpace=THREE.SRGBColorSpace;obj=new THREE.Mesh(new THREE.PlaneGeometry(1.45,1.7),new THREE.MeshStandardMaterial({map:tex,transparent:true,side:THREE.DoubleSide}));obj.position.y=.85;}
 const group=new THREE.Group();group.position.set(x,height+.08,z);group.add(obj);scene.add(group);objects.push(group);
 const label=document.createElement('canvas');label.width=512;label.height=96;const ctx=label.getContext('2d');ctx.fillStyle=night?'#253247':'#f7f5ed';ctx.fillRect(0,0,512,96);ctx.fillStyle=night?'#e7c88e':'#273c35';ctx.font='600 34px sans-serif';ctx.textAlign='center';ctx.fillText(['Magical Athlete','Sea Salt & Paper','Architects','Kaiten Party','Long Shot'][i],256,58);const t=new THREE.CanvasTexture(label);t.colorSpace=THREE.SRGBColorSpace;const plaque=new THREE.Mesh(new THREE.PlaneGeometry(1.8,.34),new THREE.MeshBasicMaterial({map:t}));plaque.position.set(x,height*.55,z+.76);scene.add(plaque);
 }
 if(!night){box(3,.25,1.4,0x936b4a,0,.95,2);for(const x of [-1.2,1.2])for(const z of [1.5,2.5])box(.12,.9,.12,0x5d4c3b,x,.45,z);}
 const resize=()=>{const r=canvas.getBoundingClientRect();renderer.setSize(r.width,r.height,false);camera.aspect=r.width/r.height;camera.updateProjectionMatrix();};new ResizeObserver(resize).observe(canvas);resize();
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;let frame=0;function draw(){requestAnimationFrame(draw);if(!document.hidden){controls.update();if(!reduced&&night)objects.forEach((o,i)=>o.rotation.y=Math.sin(frame*.003+i)*.08);frame++;renderer.render(scene,camera);}}draw();
}
