// Pooled projectiles — one looping sheet per fighter's Special I.
// The pool is preallocated; the hot loop never allocates.

import { GROUND_Y, VIEW_W } from '../config.js';

const POOL_SIZE = 8;

export class ProjectilePool {
  constructor() {
    this.items = [];
    for (let i = 0; i < POOL_SIZE; i++) {
      this.items.push({
        active: false, owner: null, def: null, sheet: null,
        x: 0, y: 0, vx: 0, vy: 0, life: 0, age: 0, facing: 1, grounded: false,
      });
    }
  }

  spawn(owner, def, sheet) {
    const p = this.items.find((i) => !i.active);
    if (!p) return null;
    p.active = true;
    p.owner = owner;
    p.def = def;
    p.sheet = sheet;
    p.facing = owner.facing;
    p.x = owner.x + 70 * owner.facing;
    p.y = def.grounded ? GROUND_Y + def.y : GROUND_Y + def.y;
    p.vx = def.speed * owner.facing;
    p.vy = def.arc ? -def.arc : 0;
    p.life = def.life;
    p.age = 0;
    p.grounded = !!def.grounded;
    return p;
  }

  update(onHit) {
    for (const p of this.items) {
      if (!p.active) continue;
      p.age++;
      p.x += p.vx / 60;
      if (p.def.arc) {
        p.vy += p.def.arc * 2.6 / 60;
        p.y += p.vy / 60;
        if (p.y > GROUND_Y + p.def.y * 0.15) { p.active = false; onHit(p, null, 'ground'); continue; }
      }
      if (p.age > p.life || p.x < -120 || p.x > VIEW_W + 120) { p.active = false; continue; }
    }
  }

  clear() { for (const p of this.items) p.active = false; }

  forEach(fn) { for (const p of this.items) if (p.active) fn(p); }
}
