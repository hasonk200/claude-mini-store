// 心晴小島 map in 3D: a wooded, rocky island in a teal lake, after the painted map it
// replaces. The five places stand where DESTINATIONS (js/data/island.mjs) puts them, and the
// garden grows from the same progress level, decoration and watering state as gardenSVG().
import { createBuilder, createMaterials, disposeTree } from '../props.mjs';
import { createTextureCache } from '../textures.mjs';
import { createPet3D, petSignature } from '../pet3d.mjs';
import { ISLAND_CAMERA, destinationPosition, orbitPosition } from '../layout.mjs';
import { createTerrain } from './island-terrain.mjs';
import { EXTENT, paintGround } from './island-paint.mjs';
import { createSky, frost } from './island-sky.mjs';
import {
  stairway,
  workshop,
  cottage,
  observatory,
  stone,
  pier,
  basin,
  conservatory,
} from './island-craft.mjs';
import { meadow } from './island-landscape.mjs';
import { paintFoliage, createGrove } from './island-trees.mjs';
import {
  clover,
  foliage,
  pools,
  roseWindow,
  greenhouseGlass,
  tender,
  gallery,
  instrument,
  details,
  pennant,
} from './island-details.mjs';
import { createDucks } from './island-ducks.mjs';
import { rng } from '../../art/math.mjs';

const ORDER = ['home', 'library', 'garden', 'lake', 'plaza'];
// How far above the ground each map stop floats, so its label clears the building.
const PIN_LIFT = { home: 3.7, library: 3.7, garden: 2.2, lake: 2.2, plaza: 2.5 };
// Where the companion waits at each place: beside it, on the side facing the plaza.
const VISIT = {
  home: [1.72, 0.85],
  library: [-1.35, 1.35],
  garden: [1.9, -0.1],
  lake: [-0.8, 0.3],
  plaza: [-0.89, 1.86],
};
const FLOWERS = ['#ff9fb2', '#ffe27a', '#c9a6f0', '#ffffff', '#ffb36b'];
const ease = (t) => t * t * (3 - 2 * t);
const clamp01 = (t) => Math.max(0, Math.min(1, t));
const now = () => performance.now();

const c = {
  pine: ['#174d43', '#276047', '#438561'],
  round: [
    ['#d6793f', '#ae4430'],
    ['#61984b', '#286759'],
    ['#f2b749', '#e09a32'],
    ['#fdc0bc', '#d66c74'],
    ['#8db352', '#4c7d35'],
  ],
  trunk: '#8a5a33',
  bark: '#6b4a3a',
  petal: '#fff3f6',
  rock: ['#cfc2ad', '#b9aa93', '#ddd2bf'],
  stone: '#e4d8c0',
  wall: '#f4e4c5',
  timber: '#7a5638',
  thatch: ['#6f9f55', '#5c8a4a', '#8fbd66'],
  straw: '#e2c98a',
  moss: '#b5d67c',
  dome: '#3f9c98',
  brass: '#d9a441',
  wood: ['#b58860', '#a2764f'],
  pad: '#5fae6a',
  glass: '#ffe7b0',
};

// Leave room for a full 44 px hit target around each visitor on narrow screens.
function focusOffset(place, aspect) {
  const compact = aspect < 1.32;
  return { x: -place.x * (compact ? 0.075 : 0.3), z: -place.z * (compact ? 0.09 : 0.28) };
}

// All island lenses stay above y=2, even at the bottom of the pier orbit.
// Only partition rigid batches. Hardware backface culling would discard these
// undersides, but only after transforming every vertex. Keep them for shadows.
function partitionUndersides(THREE, mesh) {
  const g = mesh.geometry;
  if (g.index || mesh.material.side !== THREE.FrontSide) return;
  const p = g.attributes.position;
  const upper = [],
    lower = [];
  const a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld);
    b.fromBufferAttribute(p, i + 1).applyMatrix4(mesh.matrixWorld);
    c.fromBufferAttribute(p, i + 2).applyMatrix4(mesh.matrixWorld);
    const under = a.y < 2 && a.y === b.y && a.y === c.y && b.sub(a).cross(c.sub(a)).y < 0;
    (under ? lower : upper).push(i, i + 1, i + 2);
  }
  if (!lower.length) return;
  const count = upper.length;
  g.setIndex(upper.concat(lower));
  mesh.onBeforeShadow = () => g.setDrawRange(0, p.count);
  mesh.onAfterShadow = () => g.setDrawRange(0, count);
  mesh.onAfterShadow();
}

function createScene(ctx) {
  const { THREE, reducedMotion } = ctx;
  const requestRender = ctx.requestRender || (() => {});
  const setup = { ...ISLAND_CAMERA, target: [0, 1.88, 0.5], needHeight: 14.35, needWidth: 20.4 };
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(setup.fov, 3 / 2, 0.5, 220);
  camera.position.set(...orbitPosition(setup));
  camera.lookAt(...setup.target);
  const materials = createMaterials(THREE);
  const textures = createTextureCache(THREE, requestRender);
  materials.leaf.dispose();
  materials.leaf = new THREE.MeshLambertMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    alphaTest: 0.29,
  });
  const powder = { value: 0 };
  const footprint = { value: new THREE.Vector3(100, 100, 1) };
  frost(materials.leaf, powder);
  // Light both sides using the normals of the crown surrounding the branch.
  const winterLeaves = materials.leaf.onBeforeCompile;
  materials.leaf.onBeforeCompile = (shader, renderer) => {
    winterLeaves(shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\n normal *= faceDirection;',
    );
  };
  materials.leaf.customProgramCacheKey = () => 'island-grove';
  const scenery = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.79 });
  frost(scenery, powder);
  const lamps = [];
  let sky, ducks;
  let lastTap = 0;
  let lampCount = 0;
  const shared = new Set([scenery, materials.lit, materials.glow, materials.soft, materials.leaf]);
  const hemisphere = new THREE.HemisphereLight();
  const sun = new THREE.DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, bottom: -9, top: 9, near: 0.2, far: 32 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.00036;
  sun.shadow.normalBias = 0.022;
  sun.shadow.radius = 2;
  sun.shadow.autoUpdate = false;
  const lastOrigin = new THREE.Vector3();
  const lastSun = new THREE.Vector3(Infinity, Infinity, Infinity);
  function prepareShadows(root) {
    root.updateMatrixWorld(true);
    const rigid = new Set([land, ...Object.values(buildings)]);
    root.traverse((o) => {
      if (!o.isMesh || o.material.transparent || o.material.isShaderMaterial) return;
      if (o.material === scenery && rigid.has(o.parent)) partitionUndersides(THREE, o);
      o.receiveShadow = !o.material.isMeshBasicMaterial;
      o.castShadow =
        o.material === materials.leaf || (o.receiveShadow && !o.material.isMeshLambertMaterial);
    });
    sun.shadow.needsUpdate = true;
  }
  // Sliding `world` is how the view glides towards the chosen place.
  const world = new THREE.Group();
  scene.add(hemisphere, sun, world);

  let land = null,
    landKey = '',
    garden = null,
    gardenKey = '',
    animated = [],
    gardenAnimated = [],
    buildings = {},
    places = null,
    terrain = null,
    snapshot = null,
    clock = 0,
    companion = null,
    walk = null,
    glide = null;

  const H = (x, z) => Math.max(terrain.height(x, z), -0.3);

  const sprite = (group, texture, x, y, z, size, opacity = 1) => {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, opacity }),
    );
    s.position.set(x, y, z);
    s.scale.setScalar(size);
    s.renderOrder = 4;
    if (opacity === 1) lamps.push(s);
    group.add(s);
    return s;
  };

  // Builds one self-contained piece (a building) so it can be picked as a unit.
  function piece(at, make) {
    const B = workshop(THREE, createBuilder(THREE)),
      G = workshop(THREE, createBuilder(THREE)),
      S = workshop(THREE, createBuilder(THREE));
    B.shade = 0.16;
    B.bevel = 1;
    const group = new THREE.Group();
    make(B, G, S, group);
    group.add(B.build(scenery));
    if (!G.empty) group.add(G.build(materials.glow));
    if (!S.empty) {
      const haze = S.build(materials.soft);
      haze.renderOrder = 3;
      group.add(haze);
    }
    group.position.set(at.x, at.y ?? H(at.x, at.z), at.z);
    if (at.ry) group.rotation.y = at.ry;
    if (at.s) group.scale.setScalar(at.s);
    return group;
  }

  function boulder(B, c, x, y, z, s, i) {
    const a = Math.atan2(places.lake.z, places.lake.x);
    if (z > -0.9 && z < 0.02 && Math.abs(x) > 1.6 && Math.abs(x) < 4) return;
    if (z > 4.6 && Math.abs(x - 0.35) < 1.05) return;
    if (x > 3.25 && Math.abs(z * Math.cos(a) - x * Math.sin(a)) < 0.54 + s) return;
    stone(THREE, B, x, y, z, s, i);
    if (i % 2 === 0) stone(THREE, B, x + 0.29, y - 0.042, z - 0.14, 0.51 * s, i + 3);
  }
  function bloom() {
    const pt = [];
    const at = (a, r, y) => [r * Math.sin(a), y, r * Math.cos(a)];
    for (let j = 0; j < 5; j++) {
      const a = j * Math.PI * 0.4,
        tip = at(a, 0.104, 0.033),
        base = at(a, 0.01, 0);
      for (const sign of [-1, 1]) {
        const edge = at(a + 0.45 * sign, 0.074, 0.019);
        pt.push(...base, ...(sign > 0 ? tip : edge), ...(sign > 0 ? edge : tip));
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pt, 3));
    geo.computeVertexNormals();
    return geo;
  }
  const posy = (b, x, y, z, colour, size, a) => {
    b.cylinder(0.009, 0.013, 0.148, '#486432', { x, y: y - 0.073, z }, 3, true);
    b.add(bloom(), colour, { x, y, z, rx: 0.32, ry: a, sx: size, sy: size, sz: size });
    b.add(new THREE.OctahedronGeometry(0.036 * size), '#ffce4a', {
      x,
      y: y + 0.023 * size,
      z: z + 0.006 * size,
    });
  };
  const border = (b, x, y, z, size, i) => {
    foliage(THREE, b, x, y + 0.043 * size, z, size, i);
    for (let j = 0; j < 2; j++) {
      const a = i + j * Math.PI;
      posy(
        b,
        x + Math.sin(a) * 0.078 * size,
        y + (0.172 - 0.025 * j) * size,
        z + Math.cos(a) * 0.078 * size,
        FLOWERS[(i + j * 2) % 5],
        (0.74 - j * 0.1) * size,
        a,
      );
    }
  };
  const flower = (B, x, y, z, colour, s = 1) => {
    B.cylinder(0.009 * s, 0.012 * s, 0.23 * s, '#52795a', { x, y: y + 0.09 * s, z, shade: 0 }, 3);
    B.add(bloom(), colour, {
      x,
      y: y + 0.22 * s,
      z,
      rx: 0.49,
      ry: Math.sin(x * 40 + z),
      sx: s,
      sy: s,
      sz: s,
    });
    for (const side of [-1, 1])
      B.add(new THREE.OctahedronGeometry(0.031 * s), '#458455', {
        x: x + 0.045 * side * s,
        y: y + 0.114 * s,
        z,
        rz: -side * 0.96,
        sy: 2.3,
        sz: 0.43,
      });
    B.add(new THREE.IcosahedronGeometry(0.034 * s), '#ffcb58', {
      x,
      y: y + 0.237 * s,
      z: z + 0.009 * s,
    });
  };
  const lantern = (B, G, group, x, y, z, height = 1.1, glow = 1.3) => {
    B.cylinder(0.04, 0.06, height, '#5e5a4a', { x, y: y + height / 2, z, shade: 0 }, 6);
    G.rbox(0.17, 0.22, 0.17, 0.04, '#ffe4a2', {
      x,
      y: y + height + 0.1,
      z,
      shade: 0,
    });
    for (const sign of [-1, 1]) {
      B.box(0.216, 0.032, 0.216, '#293c43', { x, y: y + height + 0.104 + sign * 0.111, z });
      for (const k of [-1, 1])
        B.box(0.018, 0.218, 0.018, '#374549', {
          x: x + sign * 0.083,
          y: y + height + 0.102,
          z: z + 0.084 * k,
        });
    }
    B.cylinder(0.078, 0.085, 0.066, '#c99042', { x, y: y + height - 0.046, z }, 6);
    B.cylinder(0.016, 0.038, 0.086, '#d8a657', { x, y: y + height + 0.321, z }, 6);
    B.cone(0.17, 0.105, '#284253', { x, y: y + height + 0.26, z, shade: 0 }, 6);
    sprite(
      group,
      textures.radial('lantern', 'rgba(255,228,162,.65)', 'rgba(255,228,162,0)'),
      x,
      y + height + 0.1,
      z,
      glow,
    );
  };

  function buildLand() {
    materials.leaf.map = textures.canvasTexture('island:grove', 2048, 1024, paintFoliage);
    const group = new THREE.Group();
    const B = workshop(THREE, createBuilder(THREE)),
      G = workshop(THREE, createBuilder(THREE)),
      S = workshop(THREE, createBuilder(THREE));
    B.shade = 0.16;
    B.bevel = 1;
    animated = [];
    buildings = {};
    const random = rng(52);

    /* ---- where things go (decided first: the ground is painted around them) ---- */
    const plaza = places.plaza;
    const front = (k) => ({
      x: places[k].x + VISIT[k][0] * 0.55,
      z: places[k].z + VISIT[k][1] * 0.55,
    });
    const landing = { x: 0.35, z: terrain.coast(Math.PI / 2 - 0.06) - 0.35 };
    const route = (to, bend) => {
      const mx = (plaza.x + to.x) / 2 + bend[0],
        mz = (plaza.z + to.z) / 2 + bend[1],
        points = [];
      for (let i = 0; i <= 10; i++) {
        const t = i / 10,
          u = 1 - t;
        points.push([
          u * u * plaza.x + 2 * u * t * mx + t * t * to.x,
          u * u * plaza.z + 2 * u * t * mz + t * t * to.z,
        ]);
      }
      // Start at the rim of the plaza rather than under the fountain.
      return points.filter(([x, z]) => Math.hypot(x - plaza.x, z - plaza.z) > 1.55);
    };
    const paths = [
      route(front('home'), [0.5, -0.3]),
      route(front('library'), [-0.5, -0.2]),
      route(front('garden'), [0.2, 0.5]),
      route(front('lake'), [0.1, 0.5]),
      route(landing, [0.5, 0]),
    ];
    const nearPath = (x, z, gap) =>
      paths.some((path) => path.some(([px, pz]) => Math.hypot(px - x, pz - z) < gap));
    const clearOf = { home: 2.0, library: 2.0, garden: 2.25, lake: 1.5, plaza: 2.15 };
    const free = (x, z, pad = 0) =>
      terrain.onLand(x, z, 0.55) &&
      ORDER.every((k) => Math.hypot(places[k].x - x, places[k].z - z) > clearOf[k] + pad) &&
      !nearPath(x, z, 0.62);
    const trees = [];
    const waiting = ORDER.map((k) => ({
      x: places[k].x + VISIT[k][0],
      z: places[k].z + VISIT[k][1],
    }));
    for (let i = 0; i < 900 && trees.length < 56; i++) {
      const a = random() * Math.PI * 2,
        r = 1.6 + random() * 4.3,
        x = Math.cos(a) * r,
        z = Math.sin(a) * r;
      if (!free(x, z)) continue;
      if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < 0.6)) continue;
      // Leave the companion's waiting spots and the view of the plaza clear.
      if (waiting.some((w) => Math.hypot(w.x - x, w.z - z) < 1.0)) continue;
      if (z > plaza.z + 0.4 && Math.abs(x - plaza.x) < 2.3 && z < plaza.z + 3.2) continue;
      // More evergreens on the high ground at the back; colourful trees towards the front.
      const evergreen = random() < (z < -1 ? 0.78 : 0.45);
      // Trees nearer the viewer are kept small so they do not hide what is behind them.
      const size = (0.72 + random() * 0.36) * (z > 2 ? 0.8 : 1);
      // Keep the foreground canopy below a visiting companion's face.
      const inFront = waiting.some((w) => z > w.z && z < w.z + 2.6 && Math.abs(x - w.x) < 0.96);
      const facade =
        (x > 1.04 && x < 3.94 && z > -0.3 && z < 2.41) ||
        (x < -1.35 && x > -4.35 && z > -0.66 && z < 1.25);
      trees.push({
        x,
        z,
        s: size * (z > 3.38 && x < -1.56 && x > -3.79 ? 0.366 : facade ? 0.39 : inFront ? 0.52 : 1),
        evergreen,
        tint: trees.length,
      });
    }
    const lights = [
      [places.home.x + 0.3, places.home.z + 1.2, 2.2],
      [places.library.x - 0.2, places.library.z + 1.2, 2.2],
      [plaza.x, plaza.z, 2.8],
      [places.lake.x, places.lake.z, 1.9],
      [landing.x, landing.z - 0.5, 1.7],
      [places.garden.x + 0.6, places.garden.z, 1.8],
    ];

    /* ---- lake ---- */
    sky = createSky(ctx, textures, terrain, lamps, hemisphere, sun);
    group.add(sky.lake, sky.snow);
    const plumage = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.73 });
    ducks = createDucks(THREE, group, plumage);
    // A band of foam the shape of the coast drifts slowly outwards.
    const foam = [0, 1].map((n) => {
      const positions = [],
        index = [];
      for (let i = 0; i <= 96; i++) {
        const a = (i / 96) * Math.PI * 2,
          r = terrain.coast(a) + 0.3;
        positions.push(
          Math.cos(a) * r,
          0,
          Math.sin(a) * r,
          Math.cos(a) * (r + 0.07),
          0,
          Math.sin(a) * (r + 0.07),
        );
        if (i < 96) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.setIndex(index);
      const ring = new THREE.Mesh(
        geometry,
        new THREE.MeshBasicMaterial({
          color: '#ffffff',
          transparent: true,
          opacity: 0.3,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      ring.position.y = -0.32;
      ring.scale.setScalar(1.06 + n * 0.08);
      group.add(ring);
      return ring;
    });
    animated.push((t) =>
      foam.forEach((ring, n) => {
        const k = (t * 0.045 + n / 2) % 1;
        const s = 1.01 + k * 0.2;
        ring.scale.set(s, 1, s);
        ring.material.opacity = 0.22 * Math.sin(k * Math.PI);
      }),
    );

    /* ---- the ground: one sculpted, painted surface ---- */
    const N = 42,
      step = EXTENT / N,
      positions = [],
      uvs = [],
      index = [];
    for (let j = 0; j <= N; j++)
      for (let i = 0; i <= N; i++) {
        const x = -EXTENT / 2 + i * step,
          z = -EXTENT / 2 + j * step,
          outside = Math.hypot(x, z) > terrain.coast(Math.atan2(z, x)) + 0.25;
        positions.push(x, outside ? -0.8 : terrain.height(x, z), z);
        uvs.push(i / N, 1 - j / N);
        if (i < N && j < N) {
          const a = j * (N + 1) + i,
            b = a + N + 1;
          index.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
    const groundGeometry = new THREE.BufferGeometry();
    groundGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    groundGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    // The lake hides fully submerged cells, even at the orbit limits.
    const dry = [];
    for (let j = 0; j < index.length; j += 3) {
      const a = index[j],
        b = index[j + 1],
        c = index[j + 2];
      if (Math.max(positions[3 * a + 1], positions[3 * b + 1], positions[3 * c + 1]) > -0.34)
        dry.push(a, b, c);
    }
    groundGeometry.setIndex(dry);
    groundGeometry.computeVertexNormals();
    const lawn = new THREE.Mesh(
      groundGeometry,
      new THREE.MeshLambertMaterial({
        map: textures.canvasTexture('island:ground', 1024, 1024, (g, w, h) =>
          paintGround(g, w, h, { terrain, places, paths, trees, lights, time: 'day' }),
        ),
      }),
    );
    frost(lawn.material, powder, footprint);
    group.add(lawn, meadow(THREE, textures, terrain, places, nearPath, powder, frost));

    /* ---- rocks: a tumbled shoreline, and outcrops on the terrace faces ---- */
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * Math.PI * 2 + random() * 0.08,
        r = terrain.coast(a) + 0.02 + random() * 0.22,
        s = 0.24 + random() * 0.24;
      boulder(B, c, Math.cos(a) * r, -0.22 + random() * 0.14, Math.sin(a) * r, s, i);
      if (i % 3 === 0)
        boulder(
          B,
          c,
          Math.cos(a + 0.05) * (r + 0.5),
          -0.34,
          Math.sin(a + 0.05) * (r + 0.5),
          s * 0.7,
          i + 1,
        );
    }
    let outcrops = 0;
    for (let i = 0; i < 400 && outcrops < 22; i++) {
      const x = -5 + random() * 10,
        z = -5 + random() * 8;
      if (terrain.slope(x, z) < 0.75 || !terrain.onLand(x, z, 0.9) || nearPath(x, z, 0.5)) continue;
      boulder(B, c, x, terrain.height(x, z) + 0.02, z, 0.2 + random() * 0.22, i);
      outcrops++;
    }
    const grove = createGrove(THREE, B, H);
    for (const t of trees) {
      const kind = t.evergreen ? 0 : [2, 1, 2, 3, 1][t.tint % 5];
      grove.tree(t.x, H(t.x, t.z), t.z, t.s * (kind === 0 ? 1 : 1.03), t.tint, kind);
    }
    group.add(grove.build(materials.leaf));
    /* bushes and flowers that stand up out of the painted meadows */
    for (let i = 0; i < 60; i++) {
      const a = random() * Math.PI * 2,
        r = 1.9 + random() * 3.6,
        x = Math.cos(a) * r,
        z = Math.sin(a) * r;
      if (!free(x, z, -0.5) || terrain.slope(x, z) > 0.4) continue;
      const y = terrain.height(x, z);
      if (i % 3 === 0) {
        border(B, x, y, z, 1.1, i);
      } else flower(B, x, y, z, FLOWERS[i % 5], 0.9);
    }

    /* ---- water's edge: stone landing with lanterns, stepping stones, lilies, reeds ---- */
    B.within({ x: landing.x, z: landing.z, ry: 0 }, (b) => {
      for (let i = 0; i < 4; i++)
        b.rbox(1.2 - i * 0.04, 0.12, 0.3, 0.03, c.stone, {
          y: -0.02 - i * 0.09,
          z: 0.1 + i * 0.27,
          shade: 0.2,
        });
      for (const side of [-1, 1]) {
        b.rbox(0.3, 0.6, 0.3, 0.05, c.rock[0], { x: side * 0.78, y: 0.2, z: 0.15, shade: 0.25 });
        G.rbox(0.18, 0.2, 0.18, 0.04, '#ffe4a2', {
          x: landing.x + side * 0.78,
          y: 0.6,
          z: landing.z + 0.15,
          shade: 0,
        });
        b.cone(0.18, 0.12, '#5e5a4a', { x: side * 0.78, y: 0.76, z: 0.15, shade: 0 }, 6);
        sprite(
          group,
          textures.radial('lantern', 'rgba(255,228,162,.65)', 'rgba(255,228,162,0)'),
          landing.x + side * 0.78,
          0.6,
          landing.z + 0.15,
          1.3,
        );
      }
    });
    for (let i = 0; i < 6; i++) {
      const s = 0.3 - i * 0.02;
      B.cylinder(
        s,
        s * 1.1,
        0.1,
        c.rock[i % 3],
        {
          x: landing.x + Math.sin(i * 1.3) * 0.35,
          y: -0.33,
          z: landing.z + 1.25 + i * 0.6,
          sz: 0.8,
          flat: true,
          shade: 0,
        },
        7,
      );
    }
    const pads = [];
    for (const [a0, n] of [
      [1.95, 6],
      [1.15, 5],
      [0.35, 5],
      [2.75, 4],
    ])
      for (let i = 0; i < n; i++) {
        const a = a0 + (random() - 0.5) * 0.5,
          r = terrain.coast(a) + 0.7 + random() * 1.1;
        pads.push([Math.cos(a) * r, Math.sin(a) * r, 0.15 + random() * 0.12, i]);
      }
    pads.forEach(([x, z, r, i]) => {
      B.add(new THREE.CylinderGeometry(r, r, 0.02, 9, 1, false, 0.5, Math.PI * 1.8), c.pad, {
        x,
        y: -0.325,
        z,
        ry: i * 1.9,
        shade: 0,
      });
      if (i % 2 === 0) {
        const colour = i % 4 ? '#fffaed' : '#ffb0cd';
        for (const f of [1, 0.67])
          B.add(bloom(), f === 1 ? colour : '#fff7ed', {
            x,
            y: -0.312 + (1 - f) * 0.07,
            z,
            sx: f * 1.22,
            sy: f === 1 ? 1.45 : 2,
            sz: f * 1.22,
            ry: i + f * 1.89,
          });
        B.add(new THREE.OctahedronGeometry(0.034), '#ffc85a', { x, y: -0.271, z });
      }
    });
    for (const a0 of [1.35, 2.35, 3.3]) {
      for (let i = 0; i < 6; i++) {
        const a = a0 + (i - 3) * 0.035,
          r = terrain.coast(a) + 0.28 + (i % 2) * 0.12;
        B.cone(
          0.035,
          0.55 + (i % 3) * 0.12,
          '#7fae5c',
          { x: Math.cos(a) * r, y: -0.05, z: Math.sin(a) * r, rz: (i - 3) * 0.05, shade: 0.3 },
          4,
        );
      }
    }

    /* lamp posts beside the plaza and along the paths */
    for (const [x, z] of [
      [plaza.x - 0.997, plaza.z - 1.22],
      [plaza.x + 1.19, plaza.z - 1.21],
      [plaza.x - 1.7, plaza.z + 1.1],
      [plaza.x + 1.75, plaza.z + 1.15],
    ])
      lantern(B, G, group, x, H(x, z), z, 1.0, 1.5);

    group.add(B.build(scenery));
    if (!G.empty) group.add(G.build(materials.glow));
    if (!S.empty) {
      const haze = S.build(materials.soft);
      haze.renderOrder = 3;
      group.add(haze);
    }

    /* ================= the five places ================= */
    // The tiled cottage faces the lower garden.
    buildings.home = piece({ ...places.home, ry: 0.33, s: 1.12 }, (b, g, s, grp) => {
      cottage(THREE, b, g);
      roseWindow(THREE, textures, grp);
      details(THREE, 'home', grp, scenery);
      /* fence, barrel, flowering bushes */
      for (let i = 0; i < 4; i++) {
        b.box(0.06, 0.36, 0.06, '#f6efe0', {
          x: -1.45 - i * 0.02,
          y: 0.18,
          z: 1.3 - i * 0.42,
          shade: 0,
        });
        b.box(0.06, 0.36, 0.06, '#f6efe0', {
          x: 1.45,
          y: 0.18,
          z: 1.3 - i * 0.42,
          shade: 0,
        });
      }
      b.box(0.04, 0.05, 1.4, '#f6efe0', { x: -1.47, y: 0.26, z: 0.67, shade: 0 });
      b.box(0.04, 0.05, 1.4, '#f6efe0', { x: 1.45, y: 0.26, z: 0.67, shade: 0 });
      b.cylinder(0.17, 0.15, 0.36, c.wood[1], { x: -1.15, y: 0.28, z: 0.95 }, 9);
      b.torus(0.17, 0.015, c.timber, { x: -1.15, y: 0.36, z: 0.95, rx: Math.PI / 2, shade: 0 });
      for (const [x, z] of [
        [-1.05, 1.25],
        [1.1, 1.2],
        [1.15, 0.85],
      ]) {
        border(b, x, 0.103, z, 1.21, x < 0 ? 4 : 2);
      }
      sprite(
        grp,
        textures.radial('window', 'rgba(255,217,138,.5)', 'rgba(255,217,138,0)'),
        0,
        0.84,
        1.0,
        2.5,
      );
      [0, 1, 2].forEach((i) => {
        const puff = sprite(
          grp,
          textures.radial('smoke', 'rgba(255,255,255,.85)', 'rgba(255,255,255,0)'),
          0.62,
          2.8 + i * 0.3,
          -0.32,
          0.34 + i * 0.1,
          0.5 - i * 0.13,
        );
        animated.push((t) => {
          const rise = (t * 0.12 + i / 3) % 1;
          puff.position.y = 2.96 + rise * 1.1;
          puff.position.x = 0.62 + rise * 0.3 + Math.sin(t * 0.6 + i) * 0.04;
          puff.scale.setScalar(0.26 + rise * 0.36);
          puff.material.opacity = 0.6 * Math.sin(rise * Math.PI);
        });
      });
    });

    // 觀星書屋: a stone tower under a copper dome, a brass telescope watching the sky.
    buildings.library = piece({ ...places.library, ry: -0.3, s: 1.1 }, (b, g, s, grp) => {
      const axis = observatory(THREE, b, g);
      gallery(THREE, b, g);
      instrument(THREE, textures, grp, animated, axis);
      pennant(THREE, grp, animated);
      details(THREE, 'library', grp, scenery);
      // Each riser carries through to the ground below the cliff.
      stairway(b, 1.26, 0.28, 0.136, 9, 0.94);
      /* balcony rail and lantern */
      for (const a of [-1.24, -0.91, -0.58, -0.32, 0.32, 0.58, 0.91, 1.24]) {
        b.cylinder(
          0.03,
          0.03,
          0.3,
          c.timber,
          { x: Math.sin(a) * 1.2, y: 0.42, z: Math.cos(a) * 1.2, shade: 0 },
          4,
        );
      }
      for (const a of [0.32, -1.24]) {
        b.add(new THREE.CylinderGeometry(1.21, 1.21, 0.059, 12, 1, true, a, 0.92), c.timber, {
          y: 0.57,
        });
      }
      lantern(b, g, grp, 1.21, -0.09, 0.72, 1.03, 1.5);
      sprite(
        grp,
        textures.radial('window', 'rgba(255,217,138,.5)', 'rgba(255,217,138,0)'),
        0,
        1.1,
        1.2,
        2.6,
      );
    });

    // 靜靜湖畔: a wooden deck over the water with a bench, a lantern and a rowing boat.
    const out = Math.atan2(places.lake.z, places.lake.x);
    const shoreAt = terrain.coast(out) - Math.hypot(places.lake.x, places.lake.z);
    buildings.lake = piece({ ...places.lake, y: 0, ry: -out }, (b, g, s, grp) => {
      const start = shoreAt - 0.5;
      pier(THREE, b, start);
      details(THREE, 'lake', grp, scenery, { start });
      /* bench facing the water, potted plants */
      b.within({ x: start + 2.2, z: -0.4, ry: 0 }, (k) => {
        for (const z of [-0.08, 0.08]) k.box(1.0, 0.05, 0.13, '#8a5a33', { y: 0.36, z });
        k.box(1.0, 0.24, 0.05, '#8a5a33', { y: 0.58, z: -0.18, rx: -0.14 });
        for (const x of [-0.42, 0.42]) k.box(0.06, 0.56, 0.14, '#244045', { x, y: 0.3, z: -0.04 });
      });
      for (const z of [-0.58, 0.6]) {
        b.cylinder(0.13, 0.1, 0.2, '#c4704f', { x: start + 3.2, y: 0.12, z }, 8);
        b.ball(0.109, c.round[1][0], { x: start + 3.2, y: 0.283, z, sy: 0.622 }, 5);
      }
      /* lantern post with a hanging lamp */
      const lx = start + 3.25,
        lz = 0.2;
      b.cylinder(0.05, 0.06, 1.5, c.timber, { x: lx, y: 0.75, z: lz, shade: 0 }, 6);
      b.box(0.5, 0.05, 0.05, c.timber, { x: lx + 0.2, y: 1.45, z: lz, shade: 0 });
      g.rbox(0.18, 0.24, 0.18, 0.04, '#ffe4a2', {
        x: lx + 0.42,
        y: 1.22,
        z: lz,
        shade: 0,
      });
      b.cone(0.16, 0.1, c.timber, { x: lx + 0.42, y: 1.39, z: lz, shade: 0 }, 6);
      sprite(
        grp,
        textures.radial('lantern', 'rgba(255,228,162,.65)', 'rgba(255,228,162,0)'),
        lx + 0.42,
        1.22,
        lz,
        1.7,
      );
    });
    const dock = {
      x: places.lake.x + Math.cos(out) * (shoreAt + 2),
      z: places.lake.z + Math.sin(out) * (shoreAt + 2),
    };
    const boat = piece(
      {
        x: dock.x + Math.cos(out) * 0.29 + Math.sin(out) * 1.97,
        y: 0,
        z: dock.z + Math.sin(out) * 0.29 - Math.cos(out) * 1.97,
        ry: -0.34,
        s: 0.965,
      },
      (b) => tender(THREE, b),
    );
    sky.moor(dock, out, boat);
    animated.push((t) => {
      boat.position.y = Math.sin(t * 0.9) * 0.03;
      boat.rotation.z = Math.sin(t * 0.7) * 0.04;
    });

    // 小遊戲廣場: a tiered fountain ringed with flowers, benches and a striped game stall.
    buildings.plaza = piece(places.plaza, (b, g, s, grp) => {
      basin(THREE, b, s);
      pools(THREE, grp, animated, sky);
      details(THREE, 'plaza', grp, scenery);
      s.ball(0.096, '#ddffff', { y: 1.395, sy: 1.27 }, 7);
      /* a ring of flowers around the basin */
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        const x = Math.cos(a) * 1.12,
          z = Math.sin(a) * 1.12;
        foliage(THREE, b, x, 0.044, z, 0.77, i);
        posy(b, x, 0.16, z, FLOWERS[i % 5], 0.975, i);
      }
      /* two benches */
      for (const [x, z, ry] of [
        [-1.42, 0.35, Math.PI / 2 - 0.25],
        [1.42, 0.4, -Math.PI / 2 + 0.25],
      ])
        b.within({ x, z, ry }, (k) => {
          for (const dz of [-0.07, 0.07]) k.box(0.8, 0.05, 0.12, '#8a5a33', { y: 0.3, z: dz });
          for (let j = 0; j < 3; j++)
            k.box(0.802, 0.059, 0.043, j % 2 ? '#96542e' : '#b47446', {
              y: 0.427 + j * 0.072,
              z: -0.146 - 0.011 * j,
              rx: -0.14,
            });
          for (const x of [-0.33, 0.33]) {
            for (const sign of [-1, 1])
              k.box(0.041, 0.456, 0.037, '#224453', { x, y: 0.237, z: sign * 0.117 - 0.029 });
            k.box(0.041, 0.26, 0.035, '#224453', { x, y: 0.461, z: -0.181, rx: -0.14 });
            k.box(0.058, 0.033, 0.32, '#d48a49', { x, y: 0.466, z: -0.012 });
            k.box(0.059, 0.034, 0.041, '#f7cc80', { x, y: 0.467, z: 0.137 });
          }
        });
      /* game stall with a striped awning, and a big die */
      b.within({ x: 0.37, z: -1.52, ry: -0.3 }, (k) => {
        k.rbox(0.9, 0.5, 0.5, 0.05, '#204e62', { y: 0.27 });
        for (let i = -3; i <= 3; i++)
          k.box(0.035, 0.434, 0.043, '#be8241', { x: i * 0.124, y: 0.265, z: 0.258 });
        for (const y of [0.08, 0.494]) k.box(0.973, 0.048, 0.072, '#85462e', { y, z: 0.265 });
        for (let i = 0; i < 6; i++) {
          k.cylinder(
            0.093,
            0.093,
            0.038,
            i % 2 ? '#fce0ab' : '#af4734',
            { x: -0.47 + i * 0.19, y: 1.374, z: 0.469, rx: Math.PI / 2 },
            10,
          );
        }
        k.box(1.0, 0.06, 0.6, c.wood[0], { y: 0.55, shade: 0 });
        for (const x of [-0.45, 0.45])
          k.cylinder(0.03, 0.03, 0.88, c.timber, { x, y: 1.0, z: 0.22, shade: 0 }, 5);
        for (let i = 0; i < 6; i++)
          k.box(0.19, 0.05, 0.75, i % 2 ? '#fbf3e3' : '#e2674f', {
            x: -0.47 + i * 0.19,
            y: 1.5,
            z: 0.12,
            rx: 0.32,
            shade: 0,
          });
      });
      b.rbox(0.34, 0.34, 0.34, 0.07, '#fffdf6', { x: -1.0, y: 0.19, z: -1.25, ry: 0.5 });
      for (const [dx, dy] of [
        [-0.08, 0.08],
        [0.08, -0.08],
        [0, 0],
      ])
        b.ball(0.035, '#c64b3a', { x: -0.96 + dx, y: 0.19 + dy, z: -1.08 + dx * 0.5 }, 5);
    });

    for (const k of ['home', 'library', 'lake', 'plaza']) group.add(buildings[k]);
    group.add(boat);

    for (const [p, colour, power, lift] of [
      [places.home, '#ffd98a', 3, 0.8],
      [places.plaza, '#ffe4a2', 3.5, 0],
      [places.library, '#ffd98a', 3, 0.9],
    ]) {
      const light = new THREE.PointLight(colour, power, 7, 1.6);
      light.position.set(p.x, 1.3 + lift, p.z + 1.8);
      light.userData.power = power;
      lamps.push(light);
      group.add(light);
    }
    return group;
  }

  // 成長花園 grows with the journey: more flowers each stage, a second tree, then the
  // glasshouse, which glows from 微光花房 onwards. Decoration and watering show too.
  function buildGarden(snap) {
    const { level, decor, watered } = snap.garden;
    gardenAnimated = [];
    const ry = 0.28;
    return piece({ ...places.garden, ry }, (b, g, s, grp) => {
      /* low stone walls around two raised flower beds */
      for (const [x, z, w, d] of [
        [-0.75, 0.55, 1.5, 0.62],
        [-0.75, -0.3, 1.5, 0.62],
      ]) {
        b.rbox(w + 0.14, 0.2, d + 0.14, 0.05, c.rock[0], { x, y: 0.08, z, shade: 0.2 });
        b.box(w, 0.06, d, '#8f6a48', { x, y: 0.2, z, shade: 0 });
        for (let i = 0; i < 5; i++) {
          b.cone(0.05, 0.16, '#6c9a56', { x: x - 0.56 + i * 0.28, y: 0.3, z, rz: 0.3 }, 4);
          b.cone(0.05, 0.16, '#7fb06a', { x: x - 0.5 + i * 0.28, y: 0.3, z, rz: -0.3 }, 4);
        }
      }
      b.box(0.5, 0.05, 0.9, c.stone, { x: 0.28, y: 0.02, z: 0.15, shade: 0 });
      // Roots follow the falling ground at the edge of the garden terrace.
      const ground = (x, z) => {
        const p = places.garden;
        return (
          H(p.x + x * Math.cos(ry) + z * Math.sin(ry), p.z + z * Math.cos(ry) - x * Math.sin(ry)) -
          H(p.x, p.z)
        );
      };
      const orchard = createGrove(THREE, b, ground);
      orchard.tree(-1.57, ground(-1.57, -0.97), -0.97, 1, 9, 1, true);
      if (level >= 1) {
        // Keep the cottage path visible as the garden fills in.
        orchard.tree(1.23, ground(1.23, -0.8), -0.8, 0.54, 2, 2);
        // 三葉草小徑: clover along the little path.
        for (let i = 0; i < 7; i++)
          clover(THREE, b, -1.3 + i * 0.24, 1.112 + 0.027 * Math.sin(i * 2), i);
      }
      if (level >= 2) {
        // Pitched glasshouse with planters, glazed panels and bronze ridge.
        const glow = level >= 3,
          gx = 0.95,
          gz = 0.25;
        conservatory(THREE, b, gx, gz);
        greenhouseGlass(THREE, textures, grp, gx, gz);
        if (glow)
          sprite(
            grp,
            textures.radial('glasshouse', 'rgba(255,233,173,.6)', 'rgba(255,233,173,0)'),
            gx,
            0.4,
            gz + 0.2,
            2.2,
          );
      }
      if (level >= 4) {
        // 繁花小島: a rose arch at the gate and a tree in full blossom.
        for (const z of [1.04, 1.174]) {
          b.torus(0.391, 0.03, '#284f3f', { x: 0.263, y: 0.522, z }, Math.PI);
          for (const sign of [-1, 1])
            b.cylinder(
              0.025,
              0.036,
              0.552,
              '#29554b',
              { x: 0.263 + 0.39 * sign, z, y: 0.26 },
              5,
              true,
            );
        }
        for (let i = 0; i <= 6; i++) {
          const a = (i * Math.PI) / 6;
          b.add(new THREE.IcosahedronGeometry(0.068), i % 2 ? '#ff8d90' : '#fff1d9', {
            x: 0.263 + Math.cos(a) * 0.39,
            y: 0.522 + Math.sin(a) * 0.39,
            z: 1.11,
          });
        }
        orchard.tree(0.2, ground(0.2, -1.05), -1.05, 0.95, 4, 3, true);
      }
      grp.add(orchard.build(materials.leaf));
      /* flowers: the same count the 2D garden draws, planted in the beds and borders */
      const flowers = [];
      const count = level * 5 + (decor === 'flowers' ? 7 : 1);
      for (let i = 0; i < count; i++) {
        const bed = i % 2,
          col = Math.floor(i / 2) % 6,
          row = Math.floor(i / 12);
        const x = -1.38 + col * 0.25 + (row % 2) * 0.1,
          z = (bed ? -0.3 : 0.55) + (row - 0.5) * 0.24 + (i % 3) * 0.03;
        const scale = 1.035 + 0.25 * Math.sin(i * 3.618) + 0.133 * row;
        flower(b, x, 0.223, z, FLOWERS[i % 5], scale);
        flowers.push([x, 0.223, z, scale, FLOWERS[i % 5], i]);
      }
      details(THREE, 'garden', grp, scenery, { level, flowers });
      if (decor === 'lantern') lantern(b, g, grp, 0.3, 0, -0.55, 1.0, 1.6);
      if (decor === 'stars')
        [
          [-1.0, 1.75, 0.2],
          [0.1, 2.05, -0.4],
          [1.1, 1.7, 0.5],
        ].forEach(([x, y, z], i) => {
          const star = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.11),
            new THREE.MeshBasicMaterial({ color: '#fff6be' }),
          );
          star.position.set(x, y, z);
          star.scale.y = 1.4;
          grp.add(star);
          sprite(
            grp,
            textures.radial('star', 'rgba(255,246,190,.5)', 'rgba(255,246,190,0)'),
            x,
            y,
            z,
            0.7,
          );
          // A slow bob; the stars glow steadily and never twinkle.
          gardenAnimated.push((t) => (star.position.y = y + Math.sin(t * 0.5 + i * 2) * 0.08));
        });
      if (watered)
        for (const [x, z] of [
          [-1.2, 0.55],
          [-0.7, -0.3],
          [-0.25, 0.55],
        ]) {
          s.cylinder(0.17, 0.17, 0.01, '#bfe7f2', { x, y: 0.235, z, sz: 0.7 }, 10);
          b.ball(0.04, '#7fc4d8', { x, y: 0.46, z, sy: 1.5 }, 5);
        }
    });
  }

  const visitSpot = (k) => {
    const x = places[k].x + VISIT[k][0],
      z = places[k].z + VISIT[k][1];
    return { x, y: H(x, z), z };
  };
  // The view leans a little towards the chosen place without losing the rest of the island.
  const focusOf = (k) => focusOffset(places[k], camera.aspect);

  function layout() {
    if (!snapshot) return;
    const t = now();
    if (companion) {
      const g = companion.group;
      if (walk && t < walk.start + walk.ms) {
        const p = clamp01((t - walk.start) / walk.ms),
          k = ease(p),
          x = walk.from.x + (walk.to.x - walk.from.x) * k,
          z = walk.from.z + (walk.to.z - walk.from.z) * k;
        g.position.set(x, H(x, z), z);
        companion.hop(Math.abs(Math.sin(p * Math.PI * walk.hops)) * 0.09);
        g.rotation.y = Math.max(
          -1.2,
          Math.min(1.2, Math.atan2(walk.to.x - walk.from.x, walk.to.z - walk.from.z)),
        );
      } else {
        const spot = visitSpot(snapshot.destination);
        g.position.set(spot.x, spot.y, spot.z);
        g.rotation.y = 0;
        companion.hop(0);
        walk = null;
      }
      footprint.value.set(g.position.x, g.position.z, g.scale.x);
    }
    const focus = focusOf(snapshot.destination);
    if (glide && t < glide.start + glide.ms) {
      const k = ease(clamp01((t - glide.start) / glide.ms));
      world.position.set(
        glide.from.x + (focus.x - glide.from.x) * k,
        0,
        glide.from.z + (focus.z - glide.from.z) * k,
      );
    } else {
      world.position.set(focus.x, 0, focus.z);
      glide = null;
    }
  }

  function update(snap) {
    const previous = snapshot;
    snapshot = { ...snap };
    if (!places) {
      places = Object.fromEntries(ORDER.map((k) => [k, destinationPosition(snap.destinations[k])]));
      terrain = createTerrain(places);
    }
    if (!land) {
      land = buildLand();
      prepareShadows(land);
      world.add(land);
      lampCount = lamps.length;
    }
    const previousGarden = garden;
    const wanted = JSON.stringify(snap.garden);
    if (wanted !== gardenKey) {
      if (garden) {
        world.remove(garden);
        disposeTree(garden, shared);
      }
      gardenKey = wanted;
      lamps.length = lampCount;
      garden = buildGarden(snap);
      buildings.garden = garden;
      prepareShadows(garden);
      world.add(garden);
    }
    if (
      !previous ||
      previous.inspect !== snap.inspect ||
      previous.destination !== snap.destination ||
      garden !== previousGarden
    ) {
      for (const [name, building] of Object.entries(buildings)) {
        for (const child of building.children) {
          if (child.userData.detail) child.visible = !!snap.inspect && name === snap.destination;
        }
      }
      sun.shadow.needsUpdate = true;
    }
    if (!companion || companion.signature !== petSignature(snap.pet)) {
      const at = companion ? companion.group.position.clone() : null;
      if (companion) {
        world.remove(companion.group);
        companion.dispose();
      }
      companion = createPet3D(THREE, snap.pet, {
        materials,
        textures,
        reducedMotion,
        miniature: true,
      });

      world.add(companion.group);
      if (at) companion.group.position.copy(at);
    }
    companion.group.scale.setScalar(snap.inspect ? 0.71 : 1.04);
    companion.setExpr(snap.pet.expr);
    if (!previous) lastTap = snap.tap.serial;
    if (lastTap !== snap.tap.serial) {
      lastTap = snap.tap.serial;
      ducks.tap(snap.tap.id, clock);
      if (snap.tap.complete) sky.wish(clock);
    }
    landKey = sky.update(snapshot, clock, 0);
    if (previous && previous.destination !== snap.destination && !reducedMotion && !snap.inspect) {
      // Stroll to the newly chosen place while the view glides after it (about 0.8s).
      const from = { x: companion.group.position.x, z: companion.group.position.z },
        to = visitSpot(snap.destination),
        length = Math.hypot(to.x - from.x, to.z - from.z);
      walk = {
        from,
        to,
        start: now(),
        ms: 500 + length * 150,
        hops: Math.max(2, Math.round(length * 1.3)),
      };
      glide = { from: { x: world.position.x, z: world.position.z }, start: now(), ms: 800 };
    } else if (snap.inspect || !previous || previous.destination !== snap.destination) {
      walk = null;
      glide = null;
    }
    for (const animate of animated) animate(clock);
    for (const animate of gardenAnimated) animate(clock);
    layout();
    requestRender();
  }

  // A second lens keeps the overview's camera, picking and orbit intact.
  const lens = camera.clone();
  const subject = new THREE.Vector3();
  const shots = {
    home: [0, 1.41, 0, 8.38, -0.247, 0.398],
    library: [0, 1.54, 0.085, 9.01, -0.045, 0.389],
    garden: [0, 0.565, 0.15, 6.54, -0.125, 0.627],
    lake: [2.36, 0.23, 1.48, 7.05, 0.218, 0.49],
    plaza: [0, 0.675, 0.04, 7.76, 0.221, 0.512],
  };
  const woodlandShots = {
    garden: [-0.95, 1.053, -0.73, 5.08, 0.018, 0.412],
    lake: [1.53, 1.16, -0.61, 4.47, 0.6, 0.42],
  };
  function closeCamera(yaw) {
    const k = snapshot.destination,
      p = places[k];
    const [x, y, z, distance, offset, angle] = (snapshot.woodland && woodlandShots[k]) || shots[k];
    subject.set(p.x + x, H(p.x, p.z) + y, p.z + z).add(world.position);
    const tilt = Math.atan2(
      camera.position.y - setup.target[1],
      Math.hypot(camera.position.x - setup.target[0], camera.position.z - setup.target[2]),
    );
    // The panoramic sky is painted on the lake. Ease the upper edge of the
    // frustum away from the plane's rim when looking up at the taller buildings.
    const raw = angle + tilt - THREE.MathUtils.degToRad(90 - setup.polar);
    const pitch = raw < 0.388 ? 0.388 - 0.018 * Math.tanh((0.388 - raw) / 0.018) : raw;
    const az = yaw + offset;
    const dist = distance * Math.max(1, (snapshot.woodland ? 1.39 : 1.14) / camera.aspect);
    lens.position
      .set(Math.sin(az) * Math.cos(pitch), Math.sin(pitch), Math.cos(az) * Math.cos(pitch))
      .multiplyScalar(dist)
      .add(subject);
    lens.aspect = camera.aspect;
    lens.updateProjectionMatrix();
    lens.lookAt(subject);
    return lens;
  }

  const raycaster = new THREE.Raycaster();

  return {
    scene,
    camera,
    cameraSetup: setup,
    frame(width, height) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      if (snapshot) layout();
      const spread = 2 * Math.tan((setup.fov * Math.PI) / 360);
      return {
        distance: Math.max(
          setup.needWidth / (spread * (width / height)),
          setup.needHeight / spread,
        ),
        target: setup.target,
      };
    },
    update,
    tick(dt) {
      clock += dt;
      landKey = sky.update(snapshot, clock, dt);
      for (const animate of animated) animate(clock);
      for (const animate of gardenAnimated) animate(clock);
      if (companion) companion.tick(clock);
      layout();
    },
    render(renderer) {
      if (!snapshot) return;
      const dx = camera.position.x - setup.target[0];
      const yaw = Math.atan2(dx, camera.position.z - setup.target[2]);
      const active = snapshot.inspect ? closeCamera(yaw) : camera;
      active.updateMatrixWorld();
      sky.view(camera.aspect, yaw, ducks.waterHorizon(active, world.position, yaw));
      powder.value = sky.cover() * 0.84;
      ducks.move(clock, yaw, sky.shadows);
      // Bake once per angle. The borrowed renderer must keep its normal settings
      // when we leave the map or export a photo.
      if (lastSun.distanceToSquared(sun.position) > 0.018 || !lastOrigin.equals(world.position)) {
        lastSun.copy(sun.position);
        lastOrigin.copy(world.position);
        sun.shadow.needsUpdate = true;
      }
      const map = renderer.shadowMap;
      const enabled = map.enabled,
        type = map.type;
      try {
        map.enabled = true;
        map.type = THREE.PCFSoftShadowMap;
        renderer.render(scene, active);
      } finally {
        map.enabled = enabled;
        map.type = type;
      }
    },
    // The DOM buttons are separate from the artwork. Render once just before
    // export because the shared WebGL drawing buffer is not preserved.
    postcard() {
      const renderer = ctx.renderer;
      const size = renderer.getSize(new THREE.Vector2());
      const ratio = renderer.getPixelRatio();
      try {
        const width = 1800;
        renderer.setPixelRatio(1);
        renderer.setSize(width, Math.round(width / camera.aspect), false);
        this.render(renderer);
        const image = renderer.domElement.toDataURL('image/png');
        if (!image.startsWith('data:image/png')) throw new Error('No image');
        return image;
      } finally {
        renderer.setPixelRatio(ratio);
        renderer.setSize(size.x, size.y, false);
        this.render(renderer);
        requestRender();
      }
    },
    busy() {
      const t = now();
      return !!((walk && t < walk.start + walk.ms) || (glide && t < glide.start + glide.ms));
    },
    ambient: () => true,
    // A click on a building counts as a click on its map stop.
    pick(ndc) {
      if (snapshot.inspect) return null;
      raycaster.setFromCamera(ndc, camera);
      let best = null,
        distance = Infinity;
      for (const k of ORDER) {
        const hits = buildings[k]
          ? raycaster.intersectObject(buildings[k], true).filter((h) => !h.object.isSprite)
          : [];
        if (hits.length && hits[0].distance < distance) {
          distance = hits[0].distance;
          best = k;
        }
      }
      return best && '[data-destination="' + best + '"]';
    },
    // Map stops float above their buildings.
    anchors: () =>
      places
        ? ORDER.map((k) => ({
            selector: '.map-stop[data-destination="' + k + '"]',
            kind: 'pin',
            x: places[k].x + world.position.x,
            y: H(places[k].x, places[k].z) + PIN_LIFT[k],
            z: places[k].z + world.position.z,
            size: 1,
          })).concat(ducks.anchors(world.position))
        : [],
    describe: () => ({
      time: landKey,
      inspect: !!snapshot?.inspect,
      sky: sky?.info(),
      destination: snapshot ? snapshot.destination : null,
      garden: snapshot ? snapshot.garden : null,
      flowers: snapshot
        ? snapshot.garden.level * 5 + (snapshot.garden.decor === 'flowers' ? 7 : 1)
        : 0,
      places: Object.fromEntries(
        Object.entries(places || {}).map(([k, p]) => [
          k,
          { x: +p.x.toFixed(2), y: +H(p.x, p.z).toFixed(2), z: +p.z.toFixed(2) },
        ]),
      ),
      visit: VISIT,
      companion: companion
        ? {
            x: +companion.group.position.x.toFixed(2),
            z: +companion.group.position.z.toFixed(2),
            sp: companion.species,
          }
        : null,
      // How far the view has glided towards the chosen place.
      pan: { x: +world.position.x.toFixed(2), z: +world.position.z.toFixed(2) },
      moving: !!(walk || glide),
    }),
    dispose() {
      if (companion) companion.dispose();
      if (garden) disposeTree(garden, shared);
      if (land) disposeTree(land, shared);
      for (const material of shared) material.dispose();
      sun.shadow.dispose();
      materials.ramp.dispose();

      new THREE.Sprite().geometry.dispose();
      textures.dispose();
      scene.fog = null;
      companion = garden = land = snapshot = null;
    },
  };
}

export { createScene, focusOffset, partitionUndersides };
