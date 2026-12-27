// Static miniatures use the island's coloured batches. Bevel only the silhouette
// of a tiny moulding, so the budget goes to joinery, tiles and other details.
export function workshop(THREE, b) {
  b.torus = (r, t, color, at, arc = Math.PI * 2) =>
    b.add(
      new THREE.TorusGeometry(
        r,
        t,
        5,
        Math.max(8, Math.ceil(((r > 0.45 ? 24 : 14) * arc) / (2 * Math.PI))),
        arc,
      ),
      color,
      at,
    );
  b.rbox = (w, h, d, r, color, at) => {
    if (Math.min(w, h, d) < 0.16) return b.box(w, h, d, color, at);
    const shape = new THREE.Shape(),
      a = w / 2,
      l = h / 2,
      k = Math.min(r, a * 0.88, l * 0.88);
    shape.moveTo(a - k, -l);
    shape.lineTo(a, -l + k);
    shape.lineTo(a, l - k);
    shape.lineTo(a - k, l);
    shape.lineTo(-a + k, l);
    shape.lineTo(-a, l - k);
    shape.lineTo(-a, -l + k);
    shape.lineTo(-a + k, -l);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false });
    return b.add(geo.translate(0, 0, -d / 2), color, at);
  };
  return b;
}

const oak = '#512e29',
  edge = '#7f4931',
  honey = '#bd7746',
  ivory = '#ffdfad',
  slate = '#18394b',
  brass = '#e5a352';
function gable(T, b, width, rise, depth, color, y, z = 0) {
  const s = new T.Shape();
  s.moveTo(-width / 2, 0);
  s.lineTo(width / 2, 0);
  s.lineTo(0, rise);
  s.closePath();
  b.add(new T.ExtrudeGeometry(s, { depth, bevelEnabled: false }), color, { y, z: z - depth / 2 });
}
function join(b, x1, y1, x2, y2, z, w, col = oak) {
  b.box(Math.hypot(x1 - x2, y1 - y2), w, w, col, {
    x: (x1 + x2) / 2,
    y: (y1 + y2) / 2,
    z,
    rz: Math.atan2(y2 - y1, x2 - x1),
  });
}
function pane(b, g, x, y, z, w, h, side = 0) {
  const at = { x, y, z, ry: side };
  b.within(at, (k) => {
    k.box(w + 0.13, h + 0.12, 0.08, oak, {});
    for (const s of [-1, 1]) {
      k.box(0.044, h + 0.08, 0.075, edge, { x: s * (w / 2 + 0.018), z: 0.061 });
      k.box(w + 0.22, 0.053, 0.155, honey, { y: s * (h / 2 + 0.053), z: 0.057 });
    }
    for (const i of [-1, 1]) k.box(0.019, h, 0.03, oak, { x: (i * w) / 6, z: 0.075 });
    k.box(w, 0.03, 0.03, oak, { y: 0.035, z: 0.075 });
  });
  g.within(at, (k) => k.box(w, h, 0.024, '#ffdc91', { z: 0.045 }));
}

// Interlocking clay shingles. A cambered top and exposed lip catch light
// separately. The back faces rest on the continuous dark roof deck.
function tile(T) {
  const p = [];
  const tri = (a, b, c) => p.push(...a, ...b, ...c);
  const a = [-0.5, 0, -0.5],
    b = [-0.5, 0, 0.5],
    c = [0.5, 0, 0.5],
    d = [0.5, 0, -0.5],
    m = [-0.51, 0.022, 0],
    n = [0.5, 0.012, 0];
  tri(a, m, n);
  tri(a, n, d);
  tri(m, b, c);
  tri(m, c, n);
  const e = [-0.5, -0.037, -0.5],
    f = [-0.5, -0.037, 0.5];
  tri(e, b, m);
  tri(e, f, b);
  tri(e, m, a);
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  geo.computeVertexNormals();
  return geo;
}
function roof(T, b, y, width, rise, depth, z, rows, cols) {
  const angle = Math.atan2(rise, width),
    len = Math.hypot(width, rise);
  const clay = ['#ad4831', '#bd5439', '#97342a', '#cc6843', '#a83b28', '#b7462c'];
  for (const side of [-1, 1]) {
    b.within(
      { x: (side * width) / 2, y: y + rise / 2, z, ry: side === 1 ? Math.PI : 0, rz: angle },
      (k) => {
        k.box(len + 0.09, 0.126, depth, oak, {});
        const span = depth / cols;
        for (let row = 0; row < rows; row++) {
          for (let i = 0; i < cols + (row % 2); i++) {
            const left = Math.max(0, i - (row % 2) / 2),
              right = Math.min(cols, i + 1 - (row % 2) / 2);
            k.add(tile(T), clay[(i * 7 + row * 3 + i * row + rows) % clay.length], {
              x: len * ((row + 0.5) / rows - 0.5),
              y: 0.109,
              z: span * ((left + right - cols) / 2),
              sx: (len / rows) * 1.06,
              sz: span * (right - left) * 0.985,
              rz: -0.093,
            });
          }
        }
        for (const dir of [-1, 1]) {
          k.box(len + 0.14, 0.17, 0.075, edge, { z: (dir * depth) / 2, y: 0.042 });
          k.box(len + 0.19, 0.038, 0.084, honey, { z: (dir * depth) / 2, y: 0.128 });
        }
        k.box(0.095, 0.16, depth + 0.12, oak, { x: -len * 0.5, y: 0.006 });
        for (let i = 0; i < cols; i += 2)
          k.box(0.28, 0.099, 0.092, edge, {
            x: -len * 0.5 + 0.057,
            y: -0.089,
            z: (i - cols / 2 + 0.5) * span,
          });
      },
    );
  }
  b.cylinder(0.091, 0.091, depth + 0.25, '#843329', { y: y + rise + 0.115, z, rx: Math.PI / 2 }, 9);
}
export function stairway(b, start, top, rise, n, base) {
  for (let i = 0; i < n; i++) {
    const level = top - i * rise,
      z = start + i * 0.183;
    b.box(0.82, base + level, 0.194, i % 2 ? '#ae9481' : '#b09b86', { y: (level - base) * 0.5, z });
    b.box(0.876, 0.043, 0.214, '#d8c3a5', { y: level, z: z + 0.016 });
  }
}
export function cottage(T, b, g) {
  // Lime plaster on a stone footing, with the ridge perpendicular to the lake.
  b.box(2.42, 0.2, 2.04, '#706264', { y: 0.08 });
  b.box(2.13, 1.25, 1.73, ivory, { y: 0.8 });
  gable(T, b, 2.14, 1.01, 1.73, ivory, 1.41);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++)
      b.rbox(0.44, 0.21, 0.25, 0.05, i % 2 ? '#aa9280' : '#c5ad8d', {
        x: (i - 2) * 0.46,
        z: side * 0.85,
        y: 0.206,
      });
    for (const x of [-1.034, -0.34, 0.34, 1.034])
      b.box(0.089, 1.19, 0.1, oak, { x, z: side * 0.88, y: 0.84 });
    for (const y of [0.32, 1.33]) b.box(2.27, 0.092, 0.105, edge, { y, z: side * 0.893 });
    for (const z of [-0.86, 0, 0.86])
      b.box(0.093, 1.15, 0.09, oak, { x: side * 1.065, y: 0.84, z });
    for (const y of [0.33, 1.32]) b.box(0.08, 0.087, 1.86, edge, { x: side * 1.075, y });
    for (const z of [-0.43, 0.43])
      pane(b, g, 1.086 * side, 0.893, z, 0.48, 0.56, (side * Math.PI) / 2);
    pane(b, g, 0.687 * side, 0.9, 0.89, 0.46, 0.6);
    join(b, 0.54 * side, 1.39, 0.54 * side, 1.9, 0.884, 0.068);
    join(b, 0.94 * side, 1.39, 0.54 * side, 1.72, 0.884, 0.053);
    join(b, 1.17 * side, 1.36, 0, 2.48, 0.91, 0.095);
    // Framed window boxes and individual trailing stems.
    b.box(0.62, 0.115, 0.2, edge, { x: 0.69 * side, y: 0.515, z: 0.995 });
    b.box(0.65, 0.034, 0.213, honey, { x: 0.69 * side, y: 0.566, z: 0.998 });
    for (let j = 0; j < 7; j++) {
      const x = 0.69 * side + (j - 3) * 0.083;
      b.add(new T.IcosahedronGeometry(0.08), j % 2 ? '#408159' : '#214e46', {
        x,
        y: 0.61,
        z: 1.055,
        sy: 0.84,
        sz: 0.8,
      });
      if (j % 2 === 0)
        b.add(new T.OctahedronGeometry(0.047), j === 2 ? '#ffba4e' : '#dc4355', {
          x,
          y: 0.657,
          z: 1.097,
        });
    }
  }
  roof(T, b, 1.215, 1.34, 1.28, 2.19, 0, 8, 11);
  // A centred rose light, brass tracery, crown and radial mullions.
  b.cylinder(0.347, 0.347, 0.103, oak, { y: 1.788, z: 0.912, rx: Math.PI / 2 }, 24);
  g.cylinder(0.293, 0.293, 0.024, '#ffe0a1', { y: 1.788, z: 0.968, rx: Math.PI / 2 }, 24);
  b.torus(0.306, 0.027, brass, { y: 1.788, z: 0.985 });
  b.torus(0.123, 0.018, edge, { y: 1.788, z: 0.995 });
  for (let i = 0; i < 6; i++)
    b.box(0.022, 0.58, 0.025, edge, { y: 1.788, z: 0.994, rz: (i * Math.PI) / 6 });
  b.cylinder(0.067, 0.067, 0.044, brass, { y: 1.788, z: 1.019, rx: Math.PI / 2 }, 12);
  // Recessed blue-green door with panels, brass hinges and an awning.
  b.box(0.62, 1, 0.106, oak, { y: 0.716, z: 0.901 });
  for (let i = -2; i <= 2; i++)
    b.box(0.093, 0.897, 0.048, i % 2 ? '#186064' : '#216c69', { x: i * 0.098, y: 0.69, z: 0.968 });
  for (const y of [0.315, 0.71, 1.079]) b.box(0.52, 0.04, 0.043, '#133e44', { y, z: 0.994 });
  for (const y of [0.42, 0.88]) b.box(0.14, 0.028, 0.048, brass, { x: -0.2, y, z: 1.009 });
  b.ball(0.045, brass, { x: 0.159, y: 0.669, z: 1.036 }, 6);
  b.box(0.93, 0.085, 0.493, slate, { y: 1.219, z: 1.077, rx: 0.24 });
  b.box(0.98, 0.041, 0.043, brass, { y: 1.177, z: 1.318 });
  for (const x of [-0.364, 0.364]) {
    b.box(0.086, 1.137, 0.086, oak, { x, y: 0.67, z: 1.218 });
    b.box(0.138, 0.22, 0.138, '#bd9f85', { x, y: 0.19, z: 1.218 });
    g.cylinder(0.059, 0.059, 0.171, '#ffdc86', { x, y: 1.008, z: 1.299 }, 8);
    for (const y of [0.91, 1.108]) b.box(0.149, 0.039, 0.119, slate, { x, y, z: 1.298 });
  }
  stairway(b, 1.125, 0.219, 0.098, 8, 0.8);
  // Projecting dormer on the visible roof slope.
  b.within({ x: -0.786, y: 1.71, z: 0.076, ry: -Math.PI / 2 }, (k) => {
    k.box(0.59, 0.463, 0.68, ivory, { z: -0.18, y: 0.187 });
    gable(T, k, 0.59, 0.297, 0.68, ivory, 0.417, -0.18);
    roof(T, k, 0.36, 0.374, 0.39, 0.875, -0.172, 3, 4);
  });
  pane(b, g, -0.96, 1.963, 0.076, 0.344, 0.251, -Math.PI / 2);
  for (let j = 0; j < 8; j++) {
    b.box(0.344, 0.156, 0.345, j % 2 ? '#a74b34' : '#7e3a32', {
      x: 0.62,
      y: 1.636 + j * 0.155,
      z: -0.32,
    });
    b.box(0.348, 0.019, 0.349, '#e2b589', { x: 0.62, y: 1.706 + j * 0.155, z: -0.32 });
  }
  b.box(0.46, 0.117, 0.462, oak, { x: 0.62, y: 2.783, z: -0.32 });
  b.box(0.407, 0.049, 0.406, brass, { x: 0.62, y: 2.85, z: -0.32 });
  b.box(0.3, 0.06, 0.29, '#3b2831', { x: 0.62, y: 2.88, z: -0.32 });
}

// Copper sheets, a recessed equatorial clock, clerestory lights and an articulated telescope.
export function observatory(T, b, g) {
  const ring = (r, h, y, color, n = 28) => b.cylinder(r, r, h, color, { y }, n, true);
  b.cylinder(1.16, 1.27, 0.36, '#7e7472', { y: 0.12, shade: 0.52 }, 24);
  b.cylinder(0.988, 1.053, 1.54, '#d8a970', { y: 1.014, shade: 0.32 }, 28, true);
  for (const [y, r, c] of [
    [0.3, 1.145, oak],
    [0.36, 1.09, brass],
    [0.94, 1.044, edge],
    [1.56, 1.052, oak],
    [1.62, 1.103, brass],
    [1.74, 1.158, slate],
    [1.8, 1.14, brass],
  ])
    ring(r, 0.074, y, c);
  for (let i = 0; i < 14; i++) {
    const a = (i * Math.PI) / 7;
    b.within({ ry: a }, (k) => {
      k.box(0.072, 1.3, 0.1, oak, { y: 0.993, z: 1.015 });
      k.box(0.122, 0.18, 0.145, edge, { y: 1.49, z: 1.032, rx: 0.37 });
    });
    if (i % 2 && i !== 1 && i !== 13) {
      const t = a + 0.205;
      b.within({ ry: t }, (k) => {
        k.box(0.294, 0.47, 0.1, slate, { y: 1.24, z: 0.991 });
        k.box(0.36, 0.047, 0.158, brass, { y: 1.004, z: 1.018 });
        k.box(0.028, 0.4, 0.049, oak, { y: 1.24, z: 1.071 });
      });
      g.within({ ry: t }, (k) => k.box(0.222, 0.366, 0.034, '#ffd988', { y: 1.24, z: 1.046 }));
    }
  }
  // The flared drum overlaps the timber cornice beneath the dome.
  b.cylinder(0.938, 1.185, 0.213, '#1a535e', { y: 1.846 }, 32, true);
  b.add(new T.SphereGeometry(0.96, 32, 9, 0, Math.PI * 2, 0, Math.PI / 2), '#247079', {
    y: 1.932,
    sy: 1.009,
    shade: 0.3,
  });
  for (const y of [0.0, 0.29, 0.56, 0.78]) {
    const r = 0.968 * Math.sqrt(1 - (y / 0.97) ** 2);
    ring(r, 0.026, 1.938 + y, '#123f4e', 32);
  }
  for (let i = 0; i < 6; i++)
    b.torus(0.974, 0.021, '#e7ad5d', { y: 1.924, ry: (i * Math.PI) / 6 + 0.1 }, Math.PI);
  b.cylinder(0.126, 0.222, 0.146, slate, { y: 2.901 }, 16);
  b.cylinder(0.026, 0.046, 0.34, brass, { y: 3.107 }, 8);
  b.ball(0.075, '#ffd583', { y: 3.28 }, 6);
  // Clock face, markers and hands proud of the plasterwork.
  const face = { y: 1.307, z: 1.079 };
  b.cylinder(0.369, 0.37, 0.144, oak, { ...face, rx: Math.PI / 2 }, 28);
  b.torus(0.342, 0.035, brass, { ...face, z: 1.16 });
  g.cylinder(0.314, 0.314, 0.02, '#ffdf9c', { ...face, z: 1.157, rx: Math.PI / 2 }, 32);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    b.box(0.018, i % 3 === 0 ? 0.078 : 0.042, 0.02, oak, {
      x: 0.263 * Math.sin(a),
      y: face.y + 0.263 * Math.cos(a),
      z: 1.174,
      rz: -a,
    });
  }
  for (const [a, l] of [
    [1.02, 0.157],
    [-0.61, 0.227],
  ]) {
    b.box(0.032, l, 0.031, slate, {
      x: -l * 0.5 * Math.sin(a),
      y: face.y + l * 0.5 * Math.cos(a),
      z: 1.194,
      rz: a,
    });
  }
  b.ball(0.041, brass, { y: face.y, z: 1.212 }, 6);
  // Tube axis is shared by the lens, hood and collar so they stay coaxial.
  const axis = { x: 0.69, y: 2.518, z: 0.58, ry: -0.684, rz: -1.16 };
  b.within(axis, (k) => {
    for (const [r, h, y, col] of [
      [0.243, 0.28, -0.156, oak],
      [0.187, 0.978, 0.301, slate],
      [0.204, 0.125, 0.098, brass],
      [0.197, 0.075, 0.516, brass],
      [0.239, 0.23, 0.798, edge],
      [0.245, 0.052, 0.919, brass],
    ]) {
      k.cylinder(r, r, h, col, { y }, 16);
    }
  });
  g.within(axis, (k) => k.cylinder(0.193, 0.193, 0.016, '#8fd6d9', { y: 0.951 }, 18));
}

// A worn river stone with a broad crown, not a regular polyhedron.
export function stone(T, b, x, y, z, s, i) {
  const geo = new T.IcosahedronGeometry(1, 0),
    p = geo.attributes.position;
  for (let j = 0; j < p.count; j++) {
    const u = p.getX(j),
      v = p.getY(j),
      w = p.getZ(j);
    const r = 1 + 0.147 * Math.sin(u * 4 + w * 5 + v * 2 + i * 3.1);
    p.setXYZ(j, u * r + 0.18 * v, Math.sign(v) * Math.pow(Math.abs(v), 0.68) * r, w * r);
  }
  b.add(geo, ['#777677', '#aea293', '#8f8780', '#ad9785', '#677477'][i % 5], {
    x,
    y,
    z,
    sx: s * (1.02 + (i % 4) * 0.11),
    sy: s * (0.71 + 0.1 * (i % 3)),
    sz: s * 0.96,
    ry: i * 1.39,
    shade: 0.57,
  });
}
export function pier(T, b, start) {
  const boards = ['#ab6a41', '#9b6141', '#be8155', '#925438', '#ac795b'];
  for (const z of [-0.57, 0.57]) b.box(2.18, 0.16, 0.136, oak, { x: start + 2.43, y: -0.14, z });
  b.box(1.8, 0.153, 0.4, oak, { x: start + 0.71, y: -0.14 });
  for (let i = 0; i < 17; i++) {
    const x = start + 0.011 + i * 0.205,
      length = i < 8 ? 0.9 : 1.73;
    b.box(0.197, 0.119, length + 0.043 * Math.sin(i * 5), boards[i % 5], {
      x,
      y: -0.024,
      ry: 0.011 * Math.sin(i * 7),
      shade: 0.42,
    });
    for (const z of [-1, 1])
      b.cylinder(0.016, 0.016, 0.014, '#513a33', { x, y: 0.04, z: z * (length * 0.5 - 0.118) }, 5);
    for (let j = 0; j < 2; j++)
      b.box(0.008, 0.003, 0.24 + (i % 4) * 0.034, edge, {
        x: x + 0.046 * (j ? 1 : -1),
        y: 0.036,
        z: length * 0.206 * Math.sin(i + 0.81 * j),
        ry: 0.033 * Math.cos(i * 3),
      });
  }
  for (const z of [-0.82, 0.82]) {
    for (const d of [1.62, 2.5, 3.4]) {
      const x = start + d;
      b.cylinder(0.079, 0.106, 1.061, oak, { x, y: -0.09, z, shade: 0.48 }, 9);
      b.cylinder(0.095, 0.095, 0.05, brass, { x, y: 0.425, z }, 9);
      for (let j = 0; j < 3; j++)
        b.cylinder(
          0.09,
          0.09,
          0.032,
          j % 2 ? honey : '#ecc893',
          { x, y: 0.235 + j * 0.033, z },
          8,
          true,
        );
    }
    for (const x0 of [1.62, 2.5]) {
      const p = [];
      for (let i = 0; i <= 5; i++)
        p.push(
          new T.Vector3(start + x0 + i * 0.178, 0.295 - 0.121 * Math.sin((i * Math.PI) / 5), z),
        );
      b.add(new T.TubeGeometry(new T.CatmullRomCurve3(p), 7, 0.022, 5, false), '#ecd2a0');
    }
  }
}

export function conservatory(T, b, s, x, z, lit) {
  const frame = '#26534c',
    pane = lit ? '#ffd981' : '#8cdfdc';
  const at = { x, z };
  b.within(at, (k) => {
    k.box(1.18, 0.16, 0.95, '#806b5e', { y: 0.08 });
    for (const dy of [0.188, 0.759]) k.box(1.16, 0.047, 0.908, frame, { y: dy });
    for (const side of [-1, 1]) k.box(1.163, 0.027, 0.034, frame, { y: 0.48, z: 0.435 * side });
    for (const side of [-1, 1]) {
      for (let i = 0; i <= 4; i++) {
        const dx = -0.55 + i * 0.275;
        k.box(0.037, 0.626, 0.034, frame, { x: dx, y: 0.48, z: 0.438 * side });
        k.box(0.036, 0.04, 0.568, frame, { x: dx, y: 0.937, z: 0.222 * side, rx: side * 0.632 });
      }
      for (const dz of [-0.19, 0.19])
        k.box(0.049, 0.593, 0.034, frame, { x: 0.564 * side, y: 0.476, z: dz });
      k.ball(0.049, brass, { x: 0.564 * side, y: 1.154 }, 5);
    }
    k.box(1.253, 0.067, 0.061, brass, { y: 1.109 });
    for (let i = 0; i < 4; i++) {
      const dx = i * 0.242 - 0.36;
      k.cylinder(0.109, 0.074, 0.146, '#b05a3b', { x: dx, y: 0.29, z: 0.2 }, 7);
      k.add(new T.IcosahedronGeometry(0.124), i % 2 ? '#64a237' : '#478256', {
        x: dx,
        y: 0.45,
        z: 0.19,
        sy: i % 2 ? 1.04 : 1.58,
      });
    }
  });
  s.within(at, (k) => {
    k.box(1.084, 0.579, 0.86, pane, { y: 0.472 });
    for (const side of [-1, 1])
      k.box(1.133, 0.017, 0.543, pane, { z: 0.217 * side, y: 0.924, rx: side * 0.632 });
  });
}

// Turned stonework with a copper lip, not a stack of unconnected disks.
export function basin(T, b, water) {
  const mould = [
    [0.04, 0],
    [0.936, 0],
    [0.936, 0.073],
    [0.886, 0.104],
    [0.862, 0.204],
    [0.924, 0.234],
    [0.923, 0.308],
    [0.785, 0.308],
    [0.774, 0.196],
    [0.14, 0.196],
  ];
  const stem = [
    [0.247, 0.24],
    [0.247, 0.333],
    [0.16, 0.36],
    [0.112, 0.63],
    [0.187, 0.745],
    [0.389, 0.836],
    [0.457, 0.918],
    [0.455, 0.984],
    [0.362, 0.984],
    [0.101, 0.89],
    [0.08, 1.186],
    [0.217, 1.252],
    [0.219, 1.34],
    [0.162, 1.34],
    [0.033, 1.29],
  ];
  for (const [profile, n] of [
    [mould, 24],
    [stem, 18],
  ]) {
    const pts = profile.map(([r, h]) => new T.Vector2(r, h));
    b.add(new T.LatheGeometry(pts, n), '#b8b9ad', { shade: 0.39 });
  }
  for (const [r, y] of [
    [0.925, 0.245],
    [0.455, 0.94],
    [0.219, 1.318],
    [0.119, 0.6],
  ])
    b.cylinder(r, r, 0.036, brass, { y }, 20, true);
  for (let j = 0; j < 6; j++) {
    const a = (j * Math.PI) / 3;
    for (const [y, start, end, drop] of [
      [1.356, 0.213, 0.353, 0.39],
      [0.982, 0.449, 0.707, 0.701],
    ]) {
      const points = [];
      for (let i = 0; i <= 6; i++) {
        const t = i / 6,
          r = start + (end - start) * t;
        points.push(
          new T.Vector3(r * Math.sin(a), y + 0.056 * t - (drop + 0.056) * t * t, r * Math.cos(a)),
        );
      }
      water.add(new T.TubeGeometry(new T.CatmullRomCurve3(points), 6, 0.018, 4, false), '#ccfaff');
    }
  }
}
