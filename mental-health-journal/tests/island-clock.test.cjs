const test = require('node:test');
const assert = require('node:assert/strict');
test('Toronto winter and summer time are independent of the device', async () => {
  const { localSky } = await import('../js/scene3d/island-clock.mjs');
  assert.deepEqual(localSky(new Date('2026-12-26T05:00Z')), { hour: 0, winter: true });
  assert.deepEqual(localSky(new Date('2026-07-01T17:30Z')), { hour: 13.5, winter: false });
});
test('the loop wraps without snapping and passes both twilights', async () => {
  const { skyHour, phase, shade } = await import('../js/scene3d/island-clock.mjs');
  assert.equal(skyHour('auto', 8, 10), 8);
  assert.equal(skyHour('cycle', 8, 96), 13);
  assert.equal(shade(0), shade(24));
  assert.equal(shade(6.25), 1);
  for (const mode of ['day', 'dusk', 'night']) assert.equal(phase(skyHour(mode, 0, 0)), mode);
  const level = (t) => shade(skyHour('cycle', 0, t / 10));
  for (let i = 0; i < 960; i++) assert.ok(Math.abs(level(i + 1) - level(i)) < 0.031);
});

test('duck targets stay inside the map at the limits of the orbit', async () => {
  const THREE = await import('../vendor/three/three.module.min.js');
  const { createScene, focusOffset } = await import('../js/scene3d/scenes/island.mjs');
  const { createDucks } = await import('../js/scene3d/scenes/island-ducks.mjs');
  const { destinationPosition, orbitPosition } = await import('../js/scene3d/layout.mjs');
  const { DESTINATIONS } = await import('../js/data/island.mjs');
  const { projectPoint } = await import('../js/scene3d/overlay.mjs');
  const scene = createScene({ THREE, reducedMotion: true });
  const birds = createDucks(THREE, new THREE.Group(), new THREE.MeshBasicMaterial());
  const shadows = Array.from({ length: 3 }, () => new THREE.Vector3());
  const { camera, cameraSetup } = scene;
  for (const [width, height] of [
    [288, 288],
    [343, 343],
    [560, 373],
    [720, 480],
    [1080, 720],
  ]) {
    const { distance } = scene.frame(width, height);
    const setup = { ...cameraSetup, distance };
    const margin = Math.max(22, width * 0.035);
    for (const yaw of [-25, -15, 0, 15, 25]) {
      for (const polar of [47, 55, 62]) {
        camera.position.set(...orbitPosition(setup, yaw, polar));
        camera.lookAt(...setup.target);
        camera.updateMatrixWorld();
        for (const place of Object.values(DESTINATIONS)) {
          const offset = focusOffset(destinationPosition(place), camera.aspect);
          for (let t = 0; t < 27; t += 0.5) {
            birds.move(t, (yaw * Math.PI) / 180, shadows);
            for (const [id, point] of birds.anchors(offset).entries()) {
              assert.equal(shadows[id].x + offset.x, point.x);
              assert.equal(shadows[id].y + offset.z, point.z);
              const { x, y } = projectPoint(THREE, camera, point, width, height);
              assert.ok(Math.min(x, width - x, y, height - y) >= margin, point.selector);
            }
          }
        }
      }
    }
  }
  scene.dispose();
});

test('manual lighting reaches its exact preset after a dropped frame or an interrupted fade', async () => {
  const THREE = await import('../vendor/three/three.module.min.js');
  const { createSky } = await import('../js/scene3d/scenes/island-sky.mjs');
  const sky = createSky(
    { THREE, reducedMotion: false, renderer: { getPixelRatio: () => 1 } },
    { canvasTexture: () => new THREE.Texture() },
    {},
    [],
    new THREE.HemisphereLight(),
    new THREE.DirectionalLight(),
  );
  function sample(mode, ms) {
    sky.update({ mode, cycleTime: () => ms, onPhase() {} }, ms / 1000, 0.01);
    return sky.info().light;
  }
  assert.equal(sample('day', 0), 0);
  assert.equal(sample('night', 100), 0);
  const mid = sample('night', 600);
  assert.ok(mid > 0 && mid < 2);
  assert.equal(sample('day', 600), mid);
  assert.equal(sample('day', 2100), 0);
  sample('night', 2500);
  assert.equal(sample('night', 4000), 2);
});

test('observatory hands follow Toronto civil time across both daylight saving changes', async (t) => {
  const THREE = await import('../vendor/three/three.module.min.js');
  const { instrument } = await import('../js/scene3d/scenes/island-details.mjs');
  const group = new THREE.Group();
  const ticks = [];
  const now = t.mock.method(Date, 'now');
  instrument(THREE, { canvasTexture: () => new THREE.Texture() }, group, ticks, {
    x: 0,
    y: 0,
    z: 0,
    ry: 0,
    rz: 0,
  });
  const [hour, minute] = group.children.filter((part) => part.geometry?.type === 'ExtrudeGeometry');
  for (const [utc, h, m] of [
    ['2026-03-08T06:59Z', 1, 59],
    ['2026-03-08T07:00Z', 3, 0],
    ['2026-11-01T05:59Z', 1, 59],
    ['2026-11-01T06:00Z', 1, 0],
    ['2026-12-27T21:15Z', 4, 15],
  ]) {
    now.mock.mockImplementation(() => Date.parse(utc));
    for (const tick of ticks) tick();
    assert.ok(Math.abs(hour.rotation.z + (Math.PI * (h + m / 60)) / 6) < 1e-8, utc);
    assert.ok(Math.abs(minute.rotation.z + (Math.PI * m) / 30) < 1e-8, utc);
  }
});

test('each stop has a single finite detail batch that can be hidden independently', async () => {
  const THREE = await import('../vendor/three/three.module.min.js');
  const { details } = await import('../js/scene3d/scenes/island-details.mjs');
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  for (const kind of ['home', 'library', 'lake', 'garden', 'plaza']) {
    const group = new THREE.Group();
    details(THREE, kind, group, material, { start: 0.6, level: 4, flowers: [] });
    assert.equal(group.children.length, 1, kind);
    const [batch] = group.children;
    assert.equal(batch.userData.detail, kind);
    const { position, normal, color } = batch.geometry.attributes;
    assert.ok(position.count > 0);
    for (const attribute of [position, normal, color]) {
      assert.equal(attribute.count, position.count, kind);
      assert.ok(attribute.array.every(Number.isFinite), kind);
    }
    batch.geometry.dispose();
  }
  material.dispose();
});

test('island companions preserve the face and save geometry even with a hat and backpack', async () => {
  const THREE = await import('../vendor/three/three.module.min.js');
  const { createMaterials } = await import('../js/scene3d/props.mjs');
  const { createPet3D } = await import('../js/scene3d/pet3d.mjs');
  const materials = createMaterials(THREE);
  const texture = new THREE.Texture();
  const textures = { face: () => texture, glyph: () => texture, radial: () => texture };
  for (const sp of ['cat', 'dog', 'cloud']) {
    const measure = (miniature) => {
      const pet = createPet3D(
        THREE,
        { sp, stage: 2, acc: 'beanie', trait: 'adv', shiny: true, expr: 'happy' },
        { materials, textures, miniature },
      );
      let triangles = 0,
        face;
      pet.group.traverse((part) => {
        if (!part.isMesh) return;
        const { index, attributes } = part.geometry;
        triangles += (index?.count ?? attributes.position.count) / 3;
        if (part.material.map === texture && part.geometry.type === 'SphereGeometry')
          face = attributes.position.array.slice();
      });
      pet.dispose();
      return { triangles, face };
    };
    const room = measure(false),
      map = measure(true);
    assert.ok(map.face?.length > 0);
    assert.deepEqual(map.face, room.face);
    assert.ok(map.triangles < 0.8 * room.triangles, sp);
    assert.ok(map.triangles < 6600, sp + ' ' + map.triangles);
  }
  for (const material of Object.values(materials)) material.dispose();
  texture.dispose();
});

test('the horizon clears the moving wake without bobbing as the ducks swim', async () => {
  const THREE = await import('../vendor/three/three.module.min.js');
  const { createDucks } = await import('../js/scene3d/scenes/island-ducks.mjs');
  const birds = createDucks(THREE, new THREE.Group(), new THREE.MeshBasicMaterial());
  const camera = new THREE.PerspectiveCamera(35, 1.5, 0.5, 220);
  const shadows = Array.from({ length: 3 }, () => new THREE.Vector3());
  const point = new THREE.Vector3(),
    origin = new THREE.Vector3();
  camera.position.set(8.55, 4.25, 11);
  camera.lookAt(8.55, 0.25, 4);
  camera.updateMatrixWorld();
  const horizon = birds.waterHorizon(camera, origin, 0);
  assert.ok(horizon > 0.79);
  for (let time = 0; time < 18; time += 0.25) {
    birds.move(time, 0, shadows);
    const { x, y } = shadows[1];
    point.set(x, -0.34, y).project(camera);
    assert.ok(point.y * 0.5 + 0.5 < horizon);
    assert.equal(birds.waterHorizon(camera, origin, 0), horizon);
  }
});

test('rigid scenery keeps hidden undersides in the shadow pass only', async () => {
  const THREE = await import('../vendor/three/three.module.min.js');
  const { partitionUndersides } = await import('../js/scene3d/scenes/island.mjs');
  const material = new THREE.MeshStandardMaterial();
  for (const y of [0, 3]) {
    const geometry = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = y;
    mesh.rotation.y = 0.34;
    mesh.updateMatrixWorld();
    partitionUndersides(THREE, mesh);
    if (y === 0) {
      assert.equal(geometry.drawRange.count, 30);
      mesh.onBeforeShadow();
      assert.equal(geometry.drawRange.count, 36);
      assert.deepEqual(
        [...geometry.index.array].sort((a, b) => a - b),
        Array.from({ length: 36 }, (_, i) => i),
      );
      mesh.onAfterShadow();
      assert.equal(geometry.drawRange.count, 30);
    } else assert.equal(geometry.index, null);
    geometry.dispose();
  }
  material.dispose();
});

test('groves keep seeded silhouettes, complete branch meshes and one leaf batch', async () => {
  const THREE = await import('../vendor/three/three.module.min.js');
  const { createBuilder } = await import('../js/scene3d/props.mjs');
  const { createGrove } = await import('../js/scene3d/scenes/island-trees.mjs');
  const material = new THREE.MeshLambertMaterial();
  function sample(seed) {
    const b = createBuilder(THREE);
    const grove = createGrove(THREE, b);
    for (let kind = 0; kind < 4; kind++) {
      grove.tree(kind * 4, 0, 0, 1, seed + kind, kind, kind % 2 === 1);
    }
    const canopy = grove.build(material);
    const wood = b.build(material);
    assert.equal(canopy.isMesh, true);
    assert.equal(canopy.children.length, 0);
    const leaf = canopy.geometry;
    for (const shape of [leaf, wood.geometry]) {
      const { position, normal, color } = shape.attributes;
      assert.ok(position.count > 0);
      assert.equal(normal.count, position.count);
      assert.equal(color.count, position.count);
      for (const attr of Object.values(shape.attributes))
        assert.ok(attr.array.every(Number.isFinite));
      for (let i = 0; i < normal.count; i++) {
        const n = new THREE.Vector3().fromBufferAttribute(normal, i);
        assert.ok(Math.abs(n.length() - 1) < 0.001);
      }
      shape.computeBoundingBox();
      assert.ok(shape.boundingBox.max.y > 1.6);
    }
    assert.ok(wood.geometry.boundingBox.min.y < 0);
    assert.equal(leaf.index.count % 3, 0);
    assert.ok(leaf.index.array.every((i) => i < leaf.attributes.position.count));
    const { uv, position } = leaf.attributes;
    assert.equal(uv.count, position.count);
    for (let i = 0; i < uv.count; i++) {
      assert.equal(Math.floor(4 * uv.getX(i)), Math.floor((position.getX(i) + 2) / 4));
      assert.ok(uv.getY(i) > 0 && uv.getY(i) < 1);
    }
    wood.geometry.dispose();
    leaf.dispose();
    return position.array;
  }
  const a = sample(7);
  assert.deepEqual(a, sample(7));
  assert.notDeepEqual(a, sample(8));
  material.dispose();
});
