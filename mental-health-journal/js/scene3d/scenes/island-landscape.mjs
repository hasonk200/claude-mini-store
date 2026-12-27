import { rng } from '../../art/math.mjs';

// Multiple folded leaves per card, with a central vein and shaded underside.
export function canopy(g, w, h) {
  const random = rng(349);
  g.translate(w / 2, h / 2);
  for (let i = 0; i < 48; i++) {
    g.save();
    const a = i * 2.4;
    g.rotate(a);
    g.translate(0, i < 31 ? 30 * random() : 4 * random());
    g.rotate((random() - 0.5) * 1.32);
    const len = (i < 31 ? 25 : 19) * (1 + 0.3 * random());
    for (const side of [-1, 1]) {
      const v = Math.floor(154 + random() * 57 + (side === 1 ? 28 : 0) + (i >= 20 ? 16 : 0));
      g.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')';
      g.beginPath();
      g.moveTo(0, 0);
      g.bezierCurveTo(side * 11, 4, side * 10, len * 0.57, 0, len);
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

// The cutout sprigs sit on staggered whorls around the solid, shaded core.
export function branches(T, textures, trees, H, powder, frost) {
  const map = textures.canvasTexture('island:sprig', 256, 256, (g) => {
    const random = rng(4503);
    function stem(x, y, dx, dy, r, c) {
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(x - r, y);
      g.quadraticCurveTo(x + dx * 0.62 - r, y + dy * 0.53, x + dx, y + dy);
      g.quadraticCurveTo(x + dx * 0.58 + r, y + dy * 0.56, x + r, y);
      g.closePath();
      g.fill();
    }
    stem(128, 0, 0, 253, 12, '#80918a');
    for (let j = 0; j < 21; j++) {
      const y = 2 + j * 9.8,
        w = 87 * (1 - j / 26);
      for (const d of [-1, 1]) {
        const x = 128 + 5 * d,
          dx = d * w * (0.72 + random() * 0.44),
          dy = w * 0.56 + 22;
        stem(x, y, dx, dy, 14, '#849081');
        for (let i = 0; i < 13; i++) {
          const v = i / 13,
            c = 128 + Math.floor(v * 35 + random() * 76);
          stem(
            x + dx * v,
            y + dy * v,
            d * (random() - 0.23) * 38,
            14 + random() * 30,
            5 + random() * 6,
            'rgb(' + c + ',' + c + ',' + c + ')',
          );
        }
      }
    }
  });
  const pos = [],
    uv = [],
    normal = [],
    colour = [],
    index = [];
  const random = rng(925);
  for (const { evergreen, tint, x, z, s } of trees) {
    if (!evergreen) continue;
    const base = H(x, z);
    for (let i = 0; i < 4; i++) {
      const n = 6 - (i % 2);
      for (let j = 0; j < n; j++) {
        const a = (j * 2 * Math.PI) / n + i * 0.811 + tint,
          rx = Math.cos(a),
          rz = Math.sin(a);
        const length = (0.62 - i * 0.089) * s * (0.94 + random() * 0.24);
        const u = pos.length / 3,
          c = new T.Color(['#225a4e', '#2c6b57', '#388259', '#57a476'][i]);
        const drop = (0.5 + random() * 0.133) * s;
        for (const [edge, t] of [
          [-1, 0],
          [1, 0],
          [-1, 1],
          [1, 1],
        ]) {
          const w = length * (t ? 0.71 : 0.39) * edge;
          const radius = length * (0.032 + 0.99 * t);
          pos.push(
            x + rx * radius - rz * w,
            base + (0.84 + i * 0.353) * s - drop * t + edge * 0.022 * s,
            z + rz * radius + rx * w,
          );
          normal.push(0.42 * rx, 0.875, 0.42 * rz);
          uv.push((edge + 1) / 2, 1 - t);
          colour.push(c.r, c.g, c.b);
        }
        index.push(u, u + 1, u + 2, u + 2, u + 1, u + 3);
      }
    }
  }
  const geo = new T.BufferGeometry();
  for (const [name, data, n] of [
    ['position', pos, 3],
    ['normal', normal, 3],
    ['uv', uv, 2],
    ['color', colour, 3],
  ])
    geo.setAttribute(name, new T.Float32BufferAttribute(data, n));
  geo.setIndex(index);
  const mat = new T.MeshLambertMaterial({
    vertexColors: true,
    map,
    alphaTest: 0.41,
    side: T.DoubleSide,
  });
  frost(mat, powder);
  return new T.Mesh(geo, mat);
}
