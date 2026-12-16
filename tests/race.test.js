import test from 'node:test';
import assert from 'node:assert/strict';
import { createTrack, HALF, mod } from '../docs/track.js';
import { createRace, step, STEP, formatTime, SHIELD_TIME, RECHARGE } from '../docs/race.js';

function advance(r, seconds, input = { gas: true }) {
  for (let n = 0; n < Math.round(seconds / STEP); n++) step(r, input);
}
const { at, length: LENGTH, point, pads } = createTrack();
const FINISH = LENGTH * 3;
test('Six starts precede the line, crossing it starts lap one', () => {
  const r = createRace();
  assert.equal(r.bikes.length, 6);
  assert.equal(r.place, 6);
  advance(r, 2);
  assert.ok(r.player.d > 0);
  assert.equal(r.lap, 1);
  assert.equal(r.player.times.length, 0);
});
test('Track and bank connect continuously at the lap boundary', () => {
  assert.equal(point(0).distanceTo(point(LENGTH)), 0);
  for (const lane of [-HALF, 0, HALF]) {
    for (let d = -1; d < LENGTH; d++) assert.ok(point(d, lane).distanceTo(point(d + 1, lane)) < 1.6);
  }
  assert.equal(pads.length, 9);
});
test('Gas, steering and braking work independently', () => {
  const r = createRace();
  advance(r, 0.2, {});
  assert.equal(r.player.v, 0);
  advance(r, 0.6, { gas: true, steer: -1 });
  assert.ok(r.player.x < 3 && r.player.v > 0);
  advance(r, 0.7, { brake: true });
  assert.equal(r.player.v, 0);
});
test('Boost needs a lane match and triggers once per crossing', () => {
  const r = createRace(),
    b = r.player;
  b.d = pads[0].d - 6;
  b.x = pads[0].x;
  b.v = 55;
  advance(r, 0.12);
  assert.ok(b.boost > 0 && b.v > 70);
  assert.equal(b.padCount, 1);
  advance(r, 1.8);
  assert.equal(b.boost, 0);
  b.d = LENGTH + pads[0].d - 6;
  b.x = 6;
  advance(r, 0.12);
  assert.equal(b.padCount, 1);
  b.d = 2 * LENGTH + pads[0].d - 6;
  b.x = 0;
  advance(r, 0.12);
  assert.equal(b.padCount, 2);
});
test('Shield prevents impact loss and recharges only after expiry', () => {
  for (const shield of [true, false]) {
    const r = createRace(),
      b = r.player;
    b.x = HALF;
    b.v = 70;
    step(r, { gas: true, shield });
    assert.ok(r.events.includes(shield ? 'block' : 'wall'));
    assert.equal(b.v >= 70, shield);
    if (!shield) continue;
    advance(r, SHIELD_TIME + 0.1, {});
    assert.equal(b.shield, 0);
    step(r, { shield: true });
    assert.equal(b.shield, 0);
    advance(r, RECHARGE, {});
    assert.equal(b.charge, 1);
    step(r, { shield: true });
    assert.equal(b.shield, SHIELD_TIME);
  }
});
test('Unprotected contact with a light trail reduces speed', () => {
  const r = createRace();
  r.player.d = r.bikes[1].d - 4;
  r.player.x = r.bikes[1].x;
  r.player.v = 64;
  r.bikes[1].v = 60;
  step(r, { gas: true });
  assert.ok(r.events.includes('contact'));
  assert.ok(Math.abs(r.player.v - 64 * 0.86) < 0.15);
});
test('Standing still lets every opponent complete three laps, never the player', () => {
  const r = createRace();
  advance(r, 170, {});
  assert.equal(r.finished, false);
  assert.equal(r.bikes.filter((b) => b.finish > 0).length, 5);
  assert.equal(r.player.d, -24);
});
test('A complete race can be won on each difficulty with discrete key presses', () => {
  for (let level = 0; level < 3; level++) {
    const r = createRace(level),
      b = r.player;
    let steer = 0;
    for (let i = 0; i < 20000 && !r.finished; i++) {
      const target = pads.find((p) => p.d > mod(b.d, LENGTH)) || pads[0];
      if (i % 18 === 0) {
        const err =
          (mod(target.d - b.d, LENGTH) < 155 ? target.x : 0) - b.x - 0.16 * b.vx + at(b.d + 6).curve * 130;
        steer = Math.abs(err) > 0.84 ? Math.sign(err) : 0;
      }
      step(r, { gas: true, steer, shield: b.charge >= 1 && i > 255, use: i % 108 === 0 });
    }
    assert.equal(b.d, FINISH);
    assert.equal(r.lap, 3);
    assert.equal(r.place, 1);
    assert.equal(b.times.length, 3);
    assert.equal(r.time, b.finish);
    assert.ok(r.events.includes('victory'));
    assert.ok(b.times[0] < b.times[1] && b.times[1] < b.times[2]);
    assert.ok(b.padCount <= 27);
    const time = r.time;
    step(r, { gas: true });
    assert.equal(r.time, time);
  }
});
test('Unsteered race ends with a complete ranking and a non-winning result', () => {
  const r = createRace(1);
  advance(r, 170);
  assert.ok(r.finished && r.place > 1);
  assert.ok(r.events.includes('finish'));
  assert.equal(r.order.length, 6);
  assert.equal(r.order[r.place - 1], r.player);
  assert.equal(formatTime(59.9998), '01:00.000');
});
