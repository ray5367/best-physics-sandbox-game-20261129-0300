// SKYBRIDGE — audio.js
// WebAudio synth only: no audio files, no network. Every sound is built
// from oscillators and filtered noise. Safe to call before any user gesture:
// the context is created lazily and calls before it exists are no-ops.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.creakNodes = null;
  }

  ensure() {
    if (this.ctx) return this.ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    } catch { this.ctx = null; }
    return this.ctx;
  }

  resume() {
    const ctx = this.ensure();
    if (ctx && ctx.state === 'suspended') ctx.resume();
  }

  toggleMute() { this.muted = !this.muted; return this.muted; }

  click() { this.blip(660, 0.05, 0.12, 'square'); }

  blip(freq, dur, vol, type = 'sine') {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }

  snap() {
    // Noise burst + low thump: a beam breaking.
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.16);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    src.connect(f).connect(g).connect(ctx.destination);
    src.start(t);
    this.blip(90, 0.22, 0.35, 'sine');
  }

  thud() { this.blip(70, 0.18, 0.3, 'sine'); }

  chime() {
    // Success arpeggio.
    [523, 659, 784, 1047].forEach((f, i) => {
      setTimeout(() => this.blip(f, 0.22, 0.16, 'triangle'), i * 90);
    });
  }

  fail() {
    [330, 262, 196].forEach((f, i) => {
      setTimeout(() => this.blip(f, 0.3, 0.18, 'sawtooth'), i * 140);
    });
  }

  // A creak that rises with the bridge's strain: start/stop with the test.
  startCreak() {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx || this.creakNodes) return;
    const o = ctx.createOscillator();
    o.type = 'sawtooth'; o.frequency.value = 55;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 220; f.Q.value = 6;
    const g = ctx.createGain(); g.gain.value = 0;
    o.connect(f).connect(g).connect(ctx.destination);
    o.start();
    this.creakNodes = { o, f, g };
  }

  setCreak(strainRatio) {
    if (!this.creakNodes || this.muted) return;
    const { f, g } = this.creakNodes;
    const t = this.creakNodes.o.context.currentTime;
    f.frequency.setTargetAtTime(180 + strainRatio * 700, t, 0.1);
    g.gain.setTargetAtTime(Math.min(0.12, strainRatio * 0.14), t, 0.15);
  }

  stopCreak() {
    if (!this.creakNodes) return;
    const { o, g } = this.creakNodes;
    try {
      g.gain.setTargetAtTime(0, o.context.currentTime, 0.05);
      setTimeout(() => { try { o.stop(); } catch { /* already stopped */ } }, 250);
    } catch { /* ignore */ }
    this.creakNodes = null;
  }
}
