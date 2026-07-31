// Fixed-timestep game loop. A fighting game's frame data must be deterministic,
// so simulation advances in whole 60 Hz frames and rendering interpolates the
// leftover. Behaviour survives any display refresh rate (quality-bar §5).

import { STEP_MS, MAX_CATCHUP_STEPS } from '../config.js';

export class Loop {
  /**
   * @param {(frame:number)=>void} step  one fixed simulation frame
   * @param {(alpha:number, dtMs:number)=>void} draw  render; alpha = 0..1 into the next step
   */
  constructor(step, draw) {
    this.step = step;
    this.draw = draw;
    this.acc = 0;
    this.last = 0;
    this.running = false;
    this.frame = 0;
    this.paused = false;
    this.timeScale = 1;         // KO slow-motion
    this._raf = 0;
    this._tick = this._tick.bind(this);
    // fps meter
    this.fps = 0;
    this._fpsAcc = 0;
    this._fpsFrames = 0;
    this.worstFps = 999;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.acc = 0;
    this._raf = requestAnimationFrame(this._tick);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this._raf);
  }

  /** Halts simulation stepping; render still runs so overlays animate. */
  setPaused(p) {
    if (p && !this.paused) this.acc = 0;   // drain, so unpausing never fast-forwards
    this.paused = p;
  }

  _tick(now) {
    if (!this.running) return;
    this._raf = requestAnimationFrame(this._tick);

    let dt = now - this.last;
    this.last = now;
    if (dt > 250) dt = STEP_MS;            // tab was backgrounded — do not catch up

    this._fpsAcc += dt;
    this._fpsFrames++;
    if (this._fpsAcc >= 500) {
      this.fps = Math.round((this._fpsFrames * 1000) / this._fpsAcc);
      if (this.frame > 120 && this.fps < this.worstFps) this.worstFps = this.fps;
      this._fpsAcc = 0;
      this._fpsFrames = 0;
    }

    if (!this.paused) {
      this.acc += dt * this.timeScale;
      let steps = 0;
      while (this.acc >= STEP_MS && steps < MAX_CATCHUP_STEPS) {
        this.acc -= STEP_MS;
        this.frame++;
        steps++;
        this.step(this.frame);
      }
      if (steps === MAX_CATCHUP_STEPS) this.acc = 0;   // spiral-of-death guard
    }

    this.draw(this.paused ? 0 : this.acc / STEP_MS, dt);
  }
}
