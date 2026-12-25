import * as T from './lib/three.module.min.js';
import { altitude, paceBoost, gap } from './race.js?v=2.1';
import { softLight } from './paint.js';

const PI = Math.PI,
  yAxis = new T.Vector3(0, 1, 0),
  box = new T.BoxGeometry();
const blob = new T.SphereGeometry(1, 24, 16);
const light = softLight();
const black = 0x101324,
  dark = 0x22283b,
  grey = 0x555978,
  metal = 0xa9aac2;
const vector = (a) => new T.Vector3(...a);
export const CHASE_ONLY = 1,
  REAR_ONLY = 2;

// Bake all parts of one bike into just two coloured meshes.
function model(color) {
  const opaque = { p: [], n: [], c: [], indices: [] },
    bright = { p: [], n: [], c: [], indices: [] };
  const normalMat = new T.Matrix3(),
    temp = new T.Vector3();
  function add(shape, col, pos, scale, rot = [0, 0, 0], glow = false) {
    const m = new T.Matrix4().compose(
      vector(pos),
      rot.isQuaternion ? rot : new T.Quaternion().setFromEuler(new T.Euler(...rot)),
      vector(scale),
    );
    normalMat.getNormalMatrix(m);
    const dst = glow ? bright : opaque,
      tint = new T.Color(col),
      offset = dst.p.length / 3,
      count = shape.attributes.position.count;
    // Keep shared vertices indexed when combining parts for the mobile GPU.
    for (let i = 0; i < (shape.index?.count ?? count); i++)
      dst.indices.push(offset + (shape.index ? shape.index.getX(i) : i));
    for (let j = 0; j < count; j++) {
      temp.fromBufferAttribute(shape.attributes.position, j).applyMatrix4(m);
      dst.p.push(temp.x, temp.y, temp.z);
      temp.fromBufferAttribute(shape.attributes.normal, j).applyNormalMatrix(normalMat);
      dst.n.push(temp.x, temp.y, temp.z);
      dst.c.push(tint.r, tint.g, tint.b);
    }
  }
  function tube(col, a, b, r1, r2 = r1, glow = false) {
    const v = vector(b).sub(vector(a)),
      q = new T.Quaternion().setFromUnitVectors(yAxis, v.clone().normalize());
    add(
      new T.CylinderGeometry(r2, r1, v.length(), 10),
      col,
      vector(a).lerp(vector(b), 0.5).toArray(),
      [1, 1, 1],
      q,
      glow,
    );
  }
  function hull(col, sections, glow = false) {
    const vertices = [],
      idx = [];
    for (const [z, y, w, h] of sections) {
      for (const [dx, dy] of [
        [-0.67, -1],
        [-1, -0.38],
        [-0.83, 0.56],
        [-0.52, 1],
        [0.52, 1],
        [0.83, 0.56],
        [1, -0.38],
        [0.67, -1],
      ])
        vertices.push(w * dx, y + h * dy, z);
    }
    const p = (sections.length - 1) * 8;
    for (let i = 0; i < p; i++) {
      const j = i % 8 === 7 ? i - 7 : i + 1;
      idx.push(i, i + 8, j, j, i + 8, j + 8);
    }
    for (let i = 1; i < 7; i++) idx.push(0, i, i + 1, p, p + i + 1, p + i);
    const geo = new T.BufferGeometry();
    geo.setIndex(idx);
    geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    const flat = geo.toNonIndexed();
    flat.computeVertexNormals();
    add(flat, col, [0, 0, 0], [1, 1, 1], undefined, glow);
  }
  for (const z of [-1.04, 1.04]) {
    // Wide, rounded carbon tyres. Luminous strips wrap over the tread.
    const r = 0.49,
      w = z > 0 ? 0.265 : 0.195;
    const ring = [
      [-w, 0.26],
      [-w, 0.38],
      [-w * 0.86, 0.45],
      [-w * 0.53, 0.49],
      [w * 0.53, 0.49],
      [w * 0.86, 0.45],
      [w, 0.38],
      [w, 0.26],
      [-w, 0.26],
    ];
    add(
      new T.LatheGeometry(
        ring.map(([x, y]) => new T.Vector2(y, x)),
        36,
      ),
      0x111321,
      [0, r, z],
      [1, 1, 1],
      [0, 0, PI / 2],
    );
    for (const s of [-1, 1]) {
      for (const [rad, thick, c] of [
        [0.346, 0.044, color],
        [0.25, 0.012, metal],
        [0.13, 0.027, color],
      ])
        add(new T.TorusGeometry(rad, thick, 6, 36), c, [w * s, r, z], [1, 1, 1], [0, PI / 2, 0], true);
      tube(grey, [s * w, r, z], [s * (w + 0.025), r, z], 0.234, 0.19);
      tube(black, [s * (w + 0.03), r, z], [s * (w + 0.079), r, z], 0.124, 0.087);
      add(
        new T.TorusGeometry(0.489, 0.012, 5, 40),
        color,
        [s * w * 0.49, r, z],
        [1, 1, 1],
        [0, PI / 2, 0],
        true,
      );
      tube(grey, [s * (w + 0.042), r, z], [s * 0.31, 0.69, z * 0.23], 0.058, 0.09);
      tube(black, [s * (w + 0.055), r, z], [s * 0.325, 0.49, z * 0.16], 0.06, 0.075);
    }
    add(new T.TorusGeometry(0.493, 0.007, 4, 36), grey, [0, r, z], [1, 1, 1], [0, PI / 2, 0]);
  }
  hull(black, [
    [-1.28, 0.86, 0.27, 0.12],
    [-0.67, 0.76, 0.53, 0.52],
    [-0.3, 0.65, 0.49, 0.5],
    [0.35, 0.61, 0.41, 0.42],
    [0.73, 0.8, 0.24, 0.14],
  ]);
  hull(color, [
    [-1.38, 0.93, 0.21, 0.08],
    [-0.91, 1, 0.48, 0.28],
    [-0.58, 0.98, 0.58, 0.3],
    [-0.28, 0.83, 0.525, 0.26],
    [0.25, 0.54, 0.39, 0.06],
  ]);
  hull(dark, [
    [-1.29, 1.1, 0.18, 0.1],
    [-0.95, 1.22, 0.25, 0.25],
    [-0.57, 1.1, 0.32, 0.18],
  ]);
  hull(color, [
    [0.15, 0.85, 0.39, 0.13],
    [0.66, 0.97, 0.45, 0.17],
    [1.08, 1.08, 0.38, 0.115],
    [1.28, 1.12, 0.28, 0.05],
  ]);
  hull(black, [
    [0.36, 0.98, 0.39, 0.12],
    [0.72, 1.06, 0.36, 0.076],
    [1.23, 1.135, 0.3, 0.035],
  ]);
  hull(
    color,
    [
      [0.91, 1.02, 0.34, 0.058],
      [1.29, 1.106, 0.302, 0.042],
      [1.315, 1.11, 0.26, 0.014],
    ],
    true,
  );
  add(box, 0xffdb94, [0, 1.11, 1.322], [0.49, 0.029, 0.015], undefined, true);
  for (const s of [-1, 1]) {
    tube(black, [s * 0.34, 0.38, -0.07], [s * 0.34, 0.57, 0.98], 0.093, 0.102);
    tube(color, [s * 0.34, 0.57, 0.98], [s * 0.34, 0.58, 1], 0.078, 0.074, true);
    tube(black, [s * 0.34, 0.584, 1], [s * 0.34, 0.59, 1.01], 0.045, 0.044);
    tube(color, [s * 0.36, 0.84, 0.42], [s * 0.49, 1.04, 1.06], 0.043, 0.02, true);
    tube(grey, [s * 0.21, 1, -0.72], [s * 0.57, 1.16, -0.84], 0.035);
    add(box, color, [s * 0.42, 0.55, 0.16], [0.09, 0.12, 0.66], [-0.35, 0, 0]);
    // Boot, knee armour, thighs, arms and gloves of the crouched rider.
    tube(black, [s * 0.404, 0.47, 0.41], [s * 0.48, 0.86, -0.12], 0.11, 0.136);
    tube(dark, [s * 0.48, 0.86, -0.12], [s * 0.21, 1.06, 0.43], 0.162, 0.19);
    add(blob, black, [s * 0.42, 0.465, 0.33], [0.11, 0.105, 0.23]);
    add(blob, color, [s * 0.494, 0.82, -0.096], [0.147, 0.16, 0.17]);
    tube(black, [s * 0.32, 1.4, -0.23], [s * 0.58, 1.1, -0.22], 0.137, 0.115);
    tube(dark, [s * 0.58, 1.1, -0.22], [s * 0.46, 1.13, -0.78], 0.118, 0.084);
    add(blob, color, [s * 0.327, 1.391, -0.244], [0.167, 0.165, 0.197]);
    add(blob, black, [s * 0.583, 1.12, -0.22], [0.124, 0.134, 0.119]);
    add(blob, black, [s * 0.47, 1.14, -0.806], [0.126, 0.105, 0.126]);
    tube(color, [s * 0.29, 1.48, -0.17], [s * 0.238, 1.31, 0.27], 0.034, 0.026, true);
  }
  add(blob, black, [0, 1.099, 0.39], [0.33, 0.18, 0.31]);
  hull(dark, [
    [-0.56, 1.42, 0.235, 0.14],
    [-0.3, 1.4, 0.405, 0.244],
    [0.02, 1.306, 0.368, 0.25],
    [0.37, 1.158, 0.315, 0.16],
    [0.57, 1.05, 0.271, 0.13],
  ]);
  add(blob, black, [0, 1.437, 0.019], [0.24, 0.148, 0.428], [0.43, 0, 0]);
  for (const s of [-1, 1]) {
    tube(color, [s * 0.18, 1.54, 0.06], [s * 0.14, 1.279, 0.44], 0.019, 0.025, true);
    tube(grey, [s * 0.3, 1.12, 0.51], [s * 0.18, 1.179, 0.54], 0.017);
  }
  for (let j = 0; j < 5; j++) {
    add(
      box,
      j === 2 ? color : grey,
      [0, 1.668 - 0.051 * j, -0.187 + 0.103 * j],
      [0.15 - j * 0.013, 0.025, 0.076],
      [0.4, 0, 0],
      j === 2,
    );
  }
  tube(black, [0, 1.38, -0.402], [0, 1.607, -0.536], 0.19);
  add(blob, color, [0, 1.69, -0.558], [0.292, 0.298, 0.335], [0.23, 0, 0]);
  add(blob, black, [0, 1.65, -0.675], [0.305, 0.188, 0.31], [0.22, 0, 0]);
  add(blob, black, [0, 1.494, -0.549], [0.265, 0.141, 0.29]);
  add(blob, black, [0, 1.697, -0.549], [0.063, 0.298, 0.339]);
  add(box, color, [0, 1.722, -0.22], [0.226, 0.028, 0.05], [-0.16, 0, 0], true);
  for (const s of [-1, 1]) {
    tube(grey, [s * 0.25, 0.53, 0.9], [s * 0.38, 0.87, 0.31], 0.046, 0.043);
    for (let row = 0; row < 5; row++) {
      const h = 0.7 + row * 0.046;
      add(box, grey, [s * 0.31, h, 0.78 - (h - 0.7) * 0.8], [0.13, 0.024, 0.16], [-0.37, 0, 0]);
    }
    tube(metal, [s * 0.3, 1.083, 1.225], [s * 0.424, 1.06, 0.836], 0.018, 0.013);
    tube(color, [s * 0.175, 1.6, -0.307], [s * 0.085, 1.69, -0.225], 0.014, 0.009, true);
    add(box, 0xffd5aa, [s * 0.365, 1.055, 1.042], [0.083, 0.022, 0.042], undefined, true);
    tube(grey, [s * 0.12, 1.42, 0.34], [s * 0.264, 1.28, 0.397], 0.015, 0.026);
    tube(color, [s * 0.26, 1.38, 0.256], [s * 0.33, 1.465, -0.115], 0.017, 0.026, true);
  }
  const group = new T.Group();
  for (const data of [opaque, bright]) {
    const g = new T.BufferGeometry();
    g.setIndex(data.indices);
    for (const [name, arr] of [
      ['position', data.p],
      ['normal', data.n],
      ['color', data.c],
    ])
      g.setAttribute(name, new T.Float32BufferAttribute(arr, 3));
    const mat =
      data === opaque
        ? new T.MeshPhongMaterial({
            vertexColors: true,
            shininess: 54,
            specular: 0x827292,
            side: T.DoubleSide,
          })
        : new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide });
    if (data === opaque)
      mat.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        float edge=pow(1.-max(0.,dot(normal,normalize(vViewPosition))),2.8);
        vec3 rim=mix(vec3(.02,.38,.76),vec3(.95,.11,.08),smoothstep(-.4,.4,normal.x));
        outgoingLight+=rim*edge*.69+vec3(.072,.048,.12)*smoothstep(.72,1.,normal.y);
        #include <opaque_fragment>
      `,
        );
      };
    group.add(new T.Mesh(g, mat));
  }
  return group;
}
function flare(parent, color, x, y, z, w, h, opacity) {
  const mat = new T.SpriteMaterial({
    map: light,
    color,
    transparent: true,
    opacity,
    blending: T.AdditiveBlending,
    depthWrite: false,
  });
  const sprite = new T.Sprite(mat);
  sprite.position.set(x, y, z);
  sprite.scale.set(w, h, 1);
  parent.add(sprite);
  return sprite;
}
function ribbon(scene, color, width, height, opacity) {
  const g = new T.BufferGeometry(),
    pos = new Float32Array(2 * 10 * 3),
    cols = [],
    index = [];
  const base = new T.Color(color);
  for (let i = 0; i < 10; i++) {
    const c = base.clone().multiplyScalar((1 - i / 9) ** 1.37);
    cols.push(c.r, c.g, c.b, c.r, c.g, c.b);
    const j = i * 2;
    if (i > 0) index.push(j - 2, j - 1, j, j - 1, j, j + 1);
  }
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(cols, 3));
  g.setIndex(index);
  const mat = new T.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    blending: T.AdditiveBlending,
    opacity,
    side: T.DoubleSide,
    depthWrite: false,
  });
  const mesh = new T.Mesh(g, mat);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return (b, point) => {
    mesh.visible = b.v > 2 && !b.finish;
    if (!mesh.visible) return;
    const length = (paceBoost(b) ? 10 : 6) * Math.min(1, b.v * 0.05);
    for (let i = 0; i < 10; i++) {
      const d = b.d - 0.97 - (i / 9) * length;
      const x = b.x + Math.sin(b.lean) * 0.095;
      for (let j = 0; j < 2; j++) {
        const p = point(
          d,
          x + (j - 0.5) * width + j * height * Math.sin(b.lean) * 0.7,
          0.065 + altitude(b) * (1 - i / 10) + height * j * (1 - i / 12),
        );
        p.toArray(pos, (i * 2 + j) * 3);
      }
    }
    g.attributes.position.needsUpdate = true;
    mat.opacity = opacity * (b.boost ? 1.32 : 1);
  };
}
export function makeBike(scene, color) {
  const frame = new T.Group(),
    body = model(color);
  frame.add(body);
  scene.add(frame);
  const lamp = flare(body, color, 0, 1.106, 1.339, 1.48, 0.57, 0.85);
  flare(body, color, 0, 0.49, 1.46, 1.14, 0.98, 0.22);
  for (const [w, l, c, y, o] of [
    [2.71, 5.5, 0x000000, 0.026, 1],
    [2.38, 4.3, color, 0.036, 0.22],
  ]) {
    const mat = new T.MeshBasicMaterial({
      map: light,
      transparent: true,
      color: c,
      depthWrite: false,
      opacity: o,
      blending: c ? T.AdditiveBlending : T.NormalBlending,
    });
    const m = new T.Mesh(new T.PlaneGeometry(w, l), mat);
    m.rotation.x = -PI / 2;
    m.position.set(0, y, c ? 0.88 : 0);
    frame.add(m);
  }
  const shield = new T.Mesh(
    new T.IcosahedronGeometry(1, 5),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { tint: { value: new T.Color() } },
      vertexShader:
        'varying float power; void main(){vec4 p=modelViewMatrix*vec4(position,1.0);power=pow(1.0-abs(dot(normalize(normalMatrix*normal),normalize(-p.xyz))),2.1);gl_Position=projectionMatrix*p;}',
      fragmentShader:
        'uniform vec3 tint; varying float power;void main(){gl_FragColor=vec4(tint,.015+power*.81);}',
    }),
  );
  shield.scale.set(1.28, 1.47, 2.1);
  shield.position.y = 0.95;
  frame.add(shield);
  const ribbons = [
    ribbon(scene, color, 0.37, 0, 0.71),
    ribbon(scene, color, 0, 0.77, 0.68),
    ribbon(scene, 0xffe6b1, 0.063, 0, 0.95),
  ];
  return (b, player, track) => {
    const { point, at } = track;
    const behind = gap(player.d, b.d, track.length);
    frame.visible = (!b.finish || b === player) && Math.abs(behind) < 256;
    // Occluders in the chase view are exactly the riders we need in the mirror.
    const close = behind > 1.3 && behind < 7 && Math.abs(player.x - b.x) < 1.36;
    const layer = b === player ? CHASE_ONLY : close ? REAR_ONLY : 0;
    if (!frame.layers.isEnabled(layer)) frame.traverse((part) => part.layers.set(layer));
    const f = at(b.d);
    frame.position.copy(point(b.d, b.x, 0.057));
    frame.rotation.set(Math.atan(f.grade), -Math.atan2(f.rz, f.rx), Math.atan(f.bank), 'YXZ');
    body.position.y = altitude(b);
    body.rotation.set(b.active === 'vault' ? 0.19 * (b.timer - 0.77) : 0, -b.vx * 0.008, -b.lean, 'YXZ');
    lamp.material.opacity = paceBoost(b) ? 1.22 : 0.66;
    shield.visible = b.shield > 0 || b.slow > 0;
    shield.position.y = 0.95 + altitude(b);
    shield.material.uniforms.tint.value.set(b.slow > 0 ? 0xc36dff : 0x39e6ff);
    for (const update of ribbons) update(b, point);
  };
}
