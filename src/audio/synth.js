// 100% WebAudio synthesis — zero audio files anywhere in the game folder
// (quality-bar §4). Every player verb and state change has a distinct voice.

import { AUDIO_DEFAULTS, STORAGE_KEYS } from '../config.js';
import * as storage from '../core/storage.js';

export class Audio {
  constructor() {
    this.ctx = null;
    this.settings = storage.load(STORAGE_KEYS.audio, AUDIO_DEFAULTS);
    this.master = null;
    this.sfxGain = null;
    this.musicGain = null;
    this.noiseBuf = null;
    this.ready = false;
  }

  /** Lazily created on the first user gesture (autoplay policy). */
  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.sfxGain = this.ctx.createGain();
    this.musicGain = this.ctx.createGain();
    this.sfxGain.connect(this.master);
    this.musicGain.connect(this.master);
    this.master.connect(this.ctx.destination);
    this.applyVolumes();

    // One shared noise buffer — never allocated per sound.
    const len = this.ctx.sampleRate * 1.2;
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    let s = 1;
    for (let i = 0; i < len; i++) { s = (s * 16807) % 2147483647; d[i] = (s / 1073741823) - 1; }
    this.ready = true;
  }

  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }

  applyVolumes() {
    if (!this.ctx) return;
    const s = this.settings;
    const m = s.muted ? 0 : s.master;
    this.master.gain.setTargetAtTime(m, this.ctx.currentTime, 0.02);
    this.sfxGain.gain.setTargetAtTime(s.sfx, this.ctx.currentTime, 0.02);
    this.musicGain.gain.setTargetAtTime(s.music, this.ctx.currentTime, 0.02);
  }

  set(key, value) {
    this.settings[key] = value;
    storage.save(STORAGE_KEYS.audio, this.settings);
    this.applyVolumes();
  }

  toggleMute() { this.set('muted', !this.settings.muted); return this.settings.muted; }

  // ───────────────────────────────────────────────────────────────── voices
  get t() { return this.ctx.currentTime; }

  tone({ freq = 440, type = 'sine', dur = 0.14, gain = 0.3, slide = 0, delay = 0,
    attack = 0.005, dest = null, detune = 0 }) {
    if (!this.ready) return;
    const t0 = this.t + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (detune) o.detune.setValueAtTime(detune, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(dest || this.sfxGain);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  noise({ dur = 0.16, gain = 0.3, type = 'lowpass', freq = 1200, q = 1, delay = 0,
    sweep = 0, dest = null }) {
    if (!this.ready) return;
    const t0 = this.t + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t0);
    f.Q.value = q;
    if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(60, freq + sweep), t0 + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(dest || this.sfxGain);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  /** A plucked banjo-ish voice — the game's signature timbre. */
  pluck(freq, { gain = 0.22, dur = 0.4, delay = 0, dest = null } = {}) {
    if (!this.ready) return;
    this.tone({ freq, type: 'triangle', dur, gain, delay, attack: 0.002, dest });
    this.tone({ freq: freq * 2.01, type: 'square', dur: dur * 0.35, gain: gain * 0.28, delay, dest });
    this.noise({ dur: 0.03, gain: gain * 0.5, type: 'bandpass', freq: freq * 3, q: 6, delay, dest });
  }

  // ──────────────────────────────────────────────────────────── game events
  swing(type) {
    if (!this.ready) return;
    const f = type === 'heavy' ? 320 : type === 'special' ? 420 : 560;
    this.noise({ dur: 0.1, gain: 0.14, type: 'bandpass', freq: f, q: 1.6, sweep: -f * 0.5 });
  }

  hit(type, comboIndex = 1, counter = false) {
    if (!this.ready) return;
    const heavy = type === 'heavy' || type === 'super';
    this.noise({ dur: heavy ? 0.2 : 0.11, gain: heavy ? 0.42 : 0.3,
      type: 'lowpass', freq: heavy ? 900 : 1500, sweep: -600 });
    this.tone({ freq: heavy ? 90 : 150, type: 'sine', dur: heavy ? 0.22 : 0.12,
      gain: heavy ? 0.45 : 0.28, slide: -50 });
    // Pitch ladder up the combo — the audible combo feedback.
    const semis = Math.min(12, Math.max(0, comboIndex - 1));
    this.pluck(392 * Math.pow(2, semis / 12), { gain: 0.16, dur: 0.22, delay: 0.01 });
    if (counter) this.tone({ freq: 1180, type: 'square', dur: 0.16, gain: 0.2, slide: 400, delay: 0.01 });
  }

  block() {
    this.noise({ dur: 0.09, gain: 0.24, type: 'bandpass', freq: 2600, q: 4 });
    this.tone({ freq: 720, type: 'square', dur: 0.07, gain: 0.14, slide: -260 });
  }

  armor() {
    this.tone({ freq: 130, type: 'sawtooth', dur: 0.2, gain: 0.3, slide: -40 });
    this.noise({ dur: 0.16, gain: 0.18, type: 'lowpass', freq: 500 });
  }

  absorb() {
    this.tone({ freq: 210, type: 'sine', dur: 0.3, gain: 0.26, slide: 260 });
    this.noise({ dur: 0.2, gain: 0.1, type: 'bandpass', freq: 800, q: 3 });
  }

  deflect() {
    this.tone({ freq: 900, type: 'square', dur: 0.12, gain: 0.2, slide: 700 });
    this.noise({ dur: 0.09, gain: 0.16, type: 'highpass', freq: 3000 });
  }

  dash() { this.noise({ dur: 0.16, gain: 0.16, type: 'highpass', freq: 900, sweep: 1600 }); }

  projectile(who) {
    const map = { jubal: 300, sprocket: 900, hollis: 240, ceecee: 700, delphie: 120, orbin: 480 };
    const f = map[who] ?? 480;
    this.tone({ freq: f, type: who === 'jubal' ? 'triangle' : 'sawtooth', dur: 0.24,
      gain: 0.22, slide: who === 'delphie' ? -60 : 240 });
    this.noise({ dur: 0.14, gain: 0.12, type: 'bandpass', freq: f * 2, q: 2 });
  }

  throwHit() {
    this.noise({ dur: 0.26, gain: 0.4, type: 'lowpass', freq: 700, sweep: -450 });
    this.tone({ freq: 80, type: 'sine', dur: 0.3, gain: 0.5, slide: -34 });
    this.tone({ freq: 300, type: 'square', dur: 0.1, gain: 0.14, slide: -180, delay: 0.02 });
  }

  throwTech() {
    this.tone({ freq: 1200, type: 'square', dur: 0.14, gain: 0.26, slide: -500 });
    this.noise({ dur: 0.12, gain: 0.2, type: 'bandpass', freq: 3200, q: 5 });
  }

  counter() {
    this.tone({ freq: 660, type: 'square', dur: 0.22, gain: 0.3, slide: 640 });
    this.noise({ dur: 0.18, gain: 0.24, type: 'bandpass', freq: 2000, q: 3 });
  }

  superStart() {
    if (!this.ready) return;
    this.tone({ freq: 110, type: 'sawtooth', dur: 0.9, gain: 0.34, slide: 900 });
    this.noise({ dur: 0.8, gain: 0.2, type: 'bandpass', freq: 400, q: 1.2, sweep: 3400 });
    [0, 0.09, 0.18, 0.27].forEach((d, i) =>
      this.pluck(294 * Math.pow(2, i / 4), { gain: 0.2, dur: 0.5, delay: d }));
  }

  roundStart() {
    [0, 0.16, 0.32].forEach((d, i) => this.pluck(262 * (1 + i * 0.26), { gain: 0.2, delay: d }));
  }

  fightStart() {
    this.pluck(523, { gain: 0.3, dur: 0.6 });
    this.tone({ freq: 160, type: 'sawtooth', dur: 0.4, gain: 0.24, slide: 220 });
  }

  hurry() { this.tone({ freq: 880, type: 'square', dur: 0.1, gain: 0.2 }); }

  ko() {
    this.tone({ freq: 220, type: 'sawtooth', dur: 1.1, gain: 0.4, slide: -170 });
    this.noise({ dur: 0.9, gain: 0.3, type: 'lowpass', freq: 1400, sweep: -1200 });
  }

  timeUp() {
    [0, 0.12, 0.24].forEach((d) => this.tone({ freq: 660, type: 'square', dur: 0.14, gain: 0.24, delay: d }));
  }

  matchEnd(winner) {
    const root = winner < 0 ? 220 : 294;
    [0, 0.14, 0.28, 0.46].forEach((d, i) =>
      this.pluck(root * [1, 1.26, 1.5, 2][i], { gain: 0.26, dur: 0.8, delay: d }));
  }

  menuMove() { this.pluck(440, { gain: 0.12, dur: 0.14 }); }
  menuConfirm() { this.pluck(660, { gain: 0.2, dur: 0.3 }); this.pluck(880, { gain: 0.14, dur: 0.3, delay: 0.05 }); }
  menuBack() { this.pluck(330, { gain: 0.16, dur: 0.22 }); }
  menuDenied() { this.tone({ freq: 160, type: 'square', dur: 0.16, gain: 0.2, slide: -50 }); }
  pauseOn() { this.tone({ freq: 520, type: 'triangle', dur: 0.2, gain: 0.2, slide: -220 }); }
  pauseOff() { this.tone({ freq: 300, type: 'triangle', dur: 0.2, gain: 0.2, slide: 260 }); }
  select() { this.pluck(587, { gain: 0.22, dur: 0.35 }); }
}
