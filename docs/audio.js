// The transport, instruments, motor and impact noises all run locally.
// Scheduling slightly ahead keeps the beat steady across rendered frames.
const note = (n) => 440 * 2 ** ((n - 69) / 12);
const chords = [
  [38, 53, 57, 60, 64],
  [34, 53, 57, 62, 65],
  [41, 53, 57, 60, 67],
  [36, 55, 60, 64, 67],
  [38, 53, 57, 62, 69],
  [34, 53, 58, 62, 65],
  [31, 55, 58, 62, 69],
  [33, 52, 57, 61, 67],
];
const melody = [
  74, 0, 0, 77, 0, 76, 0, 72, 0, 69, 0, 0, 0, 72, 69, 0, 70, 0, 0, 0, 0, 74, 0, 77, 0, 81, 0, 0, 77, 0, 0, 0,
  72, 0, 0, 0, 0, 76, 0, 77, 0, 79, 0, 0, 0, 76, 72, 0, 67, 0, 0, 69, 0, 72, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
];
export class Sound {
  constructor(settings) {
    this.settings = settings;
    this.mode = 'menu';
    this.muted = false;
  }
  unlock() {
    if (!window.AudioContext) return;
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const c = (this.ctx = new AudioContext());
    const limiter = c.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.ratio.value = 5;
    limiter.connect(c.destination);
    this.master = this.gain(limiter, 0);
    this.music = this.gain(this.master, 0);
    this.fx = this.gain(this.master, 0);
    const delay = c.createDelay();
    delay.delayTime.value = 0.346;
    this.echo = this.gain(delay, 0.24);
    delay.connect(this.music);
    delay.connect(this.echo);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const samples = this.noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    this.engine = this.gain(this.fx, 0);
    const tone = c.createBiquadFilter();
    tone.frequency.value = 560;
    tone.Q.value = 1.6;
    tone.connect(this.engine);
    this.motors = ['sawtooth', 'triangle', 'sine'].map((type, i) => {
      const osc = c.createOscillator();
      osc.type = type;
      osc.connect(this.gain(tone, [0.21, 0.34, 0.15][i]));
      osc.start();
      return osc;
    });
    this.wind = this.gain(this.fx, 0);
    const wash = c.createBufferSource(),
      low = c.createBiquadFilter();
    wash.buffer = this.noise;
    wash.loop = true;
    low.frequency.value = 780;
    wash.connect(low).connect(this.wind);
    wash.start();
    this.levels();
    this.next = c.currentTime + 0.06;
    this.tick = 0;
    this.schedule();
    this.interval = setInterval(() => this.schedule(), 40);
  }
  gain(dest, value) {
    const node = this.ctx.createGain();
    node.gain.value = value;
    node.connect(dest);
    return node;
  }
  levels() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.muted || document.hidden ? 0 : 0.79, t, 0.024);
    this.music.gain.setTargetAtTime(
      this.settings.music * 0.0019 * (this.mode === 'pause' ? 0.47 : 1),
      t,
      0.08,
    );
    this.fx.gain.setTargetAtTime(this.settings.fx * 0.006, t, 0.025);
  }
  playMode(mode) {
    this.mode = mode;
    this.levels();
    if (mode !== 'race') this.rev(0, false, false);
  }
  rev(speed, gas, boost) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime,
      r = speed / 101;
    const hz = 41 + speed * 1.35 + (gas ? 14 : 0) + 13 * Math.sin(r * 16) + (boost ? 42 : 0);
    this.motors.forEach((osc, i) => osc.frequency.setTargetAtTime(hz * [1, 1.008, 2.996][i], t, 0.068));
    this.engine.gain.setTargetAtTime(this.mode === 'race' ? 0.19 + r * 0.19 + (gas ? 0.09 : 0) : 0, t, 0.08);
    this.wind.gain.setTargetAtTime(r * r * 0.24 + (boost ? 0.21 : 0), t, 0.12);
  }
  tone(bus, t, freq, end, len, volume, type = 'sine', attack = 0.004, cut = 0, echo = false) {
    const c = this.ctx,
      osc = c.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (end !== freq) osc.frequency.exponentialRampToValueAtTime(end, t + len);
    const g = this.gain(bus, 0);
    if (cut) {
      const filter = c.createBiquadFilter();
      filter.frequency.setValueAtTime(cut, t);
      filter.frequency.exponentialRampToValueAtTime(cut * 0.31, t + len);
      osc.connect(filter).connect(g);
    } else osc.connect(g);
    if (echo) g.connect(this.echo);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(volume, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    osc.start(t);
    osc.stop(t + len + 0.01);
  }
  hiss(bus, t, hz, end, len, level, kind = 'bandpass') {
    const c = this.ctx,
      s = c.createBufferSource(),
      filter = c.createBiquadFilter();
    s.buffer = this.noise;
    filter.type = kind;
    filter.frequency.setValueAtTime(hz, t);
    filter.frequency.exponentialRampToValueAtTime(end, t + len);
    const g = this.gain(bus, 0);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(filter).connect(g);
    s.start(t);
    s.stop(t + len);
  }
  schedule() {
    const now = this.ctx.currentTime;
    if (this.next < now) this.next = now + 0.015;
    while (this.next < now + 0.17) {
      const race = this.mode === 'race',
        step = 60 / (race ? 136 : 112) / 4;
      const t = this.next,
        beat = this.tick % 16,
        bar = Math.floor(this.tick / 16);
      this.tick++;
      this.next += step;
      if (this.muted || document.hidden || !this.settings.music) continue;
      const ch = chords[bar % 8],
        bus = this.music;
      if (beat % 4 === 0) {
        this.tone(bus, t, 154, 38, 0.36, 1.18);
        this.hiss(bus, t, 4700, 600, 0.064, 0.13);
      }
      if (beat % 8 === 4) {
        this.hiss(bus, t, 2700, 1100, 0.29, 0.45);
        this.tone(bus, t, 205, 136, 0.18, 0.31, 'triangle');
        this.hiss(bus, t + 0.018, 5200, 1700, 0.35, 0.19);
      }
      if (beat % 2 === 0 || race)
        this.hiss(
          bus,
          t,
          9300,
          6900,
          beat % 4 === 2 ? 0.18 : 0.073,
          beat % 4 === 2 ? 0.19 : 0.076,
          'highpass',
        );
      if (beat % 4 !== 0 && (race || beat % 4 !== 3)) {
        const n = ch[0] + (beat % 4 === 2 ? 12 : beat === 15 ? 7 : 0);
        this.tone(bus, t, note(n), note(n) * 0.994, step * 2.1, 0.42, 'sawtooth', 0.012, 600);
        this.tone(bus, t, note(n), note(n), step * 1.9, 0.45, 'sine', 0.009);
      }
      if (beat === 0 || beat === 8)
        for (const n of ch.slice(1)) {
          for (const detune of [0.994, 1.005])
            this.tone(
              bus,
              t,
              note(n) * detune,
              note(n) * detune,
              step * 15,
              0.073,
              'sawtooth',
              step * 1.9,
              1470,
            );
        }
      if (beat % 2 || (race && bar % 8 > 3)) {
        const n = ch[1 + [0, 2, 1, 3, 2, 3, 1, 2][Math.floor(beat / 2)]] + (beat % 8 < 3 ? 12 : 0);
        this.tone(bus, t, note(n), note(n), 0.38, 0.093, 'triangle', 0.012, 0, true);
      }
      const lead = melody[this.tick % 64];
      if (lead && (bar % 16 >= 8 || (race && bar % 8 < 4))) {
        this.tone(bus, t, note(lead) * 0.981, note(lead), 0.54, 0.12, 'square', 0.028, 2150, true);
        this.tone(bus, t, note(lead), note(lead) * 1.01, 0.62, 0.11, 'triangle', 0.024, 0, true);
      }
    }
  }
  cue(id) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime,
      b = this.fx;
    const blip = (f, end, len, v, type = 'sine', delay = 0) => this.tone(b, t + delay, f, end, len, v, type);
    switch (id) {
      case 'move':
        blip(660, 320, 0.07, 0.092, 'triangle');
        break;
      case 'ok':
        blip(440, 440, 0.12, 0.17);
        blip(880, 880, 0.17, 0.14, 'sine', 0.065);
        break;
      case 'tick':
        blip(495, 495, 0.22, 0.33);
        break;
      case 'go':
        blip(990, 990, 0.64, 0.34);
        blip(1485, 1485, 0.55, 0.13);
        break;
      case 'boost':
        this.hiss(b, t, 480, 5700, 1.25, 0.84);
        blip(85, 1090, 0.81, 0.21, 'triangle');
        blip(169, 2200, 0.68, 0.095);
        break;
      case 'pass':
        this.hiss(b, t, 1700, 200, 0.48, 0.21);
        break;
      case 'shield':
        for (let i = 0; i < 4; i++) blip(310 * 1.5 ** i, 320 * 1.5 ** i, 0.64, 0.16, 'sine', 0.052 * i);
        break;
      case 'block':
        blip(810, 162, 0.35, 0.31, 'triangle');
        break;
      case 'pickup':
        this.hiss(b, t, 6200, 1600, 0.19, 0.28);
        blip(415, 1245, 0.14, 0.12, 'triangle');
        break;
      case 'roll':
        blip(1110, 730, 0.047, 0.085, 'triangle');
        break;
      case 'reveal':
        for (const [i, n] of [74, 81, 86].entries()) blip(note(n), note(n), 0.21, 0.2, 'triangle', i * 0.053);
        break;
      case 'barrier':
        this.hiss(b, t, 220, 4600, 1.1, 0.39);
        blip(158, 770, 1.08, 0.23, 'triangle');
        break;
      case 'scoreHit':
        blip(1240, 880, 0.19, 0.12);
        blip(1510, 1280, 0.22, 0.11, 'sine', 0.077);
        break;
      case 'pulse':
      case 'pulseHit':
        blip(450, 39, 0.63, 0.4);
        this.hiss(b, t, 980, 110, 0.48, 0.48);
        break;
      case 'vault':
        blip(162, 1220, 0.71, 0.17, 'triangle');
        this.hiss(b, t, 1400, 175, 1.36, 0.34);
        break;
      case 'trap':
      case 'slowed':
        blip(526, 91, 0.94, 0.18, 'triangle');
        blip(490, 76, 0.98, 0.15);
        break;
      case 'burst':
        blip(63, 362, 0.62, 0.22);
        this.hiss(b, t, 270, 8400, 1.86, 0.94);
        break;
      case 'barrierHit':
      case 'bump':
      case 'wall':
      case 'contact':
        this.hiss(b, t, 4300, 145, 0.48, 0.77);
        blip(100, 31, 0.38, 0.32, 'triangle');
        break;
      case 'lap':
      case 'victory':
      case 'finish':
        (id === 'lap' ? [74, 81] : id === 'victory' ? [62, 69, 74, 77, 81, 86] : [69, 67, 65, 62]).forEach(
          (n, i) => {
            blip(note(n), note(n), 0.72, 0.24, 'triangle', i * 0.102);
          },
        );
    }
  }
}
