import { createBuilder } from '../props.mjs';

// A single batched mesh and wake per bird. Stay on the near side when orbiting.
function createDucks(THREE, land, material) {
  const birds = [
    [-8.19, -1.6, '#fff6df', '#fff6df', '#dfd1be'],
    [8.55, -2.45, '#b87b47', '#278579', '#665952'],
    [-6.72, 4.35, '#ffba32', '#ffda4e', '#f49621'],
  ].map(([x, z, body, head, wing], i) => {
    const b = createBuilder(THREE);
    b.ball(0.42, body, { y: 0.16, sy: 0.75, sz: 1.36 }, 9);
    b.ball(0.32, head, { y: 0.56, z: 0.25 }, 9);
    b.ball(0.19, '#ff8421', { y: 0.51, z: 0.56, sy: 0.42, sz: 0.92 }, 6);
    b.cone(0.19, 0.4, body, { y: 0.32, z: -0.49, rx: -1 }, 6);
    for (const side of [-1, 1]) {
      b.ball(0.054, '#1c182a', { x: side * 0.21, y: 0.63, z: 0.479 }, 5);
      b.ball(0.21, wing, { x: side * 0.34, y: 0.2, sy: 0.79, sz: 1.62, rx: 0.24 }, 6);
    }
    const duck = b.build(material);
    const wake = new THREE.Mesh(
      new THREE.RingGeometry(0.66, 0.693, 26),
      new THREE.MeshBasicMaterial({ color: '#cafbff', transparent: true, depthWrite: false }),
    );
    wake.rotation.x = -Math.PI / 2;
    land.add(duck, wake);
    return { x, z, duck, wake, side: i === 1 ? -1 : 1, tapped: -Infinity };
  });
  function move(t, yaw, shadows) {
    const a = Math.cos(yaw),
      b = Math.sin(yaw);
    birds.forEach(({ x, z, duck, wake, side, tapped }, i) => {
      const u = x + 0.32 * Math.sin(t * 0.45 + i),
        v = z + 0.23 * Math.cos(t * 0.74 + i);
      const jump = Math.max(0, 1 - (t - tapped) / 1.1),
        arc = Math.sin(Math.PI * jump);
      const h = -0.29 + arc * 0.58 + 0.028 * Math.sin(3 * t + i);
      duck.position.set(u * a + v * b, h, v * a - u * b);
      shadows[i].set(duck.position.x, duck.position.z, arc);
      const turn = 0.84 + 0.32 * Math.sin(t * 0.79 + i) + jump * 2 * Math.PI;
      duck.rotation.set(-0.24 * arc, yaw + side * turn, 0.05 * Math.sin(t * 2 + i));
      wake.position.copy(duck.position);
      wake.position.y = -0.326;
      const spread = jump > 0 ? 1 - jump : (0.3 * t + i * 0.4) % 1;
      wake.scale.setScalar(0.83 + spread * 0.88);
      wake.material.opacity = (1 - spread) * 0.76;
    });
  }
  // Keep the skyline beyond the swimming area. Use the centre of each route
  // with room for its wake, so a bird swimming or jumping never moves the sky.
  const point = new THREE.Vector3();
  function waterHorizon(camera, offset, yaw) {
    const a = Math.cos(yaw),
      b = Math.sin(yaw);
    let horizon = 0.79;
    for (const { x, z } of birds) {
      point
        .set(x * a + z * b, -0.34, z * a - x * b)
        .add(offset)
        .project(camera);
      if (point.z < -1 || point.z > 1) continue;
      const visible = 1 - THREE.MathUtils.smoothstep(Math.abs(point.x), 1.18, 1.55);
      const edge = point.y * 0.5 + 0.5 + 0.044;
      horizon = Math.max(horizon, 0.79 + visible * (edge - 0.79));
    }
    return Math.min(1.08, horizon);
  }
  return {
    waterHorizon,
    move,
    tap: (id, t) => (birds[id].tapped = t),
    anchors: (offset) =>
      birds.map(({ duck }, i) => ({
        selector: '[data-duck="' + i + '"]',
        kind: 'pin',
        x: duck.position.x + offset.x,
        y: duck.position.y + 0.35,
        z: duck.position.z + offset.z,
        size: 1,
      })),
  };
}
export { createDucks };
