// Details for the five close views. Keep the distant silhouettes in island-craft.
// Each inspection layer is one batch, independent of simulation and hit targets.
import { createBuilder } from '../props.mjs';
import { localSky } from '../island-clock.mjs';
import { rng } from '../../art/math.mjs';
const tau = Math.PI * 2,
  brass = '#e6aa56',
  gold = '#ffd686',
  ink = '#183845',
  wood = '#663829',
  leaf = '#358155',
  jade = '#12565c';
const shades = ['#234c3e', '#296747', '#4a9047', '#97b849', '#699540'];
const blooms = ['#e94951', '#ff8a64', '#fff6bc', '#ffb335', '#ff6383'];

// Petals and leaves fold about a raised central rib.
function blade(T, r, w, bend) {
  const geo = new T.BufferGeometry();
  const v = [
    0,
    0,
    0,
    -w,
    bend * 0.6,
    r * 0.46,
    0,
    bend * 0.36 + w * 0.57,
    r * 0.51,
    w,
    bend * 0.6,
    r * 0.46,
    0,
    bend,
    r,
  ];
  geo.setAttribute('position', new T.Float32BufferAttribute(v, 3));
  geo.setIndex([0, 1, 2, 0, 2, 3, 1, 4, 2, 2, 4, 3]);
  geo.computeVertexNormals();
  return geo;
}

// A low, variegated rosette. Outer blades curl down to meet the soil.
export function foliage(T, b, x, y, z, size, turn) {
  for (let i = 0; i < 9; i++) {
    const f = i < 6 ? 1 : 0.71;
    b.add(
      blade(T, 0.213 * size * f, 0.091 * size * f, -0.071 * size * f),
      shades[(i * 2 + Math.floor(turn * 13)) % 5],
      {
        x,
        y,
        z,
        ry: turn + i * 2.4,
        rx: i < 6 ? -0.55 - 0.16 * Math.sin(turn + i) : -1.19,
      },
    );
  }
}

// A folded pair of lobes per leaflet, including the small central notch.
export function clover(T, b, x, z, i) {
  const f = 0.89 + 0.18 * Math.sin(i * 3.81);
  for (let j = 0; j < 3; j++) {
    const pts = [],
      a = [0, 0.004, 0],
      c = [0, 0.014, 0.073];
    for (const s of [-1, 1]) {
      const l = [s * 0.053, 0.018, 0.056],
        p = [s * 0.05, 0.028, 0.099],
        q = [s * 0.021, 0.031, 0.121],
        v = [0, 0.019, 0.1];
      for (const [m, n] of [
        [a, l],
        [l, p],
        [p, q],
        [q, v],
      ])
        pts.push(...c, ...(s > 0 ? n : m), ...(s > 0 ? m : n));
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
    geo.computeVertexNormals();
    b.add(geo, ['#548f44', '#76b747', '#8bc756'][(i + j) % 3], {
      x,
      z,
      y: 0.027 + (i % 2) * 0.009,
      ry: j * 2.094 + i * 1.739,
      sx: f,
      sz: f,
      rx: -0.17 - 0.22 * Math.sin(i * 3 + j),
    });
  }
}
export function rosette(T, b, x, y, z, r, i) {
  const outer = i % 3 === 0 ? 7 : 6;
  for (let j = 0; j < outer; j++)
    b.add(blade(T, r, r * 0.51, r * 0.39), blooms[i % 5], {
      x,
      y,
      z,
      ry: (tau * j) / outer + i,
      rx: -0.19,
    });
  b.add(new T.IcosahedronGeometry(r * 0.34, 0), '#ffd260', { x, y: y + r * 0.39, z, sy: 0.85 });
}
function trail(T, b, x, y, z, n, s, seed) {
  const rnd = rng(seed);
  for (let i = 0; i < n; i++) {
    const bob = Math.sin(i * 1.9 + seed) * 0.038 * s;
    const px = x + s * (i - (n - 1) / 2) * 0.069,
      pz = z + bob,
      py = y + 0.042 * s * rnd();
    for (let j = 0; j < 4; j++) {
      const angle = tau * (j / 4 + 0.25 * rnd());
      b.add(
        blade(T, (0.099 + 0.051 * rnd()) * s, 0.053 * s, -0.045 * s),
        shades[(i + j + seed) % 5],
        { x: px, y: py, z: pz, ry: angle, rx: j === 0 ? 0.32 : -rnd() * 0.7 },
      );
    }
    if (i % 2 === 0) rosette(T, b, px, py + 0.037 * s, pz + 0.044 * s, 0.058 * s, i + seed);
    if (i % 4 === 1)
      for (let j = 0; j < 4; j++) {
        b.add(blade(T, 0.126 * s, 0.061 * s, -0.066 * s), shades[(j + seed) % 5], {
          x: px,
          y: py - 0.071 * j * s,
          z: pz + 0.076 * s,
          ry: (j % 2 ? 1 : -1) * 0.78,
          rx: 0.52,
        });
      }
  }
}
function disc(T, textures, parent, key, draw, r, x, y, z, axis) {
  const map = textures.canvasTexture('island:' + key, 512, 512, (g) => {
    g.translate(256, 256);
    draw(g);
  });
  const mesh = new T.Mesh(new T.CircleGeometry(r, 48), new T.MeshBasicMaterial({ map }));
  mesh.position.set(x, y, z);
  if (axis) {
    mesh.rotation.x = -Math.PI / 2;
    const tube = new T.Group();
    tube.position.set(axis.x, axis.y, axis.z);
    tube.rotation.set(0, axis.ry, axis.rz, 'YXZ');
    tube.add(mesh);
    parent.add(tube);
  } else parent.add(mesh);
  return mesh;
}
function circle(g, r, colour, width = 0) {
  g.beginPath();
  g.arc(0, 0, r, 0, tau);
  if (width) {
    g.strokeStyle = colour;
    g.lineWidth = width;
    g.stroke();
  } else {
    g.fillStyle = colour;
    g.fill();
  }
}
function dial(g) {
  const paper = g.createRadialGradient(-41, -64, 17, 0, 0, 255);
  paper.addColorStop(0, '#ffffe8');
  paper.addColorStop(0.7, '#ffecb8');
  paper.addColorStop(1, '#cc8a46');
  circle(g, 260, paper);
  for (const r of [246, 215, 145, 135, 62, 55])
    circle(g, r, r > 200 ? '#613b33' : '#cb8843', r === 246 ? 6 : 3);
  g.fillStyle = '#552723';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = 'bold 48px Georgia,serif';
  const digits = 'XII I II III IV V VI VII VIII IX X XI'.split(' ');
  for (let i = 0; i < 60; i++) {
    if (i % 5 === 0) {
      g.fillText(digits[i / 5], 0, -180, 80);
      g.fillRect(-4, -242, 8, 25);
    } else g.fillRect(-2, -238, 4, 13);
    g.rotate(tau / 60);
  }
  for (let i = 0; i < 16; i++) {
    const w = i % 2 ? 11 : 19;
    g.beginPath();
    g.moveTo(0, -(i % 2 ? 90 : 130));
    g.lineTo(w, 0);
    g.lineTo(-w, 0);
    g.closePath();
    g.fillStyle = i % 2 ? '#e5b660' : '#cf873a';
    g.fill();
    g.rotate(tau / 16);
  }
  circle(g, 35, '#173e4a');
  circle(g, 25, '#f4ca79');
}
function glass(g) {
  const grad = g.createLinearGradient(-48, -233, 100, 211);
  for (const [t, c] of [
    [0, '#294571'],
    [0.26, '#557cb2'],
    [0.52, '#90eeeb'],
    [0.58, '#2599a2'],
    [0.86, '#113a54'],
    [1, '#255775'],
  ])
    grad.addColorStop(t, c);
  circle(g, 260, grad);
  circle(g, 244, '#142e46', 24);
  circle(g, 225, '#8fced0', 4);
  for (let i = 0; i < 12; i++) {
    g.beginPath();
    g.ellipse(-82, -133, 98, 30, -0.47, 0, tau);
    g.fillStyle = '#e6ffff14';
    g.fill();
    g.scale(0.966, 0.966);
  }
  g.translate(95, -142);
  circle(g, 29, '#faffff');
  g.translate(40, 43);
  circle(g, 11, '#bafffa');
}

// The hands are separate solid parts, ticking on Toronto civil minutes.
export function instrument(T, textures, grp, animated, axis) {
  disc(T, textures, grp, 'lens', glass, 0.195, 0, 0.956, 0, axis);
  disc(T, textures, grp, 'clock', dial, 0.32, 0, 1.307, 1.169);
  function hand(length, w, z, colour) {
    const a = new T.Shape();
    a.moveTo(0, -0.053);
    a.lineTo(-w, -0.021);
    a.lineTo(-w * 0.49, length * 0.65);
    a.lineTo(-w, length * 0.76);
    a.lineTo(0, length);
    a.lineTo(w, length * 0.76);
    a.lineTo(w * 0.48, length * 0.65);
    a.lineTo(w, -0.021);
    a.closePath();
    const h = new T.Mesh(
      new T.ExtrudeGeometry(a, { depth: 0.008, bevelEnabled: false }),
      new T.MeshBasicMaterial({ color: colour }),
    );
    h.position.set(0, 1.307, z);
    grp.add(h);
    return h;
  }
  const hour = hand(0.164, 0.023, 1.179, '#222330'),
    minute = hand(0.259, 0.015, 1.195, '#652326');
  let last = -1;
  animated.push(() => {
    const key = Math.floor(Date.now() / 60000);
    if (last === key) return;
    last = key;
    const h = localSky(new Date(key * 60000)).hour;
    hour.rotation.z = (-tau * (h % 12)) / 12;
    minute.rotation.z = -tau * (h % 1);
  });
}
function arch(T, w, h, depth) {
  const outline = new T.Shape();
  outline.moveTo(-w / 2, 0);
  outline.lineTo(w / 2, 0);
  outline.lineTo(w / 2, h - w / 2);
  outline.absarc(0, h - w / 2, w / 2, 0, Math.PI, false);
  outline.closePath();
  return new T.ExtrudeGeometry(outline, { depth, curveSegments: 4, bevelEnabled: false });
}
export function gallery(T, b, g) {
  for (const a of [-0.685, 0.685, 1.11, -1.11]) {
    const at = { ry: a };
    b.within(at, (k) => {
      k.add(arch(T, 0.366, 0.814, 0.112), ink, { y: 0.662, z: 0.974 });
      k.box(0.407, 0.064, 0.194, brass, { y: 0.66, z: 1.057 });
      k.box(0.025, 0.699, 0.022, wood, { y: 1.061, z: 1.119 });
      for (const y of [0.959, 1.265]) k.box(0.286, 0.028, 0.02, wood, { y, z: 1.117 });
    });
    g.within(at, (k) => k.add(arch(T, 0.281, 0.694, 0.016), '#ffd37c', { y: 0.729, z: 1.09 }));
  }
  b.box(0.631, 0.696, 0.167, wood, { y: 0.623, z: 1.03 });
  for (const s of [-1, 1]) {
    b.box(0.232, 0.616, 0.046, jade, { x: s * 0.12, y: 0.61, z: 1.128 });
    b.box(0.168, 0.192, 0.017, '#207679', { x: s * 0.121, y: 0.481, z: 1.155 });
    for (const y of [0.347, 0.612, 0.864])
      b.box(0.216, 0.028, 0.026, brass, { x: s * 0.12, y, z: 1.154 });
  }
}
// The flag has a notched free edge and a moving fold anchored at the mast.
export function pennant(T, grp, animated) {
  const geo = new T.PlaneGeometry(1, 1, 16, 4);
  const pos = geo.attributes.position,
    uv = geo.attributes.uv;
  const colors = [];
  for (let j = 0; j < pos.count; j++) {
    const f = 1 - uv.getX(j),
      v = uv.getY(j);
    colors.push(...new T.Color(v === 0 || v === 1 ? '#ffb83e' : '#be183d').toArray());
    pos.setX(j, -f * 0.84 + 0.146 * Math.max(0, (f - 0.73) / 0.27) * (1 - 2 * Math.abs(v - 0.5)));
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  const flag = new T.Mesh(
    geo,
    new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.74 }),
  );
  flag.position.set(0, 3.139, 0);
  grp.add(flag);
  function wave(t) {
    for (let j = 0; j < pos.count; j++) {
      const f = 1 - uv.getX(j),
        a = f * 7 - t * 2.1;
      pos.setY(j, (uv.getY(j) - 0.5) * 0.203 + f * (0.053 * Math.sin(a) - 0.043));
      pos.setZ(j, 0.103 * f * Math.cos(a));
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }
  wave(0);
  animated.push(wave);
}
export function details(T, kind, grp, scenery, params = {}) {
  const b = createBuilder(T);
  b.shade = 0.21;
  if (kind === 'plaza') market(T, b);
  if (kind === 'home') veranda(T, b);
  if (kind === 'garden') potting(T, b, params);
  if (kind === 'lake') wharf(T, b, params.start);
  if (kind === 'library') {
    for (const r of [0.384, 0.325])
      b.add(new T.TorusGeometry(r, 0.013, 4, 36), gold, { y: 1.307, z: 1.159 });
    for (const sign of [-1, 1]) {
      b.ball(0.023, brass, { x: sign * 0.043, y: 0.674, z: 1.18 }, 5);
      b.within({ ry: sign * 0.796 }, (k) => {
        k.box(0.884, 0.127, 0.188, wood, { z: 1.049, y: 0.594 });
        k.box(0.91, 0.037, 0.194, brass, { z: 1.053, y: 0.642 });
        trail(T, k, 0, 0.668, 1.105, 13, 1, sign + 7);
      });
      for (let i = 0; i < 6; i++) {
        b.within({ ry: sign * (0.38 + i * 0.145) }, (k) => {
          k.cylinder(0.018, 0.034, 0.293, brass, { y: 0.421, z: 1.195 }, 5, true);
          k.ball(0.031, gold, { y: 0.587, z: 1.21 }, 4);
        });
      }
      for (let i = 0; i < 3; i++) {
        const z = 1.226 + i * 0.55,
          h = 0.293 - 0.404 * i;
        b.box(0.114, 0.395, 0.115, ink, { x: 0.435 * sign, z, y: h + 0.17 });
        b.box(0.137, 0.055, 0.137, brass, { x: 0.435 * sign, z, y: h + 0.376 });
        if (i < 2)
          b.box(0.042, 0.05, 0.703, wood, {
            x: 0.435 * sign,
            z: z + 0.275,
            y: h + 0.13,
            rx: 0.633,
          });
      }
    }
    for (let j = 0; j < 32; j++) {
      const a = (tau * j) / 32;
      b.add(new T.OctahedronGeometry(0.043), gold, {
        x: 1.158 * Math.sin(a),
        z: 1.158 * Math.cos(a),
        y: 1.74,
        sy: 1.41,
        ry: a,
      });
    }
  }
  if (!b.empty) {
    const mesh = b.build(scenery);
    mesh.userData.detail = kind;
    grp.add(mesh);
  }
}

// A clinker-built tender. Sections narrow towards the keel and curl up at the bow.
// Both faces of the gunwales are modelled, leaving the cockpit open.
export function tender(T, b) {
  const n = 10,
    point = (t, layer, side) => {
      const width = [0.48, 0.76, 0.96, 1, 1, 0.878, 0.85, 0.53][layer];
      const rise = [-0.404, -0.272, -0.15, -0.095, -0.04, -0.045, -0.143, -0.32][layer];
      return [
        t * 0.933,
        rise + 0.13 * t * t + 0.061 * t * t * t,
        side * width * 0.404 * Math.pow(Math.max(0.0001, 1 - t * t), 0.73) * (1 - 0.11 * t),
      ];
    };
  for (const sign of [-1, 1]) {
    for (let h = 0; h < 7; h++) {
      const geo = new T.BufferGeometry(),
        verts = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 2 - 1,
          c = ((i + 1) / n) * 2 - 1;
        const p = point(a, h, sign),
          q = point(c, h, sign),
          r = point(c, h + 1, sign),
          s = point(a, h + 1, sign);
        if (sign > 0) verts.push(...p, ...q, ...s, ...s, ...q, ...r);
        else verts.push(...p, ...s, ...q, ...s, ...r, ...q);
      }
      geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
      geo.computeVertexNormals();
      b.add(geo, [ink, '#1d7276', '#ffdf97', '#9a3c2b', '#c47942', '#e5a765', '#88503a'][h]);
    }
  }
  for (let i = -4; i <= 4; i++) {
    const t = i * 0.188;
    b.box(0.162, 0.052, 0.364 * (1 - t * t), i % 2 ? '#b46b38' : '#ce8548', {
      x: t,
      y: -0.304 + t * t * 0.185,
    });
  }
  for (const x of [-0.354, 0.293]) b.box(0.177, 0.058, 0.699, '#eeb86d', { x, y: -0.124 });
  for (const s of [-1, 1]) {
    b.within({ y: -0.06, ry: 0.247 * s }, (k) => {
      k.cylinder(0.016, 0.021, 1.063, wood, { x: -s * 0.024, rz: Math.PI / 2 }, 6);
      k.box(0.281, 0.025, 0.088, '#e4a758', { x: s * 0.598 });
      k.box(0.045, 0.027, 0.092, '#b04336', { x: s * 0.663 });
    });
  }
}
function wharf(T, b, start) {
  b.within({ x: start }, (k) => {
    // Cast iron bench ends, brass fasteners and a book left open on the seat.
    for (const s of [-1, 1]) {
      const x = 2.2 + s * 0.423;
      k.box(0.061, 0.041, 0.304, ink, { x, y: 0.54, z: -0.419 });
      k.box(0.049, 0.207, 0.045, ink, { x, y: 0.437, z: -0.302 });
      for (const h of [0.543, 0.627])
        k.cylinder(0.016, 0.016, 0.024, brass, { x, y: h, z: -0.546, rx: Math.PI / 2 }, 6);
      k.within({ x: 2.04 + 0.073 * s, y: 0.42, z: -0.381, rz: 0.17 * s, ry: -0.074 }, (m) => {
        m.box(0.149, 0.021, 0.215, '#8b342a', {});
        m.box(0.136, 0.034, 0.199, '#fff0ca', { y: 0.019 });
        for (let j = 0; j < 5; j++)
          m.box(0.092 - j * 0.004, 0.004, 0.006, '#ab7850', { y: 0.036, z: -0.055 + j * 0.023 });
      });
      // Two boxes of flowering thyme.
      const z = s * 0.592;
      k.cylinder(0.158, 0.143, 0.061, '#db8950', { x: 3.18, y: 0.227, z }, 10);
      trail(T, k, 3.18, 0.257, z, 5, 0.81, s + 6);
    }
    for (const y of [1.093, 1.332]) k.box(0.241, 0.038, 0.24, ink, { x: 3.67, y, z: 0.2 });
    for (const a of [-1, 1])
      for (const c of [-1, 1])
        k.box(0.018, 0.247, 0.018, ink, { x: 3.67 + 0.09 * a, z: 0.2 + 0.09 * c, y: 1.211 });
    for (const y of [0.158, 0.2, 1.4])
      k.cylinder(0.066, 0.066, 0.045, brass, { x: 3.25, y, z: 0.2 }, 8);
    k.box(0.294, 0.049, 0.047, wood, { x: 3.351, y: 1.331, z: 0.2, rz: 0.81 });
    for (const x of [1.62, 2.5, 3.4]) {
      for (const z of [-0.82, 0.82]) {
        k.cylinder(0.04, 0.046, 0.028, wood, { x, y: 0.456, z }, 8);
        k.cylinder(0.018, 0.018, 0.016, gold, { x, y: 0.474, z }, 6);
      }
    }
    // Four canvas bands wrapped over a toroidal cork float.
    k.within({ x: 2.57, y: 0.079, z: 1.045 }, (ring) => {
      ring.add(new T.TorusGeometry(0.217, 0.072, 8, 26), '#ed4530');
      for (let j = 0; j < 4; j++)
        ring.add(new T.TorusGeometry(0.217, 0.076, 8, 3, 0.438), '#fff5d9', {
          rz: (j * tau) / 4 + 0.56,
        });
      ring.add(new T.TorusGeometry(0.303, 0.011, 4, 24), '#d4ab6f');
    });
    // A striped bait bucket and a bent bamboo fishing rod.
    k.cylinder(0.133, 0.096, 0.233, '#146371', { x: 1.809, y: 0.151, z: 0.499 }, 12);
    for (const y of [0.08, 0.22, 0.271])
      k.cylinder(0.142, 0.142, 0.023, '#f8d586', { x: 1.809, y, z: 0.499 }, 12, true);
    k.cylinder(0.102, 0.102, 0.01, '#173e4a', { x: 1.809, y: 0.269, z: 0.499 }, 12);
    k.add(new T.TorusGeometry(0.131, 0.011, 5, 12, Math.PI), brass, {
      x: 1.809,
      y: 0.278,
      z: 0.499,
    });
    const arc = [
      [2.066, 0.08, 0.48],
      [2, 0.34, 0.856],
      [1.986, 1.012, 1.655],
      [1.956, 1.211, 2.051],
    ];
    k.add(
      new T.TubeGeometry(new T.CatmullRomCurve3(arc.map((p) => new T.Vector3(...p))), 13, 0.015, 6),
      '#d8a554',
    );
    k.cylinder(0.004, 0.004, 1.51, '#f4ead7', { x: 1.956, y: 0.45, z: 2.051 }, 4, true);
    k.ball(0.054, '#f05532', { x: 1.956, y: -0.282, z: 2.051, sy: 1.38 }, 6);
    k.cylinder(0.054, 0.054, 0.033, '#fff6d2', { x: 1.956, y: -0.272, z: 2.051 }, 8);
  });
}

// Climbing roses, a pierced ridge and a copper watering can. The greenhouse
// and arch unlock at exactly the same stages as their distant counterparts.
function potting(T, b, { level, flowers }) {
  const rand = rng(9021);
  for (const z of [-0.3, 0.55]) {
    for (let i = 0; i < 8; i++)
      b.box(0.194, 0.114, 0.098, i % 2 ? '#ae684e' : '#cc8060', {
        x: -1.452 + i * 0.2,
        y: 0.178,
        z: z + 0.362,
      });
    for (let i = 0; i < 4; i++)
      b.box(0.094, 0.105, 0.193, i % 2 ? '#a97e66' : '#c98d75', {
        x: -1.534,
        y: 0.177,
        z: z + 0.281 - i * 0.195,
      });
    for (let j = 0; j < 39; j++) {
      const x = -0.064 - rand() * 1.42;
      b.add(blade(T, 0.106 + rand() * 0.08, 0.039, -0.027), shades[j % 5], {
        x,
        y: 0.229,
        z: z + (rand() - 0.5) * 0.526,
        ry: j * 2.39,
        rx: -rand() * 1.38,
      });
    }
  }
  for (const [x, y, z, s, col, i] of flowers) {
    for (let j = 0; j < 5; j++)
      b.add(blade(T, 0.095 * s, 0.046 * s, 0.03 * s), col, {
        x,
        y: y + 0.218 * s,
        z,
        rx: 0.44,
        ry: i + (j * tau) / 5 + 0.39,
      });
  }
  if (level >= 2) {
    b.within({ x: 0.95, z: 0.25 }, (k) => {
      for (const side of [-1, 1]) {
        k.box(1.257, 0.045, 0.047, brass, { y: 0.777, z: side * 0.466 });
        k.box(0.026, 0.048, 0.829, brass, { x: side * 0.586, y: 0.739 });
        for (let j = 0; j < 4; j++)
          k.add(new T.TorusGeometry(0.125, 0.012, 4, 10, Math.PI), brass, {
            x: -0.411 + j * 0.274,
            y: 0.586,
            z: side * 0.461,
          });
        for (const dz of [-0.176, 0.176]) {
          k.box(0.023, 0.54, 0.042, brass, { x: side * 0.59, y: 0.468, z: dz });
          k.box(0.036, 0.032, 0.194, ink, { x: side * 0.59, y: 0.626, z: dz });
        }
      }
      for (let i = -3; i <= 3; i++) {
        k.add(new T.OctahedronGeometry(0.045), gold, {
          x: i * 0.142,
          y: 1.194,
          sy: 1.82,
          sz: 0.59,
        });
        k.box(0.018, 0.087, 0.015, wood, { x: i * 0.142, y: 1.152 });
      }
      // A little counter of potted basil and marigold.
      k.box(1.22, 0.044, 0.195, wood, { z: 0.524, y: 0.282 });
      for (let j = 0; j < 5; j++)
        k.cylinder(
          0.097,
          0.064,
          0.133,
          j % 2 ? '#ae5442' : '#bd7449',
          { x: (j - 2) * 0.225, y: 0.36, z: 0.55 },
          7,
        );
      trail(T, k, 0, 0.428, 0.547, 16, 0.929, 4);
    });
    b.within({ x: 1.263, y: 0.032, z: 1.245, ry: 0.49 }, (k) => {
      k.cylinder(0.114, 0.147, 0.196, '#36848a', { y: 0.13 }, 12);
      for (const y of [0.056, 0.207]) k.cylinder(0.143, 0.143, 0.014, brass, { y }, 12, true);
      k.add(new T.TorusGeometry(0.098, 0.013, 5, 11, Math.PI), jade, { y: 0.225 });
      k.cylinder(0.029, 0.047, 0.256, jade, { x: -0.211, y: 0.163, rz: 0.852 }, 6);
      k.cylinder(0.061, 0.036, 0.062, brass, { x: -0.321, y: 0.262, rz: 0.852 }, 8);
    });
  }
  if (level >= 4) {
    b.within({ x: 0.263, y: 0.522, z: 1.106 }, (k) => {
      for (let j = 0; j <= 16; j++) {
        const a = (j * Math.PI) / 16,
          x = Math.cos(a) * 0.391,
          y = Math.sin(a) * 0.391;
        k.box(0.036, 0.04, 0.198, leaf, { x, y, rz: a });
        for (let i = 0; i < 4; i++)
          k.add(blade(T, 0.143, 0.057, -0.024), shades[(j + i) % 5], {
            x,
            y,
            z: 0.056,
            rz: a - 1.57,
            ry: i * 1.5 + j,
            rx: -0.46,
          });
        if (j % 2 === 0)
          k.within({ x, y, z: 0.092, rx: 0.91 }, (t) =>
            rosette(T, t, 0, 0, 0, 0.083, j % 4 ? 4 : 2),
          );
      }
      for (const s of [-1, 1])
        for (let j = 1; j < 6; j++) {
          for (let i = 0; i < 3; i++)
            k.add(blade(T, 0.137, 0.065, -0.033), shades[(i + j) % 5], {
              x: 0.396 * s,
              y: -j * 0.088,
              z: 0.041,
              ry: i * 2.1 + j,
              rx: -0.06,
            });
          if (j % 2)
            k.within({ x: 0.392 * s, y: -j * 0.093, z: 0.099, rx: 0.79 }, (t) =>
              rosette(T, t, 0, 0, 0, 0.075, 4),
            );
        }
    });
  }
}
export function greenhouseGlass(T, textures, grp, x, z) {
  const map = textures.canvasTexture('island:glazing', 256, 256, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#e7ffffbe');
    grad.addColorStop(0.65, '#93dee849');
    grad.addColorStop(1, '#164b7122');
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = '#fffde485';
    g.rotate(0.476);
    for (let i = -1; i < 4; i++) {
      g.fillRect(i * 81 + 35, -142, 6, 450);
      g.fillRect(i * 81 + 48, -142, 2, 450);
    }
  });
  for (const side of [-1, 1]) {
    for (const roof of [true, false]) {
      const m = new T.Mesh(
        new T.PlaneGeometry(1.1, roof ? 0.536 : 0.543),
        new T.MeshBasicMaterial({
          map,
          transparent: true,
          depthWrite: false,
          side: T.DoubleSide,
          opacity: roof ? 0.9 : 0.7,
        }),
      );
      m.position.set(x, roof ? 0.932 : 0.466, z + side * (roof ? 0.226 : 0.442));
      if (roof) m.rotation.x = -side * 0.939;
      m.renderOrder = 3;
      grp.add(m);
    }
  }
}

export function roseWindow(T, textures, grp) {
  disc(
    T,
    textures,
    grp,
    'rose',
    (g) => {
      const lead = '#7a4629';
      circle(g, 260, '#ffdc84');
      circle(g, 232, '#fca242');
      circle(g, 208, '#348087');
      for (let i = 0; i < 12; i++) {
        g.rotate(tau / 12);
        g.beginPath();
        g.moveTo(0, -82);
        g.quadraticCurveTo(88, -146, 0, -221);
        g.quadraticCurveTo(-88, -146, 0, -82);
        g.fillStyle = i % 2 ? '#fff4ca' : '#ffe67d';
        g.fill();
        g.strokeStyle = lead;
        g.lineWidth = 6;
        g.stroke();
        g.beginPath();
        g.arc(0, -174, 13, 0, tau);
        g.fillStyle = i % 2 ? '#de5331' : '#ed9c39';
        g.fill();
      }
      circle(g, 107, '#fb9441');
      circle(g, 84, '#fff5c7');
      circle(g, 74, '#e5b854', 7);
    },
    0.293,
    0,
    1.788,
    0.981,
  );
}
function veranda(T, b) {
  // Copper gutter, straps and a rain chain feeding the barrel.
  b.cylinder(0.056, 0.056, 2.264, '#965234', { x: -1.401, y: 1.18, rx: Math.PI / 2 }, 9);
  for (const z of [-0.97, -0.48, 0.04, 0.57, 0.97])
    b.cylinder(0.062, 0.062, 0.049, brass, { x: -1.401, y: 1.18, z, rx: Math.PI / 2 }, 9, true);
  b.add(
    new T.TubeGeometry(
      new T.CatmullRomCurve3(
        [
          [-1.401, 1.18, 0.925],
          [-1.399, 1.031, 0.944],
          [-1.19, 0.915, 0.946],
          [-1.186, 0.49, 0.955],
        ].map((p) => new T.Vector3(...p)),
      ),
      8,
      0.038,
      7,
    ),
    '#884631',
  );
  for (const y of [0.141, 0.419])
    b.cylinder(0.171, 0.17, 0.037, ink, { x: -1.15, y, z: 0.95 }, 10, true);
  b.cylinder(0.147, 0.147, 0.02, '#507d79', { x: -1.15, y: 0.46, z: 0.95 }, 10);
  // Wall ivy growing up the corner and over the porch lintel.
  const rand = rng(7728);
  for (let j = 0; j < 57; j++) {
    const t = j / 57;
    const x = -1.063 + Math.max(0, t - 0.49) * 2.46 + 0.045 * Math.sin(j * 0.92);
    const y = 0.463 + Math.min(0.49, t) * 1.85 + 0.04 * Math.cos(j);
    for (let i = 0; i < 3; i++) {
      b.add(blade(T, 0.113 + rand() * 0.04, 0.063, -0.065), shades[Math.floor(rand() * 5)], {
        x,
        y,
        z: 0.969 + 0.04 * rand(),
        ry: -1.7 + rand() * 3,
        rx: rand() - 0.31,
      });
    }
    if (j % 7 === 0)
      b.within({ x, y, z: 1.012, rx: 0.81 }, (k) => rosette(T, k, 0, 0, 0, 0.066, j % 5));
  }
  for (const s of [-1, 1]) {
    trail(T, b, s * 0.685, 0.641, 1.058, 10, 0.926, s + 3);
    for (let j = 0; j < 6; j++)
      b.box(0.027, 0.106, 0.029, wood, { x: s * 0.685 + (j - 2.5) * 0.096, y: 0.512, z: 1.091 });
    for (let j = 0; j < 2; j++) {
      b.box(0.042, 0.114, 0.086, brass, { x: s * 0.685 + (j - 0.5) * 0.384, y: 0.491, z: 1.074 });
      b.box(0.043, 0.249, 0.043, wood, {
        x: s * 0.685 + (j - 0.5) * 0.384,
        y: 0.382,
        z: 1.007,
        rx: 0.62,
      });
    }
    for (const d of [-1, 1]) {
      b.box(0.012, 0.204, 0.012, ink, { x: s * 0.364 + d * 0.049, y: 1.008, z: 1.338 });
    }
    for (const h of [0.371, 0.817, 1.139])
      b.box(0.109, 0.038, 0.105, brass, { x: s * 0.364, y: h, z: 1.219 });
    b.box(0.064, 0.056, 0.233, wood, { x: s * 0.364, y: 1.085, z: 1.134, rx: 0.672 });
    b.box(1.851, 0.029, 0.048, brass, { x: s * 0.677, y: 1.896, z: 1.143, rz: -s * 0.762 });
  }
  // Braced metal awning with rolled seams.
  for (let i = -3; i <= 3; i++)
    b.box(0.016, 0.022, 0.489, i % 3 ? '#2a636a' : brass, {
      x: i * 0.143,
      y: 1.265,
      z: 1.086,
      rx: 0.24,
    });
  b.box(0.167, 0.054, 0.029, brass, { y: 0.604, z: 1.012 });
  b.box(0.127, 0.014, 0.016, ink, { y: 0.608, z: 1.032 });
  b.add(new T.TorusGeometry(0.094, 0.012, 5, 16), brass, { y: 0.89, z: 1.028 });
  b.cylinder(0.077, 0.077, 0.034, '#237584', { y: 0.89, z: 1.016, rx: Math.PI / 2 }, 16);
  for (let i = 0; i < 6; i++)
    b.add(new T.OctahedronGeometry(0.018), '#ffda85', {
      y: 0.89,
      z: 1.045,
      sy: 3.9,
      rz: (tau * i) / 6,
    });
  // Masonry joints are modelled only on visible brick courses.
  for (let j = 0; j < 5; j++)
    for (const side of [-1, 1]) {
      const y = 2.11 + 0.155 * j;
      b.box(0.014, 0.141, 0.012, '#e6b48f', {
        x: 0.62 + (j % 2 ? 0.07 : -0.043),
        y,
        z: -0.32 + side * 0.173,
      });
      b.box(0.012, 0.141, 0.014, '#e6b48f', {
        x: 0.62 + side * 0.173,
        y,
        z: -0.32 + (j % 2 ? 0.043 : -0.07),
      });
    }
}

// A tiled basin, with six falling streams on each tier. Rings start where
// each arc meets the water and expand on the same clock as the drops.
export function pools(T, group, animate, sky) {
  const time = { value: 0 },
    sun = { value: 1 };
  const shader = new T.ShaderMaterial({
    uniforms: { time, sun },
    vertexShader: `varying vec2 st;
  void main(){st=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 st;
  uniform float time,sun;
  void main(){
    float r=length(st);
    float a=atan(st.y,st.x+.00001);
    float spoke=floor((a-1.5707963)/1.0471976+.5)*1.0471976+1.5707963;
    float d=length(st-vec2(cos(spoke),sin(spoke))*.90);
    float wave=sin(63.*d-time*6.);
    float flow=sin(32.*r+time*1.7+sin(a*7.+time));
    float v=smoothstep(.965,1.,wave)*smoothstep(.63,.97,1.-d);
    vec2 q=st+.018*vec2(wave,flow);
    vec2 grout=abs(fract(q*6.)-.5);
    float tile=smoothstep(.426,.5,max(grout.x,grout.y));
    float sparkle=pow(max(0.,sin(q.x*32.+time)+sin(q.y*30.-time))*.5,8.);
    vec3 col=mix(vec3(.059,.30,.39),vec3(.146,.737,.769),smoothstep(.14,.54,r));
    col*=1.-.42*smoothstep(.78,1.,r);
    col+=vec3(.14,.23,.21)*(tile*.52+.22*wave+.21*flow)+vec3(.48,.66,.62)*(v+.58*sparkle);
    col=mix(col,vec3(.83,1.,1.),1.-smoothstep(.03,.125,d));
    gl_FragColor=vec4(col*sun,1.);
  }`,
  });
  for (const [r, y] of [
    [0.79, 0.286],
    [0.392, 0.97],
    [0.177, 1.341],
  ]) {
    const pool = new T.Mesh(new T.CircleGeometry(r, 28), shader);
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = y;
    group.add(pool);
  }
  const pts = new T.BufferGeometry(),
    arr = new Float32Array(36 * 3);
  pts.setAttribute('position', new T.BufferAttribute(arr, 3));
  const spray = new T.Points(
    pts,
    new T.PointsMaterial({
      color: '#e1fffe',
      size: 0.027,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    }),
  );
  spray.frustumCulled = false;
  group.add(spray);
  animate.push((t) => {
    time.value = t;
    sun.value = 1 - 0.24 * (sky.info().light || 0);
    for (let j = 0; j < 36; j++) {
      const lower = j % 2 === 0,
        f = (t * (lower ? 0.93 : 1.31) + j * 0.38197) % 1;
      const r = lower ? 0.449 + 0.258 * f : 0.213 + 0.14 * f,
        az = (Math.floor(j / 2) * tau) / 6;
      pts.attributes.position.setXYZ(
        j,
        r * Math.sin(az),
        (lower ? 0.982 : 1.356) + 0.056 * f - (lower ? 0.757 : 0.446) * f * f,
        r * Math.cos(az),
      );
    }
    pts.attributes.position.needsUpdate = true;
  });
}
function market(T, b) {
  for (let j = 0; j < 36; j++) {
    b.within({ ry: (j * tau) / 36 }, (k) => {
      k.box(0.155, 0.022, 0.152, j % 2 ? '#287986' : '#e6c084', { z: 0.855, y: 0.311 });
      k.box(0.158, 0.057, 0.018, j % 2 ? ink : jade, { z: 0.927, y: 0.272 });
      if (j % 2 === 0)
        k.add(new T.OctahedronGeometry(0.038), gold, { z: 0.938, y: 0.268, sy: 0.79, sz: 0.52 });
    });
  }
  for (const [r, y] of [
    [0.782, 0.328],
    [0.931, 0.326],
    [0.461, 0.976],
    [0.22, 1.336],
  ]) {
    b.add(new T.TorusGeometry(r, 0.018, 4, r > 0.7 ? 36 : 20), brass, { y, rx: tau / 4 });
  }
  for (let j = 0; j < 18; j++) {
    const a = (tau * j) / 18;
    b.within({ ry: a }, (k) => {
      k.add(new T.OctahedronGeometry(0.041), jade, { z: 0.456, y: 0.923, sy: 1.19 });
      for (let i = 0; i < 6; i++)
        k.add(blade(T, 0.113, 0.051, -0.047), shades[(i + j) % 5], {
          y: 0.067,
          z: 1.12,
          ry: i * 2.399 + j,
          rx: -0.89,
        });
      if (j % 2 === 0) rosette(T, k, 0.117, 0.125, 1.111, 0.072, j % 5);
    });
  }
  b.within({ x: 0.37, z: -1.52, ry: -0.3 }, (k) => {
    k.box(0.98, 0.057, 0.18, ink, { y: 0.17, z: 0.06 });
    for (const sign of [-1, 1])
      k.box(0.071, 1.017, 0.066, wood, { x: 0.448 * sign, y: 1.026, z: -0.15 });
    k.box(0.914, 0.362, 0.046, ink, { y: 0.987, z: -0.046 });
    for (const y of [0.827, 1.171]) k.box(0.972, 0.056, 0.078, brass, { y, z: -0.035 });
    for (let j = 0; j < 5; j++) {
      const x = (j - 2) * 0.153;
      k.within({ x, y: 0.989, z: -0.004, rz: (j - 2) * -0.127 }, (m) => {
        m.box(0.135, 0.196, 0.023, '#fff2ce', {});
        m.box(0.117, 0.173, 0.01, j % 2 ? '#287164' : '#b74741', { z: 0.015 });
        m.add(new T.OctahedronGeometry(0.041), gold, { z: 0.022, sy: 1.4, sz: 0.34 });
      });
    }

    // Three duck prizes perch on brass stands, like the family in the lake.
    for (let j = 0; j < 3; j++) {
      k.within({ x: (j - 1) * 0.25, y: 0.602, z: 0.126, ry: 0.41 - j * 0.21 }, (m) => {
        m.cylinder(0.074, 0.091, 0.047, wood, {}, 9);
        m.cylinder(0.086, 0.082, 0.02, brass, { y: 0.024 }, 9);
        const plumage = ['#ffc94a', '#fff1cf', '#7ac6cd'][j];
        m.ball(0.083, plumage, { y: 0.088, sy: 0.75, sz: 1.2 }, 6);
        m.ball(0.068, plumage, { y: 0.168, z: 0.046 }, 7);
        m.ball(0.039, '#ed7936', { y: 0.157, z: 0.112, sy: 0.415, sz: 1.26 }, 5);
        for (const sign of [-1, 1]) {
          m.add(new T.OctahedronGeometry(0.014), ink, { x: sign * 0.034, y: 0.183, z: 0.105 });
          m.ball(
            0.044,
            ['#ffa327', '#f7b18d', '#467690'][j],
            { x: sign * 0.067, y: 0.099, z: -0.009, sx: 0.54, sy: 0.79, sz: 1.57, rx: 0.19 },
            5,
          );
        }
      });
    }
    // Pleated paper shades with timber caps and a small tassel.
    for (const side of [-1, 1]) {
      k.within({ x: 0.515 * side, y: 1.064, z: 0.359 }, (m) => {
        m.cylinder(0.009, 0.009, 0.196, ink, { y: 0.237 }, 5, true);
        for (const s of [-1, 1]) {
          m.cylinder(
            s > 0 ? 0.068 : 0.106,
            s > 0 ? 0.106 : 0.068,
            0.122,
            '#df4e32',
            { y: s * 0.061 },
            10,
            true,
          );
          m.cylinder(0.066, 0.066, 0.036, wood, { y: s * 0.136 }, 9);
          m.cylinder(0.097, 0.097, 0.011, '#ffad56', { y: s * 0.044 }, 10, true);
        }
        m.cylinder(0.019, 0.034, 0.079, brass, { y: -0.19 }, 6);
      });
    }
    k.box(0.887, 0.158, 0.045, ink, { y: 0.324, z: 0.294 });
    k.box(0.924, 0.019, 0.048, brass, { y: 0.406, z: 0.295 });
    k.box(0.924, 0.019, 0.048, brass, { y: 0.24, z: 0.295 });
    for (let n = -3; n <= 3; n++)
      k.add(new T.OctahedronGeometry(n === 0 ? 0.067 : 0.038), n % 2 ? brass : '#f6e9b6', {
        x: n * 0.119,
        y: 0.326,
        z: 0.319,
        sz: 0.32,
      });
  });
}
