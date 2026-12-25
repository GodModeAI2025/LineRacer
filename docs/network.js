import { deflateSync, inflateSync } from './lib/deflate.js';
import { abilities } from './race.js?v=2.1';
import { validCareer } from './career.js';
import { Wire, nonce } from './wire.js?v=2.3';

export const START_WAIT = 60000;
const protocol = 4;
export function onlineSlot(hash) {
  const match = /^#online=([1-5])\.([a-f0-9]{32})$/.exec(hash);
  return match ? { seat: Number(match[1]), key: match[2] } : null;
}
function checkVersion(code) {
  if (code.protocol !== protocol)
    throw Error('Unterschiedliche Spielversionen. Beide Seiten neu laden und eine neue Einladung erstellen.');
}

// Only the online invitation uses a broker. LAN offers carry all local candidates.
export const safeName = (s, fallback = 'Pilot') =>
  String(s ?? '')
    .normalize('NFC')
    .replace(/[^\p{L}\p{M}\p{N} _.-]/gu, '')
    .trim()
    .slice(0, 14) || fallback;
// Common WebRTC text is already known to both browsers. A fixed dictionary
// shortens the QR without omitting or rewriting any browser-generated fields.
const dictionary = new TextEncoder().encode(
  JSON.stringify({
    type: 'offer',
    id: '',
    seat: 1,
    name: '',
    sdp: [
      'v=0',
      'o=- 0 2 IN IP4 127.0.0.1',
      's=-',
      't=0 0',
      'a=group:BUNDLE 0',
      'a=extmap-allow-mixed',
      'a=msid-semantic: WMS',
      'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
      'c=IN IP4 0.0.0.0',
      'a=candidate:0 1 udp 0 host.local 0 typ host generation 0 network-cost 999',
      'a=ice-ufrag:',
      'a=ice-pwd:',
      'a=ice-options:trickle',
      'a=fingerprint:sha-256 ',
      'a=setup:actpass',
      'a=mid:0',
      'a=sctp-port:5000',
      'a=max-message-size:262144',
      '',
    ].join('\r\n'),
  }) + '{"type":"answer","id":"a=setup:active',
);
export async function pack(value) {
  const raw = new TextEncoder().encode(JSON.stringify(value));
  if (raw.length > 18000) throw Error('Code zu groß.');
  const bytes = deflateSync(raw, { dictionary, level: 9 });
  return (
    'LR2.' +
    btoa(String.fromCharCode(...bytes))
      .replaceAll('+', '-')
      .replaceAll('/', '_')
      .replaceAll('=', '')
  );
}
export async function unpack(raw, type) {
  if (typeof raw !== 'string' || raw.length > 24000) throw Error('Ungültiger Code.');
  const code = raw
    .trim()
    .split('#join=')
    .at(-1)
    .replace(/[\s\u200B-\u200D\uFEFF]/gu, '');
  if (/^LR[1Z]\./.test(code))
    throw Error(
      'Alter Code. Bitte LineRacer auf beiden Geräten neu laden und eine neue Einladung erstellen.',
    );
  if (!/^LR2\.[\w-]+$/.test(code)) throw Error('Bitte einen vollständigen LineRacer-Code einfügen.');
  let value;
  try {
    const bytes = Uint8Array.from(atob(code.slice(4).replaceAll('-', '+').replaceAll('_', '/')), (x) =>
      x.charCodeAt(0),
    );
    const data = inflateSync(bytes, { dictionary, out: new Uint8Array(18001) });
    if (data.length > 18000) throw Error();
    value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(data));
  } catch {
    throw Error('Der Code ist beschädigt. Bitte erneut kopieren.');
  }
  if (!value || value.type !== type)
    throw Error(
      type === 'offer'
        ? 'Hier gehört die Einladung hinein.'
        : 'Hier gehört der Antwortcode des Gastes hinein.',
    );
  // Previous WLAN invitations used shorter IDs. Explain the version mismatch first.
  if (value.protocol === 3) checkVersion(value);
  if (
    !Number.isInteger(value.seat) ||
    value.seat < 1 ||
    value.seat > 5 ||
    typeof value.id !== 'string' ||
    !/^[0-9a-f]{32}$/.test(value.id) ||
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
  // Some engines publish a local candidate event before it appears in the
  // local description. Preserve both sources when collecting a single code.
  const candidates = new Set();
  const collect = ({ candidate }) => {
    if (candidate && / typ host(?: |$)/.test(candidate.candidate)) candidates.add('a=' + candidate.candidate);
  };
  pc.addEventListener('icecandidate', collect);
  try {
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
        const timer = setTimeout(end, 9000);
        pc.addEventListener('icegatheringstatechange', check);
        check();
      });
    }
  } finally {
    pc.removeEventListener('icecandidate', collect);
  }
  let sdp = pc.localDescription?.sdp;
  if (sdp && !/^a=candidate:.* typ host/m.test(sdp) && candidates.size) {
    const lines = sdp
      .trimEnd()
      .split(/\r?\n/)
      .filter((line) => line !== 'a=end-of-candidates');
    sdp = [...lines, ...candidates, ''].join('\r\n');
  }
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
    this.starting = null;
  }
  startLoading(id) {
    this.locked = true;
    for (const p of this.peers.values()) p.seen = performance.now();
    // Keep the original grid intact. Losing a seat must not count as a ready signal.
    this.starting = {
      id,
      count: this.peers.size,
      waiting: new Set([this.slot, ...this.peers.keys()]),
    };
  }
  confirmReady(id, seat) {
    const grid = this.starting;
    if (!grid || grid.id !== id || !grid.waiting.delete(seat)) return false;
    return grid.waiting.size === 0 && this.peers.size > 0 && this.peers.size === grid.count;
  }
  finishLoading() {
    this.starting = null;
    for (const p of this.peers.values()) p.seen = performance.now();
  }
  silent(p, now) {
    // Shader compilation can block both ping and message handlers on a phone.
    const limit = this.starting ? START_WAIT + 5000 : this.locked ? 6500 : 30000;
    return now - p.seen > limit;
  }
  info(extra = {}) {
    return { type: 'lobby', names: this.names, ...extra };
  }
  async online(invite, turn, ready) {
    if (this.closed || this.locked || Boolean(invite) === this.host || (!this.host && this.peers.size))
      throw Error('Kein offener Raum.');
    this.cancel();
    const seat = this.host ? this.names.findIndex((n) => !n) : invite.seat;
    if (seat < 0 && this.host) throw Error('Alle Plätze sind belegt.');
    const key = this.host ? nonce() : invite.key;
    if (
      !Number.isInteger(seat) ||
      seat < 1 ||
      seat > 5 ||
      typeof key !== 'string' ||
      !/^[a-f0-9]{32}$/.test(key)
    )
      throw Error('Kein gültiger freier Startplatz.');
    if (!this.host) this.slot = seat;
    const p = (this.pending = { seat, last: performance.now() });
    const wire = (p.wire = new Wire(
      { id: 'lineracer-' + protocol + '-' + seat, host: this.host, key, turn },
      {
        status: (text) => this.hooks.progress?.(text),
        ready: () => {
          if (p === this.pending) ready('#online=' + seat + '.' + key);
        },
        retry: () => this.drop(p),
        up: (channel) => {
          if (p !== this.pending || this.locked || this.closed) return wire.end();
          p.channel = p.frames = channel;
          this.bind(p);
        },
        down: () => this.drop(p),
      },
    ));
    try {
      await wire.run();
    } catch (error) {
      this.drop(p, true);
      throw error;
    }
  }
  peer(seat, id) {
    if (!window.RTCPeerConnection) throw Error('Dieser Browser unterstützt keine Direktverbindung.');
    if (!globalThis.PQ?.channel || !globalThis.crypto?.subtle)
      throw Error('Öffne LineRacer über HTTPS und lade die Seite neu.');
    const pc = new RTCPeerConnection({ iceServers: [], iceCandidatePoolSize: 0 });
    const p = { pc, seat, id, opened: false, closed: false, last: performance.now() };
    this.pending = p;
    p.channel = PQ.channel(pc.createDataChannel('race-control', { negotiated: true, id: 0, ordered: true }), {
      pc,
      initiator: this.host,
      secret: id,
      context: 'lineracer/lan/' + protocol + '/' + seat,
    });
    p.frames = PQ.channel(
      pc.createDataChannel('race-frames', {
        negotiated: true,
        id: 1,
        ordered: false,
        maxRetransmits: 0,
      }),
      { parent: p.channel },
    );
    this.bind(p);
    return p;
  }
  bind(p) {
    const { pc, channel, frames, seat } = p;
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
        if (this.silent(p, performance.now())) this.drop(p);
        else send(channel, '{"type":"ping"}');
      }, 1100);
      this.pending = null;
      this.peers.set(seat, p);
      if (this.host) {
        this.names[seat] = p.name || 'Gast ' + seat;
        this.broadcast(this.info());
      } else send(channel, JSON.stringify({ type: 'sync', name: this.name }));
      this.hooks.change?.('open', seat);
    };
    if (pc) {
      channel.onopen = frames.onopen = open;
      channel.onclose = frames.onclose = () => this.drop(p);
      pc.oniceconnectionstatechange = pc.onconnectionstatechange = () => {
        if (p.closed) return;
        clearTimeout(p.grace);
        const state = pc.iceConnectionState;
        if ([state, pc.connectionState].some((s) => s === 'failed' || s === 'closed')) return this.drop(p);
        if (state === 'disconnected' || pc.connectionState === 'disconnected')
          p.grace = setTimeout(() => this.drop(p), this.starting ? START_WAIT : 8000);
        if (!p.opened && this.host && p.pc.remoteDescription && ['connected', 'completed'].includes(state))
          this.hooks.progress?.('Gerät gefunden. Öffne den Spielkanal …');
      };
    }
    const read = (raw, isFrame) => {
      if (p.closed || typeof raw !== 'string' || raw.length > (this.host ? 300 : 64000)) return;
      let v;
      try {
        v = JSON.parse(raw);
      } catch {
        return;
      }
      if (!v || typeof v !== 'object' || Array.isArray(v)) return;
      if (!p.opened) {
        if (p.wire && this.host) {
          if (v.type !== 'sync' || typeof v.name !== 'string') return;
          p.name = safeName(v.name, 'Gast ' + seat);
        }
        open();
        if (!p.opened || (p.wire && this.host)) return;
      }
      if (p.wire) isFrame = v.type === 'frame';
      p.seen = performance.now();
      if (v.type === 'ping') return;
      if (this.host) {
        if (isFrame) return;
        if (v.type === 'sync' && !this.locked) return this.tell(seat, this.info());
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
        } else if (v.type === 'ready' || v.type === 'notReady') {
          if (this.locked && Number.isSafeInteger(v.id)) this.hooks.data?.(v, seat);
        } else if (v.type === 'leave') this.drop(p);
      } else {
        if (isFrame !== (v.type === 'frame')) return;
        if (v.type === 'lobby' || v.type === 'start') {
          if (!Array.isArray(v.names) || v.names.length !== 6) return;
          this.names = v.names.map((n) => (n ? safeName(n) : null));
          if (
            v.type === 'start' &&
            (!Number.isSafeInteger(v.id) || !validCareer(v.career) || ![0, 1, 2].includes(v.difficulty))
          )
            return;
        }
        if (v.type === 'close') this.drop(p, false, 'closed');
        else this.hooks.data?.(v, seat);
      }
    };
    channel.onmessage = (e) => read(e.data, false);
    if (!p.wire) frames.onmessage = (e) => read(e.data, true);
    else if (this.host) this.timeout(p);
    else open();
  }
  timeout(p) {
    clearTimeout(p.timer);
    p.timer = setTimeout(
      () => {
        if (!p.opened) this.drop(p);
      },
      this.host ? 18000 : 120000,
    );
  }
  async invite() {
    if (!this.host || this.locked || this.closed) throw Error('Kein offener Raum.');
    this.cancel();
    const seat = this.names.findIndex((n) => !n);
    if (seat < 1) throw Error('Alle Plätze sind belegt.');
    const p = this.peer(seat, nonce());
    const sdp = await gather(p.pc, await p.pc.createOffer());
    if (p.closed) throw Error('Einladung abgebrochen.');
    return pack({ type: 'offer', protocol, id: p.id, seat, name: this.name, sdp });
  }
  async join(code) {
    if (this.host || this.closed) throw Error('Bitte zuerst eine Lobby wählen.');
    this.cancel();
    const offer = await unpack(code, 'offer');
    checkVersion(offer);
    if (this.closed) return;
    const p = this.peer(offer.seat, offer.id);
    this.slot = p.seat;
    await p.pc.setRemoteDescription({ type: 'offer', sdp: offer.sdp });
    const sdp = await gather(p.pc, await p.pc.createAnswer());
    this.timeout(p);
    return pack({ type: 'answer', protocol, id: p.id, seat: p.seat, name: this.name, sdp });
  }
  async accept(code) {
    const p = this.pending;
    if (!this.host || !p || p.wire) throw Error('Erstelle zuerst eine WLAN-Einladung.');
    const answer = await unpack(code, 'answer');
    if (answer.seat !== p.seat || answer.id !== p.id)
      throw Error('Die Antwort gehört zu einer anderen Einladung.');
    checkVersion(answer);
    p.name = safeName(answer.name, 'Gast ' + p.seat);
    await p.pc.setRemoteDescription({ type: 'answer', sdp: answer.sdp });
    if (!p.opened) this.timeout(p);
  }
  cancel() {
    if (this.pending) this.drop(this.pending, true);
  }
  drop(p, quiet = false, reason = 'disconnected') {
    if (!p || p.closed) return;
    p.closed = true;
    clearInterval(p.heartbeat);
    clearTimeout(p.grace);
    clearTimeout(p.timer);
    if (this.pending === p) this.pending = null;
    this.peers.delete(p.seat);
    this.names[p.seat] = null;
    this.inputs[p.seat] = null;
    if (p.wire) p.wire.end();
    else if (this.closed && p.opened) {
      // Let WebKit flush the final leave/close message before tearing down DTLS.
      p.channel.close();
      p.frames.close();
      setTimeout(() => p.pc.close(), 150);
    } else p.pc.close();
    if (this.host && !this.locked && p.opened) this.broadcast(this.info());
    if (!quiet && !this.closed) this.hooks.change?.(p.opened ? 'lost' : 'failed', p.seat, reason);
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
  'itemAge',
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
    taken: r.taken.map((row) => row.map(q)),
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
    !Array.isArray(data.taken) ||
    data.taken.length !== r.taken.length ||
    !data.taken.every(
      (row, i) =>
        numeric(row, r.taken[i].length) && row.every((t) => t >= 0 && (t <= data.t || data.type === 'end')),
    ) ||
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
  r.taken = data.taken;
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
