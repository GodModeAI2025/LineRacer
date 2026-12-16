import { abilities } from './race.js';
import { validCareer } from './career.js';

// A "room" lives exclusively inside the host browser. The invitation and
// reply carry the complete gathered description, so no rendezvous service,
// discovery beacon, STUN server or TURN relay is involved.
export const safeName = (s, fallback = 'Pilot') =>
  String(s ?? '')
    .normalize('NFC')
    .replace(/[^\p{L}\p{M}\p{N} _.-]/gu, '')
    .trim()
    .slice(0, 14) || fallback;
const token = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(8)), (v) => v.toString(16).padStart(2, '0')).join('');

async function transform(bytes, stream) {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
  const result = [];
  for (;;) {
    const part = await reader.read();
    if (part.done) break;
    if (result.length + part.value.byteLength > 18000) {
      await reader.cancel();
      throw Error('Code zu groß.');
    }
    result.push(...part.value);
  }
  return new Uint8Array(result);
}
export async function pack(value) {
  let bytes = new TextEncoder().encode(JSON.stringify(value));
  let head = 'LR1.';
  if (typeof CompressionStream === 'function') {
    bytes = await transform(bytes, new CompressionStream('deflate'));
    head = 'LRZ.';
  }
  return (
    head +
    btoa(String.fromCharCode(...bytes))
      .replaceAll('+', '-')
      .replaceAll('/', '_')
      .replaceAll('=', '')
  );
}
export async function unpack(raw, type) {
  if (typeof raw !== 'string' || raw.length > 24000) throw Error('Ungültiger Code.');
  const code = raw.trim().split('#join=').at(-1).replace(/\s/g, '');
  if (!/^LR[Z1]\.[\w-]+$/.test(code)) throw Error('Bitte einen vollständigen LineRacer-Code einfügen.');
  let value;
  try {
    let data = Uint8Array.from(atob(code.slice(4).replaceAll('-', '+').replaceAll('_', '/')), (x) =>
      x.charCodeAt(0),
    );
    if (code[2] === 'Z') data = await transform(data, new DecompressionStream('deflate'));
    value = JSON.parse(new TextDecoder().decode(data));
  } catch {
    throw Error('Der Code ist beschädigt. Bitte erneut kopieren.');
  }
  if (!value || value.type !== type)
    throw Error(
      type === 'offer'
        ? 'Hier gehört die Einladung hinein.'
        : 'Hier gehört der Antwortcode des Gastes hinein.',
    );
  if (
    !Number.isInteger(value.seat) ||
    value.seat < 1 ||
    value.seat > 5 ||
    typeof value.id !== 'string' ||
    !/^[0-9a-f]{16}$/.test(value.id) ||
    typeof value.sdp !== 'string' ||
    value.sdp.length > 14000 ||
    !/^m=application /m.test(value.sdp) ||
    /^m=(audio|video) /m.test(value.sdp) ||
    !/^a=candidate:.* typ host/m.test(value.sdp) ||
    /^a=candidate:(?!.* typ host)/m.test(value.sdp)
  )
    throw Error('Ungültige lokale Verbindung.');
  return value;
}
async function gather(pc, description) {
  await pc.setLocalDescription(description);
  if (pc.iceGatheringState !== 'complete') {
    await new Promise((resolve) => {
      const end = () => {
        clearTimeout(timer);
        pc.removeEventListener('icegatheringstatechange', check);
        resolve();
      };
      const check = () => {
        if (pc.iceGatheringState === 'complete' || pc.signalingState === 'closed') end();
      };
      const timer = setTimeout(end, 5500);
      pc.addEventListener('icegatheringstatechange', check);
      check();
    });
  }
  const sdp = pc.localDescription?.sdp;
  if (!sdp || !/^a=candidate:.* typ host/m.test(sdp))
    throw Error('Keine lokale Verbindung verfügbar. WLAN und Browserfreigabe prüfen.');
  return sdp;
}
function send(channel, payload, cap = 300000) {
  if (channel?.readyState !== 'open' || channel.bufferedAmount > cap) return false;
  try {
    channel.send(payload);
    return true;
  } catch {
    return false;
  }
}

export class Room {
  constructor(isHost, name, callbacks) {
    this.host = isHost;
    this.name = safeName(name, isHost ? 'Host' : 'Gast');
    this.slot = isHost ? 0 : -1;
    this.hooks = callbacks;
    this.peers = new Map();
    this.pending = null;
    this.closed = false;
    this.names = [isHost ? this.name : null, null, null, null, null, null];
    this.inputs = [];
    this.locked = false;
  }
  info(extra = {}) {
    return { type: 'lobby', names: this.names, ...extra };
  }
  peer(seat, id) {
    if (!window.RTCPeerConnection) throw Error('Dieser Browser unterstützt keine Direktverbindung.');
    const pc = new RTCPeerConnection({ iceServers: [], iceCandidatePoolSize: 0 });
    const p = { pc, seat, id, opened: false, closed: false, last: performance.now() };
    this.pending = p;
    const channel = pc.createDataChannel('race-control', { negotiated: true, id: 0, ordered: true });
    const frames = pc.createDataChannel('race-frames', {
      negotiated: true,
      id: 1,
      ordered: false,
      maxRetransmits: 0,
    });
    p.channel = channel;
    p.frames = frames;
    const open = () => {
      if (
        p.opened ||
        p.closed ||
        this.closed ||
        channel.readyState !== 'open' ||
        frames.readyState !== 'open'
      )
        return;
      p.opened = true;
      clearTimeout(p.timer);
      // Some browsers leave a closed tab's data channels open for tens of
      // seconds. Paused races and the lobby also need a sign of life.
      p.seen = performance.now();
      p.heartbeat = setInterval(() => {
        if (performance.now() - p.seen > 6500) this.drop(p);
        else send(channel, '{"type":"ping"}');
      }, 1100);
      this.pending = null;
      this.peers.set(seat, p);
      if (this.host) {
        this.names[seat] = p.name || 'Gast ' + seat;
        this.broadcast(this.info());
      }
      this.hooks.change?.('open', seat);
    };
    channel.onopen = open;
    frames.onopen = open;
    channel.onclose = frames.onclose = () => this.drop(p);
    pc.onconnectionstatechange = () => {
      clearTimeout(p.grace);
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') this.drop(p);
      if (pc.connectionState === 'disconnected') p.grace = setTimeout(() => this.drop(p), 8000);
    };
    const read = (raw, isFrame) => {
      if (p.closed || !p.opened || typeof raw !== 'string' || raw.length > (this.host ? 300 : 64000)) return;
      let v;
      try {
        v = JSON.parse(raw);
      } catch {
        return;
      }
      if (!v || typeof v !== 'object') return;
      p.seen = performance.now();
      if (v.type === 'ping') return;
      if (this.host) {
        if (isFrame) return;
        if (v.type === 'keys') {
          const mask = v.mask;
          if (!Number.isInteger(mask) || mask < 0 || mask > 63) return;
          const before = this.inputs[seat];
          this.inputs[seat] = {
            gas: !!(mask & 1),
            brake: !!(mask & 2),
            steer: Number(!!(mask & 4)) - Number(!!(mask & 8)),
            shield: !!(mask & 16) || !!before?.shield,
            use: !!(mask & 32) || !!before?.use,
          };
          p.last = performance.now();
        } else if (v.type === 'ready') this.hooks.data?.(v, seat);
        else if (v.type === 'leave') this.drop(p);
      } else {
        if (isFrame !== (v.type === 'frame')) return;
        if (v.type === 'lobby' || v.type === 'start') {
          if (!Array.isArray(v.names) || v.names.length !== 6) return;
          this.names = v.names.map((n) => (n ? safeName(n) : null));
          if (v.type === 'start' && (!validCareer(v.career) || ![0, 1, 2].includes(v.difficulty))) return;
        }
        if (v.type === 'close') this.drop(p);
        else this.hooks.data?.(v, seat);
      }
    };
    channel.onmessage = (e) => read(e.data, false);
    frames.onmessage = (e) => read(e.data, true);
    return p;
  }
  timeout(p) {
    clearTimeout(p.timer);
    p.timer = setTimeout(() => {
      if (!p.opened) this.drop(p);
    }, 90000);
  }
  async invite() {
    if (!this.host || this.locked || this.closed) throw Error('Kein offener Raum.');
    this.cancel();
    const seat = this.names.findIndex((n) => !n);
    if (seat < 1) throw Error('Alle Plätze sind belegt.');
    const p = this.peer(seat, token());
    const sdp = await gather(p.pc, await p.pc.createOffer());
    if (p.closed) throw Error('Einladung abgebrochen.');
    return pack({ type: 'offer', id: p.id, seat, name: this.name, sdp });
  }
  async join(code) {
    if (this.host || this.closed) throw Error('Bitte zuerst eine Lobby wählen.');
    this.cancel();
    const offer = await unpack(code, 'offer');
    if (this.closed) return;
    const p = this.peer(offer.seat, offer.id);
    this.slot = p.seat;
    await p.pc.setRemoteDescription({ type: 'offer', sdp: offer.sdp });
    const sdp = await gather(p.pc, await p.pc.createAnswer());
    this.timeout(p);
    return pack({ type: 'answer', id: p.id, seat: p.seat, name: this.name, sdp });
  }
  async accept(code) {
    const p = this.pending;
    if (!this.host || !p) throw Error('Erstelle zuerst eine Einladung.');
    const answer = await unpack(code, 'answer');
    if (answer.seat !== p.seat || answer.id !== p.id)
      throw Error('Die Antwort gehört zu einer anderen Einladung.');
    p.name = safeName(answer.name, 'Gast ' + p.seat);
    await p.pc.setRemoteDescription({ type: 'answer', sdp: answer.sdp });
    if (!p.opened) this.timeout(p);
  }
  cancel() {
    if (this.pending) this.drop(this.pending, true);
  }
  drop(p, quiet = false) {
    if (!p || p.closed) return;
    p.closed = true;
    clearInterval(p.heartbeat);
    clearTimeout(p.grace);
    clearTimeout(p.timer);
    if (this.pending === p) this.pending = null;
    this.peers.delete(p.seat);
    this.names[p.seat] = null;
    this.inputs[p.seat] = null;
    p.pc.close();
    if (this.host && !this.locked && p.opened) this.broadcast(this.info());
    if (!quiet && !this.closed) this.hooks.change?.(p.opened ? 'lost' : 'failed', p.seat);
  }
  close() {
    if (this.closed) return;
    this.closed = true;
    this.broadcast({ type: this.host ? 'close' : 'leave' });
    this.cancel();
    for (const p of this.peers.values()) this.drop(p, true);
  }
  broadcast(value, stream = false) {
    const raw = JSON.stringify(value);
    for (const p of this.peers.values()) send(stream ? p.frames : p.channel, raw, stream ? 55000 : 300000);
  }
  tell(seat, value) {
    return send(this.peers.get(seat)?.channel, JSON.stringify(value));
  }
  collect() {
    const out = [];
    const now = performance.now();
    for (const p of this.peers.values()) {
      const input = this.inputs[p.seat];
      if (input && now - p.last < 450) {
        out[p.seat] = { ...input };
        input.shield = input.use = false;
      }
    }
    return out;
  }
}

const fields = [
  'd',
  'x',
  'v',
  'vx',
  'lean',
  'shield',
  'charge',
  'boost',
  'slow',
  'timer',
  'hit',
  'finish',
  'lap',
  'place',
  'padCount',
  'items',
  'hits',
  'used',
  'lastGate',
  'pickup',
  'bumps',
];
const q = (n) => Math.round(n * 1000) / 1000;
const keys = ['', ...Object.keys(abilities)];
export function snapshot(r, countdown, serial) {
  return {
    type: r.finished ? 'end' : 'frame',
    serial,
    level: r.level,
    t: q(r.time),
    left: q(countdown),
    until: q(r.finishBy),
    riders: r.bikes.map((b) => [
      ...fields.map((k) => q(b[k])),
      keys.indexOf(b.item),
      keys.indexOf(b.active),
      b.times.map(q),
    ]),
    walls: r.walls.map((w) => [w.owner, w.id, q(w.at), q(w.expires), w.points.map(([d, x]) => [q(d), q(x)])]),
    traps: r.traps.map((t) => [t.owner, t.id, q(t.d), q(t.x), q(t.at), q(t.expires)]),
    pulses: r.pulses.map((t) => [t.owner, t.id, q(t.d), q(t.x), q(t.at), q(t.expires)]),
  };
}
function numeric(arr, len) {
  return (
    Array.isArray(arr) && arr.length === len && arr.every((x) => Number.isFinite(x) && Math.abs(x) < 1000000)
  );
}
export function readFrame(r, data, slot) {
  if (
    !data ||
    data.level !== r.level ||
    !Number.isInteger(data.serial) ||
    data.serial <= (r.lastSerial ?? -1) ||
    r.finished ||
    !numeric([data.t, data.left, data.until], 3) ||
    !Array.isArray(data.riders) ||
    data.riders.length !== 6 ||
    ![data.walls, data.traps, data.pulses].every((a) => Array.isArray(a) && a.length <= 24)
  )
    return false;
  if (
    !data.riders.every(
      (a) =>
        Array.isArray(a) &&
        a.length === fields.length + 3 &&
        numeric(a.slice(0, -1), fields.length + 2) &&
        keys[a.at(-3)] !== undefined &&
        keys[a.at(-2)] !== undefined &&
        Array.isArray(a.at(-1)) &&
        a.at(-1).length <= 3 &&
        numeric(a.at(-1), a.at(-1).length),
    )
  )
    return false;
  const owner = (a) => Array.isArray(a) && Number.isInteger(a[0]) && a[0] >= 0 && a[0] < 6;
  if (
    !data.walls.every(
      (a) =>
        owner(a) &&
        numeric(a.slice(0, 4), 4) &&
        Array.isArray(a[4]) &&
        a[4].length > 0 &&
        a[4].length <= 240 &&
        a[4].every((p) => numeric(p, 2)),
    ) ||
    ![...data.traps, ...data.pulses].every((a) => owner(a) && numeric(a, 6))
  )
    return false;
  r.lastSerial = data.serial;
  r.time = data.t;
  r.finishBy = data.until;
  data.riders.forEach((v, i) => {
    const b = r.bikes[i];
    fields.forEach((field, k) => (b[field] = v[k]));
    b.item = keys[v.at(-3)];
    b.active = keys[v.at(-2)];
    b.times = v.at(-1);
  });
  r.player = r.bikes[slot];
  r.place = r.player.place;
  r.lap = r.player.lap;
  r.order.sort((a, b) => a.place - b.place);
  r.walls = data.walls.map(([owner, id, at, expires, points]) => ({ owner, id, at, expires, points }));
  const decode = ([owner, id, d, x, at, expires]) => ({ owner, id, d, x, at, expires });
  r.traps = data.traps.map(decode);
  r.pulses = data.pulses.map(decode);
  r.finished = data.type === 'end';
  return true;
}
