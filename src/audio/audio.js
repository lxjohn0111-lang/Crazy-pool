// Procedural audio: physically-flavoured pool sounds, UI stingers and an adaptive generative soundtrack.

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.sfxVol = 0.85;
    this.musicVol = 0.45;
    this.muted = false;
    this.started = false;
    this.music = null;
    this.lastClack = 0;
    this.clackCount = 0;
    this.lowpass = 22000;
  }

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC({ latencyHint: 'interactive' });
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -14;
    this.comp.ratio.value = 4;
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 22000;
    this.master.connect(this.filter);
    this.filter.connect(this.comp);
    this.comp.connect(ctx.destination);
    this.sfx = ctx.createGain();
    this.sfx.gain.value = this.sfxVol;
    this.sfx.connect(this.master);
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.musicVol;
    this.musicBus.connect(this.master);
    // reverb
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.impulse(2.2, 2.5);
    this.revGain = ctx.createGain();
    this.revGain.gain.value = 0.25;
    this.reverb.connect(this.revGain);
    this.revGain.connect(this.master);
    // noise buffer
    const len = ctx.sampleRate * 2;
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.setupRolling();
    this.music = new MusicEngine(this);
    this.applyMute();
  }

  unlock() {
    this.init();
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    if (!this.started && this.ctx) {
      this.started = true;
      this.music.start();
    }
  }

  impulse(dur, decay) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  setVolumes(sfx, music) {
    this.sfxVol = sfx;
    this.musicVol = music;
    if (!this.ctx) return;
    this.sfx.gain.value = sfx;
    this.musicBus.gain.value = music;
  }

  setMuted(m) {
    this.muted = m;
    this.applyMute();
  }
  applyMute() {
    if (!this.ctx) return;
    this.master.gain.setTargetAtTime(this.muted ? 0 : 1, this.ctx.currentTime, 0.05);
  }

  setLowpass(freq) {
    if (!this.ctx) return;
    this.filter.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.2);
  }

  get t() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  // ------------------------------------------------------------ primitives
  env(g, t, a, peak, d, sustain = 0) {
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, sustain || 0.0001), t + a + d);
  }

  tone(freq, dur, opts = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = (opts.at ?? ctx.currentTime) + (opts.delay || 0);
    const o = ctx.createOscillator();
    o.type = opts.type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (opts.slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, opts.slide), t + dur);
    if (opts.detune) o.detune.value = opts.detune;
    const g = ctx.createGain();
    this.env(g, t, opts.attack ?? 0.002, opts.vol ?? 0.3, dur);
    o.connect(g);
    let out = g;
    if (opts.filter) {
      const f = ctx.createBiquadFilter();
      f.type = opts.filter.type || 'lowpass';
      f.frequency.value = opts.filter.freq;
      f.Q.value = opts.filter.q || 1;
      g.connect(f);
      out = f;
    }
    out.connect(opts.bus || this.sfx);
    if (opts.rev) out.connect(this.reverb);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  noise(dur, opts = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = (opts.at ?? ctx.currentTime) + (opts.delay || 0);
    const s = ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    s.playbackRate.value = opts.rate || 1;
    const f = ctx.createBiquadFilter();
    f.type = opts.type || 'bandpass';
    f.frequency.setValueAtTime(opts.freq || 1000, t);
    if (opts.sweep) f.frequency.exponentialRampToValueAtTime(opts.sweep, t + dur);
    f.Q.value = opts.q || 1;
    const g = ctx.createGain();
    this.env(g, t, opts.attack ?? 0.001, opts.vol ?? 0.3, dur);
    s.connect(f);
    f.connect(g);
    g.connect(opts.bus || this.sfx);
    if (opts.rev) g.connect(this.reverb);
    s.start(t, Math.random() * 1.5);
    s.stop(t + dur + 0.05);
  }

  // ------------------------------------------------------------ pool sounds
  clack(speed) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastClack < 0.012) {
      if (++this.clackCount > 4) return;
    } else this.clackCount = 0;
    this.lastClack = now;
    const v = Math.min(1, Math.pow(speed / 4, 0.75)) * 0.75 + 0.02;
    const p = 0.93 + Math.random() * 0.14;
    this.noise(0.03, { freq: 3800 * p, q: 1.2, vol: v * 0.9 });
    this.tone(2600 * p, 0.045, { vol: v * 0.35 });
    this.tone(5300 * p, 0.03, { vol: v * 0.18 });
    this.tone(1250 * p, 0.03, { vol: v * 0.15, type: 'triangle' });
    if (speed > 3) this.noise(0.25, { freq: 3000, q: 0.6, vol: v * 0.1, rev: true });
  }
  cushion(speed) {
    const v = Math.min(1, speed / 4) * 0.6 + 0.03;
    this.noise(0.07, { freq: 420, type: 'lowpass', q: 0.8, vol: v * 0.9 });
    this.tone(120, 0.09, { vol: v * 0.45, slide: 70 });
    this.noise(0.02, { freq: 1800, q: 2, vol: v * 0.12 });
  }
  pocket(speed = 1) {
    const v = Math.min(1, speed / 3) * 0.4 + 0.35;
    this.noise(0.12, { freq: 300, type: 'lowpass', vol: v * 0.8 });
    this.tone(150, 0.16, { vol: v * 0.5, slide: 65 });
    this.tone(95, 0.22, { vol: v * 0.35, slide: 50, delay: 0.03 });
    // rattling in the pocket/ball return
    for (let i = 0; i < 3; i++) {
      const d = 0.13 + i * 0.07 + Math.random() * 0.04;
      this.noise(0.025, { freq: 2600 + Math.random() * 800, q: 2, vol: v * (0.18 - i * 0.04), delay: d });
    }
  }
  cueHit(power) {
    const v = 0.15 + power * 0.6;
    this.tone(880, 0.02, { vol: v * 0.5, type: 'triangle' });
    this.tone(1760, 0.015, { vol: v * 0.2 });
    this.noise(0.025, { freq: 1500, q: 1.5, vol: v * 0.5 });
    this.noise(0.06, { freq: 400, type: 'lowpass', vol: v * 0.4 });
  }
  jawRattle(speed) {
    const v = Math.min(1, speed / 3) * 0.5 + 0.1;
    this.cushion(speed);
    this.noise(0.03, { freq: 2200, q: 3, vol: v * 0.2, delay: 0.05 });
  }
  thud(v = 0.5) {
    this.tone(90, 0.2, { vol: v, slide: 40 });
    this.noise(0.15, { freq: 200, type: 'lowpass', vol: v * 0.8 });
  }

  setupRolling() {
    const ctx = this.ctx;
    const s = ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    s.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 260;
    const f2 = ctx.createBiquadFilter();
    f2.type = 'highpass';
    f2.frequency.value = 50;
    this.rollGain = ctx.createGain();
    this.rollGain.gain.value = 0;
    s.connect(f);
    f.connect(f2);
    f2.connect(this.rollGain);
    this.rollGain.connect(this.sfx);
    s.start();
    this.rollFilter = f;
  }
  setRolling(total) {
    if (!this.ctx) return;
    const v = Math.min(0.5, total * 0.09);
    this.rollGain.gain.setTargetAtTime(v, this.ctx.currentTime, 0.08);
    this.rollFilter.frequency.setTargetAtTime(180 + Math.min(500, total * 90), this.ctx.currentTime, 0.1);
  }

  // ------------------------------------------------------------ UI & juice
  click() {
    this.tone(1400, 0.04, { vol: 0.12, type: 'triangle' });
  }
  hover() {
    this.tone(2200, 0.02, { vol: 0.04 });
  }
  tick(i = 0) {
    this.tone(1800 + (i % 3) * 120, 0.03, { vol: 0.12, type: 'square', filter: { freq: 3500 } });
    this.noise(0.015, { freq: 5000, q: 2, vol: 0.06 });
  }
  whoosh(up = true) {
    this.noise(0.35, { freq: up ? 400 : 3000, sweep: up ? 3000 : 300, q: 2, vol: 0.25, attack: 0.08 });
  }
  reveal(rarity) {
    const chords = {
      common: [60, 64, 67],
      rare: [62, 66, 69, 74],
      epic: [63, 67, 70, 75, 79],
      legendary: [64, 68, 71, 76, 80, 83],
      mythic: [61, 65, 68, 73, 77, 80, 85],
    };
    const ch = chords[rarity] || chords.common;
    ch.forEach((n, i) => {
      this.tone(NOTE(n), 1.4, { type: 'sawtooth', vol: 0.06, delay: i * 0.035, filter: { freq: 2600 }, rev: true });
      this.tone(NOTE(n + 12), 1.0, { type: 'sine', vol: 0.05, delay: i * 0.035, rev: true });
    });
    this.noise(0.6, { freq: 6000, type: 'highpass', vol: 0.12, attack: 0.01, rev: true });
    this.tone(NOTE(ch[0] - 24), 0.8, { type: 'sine', vol: 0.4, slide: NOTE(ch[0] - 36) });
    if (rarity === 'legendary' || rarity === 'mythic') {
      for (let i = 0; i < 8; i++) this.tone(NOTE(ch[i % ch.length] + 24), 0.25, { type: 'triangle', vol: 0.06, delay: 0.2 + i * 0.06, rev: true });
    }
  }
  coin(i = 0) {
    this.tone(1318 + i * 40, 0.08, { type: 'square', vol: 0.06, filter: { freq: 4000 } });
    this.tone(1976 + i * 60, 0.18, { type: 'square', vol: 0.05, delay: 0.06, filter: { freq: 4000 } });
  }
  levelUp() {
    [60, 64, 67, 72, 76, 79, 84].forEach((n, i) => this.tone(NOTE(n), 0.35, { type: 'triangle', vol: 0.12, delay: i * 0.07, rev: true }));
    this.tone(NOTE(48), 1.2, { type: 'sawtooth', vol: 0.06, filter: { freq: 1200 }, rev: true });
  }
  fanfare(win = true) {
    const seq = win ? [67, 72, 76, 79, 84] : [64, 63, 62, 60];
    seq.forEach((n, i) => {
      this.tone(NOTE(n), win ? 0.5 : 0.6, { type: 'sawtooth', vol: 0.08, delay: i * (win ? 0.11 : 0.22), filter: { freq: 2400 }, rev: true });
      this.tone(NOTE(n - 12), win ? 0.5 : 0.6, { type: 'triangle', vol: 0.1, delay: i * (win ? 0.11 : 0.22) });
    });
  }
  foul() {
    this.tone(220, 0.25, { type: 'square', vol: 0.08, filter: { freq: 1200 } });
    this.tone(207, 0.35, { type: 'square', vol: 0.08, delay: 0.18, filter: { freq: 1200 } });
  }
  goodPot(combo = 0) {
    const base = 72 + Math.min(combo, 6) * 2;
    this.tone(NOTE(base), 0.15, { type: 'triangle', vol: 0.09, rev: true });
    this.tone(NOTE(base + 7), 0.25, { type: 'triangle', vol: 0.08, delay: 0.07, rev: true });
  }
  boom(scale = 1) {
    this.noise(0.9 * scale, { freq: 900, type: 'lowpass', sweep: 80, vol: 0.9, attack: 0.002 });
    this.tone(70, 0.8, { vol: 0.6, slide: 30 });
    this.noise(0.4, { freq: 2500, q: 0.7, vol: 0.2, rev: true });
  }
  zap() {
    this.tone(1800, 0.18, { type: 'sawtooth', vol: 0.07, slide: 200, filter: { freq: 5000 } });
    this.noise(0.1, { freq: 6000, type: 'highpass', vol: 0.12 });
  }
  boing() {
    this.tone(180, 0.35, { type: 'sine', vol: 0.25, slide: 520 });
    this.tone(360, 0.25, { type: 'triangle', vol: 0.06, slide: 900 });
  }
  pop() {
    this.tone(600, 0.06, { vol: 0.2, slide: 1400 });
    this.noise(0.03, { freq: 2000, vol: 0.15 });
  }
  thunder() {
    this.noise(2.2, { freq: 300, type: 'lowpass', sweep: 60, vol: 0.8, attack: 0.02, rev: true });
    this.noise(0.15, { freq: 3000, q: 0.5, vol: 0.5 });
  }
  laser() {
    this.tone(2400, 0.2, { type: 'square', vol: 0.06, slide: 300, filter: { freq: 4000 } });
  }
  splash() {
    this.noise(0.5, { freq: 1200, sweep: 300, q: 0.6, vol: 0.35 });
  }
  magic() {
    [76, 79, 83, 88, 91].forEach((n, i) => this.tone(NOTE(n), 0.3, { type: 'sine', vol: 0.06, delay: i * 0.05, rev: true }));
  }
  alarm() {
    this.tone(880, 0.12, { type: 'square', vol: 0.07 });
    this.tone(660, 0.12, { type: 'square', vol: 0.07, delay: 0.14 });
  }
  scratch() {
    this.noise(0.25, { freq: 1500, sweep: 4000, q: 4, vol: 0.2 });
  }
  heartbeat() {
    this.tone(60, 0.12, { vol: 0.4, slide: 40 });
    this.tone(55, 0.12, { vol: 0.3, slide: 38, delay: 0.18 });
  }
  glass() {
    for (let i = 0; i < 6; i++) this.tone(3000 + Math.random() * 3000, 0.25, { type: 'sine', vol: 0.05, delay: i * 0.02, rev: true });
    this.noise(0.2, { freq: 6000, type: 'highpass', vol: 0.25 });
  }
  rumble(d = 1) {
    this.noise(d, { freq: 120, type: 'lowpass', vol: 0.5, attack: 0.1 });
  }
  chime() {
    this.tone(NOTE(84), 0.5, { vol: 0.08, rev: true });
    this.tone(NOTE(91), 0.6, { vol: 0.06, delay: 0.08, rev: true });
  }
  rewind() {
    this.tone(400, 0.8, { type: 'sawtooth', vol: 0.06, slide: 1600, filter: { freq: 2500 } });
    this.noise(0.8, { freq: 800, sweep: 3000, q: 2, vol: 0.15 });
  }
  slotStop() {
    this.tone(220, 0.1, { type: 'square', vol: 0.1, filter: { freq: 1500 } });
    this.noise(0.05, { freq: 800, vol: 0.2 });
  }
  powerTick(p) {
    this.tone(300 + p * 900, 0.02, { type: 'sine', vol: 0.025 });
  }
  play(name, ...a) {
    if (typeof this[name] === 'function') this[name](...a);
  }
}

// ---------------------------------------------------------------- generative music
const STYLES = {
  lounge: { tempo: 88, swing: 0.18, chords: [[62, 65, 69, 72, 76], [55, 59, 62, 65, 69], [60, 64, 67, 71, 74], [57, 60, 64, 67, 71]], bass: [0, 7, 12, 7], drums: 'brush', keys: 'epiano', lead: false },
  disco: { tempo: 118, swing: 0, chords: [[57, 60, 64, 67], [62, 65, 69, 72], [55, 59, 62, 65], [60, 64, 67, 71]], bass: 'octave', drums: 'four', keys: 'stab', lead: true },
  retro: { tempo: 140, swing: 0, chords: [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]], bass: 'arp', drums: 'chip', keys: 'chip', lead: true },
  spooky: { tempo: 72, swing: 0.1, chords: [[57, 60, 64, 68], [53, 56, 60, 63], [55, 58, 62, 65], [52, 56, 59, 62]], bass: [0, 0, 7, 6], drums: 'sparse', keys: 'pad', lead: 'theremin' },
  space: { tempo: 76, swing: 0, chords: [[60, 67, 71, 74], [57, 64, 67, 72], [53, 60, 64, 69], [55, 62, 67, 71]], bass: [0, 12, 7, 12], drums: 'none', keys: 'pad', lead: false },
  action: { tempo: 128, swing: 0, chords: [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]], bass: 'eighths', drums: 'rock', keys: 'stab', lead: false },
  noir: { tempo: 70, swing: 0.22, chords: [[57, 60, 64, 67], [62, 65, 69, 72], [52, 56, 59, 62, 65], [57, 60, 64, 67]], bass: [0, 7, 10, 7], drums: 'brush', keys: 'epiano', lead: 'sax' },
  epic: { tempo: 100, swing: 0, chords: [[57, 64, 69, 72], [53, 60, 65, 69], [48, 55, 60, 64], [55, 62, 67, 71]], bass: 'eighths', drums: 'epic', keys: 'pad', lead: false },
};

class MusicEngine {
  constructor(audio) {
    this.a = audio;
    this.ctx = audio.ctx;
    this.style = STYLES.lounge;
    this.styleName = 'lounge';
    this.step = 0;
    this.nextTime = 0;
    this.timer = null;
    this.intensity = 0.4;
    this.bus = audio.musicBus;
  }
  start() {
    if (this.timer) return;
    this.nextTime = this.ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.schedule(), 25);
  }
  stop() {
    clearInterval(this.timer);
    this.timer = null;
  }
  setStyle(name) {
    if (!STYLES[name] || name === this.styleName) return;
    this.styleName = name;
    this.style = STYLES[name];
  }
  setIntensity(v) {
    this.intensity = Math.max(0, Math.min(1, v));
  }
  schedule() {
    const ctx = this.ctx;
    if (ctx.state !== 'running') return;
    while (this.nextTime < ctx.currentTime + 0.12) {
      this.playStep(this.step, this.nextTime);
      const st = this.style;
      const sixteenth = 60 / st.tempo / 4;
      const swing = this.step % 2 === 0 ? 1 + st.swing : 1 - st.swing;
      this.nextTime += sixteenth * swing;
      this.step = (this.step + 1) % 64;
    }
  }
  playStep(s, t) {
    const st = this.style;
    const A = this.a;
    const bar = Math.floor(s / 16);
    const b = s % 16;
    const chord = st.chords[bar % st.chords.length];
    const root = chord[0];
    const I = this.intensity;
    const bus = this.bus;
    const beat = 60 / st.tempo;
    // ---- keys
    if (st.keys === 'epiano' && (b === 0 || b === 10 || (b === 6 && I > 0.5))) {
      chord.forEach((n, i) => {
        A.tone(NOTE(n), beat * 1.6, { type: 'sine', vol: 0.035, at: t, delay: i * 0.012, bus, attack: 0.01 });
        A.tone(NOTE(n) * 2.001, beat * 0.6, { type: 'sine', vol: 0.012, at: t, delay: i * 0.012, bus });
      });
    } else if (st.keys === 'pad' && b === 0) {
      chord.forEach((n) => A.tone(NOTE(n), beat * 4, { type: 'sawtooth', vol: 0.014, at: t, bus, attack: 0.6, filter: { freq: 900 } }));
    } else if (st.keys === 'stab' && (b === 2 || b === 6 || b === 10 || b === 14)) {
      chord.forEach((n) => A.tone(NOTE(n + 12), beat * 0.25, { type: 'sawtooth', vol: 0.02, at: t, bus, filter: { freq: 2400 } }));
    } else if (st.keys === 'chip' && b % 2 === 0) {
      const n = chord[(b / 2) % chord.length] + 12;
      A.tone(NOTE(n), beat * 0.2, { type: 'square', vol: 0.025, at: t, bus, filter: { freq: 3000 } });
    }
    // ---- bass
    let bn = null;
    if (Array.isArray(st.bass)) {
      if (b % 4 === 0) bn = root - 24 + st.bass[(b / 4) % 4];
    } else if (st.bass === 'octave') {
      if (b % 2 === 0) bn = root - 24 + (b % 4 === 2 ? 12 : 0);
    } else if (st.bass === 'eighths') {
      if (b % 2 === 0) bn = root - 24;
    } else if (st.bass === 'arp') {
      if (b % 2 === 0) bn = chord[(b / 2) % chord.length] - 24;
    }
    if (bn != null) A.tone(NOTE(bn), beat * 0.45, { type: st.bass === 'arp' ? 'square' : 'triangle', vol: 0.11, at: t, bus, filter: { freq: 700 } });
    // ---- drums
    const d = st.drums;
    if (d === 'brush') {
      if (b % 4 === 0 && I > 0.2) A.noise(0.08, { freq: 7000, type: 'highpass', vol: 0.025, at: t, bus });
      if (b % 4 === 2) A.noise(0.05, { freq: 9000, type: 'highpass', vol: 0.012, at: t, bus });
      if ((b === 4 || b === 12) && I > 0.35) A.noise(0.18, { freq: 2500, q: 0.5, vol: 0.03, at: t, bus });
      if (b === 0 && I > 0.5) A.tone(55, 0.2, { vol: 0.12, slide: 40, at: t, bus });
    } else if (d === 'four') {
      if (b % 4 === 0) A.tone(60, 0.18, { vol: 0.25, slide: 38, at: t, bus });
      if (b % 4 === 2) A.noise(0.05, { freq: 8000, type: 'highpass', vol: 0.05, at: t, bus });
      if (b === 4 || b === 12) A.noise(0.14, { freq: 1800, q: 0.7, vol: 0.08, at: t, bus });
    } else if (d === 'chip') {
      if (b % 8 === 0) A.tone(120, 0.08, { type: 'square', vol: 0.07, slide: 50, at: t, bus });
      if (b % 8 === 4) A.noise(0.06, { freq: 3000, q: 0.5, vol: 0.05, at: t, bus });
      if (b % 2 === 1) A.noise(0.02, { freq: 9000, type: 'highpass', vol: 0.02, at: t, bus });
    } else if (d === 'rock' || d === 'epic') {
      if (b === 0 || b === 8 || (b === 10 && d === 'rock')) A.tone(60, 0.2, { vol: 0.26, slide: 38, at: t, bus });
      if (b === 4 || b === 12) A.noise(0.16, { freq: 1600, q: 0.6, vol: 0.09, at: t, bus });
      if (b % 2 === 0 && d === 'rock') A.noise(0.04, { freq: 8000, type: 'highpass', vol: 0.03, at: t, bus });
      if (d === 'epic' && b % 4 === 0) A.tone(NOTE(root - 12), beat, { type: 'sawtooth', vol: 0.02, at: t, bus, filter: { freq: 600 } });
    } else if (d === 'sparse') {
      if (b === 0) A.tone(50, 0.4, { vol: 0.18, slide: 35, at: t, bus });
      if (b === 10) A.noise(0.3, { freq: 600, q: 4, vol: 0.03, at: t, bus });
    }
    // ---- lead
    if (st.lead === 'theremin' && b === 0) A.tone(NOTE(chord[1] + 12), beat * 3, { type: 'sine', vol: 0.03, at: t, bus, attack: 0.3, slide: NOTE(chord[2] + 12) });
    if (st.lead === 'sax' && (b === 0 || b === 6) && Math.random() < 0.6) {
      const n = chord[Math.floor(Math.random() * chord.length)] + 12;
      A.tone(NOTE(n), beat * 1.2, { type: 'sawtooth', vol: 0.02, at: t, bus, attack: 0.05, filter: { freq: 1400, q: 2 } });
    }
    if (st.lead === true && b % 4 === 0 && I > 0.55) {
      const n = chord[Math.floor(Math.random() * chord.length)] + 24;
      A.tone(NOTE(n), beat * 0.4, { type: st.keys === 'chip' ? 'square' : 'triangle', vol: 0.025, at: t, bus, filter: { freq: 3500 } });
    }
    // tension layer
    if (I > 0.75 && b % 2 === 1) A.noise(0.03, { freq: 10000, type: 'highpass', vol: 0.018, at: t, bus });
  }
}

export const audio = new AudioEngine();
