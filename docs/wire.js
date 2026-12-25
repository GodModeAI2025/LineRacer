// WebRTC-Vermittlung aus Schlammspur. Eine Einladung gilt für genau einen Startplatz.
const bytes = (s) => new TextEncoder().encode(s);
const hex = (data) => Array.from(new Uint8Array(data), (x) => x.toString(16).padStart(2, '0')).join('');
export const nonce = () => hex(crypto.getRandomValues(new Uint8Array(16)));
export function extraServer(url, user, password) {
  if (!url && !user && !password) return [];
  if (
    !/^turns?:(?:\[[\da-f:]+\]|[\w.-]+)(?::\d{1,5})?(?:\?transport=(?:tcp|udp))?$/i.test(url) ||
    !user ||
    !password
  )
    throw Error('Prüfe TURN-Adresse, Benutzername und Passwort.');
  return [{ urls: url, username: user, credential: password }];
}
const directOK = () => typeof RTCPeerConnection === 'function' && typeof WebSocket === 'function';
export class Wire {
  constructor(opt, events) {
    this.opt = opt;
    this.events = events;
    this.host = opt.host;
    this.key = opt.key;
    this.protocol = 'spiel/' + opt.id + '/1';
    this.peers = new Map();
    this.links = new Map();
    this.closed = false;
    this.retries = 0;
    this.wait = new Set();
  }
  later(cb, ms) {
    const t = setTimeout(() => {
      this.wait.delete(t);
      if (!this.closed) cb();
    }, ms);
    this.wait.add(t);
    return t;
  }
  clear(t) {
    clearTimeout(t);
    this.wait.delete(t);
  }
  notice(s) {
    if (!this.closed) this.events.status(s);
  }
  async run() {
    if (!globalThis.crypto?.subtle || !isSecureContext)
      throw Error('Öffne die HTTPS-Spielseite, um online zu spielen.');
    if (!globalThis.PQ?.channel)
      throw Error('Das Verbindungsmodul fehlt. Lade die aktuelle Seite auf beiden Geräten neu.');
    if (this.closed) return;
    if (!directOK()) throw Error('Für ein Online-Spiel wird ein Browser mit WebRTC benötigt.');
    this.hostId =
      't-' + hex(await crypto.subtle.digest('SHA-256', bytes(this.protocol + '|' + this.key))).slice(0, 40);
    this.id = this.host ? this.hostId : 'g-' + nonce();
    if (!this.closed) this.broker();
  }
  end() {
    if (this.closed) return;
    this.closed = true;
    for (const t of this.wait) clearTimeout(t);
    this.wait.clear();
    clearInterval(this.beat);
    this.ws?.close();
    for (const link of [...this.links.values()]) link.close();
    for (const peer of [...this.peers.values()]) peer.stop();
  }
  reconnect() {
    if (this.host || this.closed || this.retry) return;
    if (this.retries >= 4) {
      this.notice(
        'Keine Verbindung. Prüfe den Link und ob der Raum noch offen ist. Falls das Netz WebRTC einschränkt, versucht es mit einem anderen Netz oder einem eigenen TURN-Server.',
      );
      this.events.retry();
      return;
    }
    const after = [1400, 2400, 4200, 6800][this.retries++];
    this.retry = this.later(() => {
      this.retry = null;
      this.dial();
    }, after);
  }
  // Der Kanal öffnet erst, wenn das vorhandene Modul die Einladung geprüft hat.
  bind(l) {
    if (this.closed || this.links.size) {
      l.stop();
      return;
    }
    this.links.set(l.id, l.channel);
    for (const other of this.peers.values()) if (other !== l) other.stop();
    // Ein belegter Platz hat keine offene Einladung mehr.
    const broker = this.ws;
    this.online = false;
    this.ws = null;
    this.clear(this.reopen);
    clearInterval(this.beat);
    broker?.close();
    this.events.up(l.channel);
  }
  broker() {
    if (this.closed) return;
    this.clear(this.reopen);
    const ws = new WebSocket(
      'wss://0.peerjs.com/peerjs?key=peerjs&id=' + this.id + '&token=' + nonce() + '&version=1.5.5',
    );
    this.ws = ws;
    const valid = () => !this.closed && this.ws === ws;
    const timer = this.later(() => {
      if (valid() && !this.online) ws.close();
    }, 13000);
    const send = (message) => {
      if (valid() && ws.readyState === 1) ws.send(JSON.stringify(message));
    };
    this.signal = send;
    ws.onopen = () => {
      if (!valid()) return ws.close();
      this.beat = setInterval(() => send({ type: 'HEARTBEAT' }), 5000);
    };
    let queue = Promise.resolve();
    ws.onmessage = (e) => {
      if (!valid() || typeof e.data !== 'string' || e.data.length > 60000) return;
      let m;
      try {
        m = JSON.parse(e.data);
      } catch {
        return;
      }
      if (m?.type === 'OPEN') {
        this.clear(timer);
        this.online = true;
        this.attempt = 0;
        if (this.host) this.events.ready(this.key);
        else if (!this.links.size && !this.retry) this.dial();
      } else if (['ERROR', 'ID-TAKEN', 'INVALID-KEY'].includes(m?.type)) ws.close();
      else if (this.online) {
        queue = queue.then(() => (valid() ? this.handle(m) : null)).catch(() => {});
      }
    };
    ws.onerror = () => ws.close();
    ws.onclose = () => {
      this.clear(timer);
      if (!valid()) return;
      clearInterval(this.beat);
      this.online = false;
      this.notice('Vermittlung unterbrochen. Bestehende Verbindungen bleiben aktiv. Neuer Versuch folgt.');
      this.attempt = (this.attempt || 0) + 1;
      this.reopen = this.later(() => this.broker(), Math.min(16000, this.attempt * 2100));
    };
  }
  async handle(msg) {
    const { src, type, payload: p } = msg || {};
    if (type === 'EXPIRE' && !this.host && !this.links.size) {
      this.notice('Der Raum ist noch nicht erreichbar. Prüfe den Link und lass den Host-Tab geöffnet.');
      this.peers.get(this.hostId)?.stop();
      return;
    }
    if (
      !['OFFER', 'ANSWER', 'CANDIDATE'].includes(type) ||
      p?.type !== 'data' ||
      !/^[a-f0-9]{32}$/.test(p.connectionId)
    )
      return;
    if (this.host ? !/^g-[a-f0-9]{32}$/.test(src) : src !== this.hostId) return;
    let l = this.peers?.get(src);
    const seq = p.connectionId;
    if (type === 'OFFER' && this.host) {
      if (
        l?.seq === seq ||
        l?.opened ||
        (this.peers.size || 0) >= 4 ||
        p.label !== this.protocol ||
        [...this.peers.values()].some((t) => t.opened)
      )
        return;
      l?.stop();
      l = this.rtc(src, seq);
      try {
        await l.pc.setRemoteDescription(p.sdp);
        await l.describe('ANSWER', await l.pc.createAnswer());
      } catch {
        l.stop();
      }
    } else if (l?.seq === seq) {
      if (type === 'ANSWER' && !this.host && !l.pc.remoteDescription) {
        await l.pc.setRemoteDescription(p.sdp);
        for (const candidate of l.waiting) await l.pc.addIceCandidate(candidate).catch(() => {});
        l.waiting = [];
      } else if (type === 'CANDIDATE' && p.candidate) {
        if (l.pc.remoteDescription) await l.pc.addIceCandidate(p.candidate).catch(() => {});
        else if (l.waiting.length < 128) l.waiting.push(p.candidate);
      }
    }
  }
  async dial() {
    if (this.closed || this.host || this.links.size) return;
    if (!this.online || this.peers.size) return;
    this.notice('Direktverbindung wird aufgebaut …');
    let l;
    try {
      l = this.rtc(this.hostId, nonce());
      const dc = l.pc.createDataChannel(this.protocol, { ordered: true });
      l.attach(dc);
      await l.describe('OFFER', await l.pc.createOffer());
    } catch {
      if (l) l.stop();
      else this.reconnect();
    }
  }
  rtc(id, seq) {
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, ...this.opt.turn],
    });
    const l = { id, seq, pc, waiting: [], candidates: [] };
    this.peers.set(id, l);
    const known = () => !this.closed && this.peers.get(id) === l;
    const limit = this.later(() => l.stop(), 18000);
    const send = (type, extra) => {
      if (known()) this.signal({ type, dst: id, payload: { type: 'data', connectionId: seq, ...extra } });
    };
    l.stop = () => {
      if (this.peers.get(id) !== l) return;
      this.peers.delete(id);
      this.clear(limit);
      this.clear(l.timeout);
      const link = this.links.get(id);
      if (link) {
        this.links.delete(id);
        if (!this.closed) this.events.down(link);
      }
      // Die Abschlussnachricht verlässt den Puffer vor dem Schließen des Transports.
      const session = l.channel?.session;
      l.channel?.close();
      if (session?.pending)
        session.drained().then(
          () => pc.close(),
          () => pc.close(),
        );
      else pc.close();
      if (!this.closed && !this.host) {
        if (!l.opened && !l.reason)
          this.notice(
            'Direktverbindung fehlt. Prüft, ob der Raum offen ist. In eingeschränkten Netzen kann ein eigener TURN-Server helfen.',
          );
        if (l.reason && !l.opened) {
          this.events.retry();
          this.notice(l.reason);
        } else this.reconnect();
      } else if (!this.closed && l.reason && !l.opened) this.notice(l.reason);
    };
    l.describe = async (type, sdp) => {
      await pc.setLocalDescription(sdp);
      send(type, { sdp, label: this.protocol, reliable: true, serialization: 'raw' });
      for (const candidate of l.candidates) send('CANDIDATE', { candidate });
      l.candidates = null;
    };
    pc.onicecandidate = ({ candidate }) => {
      if (!candidate) return;
      if (l.candidates) l.candidates.push(candidate);
      else send('CANDIDATE', { candidate });
    };
    pc.onconnectionstatechange = () => {
      this.clear(l.timeout);
      if (['closed', 'failed'].includes(pc.connectionState)) l.stop();
      else if (pc.connectionState === 'disconnected') l.timeout = this.later(l.stop, 4900);
    };
    l.attach = (raw) => {
      if (
        l.channel ||
        raw.label !== this.protocol ||
        !raw.ordered ||
        raw.maxRetransmits != null ||
        raw.maxPacketLifeTime != null
      ) {
        raw.close();
        return;
      }
      const dc = (l.channel = PQ.channel(raw, {
        pc,
        initiator: !this.host,
        secret: this.key,
        context: this.protocol + '|' + seq,
      }));
      dc.onerror = (e) => {
        l.reason = e.reason;
      };
      dc.onclose = l.stop;
      dc.onopen = () => {
        if (!known()) return l.stop();
        l.opened = true;
        this.clear(limit);
        this.bind(l);
      };
    };
    if (this.host) pc.ondatachannel = (e) => l.attach(e.channel);
    return l;
  }
}
