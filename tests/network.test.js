import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Room, onlineSlot, safeName, pack, unpack, snapshot, readFrame } from '../docs/network.js';
import { createRace, step, STEP } from '../docs/race.js';
import { fresh, award } from '../docs/career.js';
import { qr, scan } from '../docs/lib/qr.js';
import { extraServer } from '../docs/wire.js';

const offer = {
  type: 'offer',
  seat: 1,
  id: '0123456789abcdef0123456789abcdef',
  name: 'Käpt’n',
  sdp: 'v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\na=candidate:1 1 udp 998 room.local 4567 typ host\r\n',
};

function grid(...seats) {
  const room = new Room(true, 'Host', {});
  for (const seat of seats) room.peers.set(seat, { seat, seen: 1 });
  return room;
}

test('A slow WebGL startup must not trigger the running-race heartbeat timeout', () => {
  const room = grid(1);
  const peer = room.peers.get(1);
  room.startLoading(11);
  assert.equal(room.silent(peer, peer.seen + 8500), false);
  assert.equal(room.silent(peer, peer.seen + 32000), false);
  room.finishLoading();
  assert.equal(room.silent(peer, peer.seen + 100), false);
  assert.equal(room.silent(peer, peer.seen + 7200), true);
});

test('The shared countdown needs the host and every original rider, in either order', () => {
  const room = grid(1, 3);
  room.startLoading(1);
  assert.equal(room.confirmReady(1, 3), false);
  assert.equal(room.confirmReady(1, 3), false);
  assert.equal(room.confirmReady(1, 1), false);
  assert.equal(room.confirmReady(1, 0), true);
  room.finishLoading();
  assert.equal(room.confirmReady(1, 1), false);
  room.startLoading(2);
  assert.equal(room.confirmReady(2, 0), false);
  assert.equal(room.confirmReady(1, 1), false);
  assert.equal(room.confirmReady(2, 3), false);
  assert.equal(room.confirmReady(2, 1), true);
});

test('A disconnect during loading cannot silently start a solo or reduced LAN race', () => {
  const room = grid(1, 2);
  room.startLoading(1);
  assert.equal(room.confirmReady(1, 1), false);
  room.peers.delete(1);
  assert.equal(room.confirmReady(1, 0), false);
  assert.equal(room.confirmReady(1, 2), false);
  const empty = grid();
  empty.startLoading(7);
  assert.equal(empty.confirmReady(7, 0), false);
});

test('A guest confirms its own seat once, and only for the current attempt', () => {
  const guest = new Room(false, 'iPhone', {});
  guest.slot = 3;
  guest.peers.set(3, { seat: 3, seen: 1 });
  guest.startLoading(4);
  assert.equal(guest.confirmReady(3, 3), false);
  assert.equal(guest.confirmReady(4, 0), false);
  assert.equal(guest.confirmReady(4, 3), true);
  assert.equal(guest.confirmReady(4, 3), false);
});

test('Mixed versions cannot enter a room with incompatible start messages', async () => {
  const guest = new Room(false, 'iPhone', {});
  const old = { ...offer, protocol: 3, id: offer.id.slice(0, 16) };
  await assert.rejects(guest.join(await pack(old)), /Spielversionen/);
  await assert.rejects(guest.join(await pack(offer)), /Spielversionen/);
  const room = grid();
  room.pending = { seat: offer.seat, id: offer.id };
  await assert.rejects(room.accept(await pack({ ...offer, type: 'answer' })), /Spielversionen/);
  assert.equal(room.pending.id, offer.id);
});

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
  for (const raw of ['LR2.invalid', 'X', 'A'.repeat(25000)]) await assert.rejects(unpack(raw, 'offer'));
  await assert.rejects(unpack('LRZ.invalid', 'offer'), /neu laden/);
});
test('A compact response survives a QR round trip, line breaks and invisible paste characters', async () => {
  const value = {
    ...offer,
    type: 'answer',
    name: 'Gäste 2',
    sdp:
      offer.sdp +
      'a=ice-options:trickle\r\na=setup:active\r\na=mid:0\r\na=sctp-port:5000\r\na=max-message-size:262144\r\n',
  };
  const data = await pack(value);
  assert.ok(data.startsWith('LR2.'));
  assert.ok(data.length < 210);
  const symbol = qr(0, 'M');
  symbol.addData(data);
  symbol.make();
  const n = symbol.getModuleCount(),
    side = (n + 8) * 4;
  const pixels = new Uint8ClampedArray(side * side * 4).fill(255);
  for (let y = 0; y < n * 4; y++)
    for (let x = 0; x < n * 4; x++) {
      if (!symbol.isDark(y >> 2, x >> 2)) continue;
      const offset = ((y + 16) * side + x + 16) * 4;
      pixels.fill(0, offset, offset + 3);
    }
  const reply = scan(pixels, side, side).data;
  assert.equal(reply, data);
  assert.deepEqual(await unpack(reply.slice(0, 48) + '\u200B\n' + reply.slice(48), 'answer'), value);
});
test('Guests see the same missing boxes and the same remaining spin time as the host', () => {
  const host = createRace(1, undefined, ['A', 'B']);
  const guest = createRace(1, host.track, ['A', 'B']);
  const bike = host.bikes[1];
  bike.d = host.track.boxes[0].d - 1;
  bike.x = host.track.boxes[0].lanes[4];
  step(host, {}, STEP, [null, { gas: true }]);
  const data = snapshot(host, 0, 1);
  assert.equal(readFrame(guest, { ...data, taken: [] }, 1), false);
  assert.equal(readFrame(guest, data, 1), true);
  assert.ok(guest.taken[0][4] > 0);
  assert.equal(guest.taken[0].filter(Boolean).length, 1);
  assert.equal(guest.player.pickup, bike.pickup);
  assert.equal(guest.player.item, bike.item);
  for (let i = 0; i < 200; i++) step(host, {}, STEP, [null, { gas: true }]);
  assert.ok(readFrame(guest, snapshot(host, 0, 2), 1));
  assert.equal(guest.player.pickup, 0);
  assert.ok(guest.player.itemAge > 0);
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

test('The online invitation names one seat and requires a complete key', async () => {
  const valid = '#online=5.' + offer.id;
  assert.deepEqual(onlineSlot(valid), { seat: 5, key: offer.id });
  for (const hash of [
    valid.slice(0, -1),
    valid + '0',
    valid + '?x',
    valid.replace('5.', '0.'),
    valid.replace('5.', '6.'),
    valid.replace('.', '/'),
    valid.replace('#online=', '#join='),
  ])
    assert.equal(onlineSlot(hash), null);

  const host = grid();
  host.names.fill('belegt');
  await assert.rejects(host.online(null, []), /belegt/);
  host.locked = true;
  await assert.rejects(host.online(null, []), /offener Raum/);
  const guest = new Room(false, 'Gast', {});
  await assert.rejects(guest.online({ seat: 1, key: [offer.id] }, []), /Startplatz/);
  guest.close();
  await assert.rejects(guest.online(onlineSlot(valid), []), /offener Raum/);
});

test('The online seat stays free until a name arrives on the open channel, and is released on exit', (t) => {
  const host = grid(),
    messages = [];
  t.after(() => host.close());
  const channel = { readyState: 'open', send: (v) => messages.push(JSON.parse(v)) };
  let ended = 0;
  const peer = { seat: 2, wire: { end: () => ended++ }, channel, frames: channel };
  host.pending = peer;
  host.bind(peer);
  const send = (value) => channel.onmessage({ data: JSON.stringify(value) });
  send({ type: 'keys', mask: 1 });
  send({ type: 'sync', name: 7 });
  assert.equal(host.peers.size, 0);
  assert.equal(host.names[2], null);
  assert.equal(host.inputs[2], undefined);
  send({ type: 'sync', name: ' <Mira> ', seat: 4 });
  assert.equal(host.pending, null);
  assert.equal(host.peers.get(2), peer);
  assert.deepEqual(messages[0].names, ['Host', null, 'Mira', null, null, null]);
  send({ type: 'keys', mask: 1, seat: 4 });
  assert.equal(host.inputs[2].gas, true);
  assert.equal(host.inputs[4], undefined);
  send({ type: 'leave' });
  assert.equal(host.names[2], null);
  assert.equal(host.peers.size, 0);
  assert.equal(ended, 1);
  send({ type: 'sync', name: 'Mira' });
  assert.equal(host.peers.size, 0);
});

test('Cancelling a pending link closes it exactly once and leaves existing riders alone', () => {
  const host = grid(1);
  let ended = 0;
  host.names[1] = 'Pilot';
  host.pending = { seat: 2, wire: { end: () => ended++ } };
  host.cancel();
  host.cancel();
  assert.equal(ended, 1);
  assert.equal(host.pending, null);
  assert.equal(host.names[1], 'Pilot');
  assert.equal(host.peers.size, 1);
});

test('The local data channel module matches its pinned integrity value', () => {
  const bundle = readFileSync(new URL('../docs/lib/pq.min.js', import.meta.url));
  const hash = createHash('sha256').update(bundle).digest('base64');
  assert.equal(hash, 'xn25zn9d3IYo3LrOv7J4EIJ3ea4NMD0llOJGSTrQobk=');
  const html = readFileSync(new URL('../docs/index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('src="lib/pq.min.js" integrity="sha256-' + hash + '"'));
});

test('Optional relay settings require a TURN URL and both credentials', () => {
  assert.deepEqual(extraServer('', '', ''), []);
  const urls = 'turns:relay.example:5349?transport=tcp';
  assert.deepEqual(extraServer(urls, 'test', 'test'), [{ urls, username: 'test', credential: 'test' }]);
  assert.throws(() => extraServer(urls, '', 'test'));
  assert.throws(() => extraServer('https://relay.example', 'test', 'test'));
});
