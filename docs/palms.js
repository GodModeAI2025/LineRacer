import * as T from './lib/three.module.min.js';
import { texture } from './paint.js';

export function plantPalms(group, track, rand) {
  const { point, tunnel, length } = track;
  const frond = texture(128, 512, (c, w, h) => {
    c.strokeStyle = '#e3b2e2';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(64, 0);
    c.lineTo(64, h);
    c.stroke();
    for (let i = 0; i < 80; i++) {
      const y = i * 6;
      for (const side of [-1, 1]) {
        const end = 64 + side * Math.sin(((i + 8) / 88) * Math.PI) * (0.67 + rand() * 0.32) * 62;
        c.fillStyle = rand() < 0.37 ? '#b9d1c9' : '#7a92a2';
        c.beginPath();
        c.moveTo(63, y);
        c.quadraticCurveTo(end, y + 28, end, y + 38 + rand() * 49);
        c.quadraticCurveTo(end - side * 8, y + 28, 65, y + 10);
        c.fill();
      }
    }
  });
  const vs = [],
    uv = [],
    idx = [];
  for (let i = 0; i < 18; i++) {
    const a = 2.4 * i,
      spread = 2.95 + rand() * 1.75,
      hang = (i % 3) * 1.6;
    for (let j = 0; j <= 7; j++) {
      const t = j / 7;
      const r = spread * t,
        ht = 0.5 + Math.sin(t * 2.7) * 1.52 + (1.44 - hang) * t - 1.6 * t * t;
      for (const side of [-1, 1]) {
        const x = side * 0.79;
        vs.push(Math.cos(a) * r + Math.sin(a) * x, ht + 0.125 * side, Math.sin(a) * r - Math.cos(a) * x);
        uv.push((side + 1) / 2, 1 - t);
      }
      const k = vs.length / 3 - 2;
      if (j > 0) idx.push(k - 2, k - 1, k, k, k - 1, k + 1);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(vs, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const positions = [];
  for (let d = -14; d < length - 15; d += 17 + rand() * 11) {
    if (d > tunnel[0] - 15 && d < tunnel[1] + 15) continue;
    for (const s of [-1, 1]) {
      if (d > 100 && d < length - 70 && rand() > 0.42) continue;
      const x = s * (14.7 + rand() * 4),
        height = 6 + rand() * 10;
      const top = point(d, x + s * rand() * 2, height);
      const base = point(d, x, -3);
      positions.push({ top, base });
    }
  }
  const trees = new T.InstancedMesh(
    geo,
    new T.MeshBasicMaterial({ map: frond, side: T.DoubleSide, color: 0x271c36, alphaTest: 0.39 }),
    positions.length,
  );
  const trunks = new T.InstancedMesh(
    new T.CylinderGeometry(0.132, 0.31, 1, 7),
    new T.MeshPhongMaterial({ color: 0x23152a, shininess: 5 }),
    positions.length,
  );
  const axis = new T.Vector3(0, 1, 0),
    m = new T.Matrix4(),
    q = new T.Quaternion(),
    sc = new T.Vector3();
  positions.forEach(({ base, top }, i) => {
    const segment = top.clone().sub(base);
    trees.setMatrixAt(
      i,
      m.compose(top, q.setFromAxisAngle(axis, i * 2.82), sc.setScalar(0.85 + rand() * 0.53)),
    );
    trunks.setMatrixAt(
      i,
      m.compose(
        base.lerp(top, 0.5),
        q.setFromUnitVectors(axis, segment.clone().normalize()),
        sc.set(1, segment.length(), 1),
      ),
    );
  });
  group.add(trees, trunks);
}
