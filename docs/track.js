import { Vector3 } from './lib/three.module.min.js';

export const HALF = 10.2,
  PAD_HALF = 2.15;
export const mod = (x, n) => ((x % n) + n) % n;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export function rng(seed) {
  let s = 2166136261;
  for (const char of String(seed)) s = Math.imul(s ^ char.charCodeAt(0), 16777619);
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let x = Math.imul(s ^ (s >>> 15), 1 | s);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

const TAU = 2 * Math.PI;
const districts = [
  'Sunset Bay',
  'Ocean Drive',
  'Neon Keys',
  'Coral Heights',
  'Mirage Park',
  'Laguna Vista',
  'Starlight Port',
  'Palm Beach',
];
const names = [
  'Sol',
  'Azure',
  'Horizon',
  'Flamingo',
  'Moonlit',
  'Solar',
  'Violet',
  'Pacific',
  'Aqua',
  'Crystal',
  'Sapphire',
  'Lotus',
  'Radiant',
  'Comet',
];
const places = [
  'Cove',
  'Heights',
  'Shores',
  'Causeway',
  'Bay',
  'Creek',
  'Point',
  'Bend',
  'Park',
  'Drive',
  'Island',
  'Beach',
  'Harbor',
  'Bayou',
  'Lagoon',
];

// A positive radius for every angle gives a simple closed ring. Blend several
// harmonics, then re-sample by arc length. Steering, minimap and world all
// read the exact same metre samples, including at the start/finish seam.
function course(level, random) {
  const size = 322 + random() * 54,
    ratio = 0.67 + random() * 0.23;
  const mirror = level === 1 ? 1 : random() < 0.5 ? -1 : 1;
  const skew = (random() - 0.5) * 0.51;
  const phases = Array.from({ length: 7 }, () => random() * TAU);
  const twist = 1 - Math.exp(-(level - 1) / 8);
  const modes = [
    0.11 + random() * 0.14,
    0.065 + random() * 0.1,
    0.044 + random() * 0.045,
    0.015 + random() * 0.04,
    0.014 + random() * 0.013,
  ];
  const steps = 2048;
  const raw = [],
    dist = [0];
  let total = 0,
    best = Infinity,
    start = 0;
  let amplitude = 1;
  // Damp tight turns deterministically. This bounds inside-lane curvature,
  // protects the camera and keeps the steepest cambers driveable.
  for (let pass = 0; pass < 14; pass++) {
    total = 0;
    best = Infinity;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * TAU;
      let radius = 1;
      for (let j = 0; j < modes.length; j++)
        radius += amplitude * modes[j] * Math.sin((j + 2) * a + phases[j]);
      const x = Math.cos(a) * radius,
        z = -Math.sin(a) * radius;
      const y = 8 * Math.sin(2 * a + phases[5]) + 4.8 * Math.sin(3 * a + phases[6]);
      raw[i] = new Vector3(mirror * size * (ratio * x + skew * z), y, size * z);
      if (i) dist[i] = total += raw[i].distanceTo(raw[i - 1]);
    }
    let peak = 0;
    const curves = [];
    for (let i = 0; i < steps; i++) {
      const p = raw[i],
        a = raw[mod(i - 2, steps)],
        b = raw[mod(i + 2, steps)];
      const ax = p.x - a.x,
        az = p.z - a.z,
        bx = b.x - p.x,
        bz = b.z - p.z;
      const k =
        Math.abs(ax * bz - az * bx) /
        (Math.hypot(ax, az) * Math.hypot(bx, bz) * Math.hypot(ax + bx, az + bz) * 0.5);
      peak = Math.max(peak, k);
      curves.push(k);
    }
    if (peak > 0.0145 + twist * 0.0028) {
      amplitude *= 0.875;
      continue;
    }
    for (let i = 0; i < steps; i += 4) {
      let sum = 0;
      for (let j = -15; j <= 90; j += 3) sum += curves[mod(i + j, steps)] ** 2;
      if (sum < best) {
        best = sum;
        start = i;
      }
    }
    break;
  }
  const len = Math.round(total),
    rawPoints = [];
  let i = 0;
  for (let d = 0; d < len; d++) {
    const s = (d * total) / len;
    while (dist[i + 1] < s) i++;
    rawPoints.push(raw[i].clone().lerp(raw[i + 1], (s - dist[i]) / (dist[i + 1] - dist[i])));
  }
  const pivot = Math.round((dist[start] / total) * len) % len,
    origin = rawPoints[pivot];
  const dir = rawPoints[(pivot + 15) % len].clone().sub(origin);
  const angle = Math.atan2(dir.x, -dir.z);
  const points = rawPoints.map((_, j) =>
    rawPoints[(j + pivot) % len]
      .clone()
      .sub(origin)
      .applyAxisAngle(new Vector3(0, 1, 0), angle),
  );
  const bounds = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
  const frames = points.map((p, i) => {
    const dir = points[(i + 2) % len]
      .clone()
      .sub(points[mod(i - 2, len)])
      .normalize();
    bounds.minX = Math.min(bounds.minX, p.x);
    bounds.maxX = Math.max(bounds.maxX, p.x);
    bounds.minZ = Math.min(bounds.minZ, p.z);
    bounds.maxZ = Math.max(bounds.maxZ, p.z);
    const scale = 1 / Math.hypot(dir.x, dir.z);
    return { x: p.x, y: p.y, z: p.z, rx: -dir.z * scale, rz: dir.x * scale, grade: dir.y };
  });
  for (const [i, f] of frames.entries()) {
    const a = frames[mod(i - 9, len)],
      b = frames[(i + 9) % len];
    f.curve = ((b.rz - a.rz) * f.rx - (b.rx - a.rx) * f.rz) / 18;
    f.bank = clamp(-f.curve * 9, -0.15, 0.15);
  }
  return { frames, bounds };
}

export function createTrack(level = 1) {
  if (!Number.isSafeInteger(level) || level < 1) throw new RangeError('Ungültiges Level');
  const random = rng('line-circuit-2026-' + level);
  const { frames, bounds } = course(level, random);
  const length = frames.length;
  function at(distance) {
    const d = mod(distance, length),
      i = Math.floor(d),
      u = d - i,
      v = 1 - u;
    const a = frames[i],
      b = frames[(i + 1) % length];
    return {
      x: v * a.x + u * b.x,
      y: v * a.y + u * b.y,
      z: v * a.z + u * b.z,
      rx: v * a.rx + u * b.rx,
      rz: v * a.rz + u * b.rz,
      grade: v * a.grade + u * b.grade,
      bank: v * a.bank + u * b.bank,
      curve: v * a.curve + u * b.curve,
    };
  }
  function point(d, lane = 0, h = 0) {
    const f = at(d);
    return new Vector3(f.x + lane * f.rx, f.y + lane * f.bank + h, f.z + lane * f.rz);
  }
  const padCount = clamp(Math.round(length / 245), 8, 12),
    stride = length / padCount;
  const pads = [],
    boxes = [];
  let last = 0;
  for (let i = 0; i < padCount; i++) {
    const d = Math.round((i + 0.47 + random() * 0.13) * stride);
    const lane = i === 0 ? 0 : mod(last + (random() < 0.5 ? 1 : 2) + 1, 3) - 1;
    pads.push({ d, x: lane * 5.7 });
    last = lane;
    if (i % 2 === 0) {
      // One pickup per gate, per rider. No one can starve the trailing group.
      const lanes =
        i === 0 ? [-6.4, -3.2, 0, 3.2, 6.4] : random() < 0.5 ? [-6, -2, 2, 6] : [-7, -3.5, 0, 3.5, 7];
      boxes.push({ d: i === 0 ? 54 : Math.round((i + 0.055) * stride), lanes });
    }
  }
  const tunnelStart = Math.round(length * (0.33 + random() * 0.12));
  const tunnel = [tunnelStart, Math.round(tunnelStart + length * (0.065 + random() * 0.035))];
  const name =
    districts[level - 1] ??
    names[Math.floor(random() * names.length)] + ' ' + places[Math.floor(random() * places.length)];
  const offset = level === 1 ? 0.06 : level % 4 === 0 ? Math.PI : (random() - 0.5) * 1.95;
  return { level, name, length, bounds, at, point, pads, boxes, tunnel, offset };
}
