import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {dirname, resolve} from 'node:path';
const here = dirname(fileURLToPath(import.meta.url));
const sourcePath = resolve(here, '../../../long-shot/public/scene.js');
let source = await readFile(sourcePath, 'utf8');
const marker = '  return {\n    ok: true,';
source = source.replaceAll('\r\n', '\n');
if (!source.includes(marker) || !source.includes('const VIS = LOOKS.map')) throw Error('Long Shot scene changed; inspect capture integration.');
source = source.replace('antialias: true, alpha: true,', 'antialias: true, preserveDrawingBuffer: true, alpha: true,');
source = source.replaceAll('requestAnimationFrame(frame);', '/* Capture tool renders explicit still frames. */');
source = source.replace(marker, `  return {
    async captureView(spec) {
      frame();
      VIS.forEach((v, i) => { v.root.visible = spec.horse === undefined || i === spec.horse; });
      const target = spec.duck === undefined ? (spec.horse === undefined ? new THREE.Vector3(...spec.target) : VIS[spec.horse].root.position.clone().add(new THREE.Vector3(0, .85, 0))) : ducks[spec.duck].g.position.clone().add(new THREE.Vector3(0, .1, 0));
      const offset = new THREE.Vector3(...spec.offset);
      renderer.setPixelRatio(1);
      renderer.setSize(900, 700, false);
      camera.clearViewOffset(); camera.aspect = 900 / 700;
      camera.position.copy(target).add(offset); camera.lookAt(target); camera.updateProjectionMatrix();
      scene.background = new THREE.Color(0xf4e8ce);
      if (spec.dice) { d8.visible = true; d6.visible = true; }
      renderer.render(scene, camera);
      await new Promise(resolve => requestAnimationFrame(resolve));
      renderer.render(scene, camera);
      return new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    },
    ok: true,`);
await writeFile(resolve(here, 'scene.js'), '// Generated capture copy of long-shot/public/scene.js. Run prepare.mjs to refresh.\n' + source);
const titles = ['Chestnut on red silks', 'Cream horse on blue silks', 'Bay horse on yellow silks', 'White horse on green silks', 'Brown horse on pink silks', 'Black horse on purple silks', 'Copper horse on orange silks', 'Grey horse on turquoise silks'];
const presets = titles.map((title, horse) => ({file:`horse-${horse + 1}.png`,title:`Horse ${horse + 1} · ${title}`,subject:`Long Shot original horse ${horse + 1}`,horse,offset:[-4.3,2.4,4.9]}));
presets.push(
  {file:'ducks.png',title:'The infield ducks',subject:'Close view of an original duck in the infield pond',duck:0,offset:[1.4,1.1,2.3]},
  {file:'racecourse.png',title:'The whole racecourse',subject:'Original complete stadium oval',target:[0,0,-1],offset:[39,42,48]},
  {file:'grandstand.png',title:'The grandstand',subject:'Original grandstand and spectators',target:[0,3,-14],offset:[11,9,21]},
  {file:'winners-circle.png',title:'The winner’s circle',subject:'Original flower arch and podium',target:[-3.6,1,-2.4],offset:[4,4.5,7]},
  {file:'stables.png',title:'The paddock stables',subject:'Original western stable building',target:[-23.6,2,-6],offset:[6,5,8]},
  {file:'tote-board.png',title:'The tote board',subject:'Original colored race scoreboard',target:[9.6,2,-1.6],offset:[.5,2,8.5]},
  {file:'clubhouse.png',title:'The clubhouse',subject:'Original eastern clubhouse building',target:[23.2,2,-8],offset:[-7,5,-9]},
  {file:'dice-tray.png',title:'The dice tray',subject:'Original felt dice tray and race dice',target:[15,.3,13.6],offset:[3,5,6],dice:true}
);
await writeFile(resolve(here, 'presets.json'), JSON.stringify(presets, null, 2) + '\n');
const out = resolve(here, '../../public/art/long-shot');
await mkdir(out, {recursive:true});
await writeFile(resolve(out, 'manifest.json'), JSON.stringify(presets.map(({file,title,subject}) => ({file,title,subject,source:'long-shot/public/scene.js',method:'PNG capture of original game scene with subject-specific camera'})), null, 2) + '\n');
console.log('Prepared 16 source-scene captures. Start server.mjs and use Capture all in the browser.');
