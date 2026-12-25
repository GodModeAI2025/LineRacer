import * as T from './lib/three.module.min.js';
import { HALF, PAD_HALF, rng } from './track.js?v=2.1';
import { plantPalms } from './palms.js';
import * as paint from './paint.js';

const basic = (options) => new T.MeshBasicMaterial({ side: T.DoubleSide, ...options });
const box = new T.BoxGeometry();
const matrix = new T.Matrix4(),
  axis = new T.Quaternion(),
  scale = new T.Vector3(),
  yAxis = new T.Vector3(0, 1, 0);
export function createCity(scene, track, asphalt) {
  const { at, length: LENGTH, point, pads, tunnel, bounds } = track;
  const rand = rng('city' + track.level);
  plantPalms(scene, track, rand);
  // Group static road ribbons by material and send each group in one draw.
  const ribbons = new Map();
  function quad(mat, p0, p1, p2, p3, v0 = 0, v1 = 1) {
    if (!ribbons.has(mat)) ribbons.set(mat, { verts: [], uv: [], indices: [] });
    const batch = ribbons.get(mat),
      o = batch.verts.length / 3;
    for (const p of [p0, p1, p2, p3]) batch.verts.push(p.x, p.y, p.z);
    batch.uv.push(0, v0, 1, v0, 0, v1, 1, v1);
    batch.indices.push(o, o + 1, o + 2, o + 1, o + 2, o + 3);
  }
  function strip(mat, x1, h1, x2, h2, start = 0, end = LENGTH, repeat = 1, segment = 3) {
    let a = point(start, x1, h1),
      b = point(start, x2, h2);
    for (let d = start; d < end; d += segment) {
      const next = Math.min(d + segment, end);
      const c = point(next, x1, h1),
        e = point(next, x2, h2);
      quad(mat, a, b, c, e, (d - start) / repeat, (next - start) / repeat);
      a = c;
      b = e;
    }
  }
  const batches = new Map();
  function cube(mat, pos, w, h, l, yaw = 0) {
    if (!batches.has(mat)) batches.set(mat, []);
    axis.setFromAxisAngle(yAxis, yaw);
    matrix.compose(pos, axis, scale.set(w, h, l));
    batches.get(mat).push(matrix.clone());
  }
  function block(mat, d, x, y, w, h, l) {
    const f = at(d);
    cube(mat, point(d, x, y), w, h, l, -Math.atan2(f.rz, f.rx));
  }
  const steel = basic({ color: 0x1b2239 }),
    edge = basic({ color: 0x514056 }),
    black = basic({ color: 0x0b1325 }),
    hot = basic({ color: 0xff2356 }),
    white = basic({ color: 0xffe8fd }),
    cyan = basic({ color: 0x4af9ff }),
    violet = basic({ color: 0x805cff }),
    red = basic({ color: 0xb4232c });
  strip(asphalt, -HALF, 0, HALF, 0, 0, LENGTH, 20);
  strip(black, -HALF, -1, HALF, -1);
  const railTex = paint.texture(64, 256, (c, w, h) => {
    c.fillStyle = '#192439';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#323046';
    c.fillRect(8, 0, 24, h);
    c.fillStyle = '#5e3846';
    c.fillRect(11, 0, 3, h);
    c.fillStyle = '#121625';
    c.fillRect(0, 4, w, 6);
    c.fillRect(0, 248, w, 5);
    c.fillStyle = '#f84c28';
    c.fillRect(46, 45, 4, 162);
  });
  const rail = basic({ map: railTex });
  const turns = [basic({ map: paint.directionTexture(true) }), basic({ map: paint.directionTexture(false) })];
  for (const s of [-1, 1]) {
    const x = s * HALF;
    strip(rail, x, -1, x, 0.92, 0, LENGTH, 4);
    strip(s > 0 ? hot : cyan, x, 0.92, x, 1.04);
    strip(white, x, 1.04, x, 1.085);
    strip(edge, x, 1.085, x + s * 0.48, 1.085);
    strip(steel, x + s * 0.48, 1.085, x + s * 0.48, -1);
    strip(s > 0 ? hot : cyan, x, 0.04, x, 0.15);
    for (let d = 0; d < LENGTH; d += 24) {
      block(steel, d, s * 8, -34.2, 1.7, 66, 2.5);
      if (d > tunnel[0] - 10 && d < tunnel[1] + 10) continue;
      if (d % 48 === 0) {
        block(steel, d, x + s * 0.4, 4, 0.21, 8, 0.28);
        block(edge, d, x - s * 0.7, 8, 2.6, 0.24, 0.31);
        block(white, d, x - s * 0.9, 7.85, 2.15, 0.1, 0.33);
        block(s > 0 ? hot : cyan, d, x + s * 0.24, 4.2, 0.09, 3, 0.32);
        block(s > 0 ? hot : cyan, d, x - s * 0.7, 8.15, 2.6, 0.07, 0.29);
      }
      const curve = at(d).curve;
      if (s * curve < -0.0054) {
        const p = x + s * 0.15;
        quad(
          turns[s === -1 ? 0 : 1],
          point(d - s * 4.25, p, 1.24),
          point(d + s * 4.25, p, 1.24),
          point(d - s * 4.25, p, 3.35),
          point(d + s * 4.25, p, 3.35),
        );
        block(steel, d, p, 2.35, 0.24, 2.55, 0.36);
      }
    }
  }
  const [begin, end] = tunnel;
  strip(black, -11, 8.5, 11, 8.5, begin, end);
  for (const s of [-1, 1]) {
    strip(steel, s * 11, 0, s * 11, 8.5, begin, end);
    strip(violet, s * 10.86, 3.5, s * 10.86, 3.74, begin, end);
    strip(cyan, s * 6, 8.4, s * 6.28, 8.4, begin, end);
    strip(violet, s * 1.72, 8.37, s * 2, 8.37, begin, end);
    for (let d = begin; d < end; d += 12) {
      block(edge, d, 10.6 * s, 5, 0.34, 7.8, 1.1);
      block(cyan, d, 10.3 * s, 5, 0.21, 5.4, 0.28);
      if (s === 1)
        quad(
          white,
          point(d - 0.15, -10.7, 8.16),
          point(d - 0.15, 10.7, 8.16),
          point(d + 0.15, -10.7, 8.16),
          point(d + 0.15, 10.7, 8.16),
        );
    }
  }
  const pad = basic({ map: paint.arrowsTexture() });
  const aquaGlow = basic({
    map: paint.softLight(),
    color: 0x19eeff,
    transparent: true,
    opacity: 0.38,
    blending: T.AdditiveBlending,
    depthWrite: false,
  });
  for (const { d, x } of pads) {
    strip(pad, x - PAD_HALF, 0.048, x + PAD_HALF, 0.048, d - 5, d + 5, 10, 1);
    strip(aquaGlow, x - 5, 0.09, x + 5, 0.09, d - 12, d + 12, 24, 1);
    for (const s of [-1, 1]) {
      strip(cyan, (HALF - 0.04) * s, 1.08, (HALF - 0.04) * s, 1.35, d - 5, d + 5);
      strip(cyan, x + s * PAD_HALF, 0.06, x + s * (PAD_HALF + 0.14), 0.06, d - 5, d + 5, 1, 1);
    }
  }
  const grid = basic({
    map: paint.texture(512, 64, (c, w, h) => {
      c.fillStyle = '#111727';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#fff4df';
      for (let i = 0; i < 24; i++)
        for (let j = 0; j < 3; j++)
          if ((i + j) % 2 === 0) c.fillRect((i * w) / 24, (j * h) / 3, w / 24, h / 3);
    }),
  });
  strip(grid, -9.6, 0.035, 9.6, 0.035, -1.2, 1.2, 2.4, 1.2);
  for (const [d, label, alt] of [
    [0, track.name.toUpperCase(), 0],
    [LENGTH * 0.27, 'LINERACER', 1],
    [LENGTH * 0.63, track.name.toUpperCase(), 1],
    [LENGTH * 0.86, 'LINERACER', 0],
  ]) {
    const banner = basic({ map: paint.bannerTexture(label, alt) });
    block(black, d, 0, 7.68, 22.7, 3, 1.08);
    for (const s of [-1, 1]) {
      block(steel, d, 10.55 * s, 4.35, 0.84, 9.5, 1.12);
      block(hot, d - 0.61, 10.48 * s, 4.35, 0.34, 7.2, 0.18);
    }
    block(white, d, 0, 6.12, 20, 0.14, 1.06);
    quad(
      banner,
      point(d - 1.1, -10.65, 6.38),
      point(d - 1.1, 10.65, 6.38),
      point(d - 1.1, -10.65, 8.98),
      point(d - 1.1, 10.65, 8.98),
    );
  }
  const towers = [0, 1, 2, 3].map((i) => basic({ map: paint.towerTexture(i) }));
  const skyline = [];
  for (let d = 0; d < LENGTH; d += 8) skyline.push(point(d));
  // Clear a corridor around the road and preserve the view of the sun at the grid.
  for (let x = bounds.minX - 210; x <= bounds.maxX + 210; x += 39)
    for (let z = bounds.minZ - 230; z <= bounds.maxZ + 190; z += 39) {
      const cx = x + rand() * 19,
        cz = z + rand() * 19;
      if (rand() < 0.58 || skyline.some((p) => (p.x - cx) ** 2 + (p.z - cz) ** 2 < 54 ** 2)) continue;
      if (Math.abs(cx) < 93 && cz < 50) continue;
      const w = 12 + rand() * 19,
        l = 12 + rand() * 22;
      const lower = cz < 0 && Math.abs(cx + cz * 0.06) < -cz * 0.28 + 39;
      const height = lower ? rand() * 24 - 5 : rand() ** 2 * 92 + 7;
      const base = height + 43;
      cube(towers[Math.floor(rand() * 4)], new T.Vector3(cx, (height - 43) / 2, cz), w, base, l);
      cube(steel, new T.Vector3(cx, height + 1.5, cz), w * 0.68, 3, l * 0.85);
      for (let j = 0; j < 4; j++)
        cube(
          black,
          new T.Vector3(cx + w * (rand() - 0.5) * 0.49, height + 3.1, cz + l * (rand() - 0.5) * 0.64),
          w * 0.2,
          rand() * 8,
          l * 0.21,
        );
      if (rand() > 0.36) {
        cube(black, new T.Vector3(cx, height + 6, cz), 0.49, 11, 0.49);
        cube(hot, new T.Vector3(cx, height + 11.6, cz), 0.9, 1.25, 0.9);
      }
      if (rand() > 0.58) {
        const glow = [hot, cyan, violet, red][Math.floor(rand() * 4)];
        cube(glow, new T.Vector3(cx, height - 4, cz), w + 0.18, 1.05, l + 0.18);
        cube(glow, new T.Vector3(cx, height - 6, cz), w + 0.19, 0.34, l + 0.19);
      }
    }
  cube(black, new T.Vector3(0, -40, 0), 2600, 1, 2600);
  for (const [mat, data] of ribbons) {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(data.verts, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(data.uv, 2));
    geo.setIndex(data.indices);
    scene.add(new T.Mesh(geo, mat));
  }
  for (const [mat, list] of batches) {
    const mesh = new T.InstancedMesh(box, mat, list.length);
    list.forEach((m, i) => mesh.setMatrixAt(i, m));
    scene.add(mesh);
  }
  return () => {
    const mats = new Set();
    scene.traverse((node) => {
      if (node.isInstancedMesh) node.dispose();
      if (node.geometry && node.geometry !== box) node.geometry.dispose();
      if (node.material && node.material !== asphalt) mats.add(node.material);
    });
    for (const mat of mats) {
      mat.map?.dispose();
      mat.dispose();
    }
    scene.clear();
  };
}
