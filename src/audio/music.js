// Procedural WebAudio music — a plucked pentatonic ostinato over a walking bass
// and brushed percussion. No audio files (quality-bar §4).

const SCALE = [0, 3, 5, 7, 10];              // minor pentatonic
const ARRANGEMENTS = {
  menu: { bpm: 96, root: 55, density: 0.55, swing: 0.14, lead: 0.5 },
  fight: { bpm: 132, root: 49, density: 0.85, swing: 0.08, lead: 0.8 },
  results: { bpm: 104, root: 58, density: 0.6, swing: 0.12, lead: 0.65 },
};

export class Music {
  constructor(audio) {
    this.audio = audio;
    this.timer = null;
    this.step = 0;
    this.arr = ARRANGEMENTS.menu;
    this.key = null;
    this.tempoLift = 1;
  }

  play(key) {
    if (this.key === key) return;
    this.key = key;
    this.arr = ARRANGEMENTS[key] || ARRANGEMENTS.menu;
    this.step = 0;
    this.tempoLift = 1;
    this.restart();
  }

  setTempoLift(v) {
    if (Math.abs(v - this.tempoLift) < 0.01) return;
    this.tempoLift = v;
    if (this.timer) this.restart();
  }

  restart() {
    this.stop();
    if (!this.audio.ready) return;
    const ms = (60000 / (this.arr.bpm * this.tempoLift)) / 4;   // 16th notes
    this.timer = setInterval(() => this.tick(), ms);
  }

  stop() {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
  }

  note(semi) { return 440 * Math.pow(2, (semi - 69) / 12); }

  tick() {
    const a = this.audio;
    if (!a.ready || a.settings.muted || a.settings.music <= 0.001) return;
    const s = this.step % 16;
    const bar = Math.floor(this.step / 16) % 4;
    const arr = this.arr;
    const dest = a.musicGain;

    // Walking bass on the beat
    if (s % 4 === 0) {
      const deg = [0, 4, 2, 3][(bar + s / 4) % 4];
      a.tone({ freq: this.note(arr.root + SCALE[deg % 5]), type: 'triangle',
        dur: 0.34, gain: 0.2, dest });
    }
    // Brushed percussion
    if (s % 4 === 2) a.noise({ dur: 0.06, gain: 0.07, type: 'highpass', freq: 5200, dest });
    if (s % 8 === 4) a.noise({ dur: 0.13, gain: 0.11, type: 'bandpass', freq: 1600, q: 1.4, dest });

    // Plucked ostinato
    if (Math.random() < arr.density && s % 2 === 0) {
      const oct = s % 8 === 0 ? 12 : 0;
      const deg = SCALE[(s / 2 + bar) % 5];
      a.pluck(this.note(arr.root + 24 + deg + oct), { gain: 0.09 * arr.lead, dur: 0.3, dest });
    }
    this.step++;
  }
}
