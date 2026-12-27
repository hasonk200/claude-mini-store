import { rng } from '../../art/math.mjs';

// Multiple folded leaves per card, with a central vein and shaded underside.
export function canopy(g, w, h) {
  const random = rng(349);
  g.translate(w / 2, h / 2);
  for (let i = 0; i < 30; i++) {
    g.save();
    const a = i * 2.4;
    g.rotate(a);
    g.translate(0, i < 20 ? 21 * random() : 4 * random());
    g.rotate((random() - 0.5) * 1.32);
    const len = (i < 20 ? 32 : 24) * (1 + 0.3 * random());
    for (const side of [-1, 1]) {
      const v = Math.floor(164 + random() * 43 + (side === 1 ? 28 : 0) + (i >= 20 ? 16 : 0));
      g.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')';
      g.beginPath();
      g.moveTo(0, 0);
      g.bezierCurveTo(side * 13, 4, side * 11, len * 0.57, 0, len);
      g.lineTo(0, 0);
      g.fill();
    }
    g.restore();
  }
}

// Forked, drooping skirts, staggered around the trunk to break the cone silhouette.
export function fir(T, b, x, y, z, s, turn, palette) {
  const size = s * (0.88 + 0.14 * Math.cos(turn * 5));
  b.cylinder(0.039 * s, 0.099 * s, 0.87 * s, '#604034', { x, y: y + 0.4 * s, z }, 6);
  for (let i = 0; i < 4; i++) {
    const r = (0.53 - i * 0.092) * size;
    const p = [];
    const vertex = (j, f, h) => {
      const angle = (j * Math.PI) / 6 + turn + i * 0.78;
      const d = r * f * (1 + 0.098 * Math.sin(j * 5 + turn));
      return [Math.sin(angle) * d, (j % 2 === 0 ? 0 : 0.095 * f) + h, Math.cos(angle) * d];
    };
    for (let j = 0; j < 12; j++) {
      const a = vertex(j, 1, 0),
        c = vertex(j + 1, 1, 0),
        d = vertex(j, 0.54, 0.162),
        e = vertex(j + 1, 0.54, 0.162);
      p.push(...a, ...c, ...e, ...a, ...e, ...d, ...d, ...e, 0, 0.724, 0);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    geo.computeVertexNormals();
    b.add(geo, palette[Math.max(i - 1, 0)], {
      x,
      y: y + (0.31 + i * 0.363) * s,
      z,
      sy: s,
      shade: 0.49,
    });
  }
}

export function meadow(T, textures, terrain, places, nearPath, powder, frost) {
  const random = rng(8754);
  const grass = textures.canvasTexture('island:sedge', 256, 128, (g, w, h) => {
    for (let j = 0; j < 96; j++) {
      const x = random() * w,
        dx = (random() - 0.5) * 41;
      const y = h - (0.4 + 0.64 * random()) * (1 - Math.abs(x / w - 0.5) * 0.82) * h;
      const grad = g.createLinearGradient(x, h, x, y);
      grad.addColorStop(0, '#879867');
      grad.addColorStop(1, j % 4 ? '#ffffda' : '#cac17b');
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(x - 5, h);
      g.quadraticCurveTo(x - 2, h * 0.63, x + dx, y);
      g.quadraticCurveTo(x + 6, h * 0.73, x + 5, h);
      g.fill();
    }
  });
  const pos = [],
    norm = [],
    cols = [],
    uv = [],
    indices = [];
  for (let j = 0; j < 2750 && indices.length < 5100; j++) {
    const x = (random() - 0.5) * 12,
      z = (random() - 0.5) * 12;
    if (!terrain.onLand(x, z, 0.18) || nearPath(x, z, 0.32) || terrain.slope(x, z) > 0.72) continue;
    if (
      Object.values(places).some(
        (p) => Math.hypot(x - p.x, z - p.z) < (p === places.plaza ? 1.88 : 1.32),
      )
    )
      continue;
    const az = (random() - 0.5) * 1.84 + Math.PI / 2,
      w = 0.064 + 0.092 * random(),
      h = 0.085 + 0.112 * random();
    const u = Math.sin(az) * w,
      v = Math.cos(az) * w,
      y = terrain.height(x, z) - 0.036;
    const base = pos.length / 3;
    const shade = new T.Color(['#93ac61', '#b1bc5c', '#7baf58', '#adbf69', '#91a357'][j % 5]);
    for (const [a, b] of [
      [-1, 0],
      [1, 0],
      [1, 1],
      [-1, 1],
    ]) {
      pos.push(x + a * u + 0.024 * b, y + b * h, z + a * v + 0.021 * b);
      uv.push((a + 1) * 0.5, b);
      norm.push(0, 1, 0);
      cols.push(shade.r, shade.g, shade.b);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const geo = new T.BufferGeometry();
  for (const [name, a, n] of [
    ['position', pos, 3],
    ['normal', norm, 3],
    ['uv', uv, 2],
    ['color', cols, 3],
  ])
    geo.setAttribute(name, new T.Float32BufferAttribute(a, n));
  geo.setIndex(indices);
  const mat = new T.MeshLambertMaterial({ vertexColors: true, map: grass, alphaTest: 0.38 });
  frost(mat, powder);
  return new T.Mesh(geo, mat);
}
