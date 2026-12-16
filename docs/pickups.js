import * as T from './lib/three.module.min.js';
import { texture, softLight } from './paint.js';
import { clamp } from './track.js?v=2.1';
import { gap, LAPS } from './race.js?v=2.1';

const basic = (options) => new T.MeshBasicMaterial({ side: T.DoubleSide, ...options });
function cubeTexture() {
  return texture(256, 256, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#ffb545');
    g.addColorStop(0.4, '#ff486a');
    g.addColorStop(1, '#812fef');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#ffe199';
    c.lineWidth = 11;
    c.strokeRect(4, 4, 248, 248);
    c.fillStyle = '#20123c';
    c.beginPath();
    for (let i = 0; i < 6; i++)
      c.lineTo(128 + 103 * Math.sin((i * Math.PI) / 3), 128 + 103 * Math.cos((i * Math.PI) / 3));
    c.fill();
    c.shadowBlur = 14;
    c.shadowColor = '#ff6033';
    c.fillStyle = '#ffef8a';
    c.beginPath();
    c.moveTo(143, 53);
    c.lineTo(73, 141);
    c.lineTo(122, 141);
    c.lineTo(104, 207);
    c.lineTo(181, 111);
    c.lineTo(132, 111);
    c.lineTo(155, 53);
    c.fill();
    for (const x of [30, 226]) for (const y of [30, 226]) c.fillRect(x - 5, y - 5, 10, 10);
  });
}
function wall(scene) {
  const geo = new T.BufferGeometry(),
    verts = new Float32Array(240 * 6),
    uvs = new Float32Array(240 * 4),
    idx = [];
  for (let i = 0; i < 239; i++) {
    const j = i * 2;
    idx.push(j, j + 1, j + 2, j + 1, j + 3, j + 2);
  }
  geo.setIndex(idx);
  geo.setAttribute('position', new T.BufferAttribute(verts, 3));
  geo.setAttribute('uv', new T.BufferAttribute(uvs, 2));
  const map = texture(256, 128, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 128);
    for (const [x, a] of [
      [0, 1],
      [0.05, 0.94],
      [0.15, 0.56],
      [0.66, 0.25],
      [0.96, 0.79],
      [1, 1],
    ])
      g.addColorStop(x, 'rgba(255,255,255,' + a + ')');
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 128);
    c.strokeStyle = '#ffffff94';
    c.lineWidth = 1.6;
    for (let x = -32; x < 290; x += 32) {
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x + 31, 128);
      c.stroke();
    }
    for (let y = 0; y < 129; y += 16) c.fillRect(0, y, 256, 1);
    c.fillStyle = 'white';
    c.fillRect(0, 0, 256, 6);
    c.fillRect(0, 122, 256, 6);
  });
  const mat = basic({
    map,
    transparent: true,
    opacity: 0.91,
    blending: T.AdditiveBlending,
    depthWrite: false,
  });
  const mesh = new T.Mesh(geo, mat);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return (w, r) => {
    mesh.visible = !!w && w.points.length > 1;
    if (!mesh.visible) return;
    const points = w.points;
    const fade = clamp((w.expires - r.time) * 2, 0, 1);
    mat.color.set(r.bikes[w.owner].color).lerp(new T.Color(0xffffff), 0.11);
    mat.opacity = fade * 0.92;
    for (let i = 0; i < points.length; i++) {
      const [d, x] = points[i],
        owner = w.owner === r.player.id;
      // The leading edge rises from the tail light instead of cutting through the chase camera.
      const rise = owner ? clamp((r.player.d - d - 1.6) * 0.13, 0.09, 1) : 1;
      const h = 2.42 * rise * fade;
      r.track.point(d, x, 0.05).toArray(verts, i * 6);
      r.track.point(d, x, h).toArray(verts, i * 6 + 3);
      uvs[i * 4] = uvs[i * 4 + 2] = d * 0.19 - r.time * 0.77;
      uvs[i * 4 + 1] = 0;
      uvs[i * 4 + 3] = 1;
    }
    geo.attributes.position.needsUpdate = geo.attributes.uv.needsUpdate = true;
    geo.setDrawRange(0, 6 * (points.length - 1));
  };
}
export function createItems(scene) {
  const boxes = new T.InstancedMesh(new T.BoxGeometry(1.7, 1.7, 1.7), basic({ map: cubeTexture() }), 30);
  const shadows = new T.InstancedMesh(
    new T.PlaneGeometry(5, 5),
    basic({
      color: 0xff9b54,
      map: softLight(),
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      opacity: 0.74,
    }),
    30,
  );
  const chips = new T.InstancedMesh(
    new T.OctahedronGeometry(1),
    basic({ transparent: true, blending: T.AdditiveBlending, depthWrite: false }),
    6 * 14,
  );
  const colors = [0xffaf39, 0xff427e, 0xfffbd5, 0x55eeff].map((c) => new T.Color(c));
  for (let i = 0; i < chips.count; i++) chips.setColorAt(i, colors[i % colors.length]);
  chips.frustumCulled = boxes.frustumCulled = shadows.frustumCulled = false;
  scene.add(boxes, shadows, chips);
  const ringTexture = texture(256, 256, (c) => {
    c.fillStyle = '#9f3af773';
    c.beginPath();
    c.arc(128, 128, 124, 0, Math.PI * 2);
    c.fill();
    for (let i = 1; i <= 5; i++) {
      c.lineWidth = i === 5 ? 7 : 2;
      c.strokeStyle = '#ffacff';
      c.beginPath();
      c.arc(128, 128, i * 24, 0, Math.PI * 2);
      c.stroke();
    }
    for (let i = 0; i < 24; i++) {
      c.translate(128, 128);
      c.rotate(Math.PI / 12);
      c.translate(-128, -128);
      c.fillStyle = 'white';
      c.fillRect(126, 9, 4, 15);
    }
  });
  const waves = new T.InstancedMesh(
    new T.RingGeometry(0.93, 1, 96),
    basic({
      color: 0xffde53,
      transparent: true,
      opacity: 0.89,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
    6,
  );
  const traps = new T.InstancedMesh(
    new T.PlaneGeometry(6.6, 6.6),
    basic({ map: ringTexture, transparent: true, depthWrite: false, blending: T.AdditiveBlending }),
    12,
  );
  traps.frustumCulled = waves.frustumCulled = false;
  scene.add(traps, waves);
  const m = new T.Matrix4(),
    v = new T.Vector3(),
    q = new T.Quaternion(),
    rot = new T.Euler();
  const floor = (d, x, track, height = 0.096) => {
    const f = track.at(d);
    return m
      .compose(
        track.point(d, x, height),
        q.setFromEuler(rot.set(Math.atan(f.grade), -Math.atan2(f.rz, f.rx), Math.atan(f.bank), 'YXZ')),
        v.setScalar(1),
      )
      .multiply(flat);
  };
  const flat = new T.Matrix4().makeRotationX(-Math.PI / 2),
    spin = new T.Matrix4();
  const walls = [];
  return (r, particles) => {
    const { track, player: b, time } = r;
    let n = 0,
      shards = 0;
    for (const [i, g] of track.boxes.entries()) {
      const delta = gap(g.d, b.d, track.length);
      const lap = Math.round((b.d + delta - g.d) / track.length);
      if (delta < -62 || delta > 235 || lap < 0 || lap >= LAPS) continue;
      const taken = r.taken[lap * track.boxes.length + i];
      for (const [j, x] of g.lanes.entries()) {
        if (taken[j]) {
          const age = (time - taken[j]) / 0.42;
          if (particles && age >= 0 && age < 1) {
            for (let s = 0; s < 14; s++) {
              const a = s * 2.4 + x;
              const radius = 0.6 + age * (4 + (s % 4));
              const pos = track.point(
                g.d + age * (5 + (s % 3)),
                x + Math.cos(a) * radius,
                1.45 + age * (5 + Math.sin(a) * 5) - 5 * age * age,
              );
              chips.setMatrixAt(
                shards++,
                m.compose(
                  pos,
                  q.setFromEuler(rot.set(a + age * 7, s + age * 9, a)),
                  v.set(0.09, 0.29, 0.12).multiplyScalar(1 - age),
                ),
              );
            }
          }
          continue;
        }
        shadows.setMatrixAt(n, floor(g.d, x, track));
        const pos = track.point(g.d, x, 1.56 + 0.21 * Math.sin(time * 3 + x));
        boxes.setMatrixAt(
          n++,
          m.compose(pos, q.setFromEuler(rot.set(0.18, time * 1.6 + x, 0.18)), v.setScalar(1)),
        );
      }
    }
    boxes.count = shadows.count = n;
    chips.count = shards;
    traps.count = r.traps.length;
    waves.count = r.pulses.length;
    r.traps.forEach((t, i) =>
      traps.setMatrixAt(i, floor(t.d, t.x, track, 0.18).multiply(spin.makeRotationZ(time * 1.8))),
    );
    r.pulses.forEach((p, i) => {
      const scale = 34 * clamp((time - p.at) / 0.28, 0.001, 1);
      const k = clamp((p.expires - time) * 3, 0, 1);
      waves.setMatrixAt(i, floor(p.d, p.x, track, 0.74).scale(v.setScalar(scale)));
      waves.material.opacity = k;
    });
    for (const obj of [boxes, shadows, chips, traps, waves]) obj.instanceMatrix.needsUpdate = true;
    while (walls.length < r.walls.length) walls.push(wall(scene));
    walls.forEach((update, i) => update(r.walls[i], r));
  };
}
