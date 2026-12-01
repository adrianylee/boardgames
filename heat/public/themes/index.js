// Theme registry: a track's `theme` id maps to the module that dresses its board. A theme whose file is missing or
// broken falls back to `plain`, so a circuit always renders.
const THEMES = {
  desert: () => import('./desert.js'),
  forest: () => import('./forest.js'),
  tropical: () => import('./tropical.js'),
  riviera: () => import('./riviera.js'),
  polder: () => import('./polder.js'),
  airfield: () => import('./airfield.js'),
};

export const plain = {
  id: 'plain',
  palette: {},
  build(kit) {
    const {THREE, rng, pick} = kit;
    const greens = ['#5ea84a', '#6fb653', '#4f9a3f', '#7cbf5a', '#8cc865'];
    const trees = kit.scatter(70, {min: 1.5, spacing: 1.1}).map(p => ({...p, s: 0.7 + rng() * 0.5}));
    kit.instanced(new THREE.CylinderGeometry(0.05, 0.07, 0.4, 6), kit.mat('#8a5a36'), trees.map(t => ({x: t.x, y: t.y, h: 0.2 * t.s, scale: t.s})));
    kit.instanced(new THREE.IcosahedronGeometry(0.34, 0), kit.mat('#ffffff'), trees.map(t => ({x: t.x, y: t.y, h: 0.6 * t.s, scale: t.s, rot: rng() * 6, color: pick(greens)})));
    const tufts = kit.scatter(500, {spacing: 0.25});
    kit.instanced(new THREE.ConeGeometry(0.04, 0.13, 4), kit.mat('#ffffff'), tufts.map(p => ({...p, h: 0.06, rot: rng() * 6, scale: 0.7 + rng() * 0.6, color: pick(greens)}))).userData.noCast = true;
    return {};
  },
};

export async function loadTheme(id) {
  try {
    const mod = await THEMES[id]?.();
    if (typeof mod?.default?.build === 'function') return mod.default;
  } catch (e) {
    console.info(`theme "${id}" is not available, using the plain one (${e.message})`);
  }
  return plain;
}

export function buildTheme(theme, kit) {
  try {
    return theme.build(kit) ?? {};
  } catch (e) {
    console.warn(`theme "${theme.id}" failed to build`, e);
    return {};
  }
}
