// Runtime FX: generated FX sheets (impact / guard / dust / super) plus
// code-driven particles, flashes and screen shake. Particles are pooled and
// hard-capped; the hot loop allocates nothing (quality-bar §5).

import * as C from '../config.js';
import { drawCentered } from './sprite.js';

class Pool {
  constructor(size, make) {
    this.items = new Array(size);
    for (let i = 0; i < size; i++) this.items[i] = make();
    this.cursor = 0;
  }

  take() {
    // Prefer a dead slot; otherwise recycle the oldest (hard cap, never grows).
    for (let i = 0; i < this.items.length; i++) {
      const ix = (this.cursor + i) % this.items.length;
      if (!this.items[ix].active) { this.cursor = (ix + 1) % this.items.length; return this.items[ix]; }
    }
    const it = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % this.items.length;
    return it;
  }
}

export class FX {
  constructor() {
    this.sheets = {};        // wired by the preloader: impact, guard, dust, burst, charge
    this.particles = new Pool(C.PARTICLE_CAP, () => ({
      active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1,
      size: 3, color: '#fff', gravity: 0, drag: 0.98, kind: 0,
    }));
    this.anims = new Pool(C.FX_CAP, () => ({
      active: false, sheet: null, x: 0, y: 0, frame: 0, timer: 0,
      fps: 20, scale: 1, flip: false, alpha: 1,
    }));
    this.shakeMag = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.flashAlpha = 0;
    this.flashColor = C.PALETTE.linen;
    this.reduceMotion = false;
    this.seed = 0x9e3779b9;
  }

  rnd() {
    let x = this.seed;
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    this.seed = x >>> 0;
    return (this.seed % 10000) / 10000;
  }

  rr(a, b) { return a + this.rnd() * (b - a); }

  // ───────────────────────────────────────────────────────────── generated FX
  playSheet(key, x, y, scale = 1, fps = 20, flip = false) {
    const sheet = this.sheets[key];
    if (!sheet) return null;
    const a = this.anims.take();
    a.active = true; a.sheet = sheet; a.x = x; a.y = y;
    a.frame = 0; a.timer = 0; a.fps = fps; a.scale = scale; a.flip = flip; a.alpha = 1;
    return a;
  }

  impact(x, y, scale = 1) {
    this.playSheet('impact', x, y, scale, 22);
    this.burstParticles(x, y, 10, C.PALETTE.gold, 260 * scale);
    this.flash(C.PALETTE.linen, 0.16);
  }

  guard(x, y) {
    this.playSheet('guard', x, y, 0.9, 24);
    this.burstParticles(x, y, 6, C.PALETTE.denim, 180);
  }

  dust(x, y) {
    this.playSheet('dust', x, y - 18, 1, 18);
    this.burstParticles(x, y - 6, 7, '#C9A96A', 140, 0.35);
  }

  grabFlash(x, y) {
    this.playSheet('guard', x, y, 1.2, 26);
    this.burstParticles(x, y, 9, C.PALETTE.red, 220);
    this.flash(C.PALETTE.red, 0.2);
  }

  counterFlash(x, y) {
    this.burstParticles(x, y, 14, C.PALETTE.gold, 330);
    this.flash(C.PALETTE.gold, 0.3);
  }

  superBurst(x, y) {
    this.playSheet('burst', x, y, 1.5, 18);
    this.burstParticles(x, y, 40, C.PALETTE.gold, 460);
    this.flash(C.PALETTE.linen, 0.55);
  }

  /** Looping aura on a fighter whose meter is full. */
  chargeSheet() { return this.sheets.charge || null; }

  // ────────────────────────────────────────────────────────────── particles
  burstParticles(x, y, n, color, speed, gravity = 0.9) {
    for (let i = 0; i < n; i++) {
      const p = this.particles.take();
      const ang = this.rr(0, Math.PI * 2);
      const sp = speed * this.rr(0.35, 1);
      p.active = true; p.x = x; p.y = y;
      p.vx = Math.cos(ang) * sp; p.vy = Math.sin(ang) * sp - speed * 0.25;
      p.maxLife = p.life = this.rr(16, 34);
      p.size = this.rr(2.5, 6);
      p.color = color; p.gravity = gravity * 900; p.drag = 0.94; p.kind = 0;
    }
  }

  ambient(x, y, color) {
    const p = this.particles.take();
    p.active = true; p.x = x; p.y = y;
    p.vx = this.rr(-14, 14); p.vy = this.rr(-26, -6);
    p.maxLife = p.life = this.rr(70, 150);
    p.size = this.rr(1.6, 3.4);
    p.color = color; p.gravity = -6; p.drag = 0.995; p.kind = 1;
  }

  // ────────────────────────────────────────────────────────── shake & flash
  shake(v) {
    if (this.reduceMotion) return;
    this.shakeMag = Math.min(C.SHAKE.cap, this.shakeMag + v);
  }

  flash(color, a) {
    this.flashColor = color;
    this.flashAlpha = Math.max(this.flashAlpha, a);
  }

  // ───────────────────────────────────────────────────────────────── update
  update(dtMs) {
    const dt = Math.min(50, dtMs) / 1000;
    for (const p of this.particles.items) {
      if (!p.active) continue;
      p.life -= dtMs / (1000 / 60);
      if (p.life <= 0) { p.active = false; continue; }
      p.vy += p.gravity * dt;
      p.vx *= p.drag; p.vy *= p.drag;
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
    for (const a of this.anims.items) {
      if (!a.active) continue;
      a.timer += dtMs;
      const step = 1000 / a.fps;
      while (a.timer >= step) { a.timer -= step; a.frame++; }
      if (!a.sheet || a.frame >= a.sheet.count) a.active = false;
    }
    // Shake decays to zero within SHAKE.decayMs and never stacks past the cap.
    if (this.shakeMag > 0) {
      this.shakeMag = Math.max(0, this.shakeMag - (C.SHAKE.cap / C.SHAKE.decayMs) * dtMs);
      this.shakeX = this.rr(-1, 1) * this.shakeMag;
      this.shakeY = this.rr(-1, 1) * this.shakeMag * 0.6;
    } else { this.shakeX = 0; this.shakeY = 0; }
    if (this.flashAlpha > 0) this.flashAlpha = Math.max(0, this.flashAlpha - dtMs / 220);
  }

  // ─────────────────────────────────────────────────────────────────── draw
  drawParticles(ctx) {
    for (const p of this.particles.items) {
      if (!p.active) continue;
      const t = p.life / p.maxLife;
      ctx.globalAlpha = p.kind === 1 ? t * 0.65 : t;
      ctx.fillStyle = p.color;
      const s = p.size * (p.kind === 1 ? 1 : t);
      ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
  }

  drawAnims(ctx) {
    for (const a of this.anims.items) {
      if (!a.active || !a.sheet) continue;
      drawCentered(ctx, a.sheet, a.frame, a.x, a.y, a.scale, a.flip, a.alpha);
    }
  }

  drawFlash(ctx, w, h) {
    if (this.flashAlpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = this.flashAlpha;
    ctx.fillStyle = this.flashColor;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  clear() {
    for (const p of this.particles.items) p.active = false;
    for (const a of this.anims.items) a.active = false;
    this.shakeMag = 0; this.flashAlpha = 0;
  }
}
