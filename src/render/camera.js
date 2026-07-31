// Camera: a clamped pan + distance-driven zoom, sized so the view window can
// never leave the 1536x864 parallax plates (tech-plan.md §3).

import * as C from '../config.js';

export class Camera {
  constructor() {
    this.x = C.VIEW_W / 2;
    this.targetX = this.x;
    this.zoom = C.CAMERA.zoomFar;
    this.targetZoom = this.zoom;
    this.clampX = [C.VIEW_W / 2, C.VIEW_W / 2];
  }

  setArena(arena) {
    const c = arena.camera || {};
    this.clampX = c.clamp_x || [698, 838];
    this.zoomRange = c.zoom || [C.CAMERA.zoomFar, C.CAMERA.zoomNear];
    this.x = (this.clampX[0] + this.clampX[1]) / 2;
    this.targetX = this.x;
    this.zoom = this.zoomRange[0];
    this.targetZoom = this.zoom;
  }

  update(a, b, reduceMotion) {
    const mid = (a.x + b.x) / 2;
    const dist = Math.abs(a.x - b.x);
    this.targetX = Math.min(this.clampX[1], Math.max(this.clampX[0], mid));

    const t = Math.min(1, Math.max(0,
      (dist - C.CAMERA.nearDistance) / (C.CAMERA.farDistance - C.CAMERA.nearDistance)));
    const [zf, zn] = this.zoomRange;
    this.targetZoom = reduceMotion ? zf : zn + (zf - zn) * t;

    this.x += (this.targetX - this.x) * C.CAMERA.smooth;
    this.zoom += (this.targetZoom - this.zoom) * C.CAMERA.zoomSmooth;
  }

  /** Apply the world transform. Shake is applied AFTER, so it never scales. */
  apply(ctx, shakeX, shakeY) {
    const z = this.zoom;
    ctx.save();
    ctx.translate(shakeX, shakeY);
    ctx.translate(C.VIEW_W / 2, C.VIEW_H / 2);
    ctx.scale(z, z);
    ctx.translate(-this.x, -C.VIEW_H / 2);
  }

  release(ctx) { ctx.restore(); }

  /** Offset used by the parallax layers: how far the camera has drifted. */
  get offset() { return this.x - C.VIEW_W / 2; }

  reset() {
    this.x = (this.clampX[0] + this.clampX[1]) / 2;
    this.targetX = this.x;
    this.zoom = this.zoomRange ? this.zoomRange[0] : C.CAMERA.zoomFar;
  }
}
