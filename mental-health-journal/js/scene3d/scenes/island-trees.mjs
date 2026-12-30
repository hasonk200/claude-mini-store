// Painted sprays carry the individual leaves, needles, buds and blossoms.
// Main branches and the volumes between them are built in local 3D space.
import { rng } from '../../art/math.mjs';
const tau = 2 * Math.PI,
  golden = 2.39996323;
const palette = [
  ['#13312f', '#1b493e', '#28634f', '#387e5b', '#589665', '#7fba78', '#adc984'],
  ['#153b34', '#205442', '#367645', '#448655', '#60a04e', '#8ebd56', '#bcd970'],
  ['#6e2936', '#902634', '#ac3430', '#ce472a', '#e56229', '#fa9434', '#ffd166'],
  ['#803d4e', '#a94e61', '#c66b7a', '#e48397', '#ffacb7', '#ffd0c5', '#fff0df'],
];
function stroke(g, x, y, u, v, w, c) {
  g.beginPath();
  g.moveTo(x, y);
  g.quadraticCurveTo((x + u) * 0.5, 0.62 * y + 0.38 * v, u, v);
  g.lineWidth = w;
  g.strokeStyle = c;
  g.stroke();
}
function leaf(g, x, y, r, a, hue, i, type) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.scale(r, r);
  for (const sign of [-1, 1]) {
    g.save();
    g.scale(sign, 1);
    g.fillStyle = hue[sign > 0 ? i : i + 1];
    g.beginPath();
    g.moveTo(0, 0);
    if (type === 2) {
      for (const [u, v] of [
        [0.38, 0.01],
        [0.29, -0.146],
        [0.63, -0.36],
        [0.48, -0.39],
        [0.56, -0.63],
        [0.26, -0.45],
        [0.3, -0.81],
        [0.136, -0.735],
        [0, -1.15],
      ])
        g.lineTo(u, v);
    } else g.bezierCurveTo(0.47, -0.18, 0.29, -0.72, 0, -1.08);
    g.lineTo(0, 0);
    g.fill();
    g.restore();
  }
  stroke(g, 0, 0, 0, -0.86, 0.028, 'rgba(255,249,179,.38)');
  g.restore();
}
function blossom(g, x, y, r, a, hue, i) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.scale(r, r * 0.9);
  for (let j = 0; j < 5; j++) {
    g.rotate(tau / 5);
    g.fillStyle = hue[i + (j % 2)];
    g.beginPath();
    g.moveTo(0, 0.02);
    g.bezierCurveTo(-0.69, -0.46, -0.4, -1.2, -0.04, -0.84);
    g.bezierCurveTo(0.36, -1.24, 0.67, -0.42, 0, 0.02);
    g.fill();
    g.fillStyle = '#df7d88';
    g.beginPath();
    g.ellipse(0, -0.17, 0.078, 0.21, 0, 0, tau);
    g.fill();
  }
  g.fillStyle = '#ffc258';
  g.beginPath();
  g.arc(0, 0, 0.126, 0, tau);
  g.fill();
  g.restore();
}
function spray(g, type, rand) {
  const leaves = [],
    hue = palette[type];
  for (let j = 0; j < 10; j++) {
    const a = j * golden,
      sz = 0.71 + rand() * 0.29;
    const x = 256 + Math.sin(a) * 141 * sz,
      y = 260 + Math.cos(a) * 142 * sz;
    stroke(g, 255, 357, x, y, 5, '#70462b');
    for (let i = 0; i < 14; i++) {
      const f = 0.18 + 0.82 * rand();
      const xx = 255 + (x - 255) * f + 79 * (rand() - 0.5),
        yy = 252 + (y - 252) * f + 83 * (rand() - 0.5);
      const angle = Math.atan2(xx - 256, 256 - yy) + rand() * 1.92 - 0.96;
      const grade =
        0.16 + 0.45 * (1 - yy / 512) + 0.21 * f + 0.15 * rand() - 0.17 * Math.cos(a * 3);
      leaves.push([xx, yy, angle, grade, 30 + rand() * 28]);
    }
  }
  leaves.sort((a, b) => a[3] - b[3]);
  for (const [x, y, a, k, r] of leaves) {
    const i = Math.max(0, Math.min(5, Math.floor(k * 6.05)));
    leaf(g, x, y, r, a, hue, i, type);
    if (type === 3 && rand() < 0.67) {
      const n = Math.min(5, Math.floor(k * 5.3) + 1);
      blossom(
        g,
        x + Math.sin(a) * r * 0.51,
        y - Math.cos(a) * r * 0.51,
        r * (0.48 + 0.27 * rand()),
        a,
        hue,
        n,
      );
    }
  }
}
function spruce(g, rand) {
  const hue = palette[0];
  stroke(g, 255, 510, 261, 34, 8, '#514331');
  for (let j = 0; j < 31; j++) {
    const t = j / 31,
      s = j % 2 ? 1 : -1,
      x = 256 + 9 * Math.sin(8 * t),
      y = 502 - t * 414;
    const dx = s * (0.62 + rand() * 0.38) * (200 - 140 * t),
      dy = -(0.62 + rand() * 0.49) * (113 - 53 * t);
    stroke(g, x, y, x + dx, y + dy, 4, '#395b44');
    for (let k = 0; k < 12; k++) {
      const p = k / 12,
        u = x + dx * p,
        v = y + dy * p;
      const xx = s * (k % 2 ? 1 : -1) * (5 + rand() * 30) + dx * 0.17,
        yy = -28 - rand() * 41;
      const i = Math.min(5, Math.floor(1.7 * p + 1.55 * t + rand() * 1.65));
      stroke(g, u, v, u + xx, v + yy, 6, hue[i]);
      for (let l = 0; l < 8; l++) {
        const q = l / 8,
          a = u + xx * q,
          b = v + yy * q;
        g.fillStyle = hue[i + (l > 4 ? 1 : 0)];
        g.beginPath();
        g.moveTo(a - 4, b + 6);
        g.lineTo(a + xx * 0.34 + (l % 2 ? 1 : -1) * (8 + rand() * 12), b - 14 - rand() * 14);
        g.lineTo(a + 4, b + 6);
        g.fill();
      }
    }
  }
}
export function paintFoliage(g, w, h) {
  const rand = rng(629181);
  for (let i = 0; i < 8; i++) {
    g.save();
    g.translate(((i % 4) * w) / 4, (Math.floor(i / 4) * h) / 2);
    g.scale(w / 2048, h / 1024);
    g.beginPath();
    g.rect(4, 4, 504, 504);
    g.clip();
    if (i % 4 === 0) spruce(g, rand);
    else spray(g, i % 4, rand);
    g.restore();
  }
}

// Parallel rings sweep a tapered trunk through the bends and branch collars.
function limb(T, b, path, radii, sides, colour) {
  const points = [],
    indices = [];
  const p = new T.Vector3(),
    axis = new T.Vector3(),
    u = new T.Vector3(),
    v = new T.Vector3();
  const ref =
    Math.abs(path[0].x - path[path.length - 1].x) > 0.15
      ? new T.Vector3(0, 0, 1)
      : new T.Vector3(1, 0, 0);
  path.forEach((at, i) => {
    axis.subVectors(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)]).normalize();
    u.crossVectors(axis, ref).normalize();
    v.crossVectors(axis, u);
    for (let j = 0; j < sides; j++) {
      const a = (tau * j) / sides + i * 0.114,
        r = radii[i] * (1 + 0.087 * Math.sin(3 * a + i * 0.28));
      p.copy(at)
        .addScaledVector(u, r * Math.cos(a))
        .addScaledVector(v, r * Math.sin(a));
      points.push(p.x, p.y, p.z);
      if (i) {
        const c = (i - 1) * sides + j,
          d = (i - 1) * sides + ((j + 1) % sides);
        indices.push(c, d, c + sides, d, d + sides, c + sides);
      }
    }
  });
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  shape.setIndex(indices);
  shape.computeVertexNormals();
  b.add(shape, colour, { shade: 0.54 });
}
export function createGrove(T, b, ground) {
  const position = [],
    normal = [],
    uv = [],
    colour = [],
    index = [];
  const vec = (x, y, z) => new T.Vector3(x, y, z);
  const add = (p, x, y, z) => p.clone().add(vec(x, y, z));
  function fan(p, q, side, kind, variant, tone, dir, lit, arch = 0) {
    const first = position.length / 3,
      x = kind * 0.25,
      y = variant * 0.5;
    // Bend the longest spruce sprays so they also read in profile.
    const steps = arch ? 2 : 1;
    for (let row = 0; row <= steps; row++) {
      const t = row / steps;
      for (const d of [-1, 1]) {
        const coord = p.clone().lerp(q, t).addScaledVector(side, d);
        if (row === 1 && arch) coord.y += arch;
        position.push(coord.x, coord.y, coord.z);
        const n = dir
          .clone()
          .addScaledVector(side, d * 0.93)
          .normalize();
        normal.push(n.x, n.y, n.z);
        uv.push(x + (d === 1 ? 0.249 : 0.001), 1 - y - 0.498 + t * 0.496);
        const k = lit * (0.79 + 0.4 * t);
        colour.push(tone.r * k, tone.g * k, tone.b * k);
      }
      if (row) {
        const k = first + 2 * (row - 1);
        index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      }
    }
  }
  function tree(x, y, z, s, seed, kind, hero = false) {
    const rand = rng(35197 + seed * 37581),
      fir = kind === 0,
      pink = kind === 3;
    // Open-grown spruces stay broad, while their taller neighbours have narrow spires.
    const height = fir ? [1.01, 1.125, 0.89, 0.82, 1.06, 0.93][seed % 6] : 1;
    const at = (dx, dy, dz) => vec(x + dx * s, y + dy * s * height, z + dz * s);
    const bark = fir ? '#755140' : pink ? '#75433c' : '#795135';
    const turn = rand() * tau,
      lean = (rand() - 0.5) * (fir ? 0.136 : 0.34);
    const foot = at(0, -0.152, 0),
      knee = at(-lean * 0.43, 0.28, 0.044),
      fork = at(lean * 0.38, 0.61, -0.007);
    const crown = at(lean, fir ? 1.92 : 1.37, -0.074),
      radius = (fir ? 0.071 : 0.108) * s;
    limb(
      T,
      b,
      [foot, knee, fork, crown],
      [radius * 1.67, radius, radius * 0.82, 0.017 * s],
      fir ? 4 : hero ? 8 : 5,
      bark,
    );
    for (let j = 0; j < (hero ? 6 : 2); j++) {
      const a = turn + j * golden;
      const end = at(0.255 * Math.sin(a), -0.085, 0.255 * Math.cos(a));
      if (ground) end.y = Math.min(end.y, ground(end.x, end.z) - 0.036 * s);
      const root = at(-lean * 0.27, 0.183, 0.022);
      if (hero) {
        const bend = root.clone().lerp(end, 0.64);
        bend.x += 0.034 * s * Math.cos(a);
        bend.z -= 0.034 * s * Math.sin(a);
        limb(T, b, [root, bend, end], [radius * 0.78, radius * 0.46, s * 0.011], 5, bark);
      } else limb(T, b, [root, end], [radius * 0.64, s * 0.019], 3, bark);
    }
    if (fir) {
      const tone = new T.Color(['#edf7ed', '#c3e9f4', '#f7ffe3', '#ffedc2'][seed % 4]);
      const spread = (0.87 + 0.31 * rand()) / Math.sqrt(height);
      for (let layer = 0; layer < 9; layer++) {
        const f = layer / 9,
          n = layer < 5 ? 7 : 6;
        for (let i = 0; i < n; i++) {
          const a = turn + layer * golden + (tau * i) / n + rand() * 0.39;
          const l = (0.63 - 0.56 * f) * spread * (0.79 + rand() * 0.41);
          const dx = Math.sin(a),
            dz = Math.cos(a),
            h = 0.56 + 1.26 * f + 0.108 * rand();
          const p = at((lean * h) / 2, h, -h * 0.035),
            q = add(p, dx * l * s, (f * 0.39 - 0.206 + rand() * 0.157) * s, dz * l * s);
          const side = vec(dz, (rand() - 0.5) * 1.18, -dx)
            .normalize()
            .multiplyScalar(l * s * (0.49 + 0.24 * f));
          fan(
            p,
            q,
            side,
            0,
            i % 2,
            tone,
            vec(dx * 0.69, 0.66, dz * 0.69),
            0.59 + 0.64 * f + rand() * 0.3,
            layer % 2 === 1 && s > 0.62 ? l * s * (0.13 - f * 0.27) : 0,
          );
          // A second spray rises off the bough. It fills out the crown in profile.
          if (s > 0.62 && layer >= 3 && layer <= 7) {
            const roll = i % 2 ? 0.42 : -0.42;
            const cross = vec(dz * roll, 1, -dx * roll).multiplyScalar(0.37 * l * s);
            const tip = p.clone().lerp(q, 0.89);
            tip.y += 0.05 * s;
            fan(p, tip, cross, 0, (i + 1) % 2, tone, vec(dx, 0.58, dz), 0.57 + 0.61 * f);
          }
        }
      }
      for (let i = 0; i < 4; i++) {
        const a = i * golden;
        fan(
          at(lean, 1.64, -0.063),
          at(lean + 0.051 * Math.cos(a), 2.126, -0.05 + 0.06 * Math.sin(a)),
          vec(Math.cos(a) * 0.083 * s, 0, Math.sin(a) * 0.083 * s),
          0,
          i % 2,
          tone,
          vec(0.4, 0.85, 0.46),
          1.34,
        );
      }
      return;
    }
    let shades = ['#ffe7ac', '#ffdadd', '#fff5dc'];
    if (kind === 1) shades = ['#e2f6ef', '#fbffce', '#fff6bf', '#ccf1fb'];
    if (pink) shades = ['#fff5ec', '#ffd9e6'];
    const tone = new T.Color(shades[seed % shades.length]);
    const wide = (pink ? 1.09 : 1) * (0.92 + 0.16 * rand()),
      groups = hero ? 9 : s < 0.53 ? 5 : 7;
    for (let j = 0; j < groups; j++) {
      const f = j / (groups - 1),
        a = turn + golden * j + rand() * 0.3;
      const dx = Math.sin(a),
        dz = Math.cos(a);
      const reach = (0.621 - 0.403 * f * f) * wide * (0.82 + 0.31 * rand());
      const rise = (hero ? 1.015 : 0.945) + 0.604 * f + rand() * 0.148;
      const from = fork.clone().lerp(crown, 0.62 * f),
        tip = at(dx * reach + lean, rise, dz * reach);
      const joint = from.clone().lerp(tip, 0.53);
      joint.y -= 0.085 * s;
      if (hero) joint.add(vec(dz, 0, -dx).multiplyScalar(0.093 * s * Math.cos(4 * a)));
      limb(T, b, [from, joint, tip], [0.054 * s, 0.038 * s, 0.012 * s], hero ? 5 : 3, bark);
      const base = (hero ? 0.296 : 0.34) + rand() * 0.087;
      for (let sign of [-1, 1]) {
        const k = add(
          joint,
          (dx * 0.08 + dz * sign * 0.18) * s,
          0.234 * s,
          (dz * 0.08 - dx * sign * 0.18) * s,
        );
        if (hero) {
          const spur = add(
            k,
            (dx + dz * sign) * s * 0.112,
            0.092 * s,
            (dz - dx * sign) * s * 0.112,
          );
          limb(T, b, [joint, k, spur], [0.031 * s, 0.018 * s, 0.006 * s], 4, bark);
        }
        fan(
          joint,
          add(k, dx * 0.15 * s, 0.187 * s, dz * 0.15 * s),
          vec(dz, 0.19, -dx).multiplyScalar(0.295 * s),
          kind,
          j % 2,
          tone,
          vec(dx, 0.51, dz),
          0.75 + f * 0.38,
        );
      }
      // Tangents to a half ellipsoid at each fork, leaving sky between the boughs.
      const n = hero ? 10 : 6;
      for (let i = 0; i < n; i++) {
        const angle = a + i * golden,
          l = base * s * (0.83 + 0.25 * rand());
        const ux = Math.sin(angle),
          uz = Math.cos(angle),
          h = (i + 0.4) / n;
        const offset = 0.69 * Math.sqrt(1 - h * h);
        const mid = add(tip, ux * l * offset, (h - 0.24) * l * 1.045, uz * l * offset);
        const right = vec(uz, (rand() - 0.5) * 0.5, -ux)
          .normalize()
          .multiplyScalar(0.94 * l);
        const up = vec(-ux * (0.34 + 0.77 * h), 0.98 - h, -uz * (0.34 + 0.77 * h))
          .normalize()
          .multiplyScalar(l * 0.834);
        const light = 0.515 + f * 0.39 + 0.37 * h + 0.17 * rand();
        fan(
          mid.clone().sub(up),
          mid.clone().add(up),
          right,
          kind,
          i % 2,
          tone,
          vec(0.48 * ux + 0.24 * dx, 0.42 + 0.66 * h, 0.48 * uz + 0.24 * dz),
          light,
        );
      }
    }
  }
  function build(material) {
    const geo = new T.BufferGeometry();
    for (const [name, data, size] of [
      ['position', position, 3],
      ['normal', normal, 3],
      ['uv', uv, 2],
      ['color', colour, 3],
    ])
      geo.setAttribute(name, new T.Float32BufferAttribute(data, size));
    geo.setIndex(index);
    const mesh = new T.Mesh(geo, material);
    mesh.name = 'Island foliage';
    return mesh;
  }
  return { tree, build };
}
