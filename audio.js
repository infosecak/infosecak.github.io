// Sound: an original instrumental (assets/music.mp3) plus effects made live with the Web Audio API:
// footsteps, engines, wind on flights, faint street air, the car's key fob and an arrival chime.
// Browsers only allow sound after a click/tap, so it starts on the first one.

const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);
const LOOP = 96, PRE = 0.25;                 // seconds: the music file repeats seamlessly after PRE

export class Ambience {
  constructor() {
    this.ctx = null;
    this.on = false;
    this.scene = 'street';
  }

  start() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    const gain = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
    const filter = (type, freq, q = 0.7) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; return f; };

    // master → gentle compressor → speakers
    this.master = gain(0);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 3;
    this.master.connect(comp).connect(ctx.destination);

    // reverb from a generated impulse response (2.8 s, stereo)
    const irLen = Math.floor(ctx.sampleRate * 2.8);
    const ir = ctx.createBuffer(2, irLen, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < irLen; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / irLen, 3.2);
    }
    const reverb = ctx.createConvolver(); reverb.buffer = ir;
    this.wet = gain(0.55);
    reverb.connect(this.wet).connect(this.master);

    // music bus: a little dry, mostly through the reverb
    this.music = gain(0);
    const tone = filter('lowpass', 16000);
    this.music.connect(tone);
    tone.connect(this.master);

    // brown noise, reused for air, wind, footsteps
    const len = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
    this.noise = buf;
    const loop = () => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(); return s; };

    // street: very soft distant city air
    this.bells = gain(0.7); this.bells.connect(this.master); this.bells.connect(reverb);
    this.street = gain(0);
    loop().connect(filter('lowpass', 260)).connect(gain(0.6)).connect(this.street).connect(this.master);

    // flight: wind that swells slowly
    this.air = gain(0);
    const windF = filter('bandpass', 600, 0.5);
    loop().connect(windF).connect(this.air).connect(this.master);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.12;
    lfo.connect(gain(250)).connect(windF.frequency); lfo.start();

    // engine for rides
    this.engine = gain(0);
    this.engine.connect(this.master);
    const engF = filter('lowpass', 300);
    engF.connect(this.engine);
    this.engOsc = [0, 1].map((i) => {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 60; o.detune.value = i ? 12 : -12;
      o.connect(gain(0.45)).connect(engF); o.start(); return o;
    });

    //             street music  air
    this.mix = { street: [0.16, 0.62, 0], office: [0, 0.5, 0], globe: [0, 0.62, 0.12], home: [0, 0.6, 0] };
    this.tone = tone; this.brightness = { street: 16000, office: 5200, globe: 16000, home: 9000 };
    this.setScene(this.scene, true);

    // the music itself
    fetch('assets/music.mp3').then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b)).then((buffer) => {
      const s = ctx.createBufferSource(); s.buffer = buffer; s.loop = true; s.loopStart = PRE; s.loopEnd = PRE + LOOP;
      s.connect(this.music); s.start(ctx.currentTime + 0.05, PRE);
    }).catch(() => { /* no music file: the effects still work */ });
  }

  bell(m, t) {
    const ctx = this.ctx;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.05, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 2.2);
    if (pan) { pan.pan.value = Math.random() * 1.2 - 0.6; g.connect(pan).connect(this.bells); } else g.connect(this.bells);
    for (const [mult, v] of [[1, 1], [2, 0.25], [3.01, 0.08]]) {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = midi(m) * mult;
      const og = ctx.createGain(); og.gain.value = v;
      o.connect(og).connect(g);
      o.start(t); o.stop(t + 2.3);
    }
  }

  setScene(scene, force) {
    if (scene === this.scene && !force) return;
    this.scene = scene;
    if (!this.ctx) return;
    this.tone.frequency.setTargetAtTime(this.brightness[scene] || 16000, this.ctx.currentTime, 0.6);
    const [a, b, c] = this.mix[scene] || this.mix.street;
    const t = this.ctx.currentTime;
    for (const [node, v] of [[this.street, a], [this.music, b], [this.air, c]]) {
      node.gain.cancelScheduledValues(t);
      node.gain.setTargetAtTime(v, t, 0.8);
    }
  }

  setOn(on) {
    this.on = on;
    if (on) this.start();
    if (!this.ctx) return;
    if (on && this.ctx.state === 'suspended') this.ctx.resume();
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setTargetAtTime(on ? 0.8 : 0, t, 0.4);
  }

  // engine sound for rides: level 0 = silent
  drive(level, freq) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.engine.gain.setTargetAtTime(level, t, 0.25);
    for (const o of this.engOsc) o.frequency.setTargetAtTime(freq, t, 0.3);
  }

  // key fob: a short double chirp to unlock, single to lock
  beep(unlock) {
    if (!this.on || !this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = unlock ? 2350 : 1950;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.09, t + 0.008); g.gain.setValueAtTime(0.09, t + 0.07); g.gain.linearRampToValueAtTime(0, t + 0.1);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + 0.12);
  }

  // a soft footstep
  step() {
    if (!this.on || !this.ctx || this.scene !== 'street') return;
    const ctx = this.ctx, t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600 + Math.random() * 250;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.16, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random() * 3, 0.12);
  }

  // a gentle two-note chime when arriving at a new stop
  chime() {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.bell(76, t);
    this.bell(83, t + 0.14);
  }
}
