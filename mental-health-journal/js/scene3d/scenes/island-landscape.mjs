import { rng } from '../../art/math.mjs';

export function meadow(T, textures, terrain, places, nearPath, powder, frost) {
  const random = rng(8754);
  // One four-column atlas, with wildflowers painted amongst the grass blades.
  const grass = textures.canvasTexture('island:sedge', 768, 192, (g, w, h) => {
    for (let k = 0; k < 4; k++) {
      g.save();
      g.translate(192 * k, 0);
      for (let j = 0; j < 42; j++) {
        const x = 28 + random() * 136,
          dx = (random() - 0.5) * 49;
        const y = h - (0.29 + 0.51 * random()) * (1 - Math.abs(x / h - 0.5) * 1.31) * h;
        const grad = g.createLinearGradient(x, h, x, y);
        grad.addColorStop(0, '#487453');
        grad.addColorStop(0.67, j % 2 ? '#99b54d' : '#86a748');
        grad.addColorStop(1, j % 3 ? '#d5d86f' : '#bada6d');
        g.fillStyle = grad;
        g.beginPath();
        g.moveTo(x - 4, h);
        g.quadraticCurveTo(x - 1, h * 0.63, x + dx, y);
        g.quadraticCurveTo(x + 5, h * 0.69, x + 4, h);
        g.fill();
      }
      if (k !== 0)
        for (let j = 0; j < (k === 2 ? 4 : 6); j++) {
          const x = 27 + random() * 136,
            y = 13 + random() * 78;
          g.beginPath();
          g.moveTo(96 + (x - 96) * 0.72, 191);
          g.quadraticCurveTo(x + 11, y + 24, x, y);
          g.strokeStyle = '#547333';
          g.lineWidth = 3;
          g.stroke();
          for (let i = 0; i < 6; i++) {
            g.beginPath();
            const a = i * 1.047;
            g.ellipse(x + 6 * Math.sin(a), y + 4 * Math.cos(a), 5, 4, a, 0, 2 * Math.PI);
            g.fillStyle = ['', '#fefbec', '#c38bff', '#ffce47'][k];
            g.fill();
          }
          g.fillStyle = '#ffa52c';
          g.beginPath();
          g.arc(x, y, 3, 0, 2 * Math.PI);
          g.fill();
        }
      g.restore();
    }
  });
  const field = rng(6299);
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
      w = 0.134 + 0.193 * random(),
      h = 0.134 + 0.165 * random();
    const u = Math.sin(az) * w,
      v = Math.cos(az) * w,
      y = terrain.height(x, z) - 0.036;
    const base = pos.length / 3;
    const patch = Math.sin(4 * x + 2 * z) + Math.cos(5 * z - 3 * x);
    const k = field() < 0.052 + 0.25 * Math.max(0, patch - 0.6) ? 1 + (j % 3) : 0;
    const shade = new T.Color(k ? '#fffcd9' : '#e9f7cb').multiplyScalar(0.79 + field() * 0.36);
    for (const [a, b] of [
      [-1, 0],
      [1, 0],
      [1, 1],
      [-1, 1],
    ]) {
      pos.push(x + a * u + 0.024 * b, y + b * h, z + a * v + 0.021 * b);
      uv.push((k + (a + 1) * 0.497 + 0.003) * 0.25, b);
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
  const mat = new T.MeshLambertMaterial({ vertexColors: true, map: grass, alphaTest: 0.31 });
  frost(mat, powder);
  return new T.Mesh(geo, mat);
}
