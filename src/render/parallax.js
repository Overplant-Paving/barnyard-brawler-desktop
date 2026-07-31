// Parallax plates. Scroll factors come from the arena's data/arena-<slug>.json
// (written by the map job) — never hardcoded here (quality-bar §2).

import { VIEW_W, VIEW_H } from '../config.js';

export class Parallax {
  constructor() {
    this.arena = null;
    this.plates = null;   // { sky: Image, far_bg: Image, ... }
  }

  set(arena, plates) {
    this.arena = arena;
    this.plates = plates;
    // Validate loudly: a missing factor would silently freeze a layer.
    for (const p of arena.parallax) {
      if (!plates[p.plate]) throw new Error(`arena ${arena.id}: no image for plate "${p.plate}"`);
      if (typeof p.factor !== 'number') throw new Error(`arena ${arena.id}: plate "${p.plate}" has no factor`);
    }
  }

  draw(ctx, cameraOffset) {
    if (!this.arena) return;
    const order = this.arena.render_order || this.arena.parallax.map((p) => p.plate);
    for (const name of order) {
      const entry = this.arena.parallax.find((p) => p.plate === name);
      if (!entry) continue;
      const img = this.plates[name];
      const dx = -cameraOffset * entry.factor;
      ctx.drawImage(img, dx, 0, VIEW_W, VIEW_H);
      // Plates are authored one canvas wide; the camera pan is small enough that
      // a single edge-extension strip covers any exposed sliver.
      if (dx > 0) ctx.drawImage(img, 0, 0, 2, VIEW_H, dx - Math.ceil(dx), 0, Math.ceil(dx), VIEW_H);
      else if (dx < 0) {
        const w = Math.ceil(-dx);
        ctx.drawImage(img, VIEW_W - 2, 0, 2, VIEW_H, VIEW_W + dx, 0, w, VIEW_H);
      }
    }
  }
}
