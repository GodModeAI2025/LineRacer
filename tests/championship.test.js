import test from 'node:test';
import assert from 'node:assert/strict';
import { createTrack, HALF } from '../docs/track.js';
import { createRace, step, wallAt, altitude, abilities, STEP, DRAW_TIME } from '../docs/race.js';
import { fresh, award, standings, validCareer, POINTS } from '../docs/career.js';

test('Level number deterministically generates distinct closed, traversable layouts', () => {
  const keys = new Set();
  for (const n of [...Array.from({ length: 75 }, (_, i) => i + 1), 10000, 50001, 2 ** 32 + 1, 9876543210]) {
    const a = createTrack(n),
      b = createTrack(n);
    assert.deepEqual(a.pads, b.pads);
    assert.deepEqual(a.at(143.7), b.at(143.7));
    const key = [a.length, a.at(342).x.toFixed(3), a.at(74).z.toFixed(3)].join('/');
    assert.ok(!keys.has(key));
    keys.add(key);
    assert.ok(a.length > 1400 && a.length < 3500);
    assert.ok(a.point(-0.01).distanceTo(a.point(a.length - 0.01)) < 0.00001);
    for (let i = 0; i < a.length; i += 7) {
      const f = a.at(i);
      assert.ok(Math.abs(f.curve) < 0.019);
      assert.ok(Math.abs(f.grade) < 0.18);
      assert.ok(a.point(i, HALF).distanceTo(a.point(i, -HALF)) >= 20);
    }
  }
});
test('Career awards every rider once per level, sorts by totals and advances indefinitely', () => {
  let c = fresh();
  const r = createRace();
  assert.strictEqual(award(c, r), c);
  for (let i = 0; i < 20000 && !r.finished; i++) step(r, { gas: true, use: true });
  assert.ok(r.finished);
  assert.ok(r.bikes.every((b) => b.finish > 0));
  const next = award(c, r);
  assert.equal(next.level, 2);
  assert.deepEqual(
    r.order.map((b) => next.points[b.id]),
    POINTS,
  );
  assert.deepEqual(
    standings(next),
    r.order.map((b) => b.id),
  );
  assert.strictEqual(award(next, r), next);
  assert.equal(next.wins[r.order[0].id], 1);
  assert.ok(validCareer(JSON.parse(JSON.stringify(next))));
  assert.ok(!validCareer({ ...c, level: 0 }));
  assert.ok(!validCareer({ ...c, points: [-1] }));
});
function isolated() {
  const r = createRace(1, createTrack(), ['Ich', 'Du']);
  for (let i = 2; i < 6; i++) r.bikes[i].d = 900 + i * 37;
  const [a, b] = r.bikes;
  a.d = 210;
  b.d = 170;
  a.x = b.x = 0;
  a.v = b.v = 59;
  return { r, a, b };
}
const advance = (r, n, input = { gas: true }, other = { gas: true }) => {
  for (let i = 0; i < n; i++) step(r, input, STEP, [input, other]);
};
test('Gate awards once per rider per pass and does not replace a held item', () => {
  const { r, a, b } = isolated();
  const gate = r.track.boxes[0];
  a.d = b.d = gate.d - 1.6;
  a.x = 0;
  b.x = 3.2;
  advance(r, 2);
  assert.equal(a.item, 'barrier');
  assert.equal(b.item, 'barrier');
  advance(r, Math.floor(DRAW_TIME / STEP) - 5, { use: true, gas: true });
  assert.equal(a.used, 0);
  assert.ok(a.pickup > 0);
  advance(r, 8);
  assert.equal(a.pickup, 0);
  assert.equal(a.events.filter((e) => e === 'reveal').length, 1);
  advance(r, 1, { use: true });
  assert.equal(a.item, '');
  assert.equal(a.used, 1);
  assert.equal(a.items, 1);
  b.d = r.track.boxes[1].d - 1;
  b.x = r.track.boxes[1].lanes[0];
  advance(r, 3);
  assert.equal(b.items, 1);
});
test('Consumable bag deals every ability, and E cannot deploy twice', () => {
  const { r, a } = isolated(),
    seen = [];
  for (const g of r.track.boxes) {
    a.d = g.d - 1;
    a.x = g.lanes[1];
    a.timer = 0;
    a.active = '';
    advance(r, 1);
    seen.push(a.item);
    advance(r, Math.ceil(DRAW_TIME / STEP) + 1);
    advance(r, 2, { use: true });
  }
  assert.deepEqual(seen.sort(), Object.keys(abilities).sort());
  assert.equal(a.used, seen.length);
});
test('A specific box disappears for all riders until the next lap, leaving the other lanes untouched', () => {
  const { r, a, b } = isolated();
  const gate = r.track.boxes[0];
  a.d = gate.d - 1;
  a.x = gate.lanes[1];
  b.d = a.d - 11;
  b.x = a.x;
  advance(r, 27);
  assert.equal(a.items, 1);
  assert.equal(b.items, 0);
  assert.deepEqual(r.taken[0].map(Boolean), [false, true, false, false, false, false]);
  b.d = gate.d - 1;
  b.x = gate.lanes[2];
  advance(r, 1);
  assert.equal(b.items, 1);
  assert.ok(r.taken[0][2]);
  b.d = r.track.length + gate.d - 1;
  b.x = gate.lanes[1];
  b.item = '';
  b.pickup = 0;
  advance(r, 1);
  assert.equal(b.items, 2);
  assert.ok(r.taken[r.track.boxes.length][1]);
  assert.ok(
    createRace(1, r.track)
      .taken.flat()
      .every((t) => !t),
  );
});
test('Bike collisions separate both bodies, reduce speed, rebound and honor a shield', () => {
  const { r, a, b } = isolated();
  b.d = a.d - 0.2;
  b.x = 0.1;
  advance(r, 1, { shield: true, gas: true });
  assert.ok(b.x - a.x > 1.3);
  assert.ok(a.v >= 59 && b.v < 59);
  assert.equal(a.bumps, 1);
  assert.equal(b.bumps, 1);
  assert.ok(b.vx > 0 && a.vx < 0);
});
test('A wall follows lane changes across the lap line, blocks rivals once, and expires', () => {
  const { r, a, b } = isolated();
  a.d = r.track.length - 26;
  b.d = a.d - 110;
  a.item = 'barrier';
  advance(r, 75, { gas: true, use: true, steer: 1 });
  assert.equal(r.walls.length, 1);
  const w = r.walls[0];
  assert.ok(w.points.length > 10);
  const x = wallAt(w, 3, r.track.length);
  assert.ok(x > 1);
  b.d = 3;
  b.x = x;
  advance(r, 1);
  assert.equal(a.hits, 1);
  assert.ok(b.events.includes('barrierHit') && b.v < 52);
  advance(r, 850);
  assert.equal(r.walls.length, 0);
});
test('Pulse clears opposing barriers, affects nearby riders and respects their shield', () => {
  for (const shield of [true, false]) {
    const { r, a, b } = isolated();
    a.item = 'pulse';
    b.item = 'barrier';
    b.d = a.d - 11;
    advance(r, 26, { use: true, gas: true }, { use: true, shield, gas: true });
    assert.equal(r.walls.length, 0);
    assert.equal(b.events.includes('pulseHit'), !shield);
    assert.equal(b.events.includes('block'), shield);
  }
});
test('Vault clears active traps, a direct hit slows, and hyperboost exceeds normal pace', () => {
  const { r, a, b } = isolated();
  a.item = 'trap';
  b.item = 'vault';
  advance(r, 61, { use: true, gas: true }, { use: true, gas: true });
  assert.ok(altitude(b) > 2);
  assert.equal(b.slow, 0);
  advance(r, 143);
  assert.equal(altitude(b), 0);
  b.d = r.traps[0].d - 2;
  b.x = r.traps[0].x;
  advance(r, 2);
  assert.ok(b.slow > 0);
  b.item = 'burst';
  advance(r, 120, { gas: true }, { gas: true, use: true });
  assert.ok(b.v > 77 && !b.slow);
});
test('A LAN heat waits for all humans, then closes after the grace period', () => {
  const { r, a, b } = isolated();
  a.d = r.finishLine - 0.1;
  b.v = 0;
  advance(r, 2, { gas: true }, {});
  assert.ok(a.finish > 0 && !r.finished && r.finishBy > 21);
  advance(r, 2750, { gas: true }, {});
  assert.ok(r.finished && !b.finish);
});
