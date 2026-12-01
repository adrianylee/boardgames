/* Low-poly clay models for every scenario building, in the Machi Koro 2 city3d style: flat-shaded
   primitives with one solid colour each, baked into a few meshes per building.
   window.ARCH_BUILDINGS = { ids, name(id), model(id, THREE), cardImage(id, THREE, size) }.
   A model stands on a round paved lot about 1 unit wide, base at y = 0, front facing +z. */
(function () {
  const QUARTER = Math.PI / 2;
  /* Colour slots that are not vertex colours: window glass, fire, and lamp light. */
  const GLOW = -1, EMBER = -2, LAMP = -3;
  const SLOTS = [['solid', null], ['glow', GLOW], ['ember', EMBER], ['lamp', LAMP]];
  const G = .06;

  const C = {
    cream: 0xf6e7cf, white: 0xfaf6ee, beige: 0xe8d5b0, stone: 0xdcd5c8, rock: 0xa9a59c, slate: 0x5f6883, dark: 0x474b55,
    wood: 0xc9925f, timber: 0x8c5c3e, soil: 0xbd9166, sand: 0xf1dfa6, grass: 0xa8db72, leaf: 0x74c267, pine: 0x4fa46a,
    sage: 0x8fb893, wheat: 0xf4d264, terracotta: 0xe8826a, red: 0xe55a50, burgundy: 0xa63a4c, pink: 0xf7a8ba,
    orange: 0xf59b4c, yellow: 0xf9d458, gold: 0xf7bb2f, brass: 0xc99a3f, teal: 0x5fbcae, copper: 0x62a58a, blue: 0x6ea4dd,
    navy: 0x4d5d86, sky: 0xa9d8f5, purple: 0xa98ad2, plum: 0x7a4f9a, metal: 0xc4cfd6, steel: 0x8e9aa6, brick: 0xcc6f55,
    bun: 0xe3a653, water: 0x8fd3f2,
    chalk: 0xf7f6f0, lime: 0xe4e2d6, iron: 0x3f434c, hay: 0xe6bd52, bronze: 0xc98a3a, smoke: 0xf1f0ec, ink: 0x2b2f3a,
    parchment: 0xf3e6c4, paving: 0xe9e1d0, kerb: 0xbfb6a4, granite: 0x8d9098, copperRoof: 0x6fb7a0, bread: 0xd38b45,
  };

  /* ---------- kit: the MK2 kit.ts, bound to whichever THREE the caller passes ---------- */
  const kits = new WeakMap();
  function kitFor(THREE) {
    if (kits.has(THREE)) return kits.get(THREE);
    const materials = {
      solid: new THREE.MeshLambertMaterial({ vertexColors: true }),
      glow: new THREE.MeshLambertMaterial({ color: 0x86c6ea }),
      ember: new THREE.MeshBasicMaterial({ color: 0xff7a26 }),
      lamp: new THREE.MeshBasicMaterial({ color: 0xffdc72 }),
    };
    const scratch = new THREE.Color();
    function merge(parts) {
      const positions = [], colors = [], point = new THREE.Vector3();
      for (const part of parts) {
        const flat = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry;
        const source = flat.getAttribute('position');
        scratch.set(part.color < 0 ? 0xffffff : part.color);
        for (let i = 0; i < source.count; i++) {
          point.fromBufferAttribute(source, i).applyMatrix4(part.matrix);
          positions.push(point.x, point.y, point.z);
          colors.push(scratch.r, scratch.g, scratch.b);
        }
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geometry.computeVertexNormals();
      return geometry;
    }
    class Kit {
      constructor() { this.parts = []; }
      add(geometry, color, x = 0, y = 0, z = 0, turn = [0, 0, 0], scale = [1, 1, 1]) {
        const matrix = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...scale));
        this.parts.push({ geometry, color, matrix });
        return this;
      }
      bar(w, h, d) { return new THREE.BoxGeometry(w, h, d); }
      drum(r, h, sides = 8, top = r) { return new THREE.CylinderGeometry(top, r, h, sides); }
      box(w, h, d, color, x = 0, y = 0, z = 0, ry = 0) { return this.add(new THREE.BoxGeometry(w, h, d), color, x, y + h / 2, z, [0, ry, 0]); }
      /* A box tipped around its x axis, centred on y. */
      slab(w, h, d, color, x, y, z, tilt, ry = 0) { return this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z, [tilt, ry, 0]); }
      cyl(r, h, color, x = 0, y = 0, z = 0, sides = 8, top = r) { return this.add(new THREE.CylinderGeometry(top, r, h, sides), color, x, y + h / 2, z); }
      /* A cylinder on its side along x (along z with ry of a quarter turn), centred on y. */
      lie(r, length, color, x, y, z, ry = 0, sides = 8) { return this.add(new THREE.CylinderGeometry(r, r, length, sides), color, x, y, z, [0, ry, QUARTER]); }
      /* A disc facing +z, centred on (x, y, z): clock faces, wheels, coins, rose windows. */
      face(r, depth, color, x, y, z, sides = 12, ry = 0) { return this.add(new THREE.CylinderGeometry(r, r, depth, sides), color, x, y, z, [QUARTER, ry, 0]); }
      cone(r, h, color, x = 0, y = 0, z = 0, sides = 6) { return this.add(new THREE.ConeGeometry(r, h, sides), color, x, y + h / 2, z); }
      taper(w, h, d, color, x = 0, y = 0, z = 0, top = 0) {
        const geometry = new THREE.CylinderGeometry(Math.SQRT1_2 * top, Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4);
        return this.add(geometry, color, x, y + h / 2, z, [0, 0, 0], [w, h, d]);
      }
      /* A boat hull along z: a frustum wider at the gunwale, with a pointed bow at +z. */
      hull(w, h, len, color, x, y, z) {
        this.add(new THREE.CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2 * .6, 1, 4).rotateY(Math.PI / 4), color, x, y + h / 2, z, [0, 0, 0], [w, h, len]);
        return this.add(new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4), color, x, y + h * .55, z + len * .62, [QUARTER, 0, 0], [w * .82, len * .3, h * .9]);
      }
      /* A semicircular ring of voussoirs facing +z; its springing line is centred on (x, y, z). */
      arc(r, t, depth, color, x, y, z, n = 7) {
        const mid = r + t / 2, chord = Math.PI * (r + t) / n * 1.04;
        for (let i = 0; i < n; i++) {
          const a = Math.PI * (i + .5) / n;
          this.add(new THREE.BoxGeometry(chord, t, depth), color, x + Math.cos(a) * mid, y + Math.sin(a) * mid, z, [0, 0, a - QUARTER]);
        }
        return this;
      }
      /* An elongated faceted blob (feathers, leaves), tipped by turn. */
      leaf(len, w, color, x, y, z, turn = [0, 0, 0]) { return this.add(new THREE.IcosahedronGeometry(.5, 0), color, x, y, z, turn, [w, len, w * .25]); }
      ball(r, color, x = 0, y = 0, z = 0, squash = 1) { return this.add(new THREE.IcosahedronGeometry(r, 0), color, x, y, z, [0, 0, 0], [1, squash, 1]); }
      dome(r, color, x = 0, y = 0, z = 0, sides = 8, squash = 1) { return this.add(new THREE.SphereGeometry(r, sides, 3, 0, Math.PI * 2, 0, Math.PI / 2), color, x, y, z, [0, 0, 0], [1, squash, 1]); }
      hoop(r, tube, color, x, y, z, ry = 0) { return this.add(new THREE.TorusGeometry(r, tube, 5, 14), color, x, y, z, [0, ry, 0]); }
      /* A triangular prism with its ridge along x; ry of a quarter turn faces the gable forward. */
      gable(w, h, d, color, x = 0, y = 0, z = 0, ry = 0) {
        const a = w / 2, b = d / 2, geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute([
          -a, 0, b, a, 0, b, a, h, 0, -a, 0, b, a, h, 0, -a, h, 0,
          a, 0, -b, -a, 0, -b, -a, h, 0, a, 0, -b, -a, h, 0, a, h, 0,
          -a, 0, -b, -a, 0, b, -a, h, 0,
          a, 0, b, a, 0, -b, a, h, 0,
        ], 3));
        return this.add(geometry, color, x, y, z, [0, ry, 0]);
      }
      build() {
        const group = new THREE.Group();
        for (const [name, slot] of SLOTS) {
          const parts = this.parts.filter((p) => (slot === null ? p.color >= 0 : p.color === slot));
          if (!parts.length) continue;
          const mesh = new THREE.Mesh(merge(parts), materials[name]);
          mesh.name = name;
          mesh.castShadow = name !== 'lamp';
          mesh.receiveShadow = name === 'solid';
          group.add(mesh);
        }
        return group;
      }
    }
    kits.set(THREE, Kit);
    return Kit;
  }

  /* ---------- shared parts ---------- */
  function house(k, w, h, d, wall, roof, kind = 'side', x = 0, z = 0, y = G, rise = .3) {
    k.box(w, h, d, wall, x, y, z);
    const top = y + h;
    if (kind === 'flat') k.box(w + .06, .05, d + .06, roof, x, top, z);
    else if (kind === 'hip') k.taper(w + .14, rise, d + .14, roof, x, top, z);
    else if (kind === 'side') k.gable(w + .1, rise, d + .14, roof, x, top, z);
    else k.gable(d + .1, rise, w + .14, roof, x, top, z, QUARTER);
    return top;
  }
  const door = (k, x, z, y = G, color = C.timber, w = .14, h = .24) => k.box(w, h, .03, color, x, y, z);
  const pane = (k, x, y, z, w = .12, h = .12) => k.box(w, h, .03, GLOW, x, y, z);
  function awning(k, w, x, y, z, a, b = C.white, depth = .18) {
    const stripes = Math.max(2, Math.round(w / .11)), stripe = w / stripes;
    for (let i = 0; i < stripes; i++) k.slab(stripe, .025, depth, i % 2 ? b : a, x - w / 2 + stripe * (i + .5), y, z + depth * .45, .5);
  }
  function tree(k, x, z, size = 1, kind = 'round', y = G) {
    if (kind === 'pine') {
      k.cyl(.035 * size, .12 * size, C.timber, x, y, z, 5);
      k.cone(.18 * size, .26 * size, C.pine, x, y + .09 * size, z).cone(.13 * size, .22 * size, 0x5cb377, x, y + .25 * size, z);
      return;
    }
    if (kind === 'cypress') { k.cyl(.03 * size, .06 * size, C.timber, x, y, z, 5).cone(.09 * size, .42 * size, C.pine, x, y + .04 * size, z); return; }
    k.cyl(.04 * size, .2 * size, C.timber, x, y, z, 5);
    k.ball(.18 * size, C.leaf, x, y + .33 * size, z).ball(.12 * size, 0x86cf74, x + .09 * size, y + .26 * size, z + .05 * size);
  }
  const bush = (k, x, z, s = 1, color = C.leaf, y = G) => k.ball(.08 * s, color, x, y + .04 * s, z, .7);
  function rock(k, x, z, size = 1, y = G, color = C.rock) {
    k.ball(.12 * size, color, x, y + .05 * size, z, .7).ball(.075 * size, 0xbdb9b0, x + .1 * size, y + .03 * size, z + .05 * size, .7);
  }
  function smoke(k, x, y, z, n = 3, color = C.smoke) {
    for (let i = 0; i < n; i++) k.ball(.045 + i * .022, color, x + i * .05, y + .05 + i * .1, z - i * .02, .85);
  }
  function barrel(k, x, z, y = G, s = 1) {
    k.cyl(.065 * s, .07 * s, C.wood, x, y, z, 8, .075 * s).cyl(.075 * s, .07 * s, C.wood, x, y + .07 * s, z, 8, .065 * s);
    k.cyl(.068 * s, .014, C.iron, x, y + .025 * s, z, 8).cyl(.068 * s, .014, C.iron, x, y + .11 * s, z, 8);
  }
  function barrelLie(k, x, y, z, ry = 0, s = 1) {
    k.lie(.07 * s, .15 * s, C.wood, x, y + .07 * s, z, ry, 8);
    for (const d of [-.045, .045]) k.lie(.073 * s, .014, C.iron, x + Math.cos(ry) * d * s, y + .07 * s, z - Math.sin(ry) * d * s, ry, 8);
  }
  function crenels(k, w, d, y, x, z, color, size = .06) {
    const nx = Math.max(2, Math.round(w / (size * 2))), nz = Math.max(2, Math.round(d / (size * 2)));
    for (let i = 0; i < nx; i++) {
      const px = x - w / 2 + size / 2 + i * (w - size) / (nx - 1);
      k.box(size, size, size, color, px, y, z + d / 2 - size / 2).box(size, size, size, color, px, y, z - d / 2 + size / 2);
    }
    for (let i = 1; i < nz - 1; i++) {
      const pz = z - d / 2 + size / 2 + i * (d - size) / (nz - 1);
      k.box(size, size, size, color, x - w / 2 + size / 2, y, pz).box(size, size, size, color, x + w / 2 - size / 2, y, pz);
    }
  }
  function ringCrenels(k, r, y, x, z, color, n = 8, size = .05) {
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; k.box(size, size, size, color, x + Math.cos(a) * r, y, z + Math.sin(a) * r, -a); }
  }
  function gear(k, r, x, y, z, color = C.gold, teeth = 8) {
    k.face(r, .03, color, x, y, z, 10);
    for (let i = 0; i < teeth; i++) {
      const a = i / teeth * Math.PI * 2;
      k.add(k.bar(r * .38, r * .38, .03), color, x + Math.cos(a) * r, y + Math.sin(a) * r, z, [0, 0, a]);
    }
    k.face(r * .32, .04, C.iron, x, y, z + .004, 6);
  }
  function clockFace(k, r, x, y, z, hour = 2, minute = 0) {
    k.face(r + .025, .03, C.brass, x, y, z, 14).face(r, .03, C.white, x, y, z + .01, 14);
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, t = i % 3 ? .012 : .022; k.box(t, t * 1.4, .01, C.ink, x + Math.sin(a) * r * .8, y + Math.cos(a) * r * .8 - t * .7, z + .026); }
    const hand = (len, angle, w) => k.add(k.bar(w, len, .012), C.ink, x + Math.sin(angle) * len / 2, y + Math.cos(angle) * len / 2, z + .032, [0, 0, -angle]);
    hand(r * .5, hour / 12 * Math.PI * 2, .026);
    hand(r * .78, minute / 60 * Math.PI * 2, .016);
    k.face(.018, .02, C.ink, x, y, z + .036, 6);
  }
  function flag(k, x, y, z, h = .3, color = C.red, w = .14) {
    k.cyl(.009, h, C.dark, x, y, z, 4).box(w, w * .62, .012, color, x + w / 2, y + h - w * .62, z);
  }
  const bale = (k, x, z, y = G, ry = 0) => k.box(.13, .08, .09, C.hay, x, y, z, ry).box(.135, .012, .095, 0xc99d3c, x, y + .04, z, ry);
  function logs(k, x, z, y = G, len = .3, ry = 0, color = C.wood) {
    const rows = [[-.055, 0], [.055, 0], [0, .09]];
    for (const [dz, dy] of rows) {
      k.lie(.05, len, color, x + Math.sin(ry) * dz, y + .05 + dy, z + Math.cos(ry) * dz, ry, 7);
      k.lie(.032, len + .005, 0xe6c9a0, x + Math.sin(ry) * dz, y + .05 + dy, z + Math.cos(ry) * dz, ry, 7);
    }
  }
  /* A row of n open arches across width, piers standing on y; returns the height of the crowns. */
  function arcade(k, n, width, h, y, depth, color, z = 0) {
    const bay = width / n, pier = bay * .26, r = (bay - pier) / 2, t = r * .45;
    for (let i = 0; i <= n; i++) k.box(pier, h, depth, color, -width / 2 + i * bay, y, z);
    for (let i = 0; i < n; i++) k.arc(r, t, depth, color, -width / 2 + (i + .5) * bay, y + h, z);
    for (let i = 0; i <= n; i++) k.box(pier + t * 1.4, r + t, depth, color, -width / 2 + i * bay, y + h, z);
    return y + h + r + t;
  }
  function water(k, w, d, x = 0, z = 0, ry = 0) { k.add(k.bar(w, .012, d), C.water, x, G + .006, z, [0, ry, 0]); }
  function lamp(k, x, z, y = G, h = .32) { k.cyl(.012, h, C.iron, x, y, z, 4).box(.055, .06, .055, LAMP, x, y + h, z).taper(.08, .04, .08, C.iron, x, y + h + .06, z); }
  function arch(k, w, h, x, y, z, color = C.ink, depth = .03) {
    k.box(w, h - w / 2, depth, color, x, y, z).face(w / 2, depth, color, x, y + h - w / 2, z, 8);
  }
  function sack(k, x, z, y = G, color = C.beige) { k.ball(.055, color, x, y + .045, z, .9).cyl(.02, .03, color, x, y + .08, z, 5); }
  function coinStack(k, x, z, y = G, n = 3) { for (let i = 0; i < n; i++) k.cyl(.045, .02, C.gold, x + (i % 2) * .006, y + i * .022, z, 10); }

  /* ---------- the buildings ---------- */
  const BUILDINGS = {
    bld01: ['Hayloft', (k) => {
      const top = house(k, .5, .42, .44, C.red, C.slate, 'front', -.06, -.1, G, .3);
      for (const x of [-.31, .19]) k.box(.03, .42, .03, C.white, x, G, .125);
      door(k, -.06, .125, G, C.white, .2, .24);
      k.box(.16, .18, .02, C.burgundy, -.06, G + .02, .135);
      k.box(.14, .13, .03, C.timber, -.06, G + .28, .125).box(.11, .06, .05, C.hay, -.06, G + .29, .13);
      k.box(.03, .03, .2, C.timber, -.06, top + .14, .14).cyl(.006, .1, C.dark, -.06, top + .04, .23, 3);
      bale(k, .3, .12); bale(k, .3, .26, G, .2); bale(k, .3, .19, G + .08, .1); bale(k, .16, .36, G, -.3);
      k.cone(.12, .18, C.hay, .3, G, -.22, 7);
      k.add(k.bar(.012, .36, .012), C.timber, -.38, G + .17, .3, [0, 0, .3]).box(.06, .012, .012, C.steel, -.43, G + .34, .3);
    }],
    bld02: ['Wishing Well', (k) => {
      k.cyl(.2, .2, C.stone, 0, G, 0, 10).cyl(.16, .2, C.dark, 0, G + .005, 0, 10).cyl(.16, .02, C.water, 0, G + .14, 0, 10);
      k.cyl(.21, .03, C.rock, 0, G + .2, 0, 10);
      for (const x of [-.17, .17]) k.box(.035, .38, .035, C.timber, x, G + .18, 0);
      k.gable(.46, .14, .34, C.terracotta, 0, G + .55, 0, QUARTER);
      k.lie(.025, .36, C.wood, 0, G + .44, 0).box(.02, .08, .02, C.iron, .2, G + .4, 0);
      k.cyl(.004, .12, C.dark, 0, G + .3, 0, 3).cyl(.04, .05, C.wood, 0, G + .26, 0, 7, .045);
      for (const [x, z] of [[.06, .28], [-.08, .3], [.3, .05]]) k.cyl(.018, .006, C.gold, x, G, z, 8);
      for (const [x, z, c] of [[-.32, .12, C.pink], [-.3, -.2, C.yellow], [.3, -.22, C.purple], [.34, .24, C.pink]]) bush(k, x, z, 1).ball(.03, c, x, G + .09, z + .03);
    }],
    bld03: ['Cartwright Yard', (k) => {
      for (const [x, z] of [[-.38, -.36], [.18, -.36], [-.38, -.04], [.18, -.04]]) k.box(.035, .34, .035, C.timber, x, G, z);
      k.slab(.64, .03, .42, C.wood, -.1, G + .38, -.2, -.18);
      logs(k, -.1, -.24, G, .46);
      k.box(.3, .06, .2, C.wood, .02, G + .12, .24).box(.3, .06, .015, C.timber, .02, G + .18, .34).box(.3, .06, .015, C.timber, .02, G + .18, .14);
      for (const z of [.14, .34]) k.add(k.drum(.11, .02, 10), C.timber, -.02, G + .11, z + (z > .2 ? .01 : -.01), [QUARTER, 0, 0]).face(.03, .03, C.iron, -.02, G + .11, z + (z > .2 ? .02 : -.02), 6);
      for (const z of [.19, .29]) k.add(k.bar(.34, .02, .02), C.wood, .32, G + .1, z, [0, 0, -.35]);
      k.add(k.drum(.1, .02, 10), C.timber, .36, G + .1, -.26, [QUARTER, 0, -.3]).face(.025, .03, C.iron, .37, G + .1, -.25, 6);
      k.box(.14, .1, .08, C.wood, -.36, G, .32).box(.03, .08, .03, C.steel, -.36, G + .1, .32);
    }],
    bld04: ['Toll Bridge', (k) => {
      water(k, .26, .98, 0, 0, 0);
      for (const x of [-.18, .18]) k.box(.08, .06, .96, C.sand, x, G, 0);
      k.box(.5, .04, .22, C.wood, 0, G + .1, .08);
      for (const x of [-.2, -.1, 0, .1, .2]) k.box(.012, .045, .22, C.timber, x, G + .1, .08);
      for (const x of [-.11, .11]) k.box(.03, .12, .03, C.timber, x, G, .0).box(.03, .12, .03, C.timber, x, G, .16);
      k.box(.5, .03, .02, C.timber, 0, G + .2, -.03).box(.5, .03, .02, C.timber, 0, G + .2, .19);
      house(k, .2, .24, .2, C.cream, C.red, 'hip', -.33, -.18, G, .14);
      pane(k, -.33, G + .1, -.075, .09, .08);
      k.box(.03, .18, .03, C.dark, .3, G, -.02).add(k.bar(.44, .03, .03), C.red, .3 - .2, G + .17, -.02);
      for (const x of [-.04, .04, .12]) k.box(.035, .032, .032, C.white, .3 - .22 + x + .08, G + .17, -.02);
      k.box(.12, .08, .09, C.timber, -.33, G, .3).box(.13, .02, .1, C.gold, -.33, G + .08, .3);
      coinStack(k, -.2, .32, G, 3);
    }],
    bld05: ["Cobbler's Stall", (k) => {
      const top = house(k, .56, .38, .34, C.sage, C.cream, 'flat', 0, -.18);
      pane(k, -.12, G + .12, -.005, .22, .14);
      door(k, .16, -.005, G, C.timber, .13, .24);
      awning(k, .56, 0, G + .34, -.01, C.red, C.white, .16);
      k.box(.03, .2, .03, C.dark, .3, top - .02, -.02);
      k.box(.16, .02, .02, C.dark, .38, top + .16, -.02);
      k.box(.07, .14, .05, C.timber, .42, top + .0, -.02).box(.13, .05, .05, C.timber, .45, top - .04, -.02);
      k.box(.44, .1, .1, C.wood, -.06, G, .2);
      for (const [x, c] of [[-.22, C.burgundy], [-.08, C.timber], [.08, C.ink]]) k.box(.045, .09, .04, c, x, G + .1, .2).box(.09, .035, .045, c, x + .02, G + .1, .21);
      k.box(.05, .1, .05, C.steel, .3, G, .3).box(.08, .02, .04, C.steel, .3, G + .1, .3);
      k.box(.2, .06, .08, C.timber, -.3, G, .38);
    }],
    bld06: ['Dovecote', (k) => {
      k.cyl(.2, .1, C.rock, 0, G, -.04, 10);
      k.cyl(.17, .5, C.white, 0, G + .1, -.04, 10).cone(.23, .26, C.terracotta, 0, G + .6, -.04, 10);
      k.cone(.03, .08, C.white, 0, G + .84, -.04, 6);
      for (const [y, off] of [[.22, 0], [.34, .3], [.46, 0]]) for (let i = 0; i < 5; i++) {
        const a = -1.1 + i * .55 + off;
        k.box(.04, .05, .02, C.ink, Math.sin(a) * .168, G + y, -.04 + Math.cos(a) * .168, a).box(.06, .012, .04, C.wood, Math.sin(a) * .18, G + y - .015, -.04 + Math.cos(a) * .18, a);
      }
      door(k, 0, .13, G + .1, C.timber, .09, .14);
      const dove = (x, y, z, ry = 0) => k.ball(.035, C.white, x, y + .03, z, .8).ball(.022, C.white, x + Math.cos(ry) * .03, y + .06, z - Math.sin(ry) * .03).cone(.012, .02, C.orange, x + Math.cos(ry) * .05, y + .05, z - Math.sin(ry) * .05, 4);
      dove(.25, G, .24, .4); dove(.32, G, .1, 2.5); dove(-.26, G, .26, 0); dove(.12, G + .7, .06, 0); dove(-.1, G + .66, .08, 3);
      k.cyl(.05, .015, C.wheat, -.18, G, .34, 8);
      tree(k, -.34, -.22, .8);
    }],
    bld07: ['Smithy', (k) => {
      house(k, .52, .34, .44, C.stone, C.slate, 'side', -.08, -.16, G, .26);
      k.box(.26, .22, .03, C.ink, -.14, G, .065);
      k.box(.18, .1, .04, EMBER, -.14, G + .02, .06);
      k.box(.14, .62, .14, C.rock, .14, G + .1, -.22).box(.16, .04, .16, C.granite, .14, G + .72, -.22);
      smoke(k, .15, G + .76, -.22, 3, 0xd7d5d0);
      k.cyl(.075, .12, C.timber, .12, G, .26, 7);
      k.box(.1, .03, .08, C.iron, .12, G + .12, .26).box(.06, .05, .06, C.iron, .12, G + .15, .26).box(.2, .055, .09, C.iron, .12, G + .2, .26);
      k.add(k.drum(.04, .1, 4, 0), C.iron, .27, G + .2275, .26, [0, 0, -QUARTER]);
      k.add(k.bar(.14, .025, .025), C.timber, .1, G + .27, .3, [0, .4, .15]).box(.04, .05, .05, C.steel, .04, G + .25, .32);
      k.hoop(.04, .012, C.steel, -.36, G + .05, .26).hoop(.04, .012, C.steel, -.27, G + .05, .3, .6);
      k.cyl(.07, .12, C.wood, .34, G, .1, 8).cyl(.06, .01, C.water, .34, G + .115, .1, 8);
    }],
    bld08: ['Lamp Post', (k) => {
      k.cyl(.36, .02, C.beige, 0, G, 0, 12);
      k.cyl(.07, .06, C.iron, 0, G + .02, 0, 8).cyl(.02, .56, C.iron, 0, G + .08, 0, 6);
      for (const s of [-1, 1]) k.add(k.bar(.18, .02, .02), C.iron, s * .08, G + .6, 0, [0, 0, -s * .3]);
      for (const s of [-1, 1]) k.box(.07, .1, .07, LAMP, s * .17, G + .52, 0).taper(.1, .05, .1, C.iron, s * .17, G + .62, 0).box(.08, .015, .08, C.iron, s * .17, G + .505, 0);
      k.cone(.03, .07, C.iron, 0, G + .64, 0, 6);
      k.box(.26, .03, .09, C.wood, -.24, G + .09, .26).box(.26, .09, .02, C.wood, -.24, G + .12, .21);
      for (const x of [-.34, -.14]) k.box(.03, .09, .07, C.iron, x, G, .26);
      k.box(.14, .1, .14, C.brick, .27, G, .22).ball(.08, C.leaf, .27, G + .14, .22, .8).ball(.03, C.pink, .3, G + .19, .25).ball(.03, C.yellow, .22, G + .18, .26);
      k.add(k.bar(.03, .5, .01), C.timber, .08, G + .25, -.12, [-.25, 0, 0]).add(k.bar(.03, .5, .01), C.timber, .16, G + .25, -.12, [-.25, 0, 0]);
      for (let i = 0; i < 4; i++) k.box(.08, .012, .012, C.timber, .12, G + .07 + i * .11, -.15 + i * .028);
    }],
    bld09: ['Timber Hall', (k) => {
      const top = house(k, .7, .36, .46, C.cream, C.timber, 'side', 0, -.14, G, .32);
      for (const x of [-.34, -.17, 0, .17, .34]) k.box(.03, .36, .02, C.timber, x, G, .095);
      k.box(.7, .03, .02, C.timber, 0, G + .18, .095).box(.7, .03, .02, C.timber, 0, G, .095);
      for (const x of [-.255, .255]) for (const s of [-1, 1]) k.add(k.bar(.025, .2, .015), C.timber, x, G + .27, .1, [0, 0, s * .6]);
      door(k, 0, .1, G, C.timber, .14, .17);
      pane(k, -.085, G + .06, .1, .08, .08); pane(k, .085, G + .06, .1, .08, .08);
      k.box(.04, .1, .04, C.timber, 0, top + .26, -.14);
      logs(k, -.18, .3, G, .3);
      logs(k, .2, .3, G, .3, 0, C.timber);
    }],
    bld10: ['Loom House', (k) => {
      house(k, .44, .38, .4, C.pink, C.slate, 'front', -.18, -.16, G, .26);
      pane(k, -.18, G + .2, .045, .16, .1); door(k, -.18, .045, G, C.timber, .11, .17);
      for (const x of [.08, .4]) k.box(.03, .4, .03, C.timber, x, G, .12);
      k.box(.36, .03, .03, C.timber, .24, G + .38, .12).box(.36, .03, .03, C.timber, .24, G + .06, .12);
      const threads = [C.red, C.yellow, C.blue, C.teal, C.purple, C.orange, C.red, C.yellow];
      threads.forEach((c, i) => k.box(.016, .3, .01, c, .11 + i * .037, G + .08, .12));
      k.box(.3, .1, .015, C.blue, .24, G + .09, .13).box(.3, .04, .016, C.yellow, .24, G + .14, .132);
      k.lie(.025, .32, C.wood, .24, G + .26, .14);
      for (const [x, c] of [[-.28, C.red], [-.12, C.teal], [.04, C.yellow]]) k.lie(.045, .14, c, x, G + .045, .34, QUARTER, 8);
      k.box(.008, .2, .008, C.dark, .4, G, -.28).box(.008, .2, .008, C.dark, .08, G, -.28).box(.33, .006, .006, C.dark, .24, G + .2, -.28);
      for (const [x, c] of [[.15, C.purple], [.25, C.orange], [.34, C.teal]]) k.box(.06, .1, .01, c, x, G + .1, -.28);
    }],
    bld11: ['Brewery', (k) => {
      const top = house(k, .5, .4, .42, C.brick, C.slate, 'side', -.12, -.16, G, .26);
      door(k, -.2, .055, G, C.timber, .14, .22); pane(k, .02, G + .18, .055, .1, .1);
      k.cyl(.15, .26, C.copperRoof, .26, G, -.14, 10).dome(.15, C.copperRoof, .26, G + .26, -.14, 10, .8).cyl(.025, .2, C.copperRoof, .26, G + .36, -.14, 6);
      k.lie(.02, .2, C.copperRoof, .15, G + .52, -.14);
      smoke(k, .27, G + .55, -.14, 2);
      k.box(.03, .14, .03, C.dark, -.38, G + .26, .07).box(.12, .02, .02, C.dark, -.33, G + .4, .07);
      k.box(.1, .1, .02, C.cream, -.3, G + .27, .07).cyl(.025, .05, C.gold, -.3, G + .29, .085, 6).box(.03, .013, .013, C.white, -.3, G + .345, .085);
      barrelLie(k, -.04, G, .28, 0); barrelLie(k, .14, G, .28, 0); barrelLie(k, .05, G + .13, .28, 0);
      barrel(k, .34, .22); barrel(k, -.36, .3);
      for (const x of [-.42, -.3]) k.box(.015, .3, .015, C.timber, x, G, -.38).ball(.04, C.leaf, x, G + .2, -.38).ball(.03, C.grass, x, G + .28, -.37);
    }],
    bld12: ['Windmill', (k) => {
      k.cyl(.2, .1, C.stone, 0, G, -.04, 8);
      k.cyl(.17, .5, C.cream, 0, G + .1, -.04, 8, .11).cone(.15, .2, C.terracotta, 0, G + .6, -.04, 8);
      door(k, 0, .12, G + .1, C.timber, .09, .16); pane(k, 0, G + .36, .07, .07, .08);
      const hub = [0, G + .6, .2];
      k.face(.04, .06, C.timber, hub[0], hub[1], hub[2], 8);
      for (let i = 0; i < 4; i++) {
        const a = i * QUARTER + .35, len = .5, dx = -Math.sin(a), dy = Math.cos(a);
        k.add(k.bar(.025, len, .02), C.timber, dx * len / 2, hub[1] + dy * len / 2, hub[2] + .02, [0, 0, a]);
        const px = -Math.cos(a), py = -Math.sin(a);
        k.add(k.bar(.1, len * .78, .012), C.cream, dx * len * .58 + px * .06, hub[1] + dy * len * .58 + py * .06, hub[2] + .01, [0, 0, a]);
        for (const t of [.3, .55, .8]) k.add(k.bar(.11, .012, .016), C.timber, dx * len * t + px * .06, hub[1] + dy * len * t + py * .06, hub[2] + .02, [0, 0, a]);
      }
      sack(k, .28, .26); sack(k, .36, .18); sack(k, .32, .32, G, C.cream);
      tree(k, -.34, .2, .7);
    }],
    bld13: ['Bell Frame', (k) => {
      k.box(.46, .06, .4, C.stone, 0, G, -.04);
      for (const x of [-.18, .18]) for (const z of [-.18, .1]) k.box(.04, .56, .04, C.timber, x, G + .06, z);
      for (const z of [-.18, .1]) for (const s of [-1, 1]) k.add(k.bar(.025, .32, .02), C.wood, s * .09, G + .3, z, [0, 0, s * .55]);
      k.box(.44, .04, .34, C.timber, 0, G + .62, -.04).gable(.52, .18, .42, C.slate, 0, G + .66, -.04);
      k.box(.04, .03, .3, C.wood, 0, G + .58, -.04);
      k.cyl(.15, .2, C.bronze, 0, G + .32, -.04, 10, .08).dome(.08, C.bronze, 0, G + .52, -.04, 10, .7).cyl(.16, .025, C.bronze, 0, G + .3, -.04, 10);
      k.ball(.035, C.iron, 0, G + .29, -.04);
      k.cyl(.005, .26, C.wheat, .17, G + .06, .22, 3);
      k.lie(.006, .3, C.wheat, .17, G + .32, .1, QUARTER, 3);
      bush(k, -.32, .26); bush(k, .32, -.3);
    }],
    bld14: ['Cooperage', (k) => {
      house(k, .5, .34, .36, C.beige, C.terracotta, 'front', -.14, -.2, G, .26);
      door(k, -.14, -.015, G, C.timber, .16, .22);
      k.box(.03, .14, .03, C.dark, .14, G + .2, .0).box(.13, .02, .02, C.dark, .2, G + .34, .0);
      barrelLie(k, .22, G + .2, 0, 0, .7);
      barrel(k, .18, .2); barrel(k, .34, .14); barrel(k, .26, .34); barrel(k, .26, .25, G + .15, .95);
      barrelLie(k, -.28, G, .3, .3); barrelLie(k, -.1, G, .32, -.2);
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; k.add(k.bar(.02, .14, .012), C.wood, .36 + Math.cos(a) * .05, G + .07, -.24 + Math.sin(a) * .05, [Math.sin(a) * .25, 0, -Math.cos(a) * .25]); }
      k.hoop(.065, .01, C.iron, -.42, G + .065, .1, .4);
    }],
    bld15: ['Boatwright', (k) => {
      water(k, .98, .22, 0, .37);
      k.slab(.3, .03, .5, C.wood, .12, G + .05, .1, .12);
      for (const z of [-.06, .1]) for (const x of [.03, .21]) k.box(.03, .1, .03, C.timber, x, G + .02, z);
      const y = G + .1;
      k.hull(.26, .16, .46, C.red, .12, y, .0);
      k.box(.27, .03, .47, C.white, .12, y + .13, .0).box(.2, .012, .38, C.timber, .12, y + .155, .0);
      for (const z of [-.12, .06]) k.box(.22, .02, .04, C.wood, .12, y + .16, z);
      k.cyl(.012, .5, C.timber, .12, y + .16, .0, 5);
      k.add(k.bar(.012, .32, .16), C.cream, .12, y + .4, -.09);
      k.box(.03, .03, .03, C.timber, .12, y + .66, .0);
      house(k, .26, .32, .34, C.wood, C.slate, 'front', -.3, -.2, G, .22);
      door(k, -.3, -.025, G, C.dark, .14, .2);
      k.add(k.bar(.02, .3, .02), C.wood, -.44, G + .15, .1, [0, 0, .25]).box(.05, .08, .015, C.wood, -.48, G + .02, .1);
      k.add(k.bar(.02, .3, .02), C.wood, -.4, G + .15, .14, [0, 0, .2]);
      logs(k, .36, -.32, G, .22, QUARTER);
      barrel(k, -.18, .2, G, .8);
    }],
    bld16: ['Clockworks', (k) => {
      house(k, .62, .32, .36, C.navy, C.slate, 'flat', 0, -.1);
      pane(k, -.14, G + .07, .085, .22, .17); door(k, .17, .085, G, C.timber, .12, .22);
      awning(k, .62, 0, G + .3, .08, C.yellow, C.cream, .14);
      gear(k, .045, -.19, G + .15, .1, C.gold, 8); gear(k, .03, -.1, G + .19, .1, C.brass, 6);
      k.box(.28, .6, .24, C.cream, 0, G + .32, -.16).taper(.36, .22, .32, C.slate, 0, G + .92, -.16, 0);
      k.box(.3, .04, .26, C.slate, 0, G + .32, -.16);
      clockFace(k, .11, 0, G + .7, -.03, 10, 10);
      k.cyl(.008, .12, C.dark, 0, G + 1.14, -.16, 3).cone(.025, .04, C.gold, 0, G + 1.22, -.16, 4);
      k.box(.04, .08, .03, GLOW, -.08, G + .42, -.035).box(.04, .08, .03, GLOW, .08, G + .42, -.035);
      gear(k, .09, .36, G + .1, .22, C.brass, 10);
      k.add(k.bar(.03, .04, .14), C.dark, .36, G + .02, .22);
      k.box(.03, .2, .03, C.dark, -.34, G, .28).box(.12, .12, .02, C.cream, -.34, G + .2, .28);
      clockFace(k, .045, -.34, G + .26, .295, 4, 30);
    }],
    bld17: ['Bakehouse', (k) => {
      const top = house(k, .48, .36, .4, C.cream, C.terracotta, 'side', -.16, -.16, G, .26);
      door(k, -.24, .045, G, C.timber, .12, .22); pane(k, -.06, G + .14, .045, .1, .1);
      k.box(.06, .26, .06, C.brick, -.3, top + .02, -.22); smoke(k, -.3, top + .28, -.22, 3);
      k.box(.34, .1, .34, C.stone, .22, G, -.06).dome(.16, C.brick, .22, G + .1, -.06, 9, .9);
      k.box(.1, .07, .04, C.ink, .22, G + .1, .12).box(.08, .05, .04, EMBER, .22, G + .1, .125);
      k.box(.04, .12, .04, C.brick, .26, G + .22, -.14);
      k.box(.34, .03, .14, C.wood, -.08, G + .13, .3);
      for (const x of [-.18, -.18 + .03]) k.box(.03, .13, .03, C.timber, x - .02, G, .3);
      k.box(.03, .13, .03, C.timber, .06, G, .3);
      for (const [x, z] of [[-.2, .28], [-.11, .32], [-.02, .28], [.04, .33]]) k.ball(.04, C.bread, x, G + .18, z, .6);
      k.lie(.025, .13, C.bread, -.12, G + .2, .3, .4);
      sack(k, .35, .26, G, C.white); sack(k, .4, .14, G, C.white);
      k.add(k.bar(.03, .3, .015), C.timber, .38, G + .14, .1, [0, 0, -.15]).box(.07, .015, .07, C.timber, .4, G + .28, .1);
    }],
    bld18: ['Tile Kiln', (k) => {
      k.cyl(.22, .08, C.brick, -.06, G, -.12, 10);
      k.cyl(.2, .26, C.brick, -.06, G + .08, -.12, 10, .17).cyl(.17, .2, C.brick, -.06, G + .34, -.12, 10, .06).cyl(.06, .14, C.brick, -.06, G + .54, -.12, 8, .05);
      k.cyl(.065, .02, C.dark, -.06, G + .68, -.12, 8);
      smoke(k, -.05, G + .68, -.12, 3, 0xdedcd6);
      arch(k, .1, .14, -.06, G + .08, .08, C.ink, .04);
      k.box(.07, .07, .04, EMBER, -.06, G + .09, .085);
      for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) k.slab(.1, .012, .06, C.terracotta, .28, G + .03 + r * .05 + i * .012, .1 + r * .0, -.25);
      for (const x of [.16, .4]) k.box(.025, .2, .025, C.timber, x, G, -.28);
      for (const y of [.08, .16]) { k.box(.26, .012, .08, C.timber, .28, G + y, -.28); for (let i = 0; i < 4; i++) k.slab(.05, .01, .07, C.terracotta, .19 + i * .06, G + y + .02, -.28, .3); }
      k.box(.16, .06, .12, C.terracotta, .3, G, .3).box(.13, .04, .1, 0xd8714f, .3, G + .06, .3, .2);
      k.box(.12, .05, .1, C.soil, -.34, G, .26).cone(.06, .06, C.terracotta, -.34, G + .05, .26, 6);
    }],
    bld19: ['Cloister', (k) => {
      k.box(.78, .02, .78, C.stone, 0, G, 0);
      k.box(.42, .015, .42, C.grass, 0, G + .02, 0);
      for (const [x, z, ry] of [[0, -.3, 0], [0, .3, 0], [-.3, 0, QUARTER], [.3, 0, QUARTER]]) {
        const along = ry ? 'z' : 'x';
        for (let i = 0; i < 5; i++) { const t = -.28 + i * .14; k.cyl(.02, .16, C.white, along === 'x' ? t : x, G + .02, along === 'x' ? z : t, 6); }
        k.box(ry ? .14 : .74, .05, ry ? .74 : .14, C.cream, x, G + .18, z);
        k.slab(ry ? .1 : .78, .02, ry ? .78 : .1, C.terracotta, x + (ry ? (x > 0 ? .03 : -.03) : 0), G + .25, z + (ry ? 0 : (z > 0 ? .03 : -.03)), ry ? 0 : (z > 0 ? .5 : -.5), 0);
        if (ry) k.add(k.bar(.1, .02, .78), C.terracotta, x + (x > 0 ? .03 : -.03), G + .25, z, [0, 0, x > 0 ? -.5 : .5]);
      }
      k.box(.18, .3, .06, C.cream, 0, G + .2, -.32).gable(.22, .1, .08, C.terracotta, 0, G + .5, -.32);
      k.cyl(.035, .07, C.bronze, 0, G + .32, -.28, 8, .02);
      k.cyl(.06, .06, C.stone, 0, G + .02, 0, 8).cyl(.045, .01, C.water, 0, G + .075, 0, 8);
      for (const [x, z] of [[-.12, -.1], [.12, .12]]) bush(k, x, z, .9, C.leaf, G + .02);
      tree(k, .12, -.1, .55, 'round', G + .02);
    }],
    bld20: ['Bathhouse', (k) => {
      k.box(.7, .32, .36, C.cream, 0, G, -.24).dome(.16, C.copperRoof, 0, G + .32, -.24, 10, .8).box(.74, .04, .4, C.stone, 0, G + .32, -.24);
      k.taper(.36, .1, .1, C.stone, 0, G + .36, -.05, 0);
      for (const x of [-.12, -.04, .04, .12]) k.cyl(.02, .3, C.white, x, G, -.04, 6);
      for (const x of [-.27, .27]) arch(k, .08, .16, x, G + .06, -.055, GLOW, .03);
      k.box(.68, .04, .34, C.stone, 0, G, .26).box(.6, .02, .26, C.water, 0, G + .03, .26);
      k.box(.18, .02, .05, C.stone, 0, G + .04, .1);
      for (let i = 0; i < 3; i++) k.ball(.04 + i * .015, C.white, -.16 + i * .14, G + .12 + i * .04, .28 - i * .04, .8);
      k.box(.1, .02, .06, C.red, .38, G + .04, .4).box(.1, .02, .06, C.blue, -.38, G + .04, .4);
      for (const x of [-.4, .4]) k.cyl(.04, .06, C.terracotta, x, G, .06, 6).ball(.05, C.leaf, x, G + .1, .06);
    }],
    bld21: ['Apothecary', (k) => {
      const top = house(k, .54, .4, .36, C.white, C.copperRoof, 'front', -.04, -.18, G, .24);
      pane(k, -.16, G + .1, .005, .18, .16); door(k, .12, .005, G, C.copper, .12, .22);
      awning(k, .54, -.04, G + .32, .0, C.copper, C.white, .14);
      k.cyl(.06, .05, C.stone, -.04, top + .02, .02, 8, .08).cyl(.01, .1, C.timber, -.01, top + .06, .02, 4);
      k.box(.03, .14, .03, C.dark, .3, G + .22, .02).box(.1, .02, .02, C.dark, .34, G + .36, .02);
      k.box(.1, .03, .02, C.copper, .35, G + .28, .03).box(.03, .1, .02, C.copper, .35, G + .245, .03);
      k.box(.44, .1, .1, C.wood, -.04, G, .25);
      for (const [x, c] of [[-.2, C.blue], [-.12, C.red], [-.04, C.teal], [.04, C.purple], [.12, C.yellow]]) k.cyl(.025, .06, c, x, G + .1, .25, 6).cyl(.012, .02, C.white, x, G + .16, .25, 5);
      k.cyl(.045, .05, C.stone, .24, G + .1, .25, 8, .06).cyl(.008, .08, C.timber, .26, G + .14, .25, 4);
      for (const [x, z] of [[-.38, .3], [.36, .34]]) k.cyl(.04, .05, C.terracotta, x, G, z, 6).ball(.05, C.sage, x, G + .09, z).ball(.02, C.purple, x + .02, G + .13, z + .02);
    }],
    bld22: ["Potter's Row", (k) => {
      const shops = [[-.28, C.beige, C.terracotta], [0, C.cream, C.brick], [.28, C.sand, C.terracotta]];
      for (const [x, wall, roof] of shops) { house(k, .26, .32, .32, wall, roof, 'front', x, -.24, G, .18); door(k, x, -.075, G, C.timber, .09, .18); }
      k.box(.8, .08, .1, C.wood, 0, G, .04);
      const pot = (x, z, y, h, r, c) => k.cyl(r * .7, h * .4, c, x, y, z, 8, r).cyl(r, h * .35, c, x, y + h * .4, z, 8, r * .55).cyl(r * .5, h * .25, c, x, y + h * .75, z, 8, r * .6);
      pot(-.3, .04, G + .08, .14, .05, C.terracotta); pot(-.16, .04, G + .08, .1, .04, C.brick); pot(.0, .04, G + .08, .16, .045, C.blue);
      pot(.16, .04, G + .08, .12, .05, C.cream); pot(.3, .04, G + .08, .14, .04, C.terracotta);
      pot(-.3, .3, G, .22, .07, C.terracotta); pot(.32, .32, G, .18, .06, C.brick);
      k.cyl(.08, .06, C.timber, .02, G, .3, 10).cyl(.06, .015, C.stone, .02, G + .06, .3, 10).cyl(.03, .06, C.terracotta, .02, G + .075, .3, 8, .035);
      k.box(.06, .05, .06, C.wood, -.1, G, .36);
    }],
    bld23: ['Mosaic Hall', (k) => {
      k.box(.62, .36, .34, C.cream, 0, G, -.22).dome(.17, C.copperRoof, 0, G + .36, -.22, 10, .75).box(.66, .04, .38, C.stone, 0, G + .36, -.22);
      const tile = [C.blue, C.yellow, C.terracotta, C.teal, C.white];
      for (let i = 0; i < 7; i++) for (let j = 0; j < 3; j++) k.box(.07, .07, .015, tile[(i + j * 2) % 5], -.24 + i * .08, G + .1 + j * .075, -.045);
      door(k, 0, -.04, G, C.timber, .1, .09);
      for (let i = 0; i < 7; i++) for (let j = 0; j < 4; j++) {
        const d = Math.abs(i - 3) + Math.abs(j - 1.5);
        k.box(.085, .012, .07, d < 1.6 ? C.yellow : d < 3 ? C.blue : (i + j) % 2 ? C.white : C.terracotta, -.27 + i * .09, G, .02 + j * .08);
      }
      for (const x of [-.36, .36]) k.cyl(.03, .3, C.white, x, G, -.02, 6).box(.07, .03, .07, C.stone, x, G + .3, -.02);
    }],
    bld24: ['Chapter House', (k) => {
      k.cyl(.27, .06, C.stone, .04, G, -.06, 8);
      k.cyl(.24, .36, C.cream, .04, G + .06, -.06, 8).cone(.28, .42, C.slate, .04, G + .42, -.06, 8);
      k.cyl(.01, .08, C.gold, .04, G + .84, -.06, 4).box(.06, .012, .012, C.gold, .04, G + .88, -.06);
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * Math.PI * 2 + Math.PI / 8;
        k.box(.03, .38, .03, C.stone, .04 + Math.sin(a) * .245, G + .06, -.06 + Math.cos(a) * .245, a);
      }
      for (let i = 0; i < 3; i++) { const a = -.8 + i * .8; arch(k, .06, .2, .04 + Math.sin(a) * .23, G + .14, -.06 + Math.cos(a) * .23, GLOW, .02); }
      k.box(.18, .22, .3, C.cream, -.3, G, -.06).gable(.22, .1, .34, C.slate, -.3, G + .22, -.06, QUARTER);
      arch(k, .08, .16, -.3, G, .09, C.timber, .02);
      tree(k, .36, .32, .55, 'cypress'); tree(k, -.36, .3, .5, 'cypress');
    }],
    bld25: ['Gatehouse', (k) => {
      k.box(.9, .26, .14, C.stone, 0, G, -.2);
      crenels(k, .9, .14, G + .26, 0, -.2, C.stone, .05);
      k.box(.32, .42, .22, C.stone, 0, G, -.06);
      crenels(k, .32, .22, G + .42, 0, -.06, C.stone, .05);
      arch(k, .16, .26, 0, G, .055, C.ink, .02);
      for (let i = 0; i < 4; i++) k.box(.012, .18, .012, C.iron, -.06 + i * .04, G + .05, .068);
      for (const y of [.1, .17]) k.box(.16, .012, .012, C.iron, 0, G + y, .068);
      for (const x of [-.26, .26]) { k.cyl(.11, .5, C.rock, x, G, 0, 8); ringCrenels(k, .095, G + .5, x, 0, C.rock, 7, .045); k.cone(.12, .2, C.slate, x, G + .55, 0, 8); pane(k, x, G + .3, .11, .04, .07); }
      for (const x of [-.1, .1]) k.box(.08, .16, .012, C.red, x, G + .2, .055).box(.04, .04, .013, C.gold, x, G + .27, .056);
      flag(k, -.26, G + .74, 0, .16, C.red);
      k.box(.18, .012, .26, C.sand, 0, G, .24);
    }],
    bld26: ['Watch Tower', (k) => {
      k.box(.26, .7, .26, C.stone, 0, G, -.04).box(.3, .06, .3, C.rock, 0, G, -.04);
      for (const y of [.2, .44]) pane(k, 0, G + y, .095, .05, .08);
      door(k, 0, .095, G + .06, C.timber, .08, .14);
      k.box(.4, .04, .4, C.wood, 0, G + .7, -.04);
      for (const [x, z] of [[-.18, -.22], [.18, -.22], [-.18, .14], [.18, .14]]) k.box(.03, .16, .03, C.timber, x, G + .74, z);
      for (const z of [-.22, .14]) k.box(.4, .025, .02, C.timber, 0, G + .82, z);
      for (const x of [-.18, .18]) k.box(.02, .025, .38, C.timber, x, G + .82, -.04);
      k.taper(.46, .16, .46, C.red, 0, G + .9, -.04, 0);
      k.cyl(.04, .05, C.iron, .1, G + .74, .06, 6).cone(.04, .06, EMBER, .1, G + .79, .06, 5);
      flag(k, 0, G + 1.06, -.04, .18, C.yellow, .12);
      k.add(k.bar(.03, .7, .01), C.timber, .2, G + .34, .16, [-.2, 0, 0]).add(k.bar(.03, .7, .01), C.timber, .28, G + .34, .16, [-.2, 0, 0]);
      for (let i = 0; i < 6; i++) k.box(.08, .01, .012, C.timber, .24, G + .06 + i * .11, .21 - i * .022);
      rock(k, -.3, .26, .7); bush(k, .34, -.28);
    }],
    bld27: ['Bridge Arch', (k) => {
      water(k, .98, .34, 0, .02);
      const top = arcade(k, 3, .84, .05, G, .24, C.stone, .02);
      k.box(.98, .05, .26, C.stone, 0, top, .02);
      for (const x of [-.47, .47]) k.box(.06, top - G, .26, C.stone, x, G, .02);
      for (const x of [-.28, 0, .28]) k.box(.04, .05, .02, C.cream, x, top - .05, .145);
      for (const z of [-.095, .135]) k.box(.98, .07, .03, C.rock, 0, top + .05, z);
      k.box(.92, .012, .2, C.sand, 0, top + .05, .02);
      for (const x of [-.44, .44]) lamp(k, x, .135, top + .12, .14);
      rock(k, -.3, .36, .6); rock(k, .32, -.34, .5); bush(k, .36, .36); bush(k, -.36, -.34);
    }],
    bld28: ['Lime Works', (k) => {
      k.box(.46, .012, .4, 0xdcd9cb, -.16, G, -.14);
      k.box(.58, .32, .12, C.chalk, -.16, G, -.38).box(.12, .26, .42, C.chalk, -.42, G, -.14);
      k.box(.58, .03, .12, C.grass, -.16, G + .32, -.38).box(.12, .03, .42, C.grass, -.42, G + .26, -.14);
      k.box(.46, .13, .1, C.lime, -.1, G, -.27).box(.1, .1, .3, C.lime, -.31, G, -.06);
      k.box(.46, .015, .1, 0xcfcbbb, -.1, G + .13, -.27);
      for (const x of [-.36, -.2, -.04, .1]) k.box(.006, .17, .005, 0xc9c5b5, x, G + .14, -.32);
      for (const [x, z] of [[-.02, -.12], [-.12, -.04], [-.26, .08]]) k.box(.07, .05, .06, C.chalk, x, G, z, x * 3);
      k.add(k.bar(.012, .16, .012), C.timber, -.04, G + .07, .02, [0, 0, .6]).box(.07, .016, .016, C.steel, -.085, G + .13, .02, 0);
      k.cyl(.19, .42, C.rock, .26, G, -.16, 8, .13).cyl(.15, .04, C.granite, .26, G + .42, -.16, 8);
      k.cyl(.1, .02, EMBER, .26, G + .45, -.16, 8);
      arch(k, .12, .16, .26, G, .025, C.ink, .02);
      k.box(.09, .08, .02, EMBER, .26, G + .01, .03);
      smoke(k, .26, G + .46, -.16, 4, 0xe2e0da);
      k.cone(.09, .1, C.white, .02, G, .3, 7).cone(.07, .07, C.chalk, -.12, G, .36, 7);
      sack(k, .3, .3, G, C.white); sack(k, .4, .2, G, C.white); sack(k, .4, .33, G, C.chalk);
      k.box(.13, .05, .09, C.timber, -.32, G + .04, .3).box(.11, .03, .07, C.white, -.32, G + .09, .3).face(.035, .02, C.iron, -.25, G + .035, .3, 6, QUARTER);
      for (const s of [-1, 1]) k.add(k.bar(.012, .012, .14), C.timber, -.4, G + .06, .3 + s * .03, [0, QUARTER, -.3]);
    }],
    bld29: ['Granite Keep', (k) => {
      k.box(.5, .56, .46, C.granite, 0, G, -.08);
      crenels(k, .5, .46, G + .56, 0, -.08, C.granite, .06);
      for (const [x, z] of [[-.25, -.31], [.25, -.31], [-.25, .15], [.25, .15]]) { k.cyl(.07, .7, C.rock, x, G, z, 8); k.cone(.09, .14, C.slate, x, G + .7, z, 8); }
      arch(k, .14, .22, 0, G, .155, C.timber, .02);
      for (const x of [-.12, .12]) for (const y of [.28, .42]) k.box(.035, .07, .02, C.ink, x, G + y, .155);
      k.box(.22, .04, .14, C.rock, 0, G, .24).box(.22, .04, .1, C.rock, 0, G + .04, .22);
      flag(k, 0, G + .62, -.08, .22, C.navy, .14);
      rock(k, -.36, .3, .7); rock(k, .38, .3, .6);
    }],
    bld30: ['Aqueduct', (k) => {
      const w = .9, low = arcade(k, 3, w, .16, G, .16, C.stone);
      k.box(w + .06, .04, .18, C.rock, 0, low, 0);
      const high = arcade(k, 6, w, .06, low + .04, .14, C.stone);
      k.box(w + .06, .05, .18, C.stone, 0, high, 0);
      for (const z of [-.07, .07]) k.box(w + .06, .04, .04, C.rock, 0, high + .05, z);
      k.box(w + .06, .02, .1, C.water, 0, high + .05, 0);
      k.cyl(.08, .04, C.stone, .4, G, .3, 8).cyl(.065, .01, C.water, .4, G + .04, .3, 8);
      bush(k, -.36, .3); bush(k, .1, -.32); tree(k, -.3, -.34, .6); tree(k, .3, -.32, .5);
    }],
    bld31: ['Crypt', (k) => {
      k.box(.42, .06, .4, C.rock, 0, G, -.12);
      k.box(.36, .26, .34, C.stone, 0, G + .06, -.14).gable(.42, .14, .4, C.slate, 0, G + .32, -.14, QUARTER);
      for (const x of [-.12, .12]) k.cyl(.025, .26, C.white, x, G + .06, .05, 6);
      k.box(.14, .16, .02, C.ink, 0, G + .06, .035);
      for (let i = 0; i < 3; i++) k.box(.014, .15, .014, C.iron, -.04 + i * .04, G + .06, .05);
      k.box(.03, .1, .015, C.gold, 0, G + .44, .065).box(.08, .025, .015, C.gold, 0, G + .48, .065);
      k.box(.2, .02, .1, C.rock, 0, G, .14).box(.2, .02, .06, C.rock, 0, G + .02, .12);
      const grave = (x, z, r = 0) => k.box(.07, .12, .03, C.stone, x, G, z, r).cyl(.035, .03, C.stone, x, G + .105, z, 8);
      grave(-.3, .3, .1); grave(.32, .28, -.2); grave(-.36, .12, .3);
      k.box(.02, .16, .02, C.stone, .3, G, .12).box(.1, .02, .02, C.stone, .3, G + .11, .12);
      tree(k, -.36, -.28, .8, 'cypress'); tree(k, .36, -.28, .7, 'cypress');
    }],
    bld32: ['Bastion', (k) => {
      k.cyl(.48, .2, C.rock, 0, G, -.02, 5).cyl(.4, .2, C.granite, 0, G + .005, -.02, 5);
      k.cyl(.42, .02, C.sand, 0, G + .2, -.02, 5);
      for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; k.box(.08, .07, .08, C.rock, Math.sin(a) * .44, G + .2, -.02 + Math.cos(a) * .44, a); }
      const cannon = (x, z, ry) => { k.lie(.03, .2, C.iron, x + Math.sin(ry) * .06, G + .27, z + Math.cos(ry) * .06, ry - QUARTER, 8); k.face(.04, .02, C.timber, x - Math.cos(ry) * .05, G + .24, z + Math.sin(ry) * .05, 8, ry - QUARTER).face(.04, .02, C.timber, x + Math.cos(ry) * .05, G + .24, z - Math.sin(ry) * .05, 8, ry - QUARTER); };
      cannon(-.14, .2, -.4); cannon(.18, .18, .5);
      k.box(.18, .18, .16, C.stone, 0, G + .22, -.18).box(.2, .04, .18, C.rock, 0, G + .4, -.18);
      flag(k, 0, G + .44, -.18, .26, C.red, .14);
      for (const [x, z] of [[-.04, -.02], [.02, .02], [-.0, -.06]]) k.ball(.025, C.iron, x - .2, G + .23, z - .14);
      for (let i = 0; i < 3; i++) k.ball(.024, C.iron, .24 + i * .05, G + .23, -.12);
    }],
    bld33: ['Grand Library', (k) => {
      k.box(.8, .06, .5, C.stone, 0, G, -.12);
      k.box(.72, .36, .4, C.cream, 0, G + .06, -.16).box(.78, .05, .46, C.stone, 0, G + .42, -.16);
      k.dome(.18, C.copperRoof, 0, G + .47, -.18, 10, .85).cyl(.02, .06, C.gold, 0, G + .62, -.18, 4);
      k.gable(.5, .12, .08, C.stone, 0, G + .42, .1, 0);
      for (const x of [-.2, -.1, 0, .1, .2]) k.cyl(.022, .36, C.white, x, G + .06, .08, 6);
      door(k, 0, .045, G + .06, C.timber, .08, .2);
      for (const x of [-.3, .3]) arch(k, .06, .18, x, G + .14, .045, GLOW, .02);
      const books = [C.red, C.blue, C.yellow, C.copper, C.purple];
      for (const [x, z, n] of [[-.3, .28, 4], [.3, .3, 3], [.18, .34, 2]]) for (let i = 0; i < n; i++) k.box(.13 - i * .01, .03, .09, books[(i + n) % 5], x, G + i * .03, z, i * .2);
      k.box(.14, .02, .1, C.white, -.06, G + .02, .34, -.1).box(.005, .021, .1, C.ink, -.06, G + .025, .34, -.1);
      k.box(.15, .02, .11, C.burgundy, -.06, G, .34, -.1);
    }],
    bld34: ['Scriptorium', (k) => {
      house(k, .62, .36, .36, C.beige, C.terracotta, 'side', 0, -.18, G, .24);
      for (const x of [-.2, 0, .2]) arch(k, .07, .2, x, G + .08, .005, GLOW, .02);
      k.box(.06, .3, .06, C.timber, .3, G + .5, -.18);
      k.cyl(.085, .12, C.ink, -.34, G, .28, 8, .07).cyl(.04, .04, C.ink, -.34, G + .12, .28, 8).cyl(.045, .012, C.brass, -.34, G + .15, .28, 8);
      k.add(k.bar(.012, .5, .012), C.ink, -.29, G + .38, .28, [0, 0, -.3]);
      k.leaf(.36, .12, C.white, -.25, G + .48, .28, [0, 0, -.3]).leaf(.2, .06, C.cream, -.22, G + .56, .285, [0, 0, -.3]);
      k.box(.03, .18, .03, C.timber, .12, G, .28).slab(.2, .02, .16, C.timber, .12, G + .2, .28, .45);
      k.slab(.08, .012, .14, C.parchment, .07, G + .215, .28, .45).slab(.08, .012, .14, C.parchment, .17, G + .215, .28, .45);
      for (let i = 0; i < 3; i++) k.box(.06, .004, .004, C.ink, .07, G + .2 + i * .02, .23 + i * .03);
      k.lie(.03, .2, C.parchment, -.08, G + .03, .36, .3).lie(.03, .18, C.parchment, -.1, G + .03, .28, -.2);
      k.box(.03, .012, .07, C.red, -.08, G + .025, .36, .3);
    }],
    bld35: ['Guild Court', (k) => {
      const top = house(k, .72, .44, .36, C.cream, C.burgundy, 'side', 0, -.22, G, .3);
      for (const x of [-.36, -.18, 0, .18, .36]) k.box(.03, .44, .02, C.timber, x, G, -.035);
      k.box(.72, .03, .02, C.timber, 0, G + .22, -.035);
      for (const x of [-.27, -.09, .09, .27]) { arch(k, .1, .17, x, G, -.03, C.ink, .02); pane(k, x, G + .28, -.03, .07, .08); }
      for (const [x, c] of [[-.27, C.red], [-.09, C.blue], [.09, C.yellow], [.27, C.copper]]) k.box(.07, .14, .012, c, x, top - .17, -.02).cone(.035, .04, c, x, top - .21, -.02, 3);
      k.face(.06, .02, C.gold, 0, top + .14, .0, 8);
      k.cyl(.14, .05, C.stone, 0, G, .26, 10).cyl(.11, .01, C.water, 0, G + .05, .26, 10).cyl(.025, .14, C.stone, 0, G + .05, .26, 6).cyl(.055, .02, C.stone, 0, G + .19, .26, 8);
      k.ball(.03, C.water, 0, G + .23, .26);
      for (const x of [-.34, .34]) k.box(.12, .05, .06, C.wood, x, G, .3);
      for (const x of [-.42, .42]) lamp(k, x, .14, G, .24);
    }],
    bld36: ['Cathedral Annex', (k) => {
      k.box(.34, .44, .56, C.stone, -.06, G, -.08).gable(.42, .24, .6, C.slate, -.06, G + .44, -.08, QUARTER);
      k.face(.08, .03, C.stone, -.06, G + .4, .21, 12).face(.065, .03, GLOW, -.06, G + .4, .215, 12);
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; k.box(.008, .12, .01, C.stone, -.06, G + .4, .23, a); }
      arch(k, .12, .2, -.06, G, .205, C.timber, .02);
      for (const z of [-.28, -.06, .14]) k.add(k.bar(.03, .3, .05), C.rock, .16, G + .18, z, [0, 0, .5]).box(.05, .34, .06, C.rock, .26, G, z);
      for (const z of [-.18, .04]) arch(k, .05, .22, .115, G + .12, z, GLOW, .02);
      k.box(.16, .5, .16, C.stone, -.06, G + .34, -.3).cyl(.11, .44, C.slate, -.06, G + .84, -.3, 4, 0);
      k.cyl(.01, .08, C.gold, -.06, G + 1.28, -.3, 4).box(.06, .012, .012, C.gold, -.06, G + 1.34, -.3);
      for (const x of [-.36, .4]) k.cyl(.025, .14, C.timber, x, G, .32, 5).box(.04, .025, .04, C.wood, x, G + .14, .32);
      k.box(.03, .5, .03, C.wood, -.34, G, -.34).box(.03, .5, .03, C.wood, -.34, G, -.18).box(.03, .03, .2, C.wood, -.34, G + .26, -.26);
    }],
    bld37: ['Hospital', (k) => {
      const top = house(k, .78, .38, .36, C.white, C.red, 'side', 0, -.2, G, .26);
      for (const x of [-.28, -.14, .14, .28]) pane(k, x, G + .18, -.015, .08, .1);
      door(k, 0, -.015, G, C.blue, .14, .24);
      k.box(.2, .2, .03, C.white, 0, top + .03, -.03).box(.15, .045, .035, C.red, 0, top + .105, -.025).box(.045, .15, .035, C.red, 0, top + .055, -.025);
      k.box(.12, .02, .1, C.wood, 0, G + .24, .05);
      k.box(.3, .03, .1, C.white, -.22, G + .1, .28).box(.06, .05, .1, C.white, -.34, G + .13, .28);
      for (const x of [-.34, -.1]) k.box(.015, .1, .1, C.steel, x, G, .28);
      k.box(.08, .04, .09, C.red, -.18, G + .13, .28);
      for (const [x, z] of [[.24, .24], [.36, .32], [.3, .38]]) bush(k, x, z, .8, C.sage).ball(.022, C.yellow, x, G + .09, z + .02);
      flag(k, .4, G, .14, .34, C.white, .12); k.box(.06, .02, .014, C.red, .46, G + .28, .14).box(.02, .06, .014, C.red, .46, G + .26, .14);
    }],
    bld38: ['Mint', (k) => {
      const top = house(k, .5, .36, .34, C.stone, C.slate, 'flat', -.18, -.24);
      crenels(k, .5, .34, top + .05, -.18, -.24, C.stone, .045);
      k.box(.16, .2, .02, C.iron, -.18, G, -.065);
      for (let i = 0; i < 3; i++) k.box(.012, .2, .01, C.dark, -.22 + i * .04, G, -.05);
      k.face(.1, .03, C.gold, -.18, G + .27, -.05, 12).face(.07, .035, C.yellow, -.18, G + .27, -.045, 12);
      k.box(.02, .07, .04, C.gold, -.18, G + .235, -.03);
      for (const x of [.16, .36]) k.box(.04, .4, .04, C.timber, x, G, .08);
      k.box(.26, .06, .06, C.timber, .26, G + .4, .08);
      k.cyl(.025, .18, C.iron, .26, G + .22, .08, 8).cyl(.045, .03, C.iron, .26, G + .19, .08, 8);
      k.lie(.012, .36, C.iron, .26, G + .44, .08).ball(.03, C.iron, .08, G + .44, .08).ball(.03, C.iron, .44, G + .44, .08);
      k.box(.14, .1, .1, C.rock, .26, G, .08);
      coinStack(k, .22, .28, G, 4); coinStack(k, .32, .32, G, 2); coinStack(k, .12, .36, G, 3);
      k.box(.18, .1, .12, C.timber, -.28, G, .26).box(.19, .02, .13, C.iron, -.28, G + .05, .26).box(.16, .03, .1, C.gold, -.28, G + .1, .26);
      for (let i = 0; i < 3; i++) k.cyl(.03, .012, C.gold, -.36 + i * .07, G + .13, .26 + (i % 2) * .02, 8);
    }],
    bld39: ['Observatory', (k) => {
      k.cyl(.26, .3, C.cream, 0, G, -.06, 10).cyl(.28, .04, C.stone, 0, G + .3, -.06, 10);
      k.dome(.24, C.white, 0, G + .34, -.06, 10, 1);
      k.add(k.bar(.1, .34, .03), C.ink, 0, G + .5, .1, [.75, 0, 0]);
      k.add(k.drum(.045, .56, 8, .055), C.brass, 0, G + .64, .2, [.85, 0, 0]);
      k.add(k.drum(.062, .04, 8), C.ink, 0, G + .64 + .28 * Math.cos(.85), .2 + .28 * Math.sin(.85), [.85, 0, 0]);
      k.add(k.drum(.06, .05, 8), C.iron, 0, G + .55, .1, [.85, 0, 0]);
      door(k, 0, .195, G, C.timber, .1, .18);
      for (const a of [-.8, .8]) pane(k, Math.sin(a) * .25, G + .16, -.06 + Math.cos(a) * .25, .06, .08);
      const star = (x, y, z, s) => { k.box(s, s * .25, .01, C.gold, x, y, z).box(s * .25, s, .01, C.gold, x, y - s * .375, z); };
      star(-.3, G + .62, -.1, .06); star(.32, G + .7, -.14, .045);
      k.cyl(.008, .1, C.dark, 0, G + .58, -.06, 3).ball(.02, C.gold, 0, G + .69, -.06);
      for (const x of [-.36, .36]) k.box(.012, .14, .012, C.timber, x, G, .24);
      k.lie(.03, .16, C.brass, .3, G + .16, .24, -.4, 6);
      k.ball(.08, C.sky, -.32, G + .08, .28).hoop(.1, .008, C.brass, -.32, G + .08, .28, .5);
    }],
    bld40: ['Great Hall', (k) => {
      k.box(.92, .05, .6, C.stone, 0, G, -.1);
      k.box(.84, .4, .48, C.cream, 0, G + .05, -.12).gable(.94, .34, .58, C.burgundy, 0, G + .45, -.12);
      for (const x of [-.42, -.21, 0, .21, .42]) k.box(.04, .42, .04, C.timber, x, G + .05, .12);
      for (const x of [-.315, -.105, .105, .315]) arch(k, .08, .2, x, G + .14, .125, GLOW, .02);
      k.gable(.3, .14, .16, C.burgundy, 0, G + .38, .15, QUARTER).box(.26, .32, .1, C.cream, 0, G + .05, .17);
      arch(k, .16, .26, 0, G + .05, .225, C.timber, .02);
      for (const x of [-.1, .1]) k.box(.07, .16, .012, x < 0 ? C.navy : C.red, x * 2.6, G + .24, .135).cone(.035, .04, x < 0 ? C.navy : C.red, x * 2.6, G + .2, .135, 3);
      k.box(.08, .26, .08, C.rock, .3, G + .6, -.2); smoke(k, .3, G + .86, -.2, 2);
      for (const x of [-.42, .42]) flag(k, x, G + .05, .28, .32, x < 0 ? C.navy : C.red, .12);
      k.box(.26, .03, .1, C.stone, 0, G, .29);
    }],
  };

  function model(id, THREE) {
    const entry = BUILDINGS[id];
    if (!entry) throw new Error(`ARCH_BUILDINGS: unknown building ${id}`);
    const Kit = kitFor(THREE), k = new Kit();
    k.cyl(.5, .03, C.kerb, 0, 0, 0, 12).cyl(.47, G, C.paving, 0, 0, 0, 12);
    entry[1](k);
    const group = k.build();
    group.name = id;
    return group;
  }

  /* ---------- card art: one offscreen renderer, a fixed isometric camera, a shadow catcher ---------- */
  const studios = new WeakMap();
  function studio(THREE) {
    if (studios.has(THREE)) return studios.get(THREE);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xe4f3ff, 0xf5e3b5, 1.9));
    const sun = new THREE.DirectionalLight(0xfff1d6, 2.3);
    sun.position.set(-1.6, 4, 2.6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -1.4, right: 1.4, top: 1.4, bottom: -1.4, near: .5, far: 10 });
    sun.shadow.bias = -.0005;
    sun.shadow.normalBias = .02;
    scene.add(sun, sun.target);
    const catcher = new THREE.Mesh(new THREE.PlaneGeometry(8, 8).rotateX(-QUARTER), new THREE.ShadowMaterial({ opacity: .2 }));
    catcher.receiveShadow = true;
    scene.add(catcher);
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 30);
    const s = { renderer, scene, camera, cache: new Map() };
    studios.set(THREE, s);
    return s;
  }
  const VIEW = [1.1, 1.15, 1.9];

  function render(id, THREE, size) {
    const { renderer, scene, camera } = studio(THREE);
    const group = model(id, THREE);
    scene.add(group);
    const box = new THREE.Box3().setFromObject(group), centre = box.getCenter(new THREE.Vector3());
    camera.position.copy(centre).add(new THREE.Vector3(...VIEW).normalize().multiplyScalar(8));
    camera.lookAt(centre);
    camera.updateMatrixWorld();
    const view = camera.matrixWorldInverse, p = new THREE.Vector3();
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < 8; i++) {
      p.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(view);
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
    }
    const half = Math.max(maxX - minX, maxY - minY) / 2 * 1.04, cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    Object.assign(camera, { left: cx - half, right: cx + half, top: cy + half, bottom: cy - half });
    camera.updateProjectionMatrix();
    renderer.setSize(size, size, false);
    renderer.render(scene, camera);
    const url = renderer.domElement.toDataURL('image/png');
    scene.remove(group);
    for (const mesh of group.children) mesh.geometry.dispose();
    return url;
  }

  function cardImage(id, THREE, size = 256) {
    const { cache } = studio(THREE), key = `${id}@${size}`;
    if (!cache.has(key)) cache.set(key, new Promise((resolve, reject) => { try { resolve(render(id, THREE, size)); } catch (e) { reject(e); } }));
    return cache.get(key);
  }

  window.ARCH_BUILDINGS = {
    ids: Object.keys(BUILDINGS),
    name: (id) => BUILDINGS[id]?.[0] ?? id,
    model,
    cardImage,
  };
})();
