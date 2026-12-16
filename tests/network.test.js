import test from 'node:test';
import assert from 'node:assert/strict';
import { Room, safeName, pack, unpack, snapshot, readFrame } from '../docs/network.js';
import { createRace, step, STEP } from '../docs/race.js';
import { fresh, award } from '../docs/career.js';

const offer = {
  type: 'offer',
  seat: 1,
  id: '0123456789abcdef',
  name: 'Käpt’n',
  sdp: 'v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\na=candidate:1 1 udp 998 room.local 4567 typ host\r\n',
};

test('Invitation links, copied text and replies retain their seat and session', async () => {
  const code = await pack(offer);
  assert.deepEqual(await unpack('https://example.test/LineRacer/#join=' + code, 'offer'), offer);
  assert.deepEqual(await unpack('  ' + code.slice(0, 20) + '\n' + code.slice(20), 'offer'), offer);
  await assert.rejects(unpack(code, 'answer'));
  const other = await pack({ ...offer, type: 'answer', seat: 4 });
  const room = new Room(true, 'Eva', {});
  room.pending = { seat: 1, id: offer.id };
  await assert.rejects(room.accept(other), /anderen Einladung/);
  assert.equal(safeName(' <Mïrä>\n💥'), 'Mïrä');
  assert.equal(safeName('***', 'Pilot 3'), 'Pilot 3');
});
test('Reject damaged codes, extra seats, relays and requests for media', async () => {
  for (const data of [
    { ...offer, seat: 6 },
    { ...offer, seat: 0 },
    { ...offer, id: '' },
    { ...offer, sdp: offer.sdp + 'm=audio 9 RTP/AVP 0\r\n' },
    { ...offer, sdp: offer.sdp + 'a=candidate:2 1 udp 998 relay.test 6543 typ relay\r\n' },
    { ...offer, sdp: offer.sdp.replace('typ host', 'typ srflx') },
  ])
    await assert.rejects(unpack(await pack(data), 'offer'));
  for (const raw of ['LRZ.invalid', 'X', 'A'.repeat(25000)]) await assert.rejects(unpack(raw, 'offer'));
});
test('Guest snapshots preserve movement, wall samples and local perspective and ignore stale frames', () => {
  const host = createRace(1, undefined, ['A', 'B']);
  const guest = createRace(1, host.track, ['A', 'B']);
  host.bikes[0].item = 'barrier';
  for (let i = 0; i < 110; i++) step(host, { gas: true, use: i === 0 }, STEP, [null, { gas: true }]);
  const data = snapshot(host, 0, 9);
  assert.equal(readFrame(guest, JSON.parse(JSON.stringify(data)), 1), true);
  assert.equal(guest.player.id, 1);
  assert.equal(guest.place, host.bikes[1].place);
  assert.ok(Math.abs(host.bikes[0].v - guest.bikes[0].v) < 0.001);
  assert.equal(guest.walls[0].points.length, host.walls[0].points.length);
  assert.ok(guest.walls[0].points.length > 1);
  for (const changes of [
    { serial: 8 },
    { level: 2 },
    { riders: [] },
    { walls: [[6, 0, 0, 0, [[1, 2]]]] },
    { traps: [[0, 2, NaN, 0, 0, 0]] },
  ])
    assert.equal(readFrame(guest, { ...data, serial: 10, t: 42, ...changes }, 1), false);
  assert.equal(guest.lastSerial, 9);
  assert.equal(guest.time, data.t);
});
test('A reliable finish gives host and guest identical scores even after missing snapshots', () => {
  const host = createRace(1, undefined, ['A', 'B']);
  const guest = createRace(1, host.track, ['A', 'B']);
  for (let i = 0; i < 18000 && !host.finished; i++)
    step(host, { gas: true }, STEP, [null, { gas: true, use: true }]);
  assert.ok(host.finished);
  const end = snapshot(host, 0, 500);
  assert.equal(end.type, 'end');
  assert.ok(readFrame(guest, end, 1));
  assert.deepEqual(award(fresh(), host), award(fresh(), guest));
  assert.equal(readFrame(guest, { ...end, serial: 501 }, 1), false);
});
