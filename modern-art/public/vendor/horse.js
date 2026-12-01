// Extracted without redrawing from long-shot/public/scene.js by sync-assets.mjs.
export function horseModel(THREE,color=0xeab452){
const mat=c=>new THREE.MeshStandardMaterial({color:c,roughness:.8,flatShading:true}),mesh=(g,m)=>new THREE.Mesh(g,m),box=(x,y,z,m)=>mesh(new THREE.BoxGeometry(x,y,z),m),cyl=(a,b,h,m,n)=>mesh(new THREE.CylinderGeometry(a,b,h,n),m);
const canvas=document.createElement('canvas');canvas.width=canvas.height=64;const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.beginPath();ctx.arc(32,32,28,0,Math.PI*2);ctx.fill();ctx.fillStyle='#222';ctx.font='bold 40px sans-serif';ctx.textAlign='center';ctx.fillText('5',32,47);const numTex=[new THREE.CanvasTexture(canvas)];
  function makeHorse(h, i) {
    const root = new THREE.Group(), rig = new THREE.Group(); root.add(rig);
    const coat = mat(h.coat), mane = mat(h.mane), silk = mat(h.color, { roughness: 0.6 }), skin = mat(0xf0c8a0), hoof = mat(0x2b2522), pants = mat(0xfaf6ee);
    const body = mesh(new THREE.CapsuleGeometry(0.2, 0.5, 3, 8), coat); body.rotation.x = Math.PI / 2; body.position.y = 0.66; rig.add(body);
    const cloth = box(0.43, 0.2, 0.34, silk); cloth.position.set(0, 0.78, -0.02); rig.add(cloth);
    for (const sx of [-1, 1]) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.17), new THREE.MeshStandardMaterial({ map: numTex[i], transparent: true })); pl.position.set(sx * 0.218, 0.76, -0.04); pl.rotation.y = (sx * Math.PI) / 2; rig.add(pl); }
    const headG = new THREE.Group(); headG.position.set(0, 0.76, 0.3); rig.add(headG);
    const neck = box(0.15, 0.44, 0.2, coat); neck.position.set(0, 0.15, 0.08); neck.rotation.x = 0.55; headG.add(neck);
    const mn = box(0.05, 0.42, 0.07, mane); mn.position.set(0, 0.2, -0.02); mn.rotation.x = 0.55; headG.add(mn);
    const head = box(0.15, 0.15, 0.36, coat); head.position.set(0, 0.34, 0.27); head.rotation.x = 0.5; headG.add(head);
    const nose = box(0.13, 0.11, 0.1, mane); nose.position.set(0, 0.23, 0.42); nose.rotation.x = 0.5; headG.add(nose);
    for (const sx of [-1, 1]) { const ear = mesh(new THREE.ConeGeometry(0.035, 0.11, 4), coat); ear.position.set(sx * 0.045, 0.45, 0.15); headG.add(ear); }
    const tailP = new THREE.Group(); tailP.position.set(0, 0.74, -0.44); tailP.rotation.x = -2.25; rig.add(tailP);
    const tail = mesh(new THREE.ConeGeometry(0.07, 0.44, 5), mane); tail.position.y = 0.2; tail.rotation.x = Math.PI; tailP.add(tail);
    const legs = [];
    for (const [lx, lz] of [[0.1, 0.27], [-0.1, 0.27], [0.1, -0.27], [-0.1, -0.27]]) {
      const piv = new THREE.Group(); piv.position.set(lx, 0.6, lz); rig.add(piv);
      const leg = cyl(0.05, 0.04, 0.52, coat, 5); leg.position.y = -0.26; piv.add(leg);
      const hf = cyl(0.052, 0.058, 0.07, hoof, 6); hf.position.y = -0.555; piv.add(hf);
      legs.push(piv);
    }
    const jockey = new THREE.Group(); jockey.position.set(0, 0.88, 0.02); rig.add(jockey);
    for (const sx of [-1, 1]) { const th = box(0.07, 0.2, 0.09, pants); th.position.set(sx * 0.15, -0.02, 0.05); th.rotation.x = -0.9; jockey.add(th); }
    const torso = box(0.2, 0.26, 0.15, silk); torso.position.set(0, 0.15, 0.04); torso.rotation.x = 0.75; jockey.add(torso);
    for (const sx of [-1, 1]) { const arm = box(0.055, 0.055, 0.22, silk); arm.position.set(sx * 0.1, 0.2, 0.17); arm.rotation.x = 0.5; jockey.add(arm); }
    const jh = mesh(new THREE.IcosahedronGeometry(0.075, 1), skin); jh.position.set(0, 0.3, 0.17); jockey.add(jh);
    const cap = mesh(new THREE.SphereGeometry(0.085, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), silk); cap.position.set(0, 0.31, 0.165); jockey.add(cap);
    const visor = box(0.12, 0.015, 0.06, silk); visor.position.set(0, 0.31, 0.26); jockey.add(visor);
    root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    root.scale.setScalar(1.25);

    return root;
  }

return makeHorse({coat:0xa8683c,mane:0x382a20,color},0);
}
