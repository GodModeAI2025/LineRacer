import { createTrack, HALF, clamp, mod, PAD_HALF, rng } from './track.js?v=2.1';

export const LAPS = 3,
  STEP = 1 / 120,
  SHIELD_TIME = 3,
  RECHARGE = 9,
  DRAW_TIME = 1.4,
  BOOST_TIME = 1.65;
export const riders = [
  ['Du', 0xff3d19],
  ['Kira', 0x31f5ff],
  ['Rex', 0xffbb27],
  ['Vega', 0xb078ff],
  ['Echo', 0x59ffa0],
  ['Juno', 0xff458b],
];
export const abilities = {
  barrier: {
    name: 'Lichtmauer',
    color: '#ff6a42',
    duration: 2.5,
    help: 'Zieh beim Lenken eine Mauer hinter dir hoch. Sie bremst Verfolger.',
  },
  burst: {
    name: 'Hyperboost',
    color: '#49faff',
    duration: 2.1,
    help: 'Beschleunige auf bis zu 425 km/h. Ideal für die Gerade.',
  },
  pulse: {
    name: 'Impulswelle',
    color: '#ffdc6b',
    duration: 0.62,
    help: 'Dränge Gegner im Umkreis von 34 m ab und löse Lichtmauern auf.',
  },
  vault: {
    name: 'Phasensprung',
    color: '#74ffb2',
    duration: 1.55,
    help: 'Springe über Bikes, Lichtmauern und Zeitfallen.',
  },
  trap: {
    name: 'Zeitfalle',
    color: '#dc8fff',
    duration: 0.7,
    help: 'Hinterlasse ein violettes Feld, das Verfolger für 1,4 s verlangsamt.',
  },
};
export const hex = (col) => '#' + col.toString(16).padStart(6, '0');
export const gap = (a, b, len) => mod(a - b + len / 2, len) - len / 2;
export const altitude = (b) =>
  b.active === 'vault'
    ? 2.9 * 4 * (b.timer / abilities.vault.duration) * (1 - b.timer / abilities.vault.duration)
    : 0;
export const paceBoost = (b) => b.boost > 0 || b.active === 'burst';
export function formatTime(s) {
  const ms = Math.round(s * 1000);
  return (
    [Math.floor(ms / 60000), Math.floor(ms / 1000) % 60].map((n) => String(n).padStart(2, '0')).join(':') +
    '.' +
    String(ms % 1000).padStart(3, '0')
  );
}
export function createRace(difficulty = 1, track = createTrack(), humans = ['Du'], seed = track.level) {
  const bikes = riders.map(([name, color], id) => ({
    id,
    name: humans[id] || name,
    human: !!humans[id],
    color,
    d: [-24, -3, -7, -13, -17, -21][id],
    x: id % 2 ? -3.25 : 3.25,
    vx: 0,
    v: 0,
    steer: 0,
    shield: 0,
    charge: 1,
    boost: 0,
    immune: 0,
    hit: 0,
    lean: 0,
    slow: 0,
    lastPad: -1,
    padCount: 0,
    contact: 0,
    times: [],
    finish: 0,
    lap: 1,
    place: id || 6,
    lastGate: -1,
    items: 0,
    item: '',
    active: '',
    timer: 0,
    itemAge: 0,
    bag: [],
    used: 0,
    hits: 0,
    bumps: 0,
    random: rng('loot-' + seed + '-' + id),
    events: [],
    pickup: 0,
  }));
  return {
    difficulty,
    track,
    bikes,
    player: bikes[0],
    order: [...bikes.slice(1), bikes[0]],
    time: 0,
    lap: 1,
    place: 6,
    events: bikes[0].events,
    finished: false,
    finishLine: track.length * LAPS,
    // A nonzero time marks the exact box taken and drives its burst effect.
    taken: Array.from({ length: LAPS * track.boxes.length }, (_, i) =>
      track.boxes[i % track.boxes.length].lanes.map(() => 0),
    ),
    walls: [],
    traps: [],
    pulses: [],
    finishBy: 0,
    serial: 0,
    level: track.level,
  };
}
function event(b, key) {
  if (b.human) b.events.push(key);
}
function useShield(b) {
  if (b.charge < 1 || b.shield > 0) return;
  b.shield = SHIELD_TIME;
  b.slow = 0;
  b.charge = 0;
  event(b, 'shield');
}
const edge = HALF - 0.62;
function hit(b, dir, kind, force, ratio, owner) {
  if (b.immune > 0) return;
  if (b.shield > 0) {
    b.immune = 0.39;
    event(b, 'block');
    return;
  }
  b.immune = kind === 'barrierHit' ? 1.1 : 0.82;
  b.vx = dir * force;
  b.v *= ratio;
  b.hit = 0.38;
  b.boost = 0;
  if (kind === 'slowed') b.slow = 1.4;
  if (b.active === 'burst') {
    b.timer = 0;
    b.active = '';
  }
  if (owner) {
    owner.hits++;
    event(owner, 'scoreHit');
  }
  event(b, kind);
}
function pickItem(b) {
  // A shuffled bag guarantees that all five abilities appear, even in a short session.
  if (!b.bag.length) {
    b.bag = Object.keys(abilities);
    for (let i = b.bag.length - 1; i > 0; i--) {
      const j = Math.floor(b.random() * (i + 1));
      [b.bag[i], b.bag[j]] = [b.bag[j], b.bag[i]];
    }
    if (!b.items && b.human) {
      b.bag.splice(b.bag.indexOf('barrier'), 1);
      b.bag.push('barrier');
    }
  }
  b.item = b.bag.pop();
  b.itemAge = 0;
  b.items++;
  b.pickup = DRAW_TIME;
  event(b, 'pickup');
}
function deploy(r, b) {
  if (!b.item || b.active || b.pickup > 0) return;
  const kind = b.item;
  b.item = '';
  b.active = kind;
  b.used++;
  b.timer = abilities[kind].duration;
  const item = { owner: b.id, id: ++r.serial, x: b.x, d: b.d, at: r.time, hit: 0 };
  if (kind === 'barrier') {
    r.walls.push({ ...item, expires: r.time + 6.6, points: [[b.d - 1.42, b.x]] });
  } else if (kind === 'trap') {
    r.traps.push({ ...item, d: b.d - 4.1, expires: r.time + 6 });
  } else if (kind === 'burst') {
    b.slow = 0;
    b.v = Math.min(118, b.v + 27);
  } else if (kind === 'pulse') {
    r.pulses.push({ ...item, expires: r.time + abilities.pulse.duration });
  } else if (kind === 'vault') {
    b.slow = 0;
    b.v = Math.min(108, b.v + 11);
  }
  event(b, kind);
}
// Sample the polyline the emitting bike actually rode, including across lap seams.
export function wallAt(w, d, len) {
  const a = w.points;
  if (a.length < 2) return null;
  const local = a[0][0] + gap(d, a[0][0], len);
  if (local < a[0][0] - 1 || local > a.at(-1)[0] + 1) return null;
  let lo = 0,
    hi = a.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (a[m][0] <= local) lo = m;
    else hi = m;
  }
  const u = clamp((local - a[lo][0]) / Math.max(0.001, a[hi][0] - a[lo][0]), 0, 1);
  return a[lo][1] * (1 - u) + a[hi][1] * u;
}
function effects(r) {
  const len = r.track.length;
  for (const w of r.walls) {
    const b = r.bikes[w.owner];
    if (!b.finish && b.active === 'barrier' && r.time - w.at < abilities.barrier.duration) {
      if (b.d - 1.42 - w.points.at(-1)[0] >= 1.6) w.points.push([b.d - 1.42, b.x]);
    }
  }
  for (const wave of r.pulses) {
    const radius = 34 * clamp((r.time - wave.at) / 0.28, 0, 1);
    const near = (d, x) => Math.hypot(gap(wave.d, d, len), wave.x - x) <= radius;
    for (const w of r.walls)
      if (w.owner !== wave.owner && w.points.some(([d, x]) => near(d, x))) w.expires = 0;
    for (const b of r.bikes) {
      if (b.id === wave.owner || b.finish || wave.hit & (1 << b.id) || altitude(b) > 1.3 || !near(b.d, b.x))
        continue;
      wave.hit |= 1 << b.id;
      hit(b, b.x < wave.x ? -1 : 1, 'pulseHit', 14, 0.78, r.bikes[wave.owner]);
    }
  }
  for (const hazards of [r.pulses, r.walls, r.traps]) {
    for (let i = hazards.length - 1; i >= 0; i--) if (hazards[i].expires <= r.time) hazards.splice(i, 1);
  }
  for (const b of r.bikes) {
    if (b.finish || altitude(b) > 1.45) continue;
    for (const w of r.walls) {
      if (b.id === w.owner || !w.expires || w.hit & (1 << b.id)) continue;
      const x = wallAt(w, b.d, len);
      if (x === null || Math.abs(x - b.x) > 1.12) continue;
      w.hit |= 1 << b.id;
      if (b.shield > 0) w.expires = 0;
      hit(b, b.x < x ? -1 : 1, 'barrierHit', 14, 0.56, r.bikes[w.owner]);
    }
    for (const t of r.traps) {
      if (b.id === t.owner || t.hit & (1 << b.id) || Math.hypot(gap(t.d, b.d, len), t.x - b.x) > 3.3)
        continue;
      t.hit |= 1 << b.id;
      hit(b, 0, 'slowed', 0, 0.67, r.bikes[t.owner]);
    }
  }
}
function botInput(race, b, curve) {
  const { length: len, pads, boxes } = race.track;
  const lap = Math.floor(b.d / len);
  const local = mod(b.d, len);
  const padIndex = pads.findIndex((p) => p.d > local);
  const p = pads[padIndex < 0 ? 0 : padIndex];
  const distance = mod(p.d - b.d, len);
  const take = (b.id * 5 + Math.max(0, padIndex) * 3 + lap * 2) % 7 < [2, 3, 5][race.difficulty];
  const line = 5.8 * Math.sin(b.d * 0.0105 + b.id * 2.7) + curve * 110;
  let goal = take && distance < 120 ? p.x : line;
  const i = boxes.findIndex((g) => g.d > local);
  if (!b.item && i >= 0 && boxes[i].d - local < 67) {
    const taken = race.taken[lap * boxes.length + i];
    let best = Infinity;
    for (const [j, x] of boxes[i].lanes.entries()) {
      if (taken[j] || Math.abs(x - line) >= best) continue;
      goal = x;
      best = Math.abs(x - line);
    }
  }
  let behind = false,
    danger = false,
    close = false;
  for (const other of race.bikes) {
    if (other === b || other.finish) continue;
    const space = gap(other.d, b.d, len);
    if (Math.abs(space) < 30) close = true;
    if (space < 0 && space > -86) behind = true;
    if (space > 0 && space < 19 && Math.abs(other.x - b.x) < 2.1) {
      goal = clamp(other.x + (other.x < 0 ? 3.5 : -3.5), -7, 7);
      if (space < 9) danger = true;
    }
  }
  for (const w of race.walls) {
    if (w.owner === b.id) continue;
    const x = wallAt(w, b.d + 24, len);
    if (x !== null && Math.abs(b.x - x) < 2.7) {
      danger = true;
      goal = x + (x > 0 ? -4 : 4);
    }
  }
  for (const t of race.traps) {
    if (t.owner === b.id) continue;
    const d = gap(t.d, b.d, len);
    if (d > 0 && d < 38 && Math.abs(t.x - b.x) < 3.8) {
      danger = true;
      goal = t.x + (t.x > 0 ? -5 : 5);
    }
  }
  if (danger && b.charge >= 1 && b.item !== 'vault') useShield(b);
  if (
    b.item &&
    b.itemAge > 0.84 + b.id * 0.21 &&
    (b.itemAge > 4.6 ||
      b.item === 'burst' ||
      (b.item === 'vault' && danger) ||
      (b.item === 'pulse' && close) ||
      (behind && ['barrier', 'trap'].includes(b.item)))
  )
    deploy(race, b);
  const pace =
    [56, 65, 73][race.difficulty] -
    b.id * 0.68 +
    Math.sin(b.d * 0.012 + b.id) * 1.5 +
    4 * (1 - Math.exp(-(race.level - 1) / 8));
  return { target: pace - Math.abs(curve) * 154, steer: clamp((goal - b.x) * 0.34 + curve * 42, -1, 1) };
}
function advance(r, b, input, dt) {
  for (const k of ['shield', 'boost', 'immune', 'hit', 'contact', 'pickup', 'slow', 'timer'])
    b[k] = Math.max(0, b[k] - dt);
  if (!b.timer) b.active = '';
  if (b.item && !b.pickup) {
    if (!b.itemAge) event(b, 'reveal');
    b.itemAge += dt;
  }
  if (!b.shield) b.charge = Math.min(1, b.charge + dt / RECHARGE);
  const track = r.track,
    curve = track.at(b.d + 3).curve;
  const ai = !b.human ? botInput(r, b, curve) : null;
  if (!ai && input.shield) useShield(b);
  if (!ai && input.use) deploy(r, b);
  const throttle = ai || input.gas,
    brake = !ai && input.brake;
  const full = b.active === 'burst';
  const top = b.slow ? 44 : full ? 118 : (ai ? ai.target : 77) + (b.boost > 0 ? 24 : 0);
  const accel = brake
    ? -45
    : !throttle && !paceBoost(b)
      ? -11
      : b.v > top
        ? -19
        : paceBoost(b)
          ? 44
          : (ai ? 20 : 24) * (1 - (0.59 * b.v) / top);
  b.v = clamp(b.v + accel * dt, 0, Math.max(b.v, top));
  const steer = ai ? ai.steer : input.steer || 0;
  b.steer += (steer - b.steer) * (1 - Math.exp(-dt * 12));
  const drag = curve * b.v * b.v * (full ? 0.049 : 0.096);
  const targetVx = b.steer * Math.min(b.v * 0.52, 12.6) - drag;
  b.vx += (targetVx - b.vx) * (1 - Math.exp(-dt * 7.7));
  b.lean +=
    (clamp(b.steer * 0.52 + curve * b.v * 0.56, -0.88, 0.88) * Math.min(1, b.v * 0.08) - b.lean) *
    (1 - Math.exp(-dt * 8));
  b.x += b.vx * dt;
  if (Math.abs(b.x) > edge) {
    const side = Math.sign(b.x);
    b.x = side * edge;
    hit(b, -side, 'wall', 11, 0.7);
    if (b.vx * side > 0) b.vx = 0;
  }
  const prev = b.d;
  b.d += (b.v * dt) / (1 - curve * b.x);
  const lap = Math.floor(b.d / track.length);
  const local = b.d - lap * track.length;
  for (const [i, p] of track.pads.entries()) {
    const key = lap * track.pads.length + i;
    if (key === b.lastPad || Math.abs(b.x - p.x) > PAD_HALF + 0.24 || altitude(b) > 1.25) continue;
    if (Math.abs(local - p.d) <= 5.2) {
      b.boost = BOOST_TIME;
      b.v = Math.max(b.v, Math.min(b.v + 18, 100));
      b.lastPad = key;
      b.padCount++;
      event(b, 'boost');
    }
  }
  if (!b.item && altitude(b) < 2.2)
    for (const [i, gate] of track.boxes.entries()) {
      const key = lap * track.boxes.length + i;
      if (b.lastGate === key || Math.abs(local - gate.d) >= 1.62) continue;
      const lane = gate.lanes.findIndex((x, j) => !r.taken[key][j] && Math.abs(x - b.x) < 1.54);
      if (lane < 0) continue;
      r.taken[key][lane] = r.time;
      b.lastGate = key;
      pickItem(b);
      break;
    }
  if (lap > 0 && lap > Math.floor(prev / track.length)) {
    const time = r.time - ((b.d - lap * track.length) / (b.d - prev)) * dt;
    b.times.push(time);
    if (lap === LAPS) {
      b.finish = time;
      b.d = r.finishLine;
    } else {
      b.lap = lap + 1;
      event(b, 'lap');
    }
  }
}
// Bike bodies are elongated capsules. Separate them even during hit immunity,
// so a faster bike cannot phase through another at a shared distance.
function contact(r) {
  const len = r.track.length;
  for (let i = 0; i < 6; i++)
    for (let j = i + 1; j < 6; j++) {
      const a = r.bikes[i],
        b = r.bikes[j];
      if (a.finish || b.finish || Math.abs(altitude(a) - altitude(b)) > 1.46) continue;
      const ds = gap(b.d, a.d, len),
        long = Math.abs(ds),
        dx = b.x - a.x;
      const front = ds > 0 ? b : a,
        back = ds > 0 ? a : b;
      const overlap =
        1.36 * Math.sqrt(Math.max(0, 1 - (Math.max(0, long - 1.65) / 1.31) ** 2)) - Math.abs(dx);
      if (long < 2.96 && overlap > 0) {
        const sign = dx < 0 ? -1 : 1;
        const left = sign > 0 ? a : b,
          right = sign > 0 ? b : a;
        const leftMove = clamp(
          overlap * (left.shield ? 0.2 : right.shield ? 0.8 : 0.5),
          Math.max(0, overlap - (edge - right.x)),
          left.x + edge,
        );
        left.x = clamp(left.x - leftMove, -edge, edge);
        right.x = clamp(right.x + overlap - leftMove, -edge, edge);
        if (a.contact > 0 || b.contact > 0) continue;
        const force = clamp(
          4.5 + Math.abs(a.vx - b.vx) * 0.35 + Math.max(0, back.v - front.v) * 0.11,
          4.5,
          11,
        );
        left.vx = -force * (left.shield ? 0.23 : 1);
        right.vx = force * (right.shield ? 0.23 : 1);
        for (const bike of [a, b]) {
          bike.contact = 0.49;
          bike.bumps++;
          if (!bike.shield) {
            bike.hit = 0.29;
            bike.v *= bike === back ? 0.88 : 0.965;
          }
          event(bike, bike.shield ? 'block' : 'bump');
        }
      } else if (
        long >= 2.96 &&
        long < (paceBoost(front) ? 10 : 6) &&
        Math.abs(dx) < 0.64 &&
        back.v > 6 &&
        front.v > 5 &&
        !back.contact
      ) {
        hit(back, back.x > front.x ? 1 : -1, 'contact', 6, 0.86);
      }
    }
}
function physics(r, inputs, dt) {
  r.time += dt;
  for (const b of r.bikes) if (!b.finish) advance(r, b, inputs[b.id] || {}, dt);
  contact(r);
  effects(r);
  r.order.sort((a, b) => (a.finish && b.finish ? a.finish - b.finish : b.d - a.d));
  for (const [i, b] of r.order.entries()) {
    if (b.place > i + 1 && !b.finish) event(b, 'pass');
    b.place = i + 1;
  }
}
export function step(r, input = {}, dt = STEP, others = []) {
  if (r.finished) return;
  others[0] = input;
  physics(r, others, dt);
  const humans = r.bikes.filter((b) => b.human);
  if (!r.finishBy && humans.some((b) => b.finish)) r.finishBy = r.time + 22;
  if (humans.every((b) => b.finish) || (r.finishBy && r.time >= r.finishBy)) {
    // If all humans have crossed, finish simulating the AI for genuine times.
    // In a timed-out lobby, unfinished riders are instead ordered by distance.
    const realTime = r.time;
    if (humans.every((b) => b.finish)) {
      let ticks = 0;
      while (r.bikes.some((b) => !b.finish) && ++ticks < 180 / STEP) physics(r, [], STEP);
    }
    r.time = humans.length === 1 ? r.player.finish : realTime;
    r.finished = true;
    for (const b of humans) event(b, b.place === 1 ? 'victory' : 'finish');
  }
  r.lap = r.player.lap;
  r.place = r.player.place;
}
