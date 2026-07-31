// The fight-scene renderer: parallax -> shadows -> fighters -> projectiles ->
// FX -> particles -> overlays. HUD is drawn separately in screen space.

import * as C from '../config.js';
import { drawFrame, drawFrameTinted, drawCentered } from './sprite.js';
import { S } from '../fight/fighter.js';

export class Renderer {
  constructor(parallax, fx) {
    this.parallax = parallax;
    this.fx = fx;
    this.showHitboxes = false;
  }

  drawScene(ctx, match, camera, assets) {
    const off = camera.offset;

    // Parallax is drawn under the camera transform so plates zoom with the view.
    camera.apply(ctx, this.fx.shakeX, this.fx.shakeY);
    this.parallax.draw(ctx, off);

    const [a, b] = match.fighters;
    this.drawShadow(ctx, a);
    this.drawShadow(ctx, b);

    // Draw the fighter who is being hurt LAST so they read on top of the attacker.
    const aBack = a.state === S.hurt || a.state === S.knockdown || a.state === S.thrown;
    const order = aBack ? [b, a] : [a, b];
    for (const f of order) this.drawFighter(ctx, f, assets, match);

    this.drawProjectiles(ctx, match);
    this.fx.drawAnims(ctx);
    this.fx.drawParticles(ctx);

    if (this.showHitboxes) this.drawDebugBoxes(ctx, match);

    camera.release(ctx);

    // Super freeze desaturates and letterboxes the whole frame.
    if (match.superFreeze > 0) this.drawSuperFreeze(ctx, match);
    this.fx.drawFlash(ctx, C.VIEW_W, C.VIEW_H);
  }

  drawShadow(ctx, f) {
    const w = f.def.hurtbox.w * 0.95;
    ctx.save();
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = C.PALETTE.loam;
    ctx.beginPath();
    ctx.ellipse(f.x, C.GROUND_Y + 4, w / 2, w / 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawFighter(ctx, f, assets, match) {
    const sheets = assets.fighter(f.id);
    const key = f.sheetKey();
    const sheet = sheets[key] || sheets.idle;
    if (!sheet) return;
    const ix = f.frameIndex(sheet);
    const flip = f.facing < 0;

    // Super-ready aura behind the fighter.
    const charge = this.fx.chargeSheet();
    if (charge && f.meter >= C.METER_MAX && match.phase === 'fight') {
      const cf = Math.floor(match.frame / 4) % charge.count;
      drawCentered(ctx, charge, cf, f.x, C.GROUND_Y - f.def.renderHeight * 0.5,
        f.def.renderHeight / 220, false, 0.55);
    }

    drawFrame(ctx, sheet, ix, f.x, C.GROUND_Y, f.scale, flip);

    // Hit flash. Each flash colour means something — gold counter-hit, red for a
    // knockdown, denim for Hollis absorbing, green for Orbin deflecting — so it has
    // to actually tint the silhouette rather than just brighten it.
    if (f.flashFrames > 0) {
      drawFrameTinted(ctx, sheet, ix, f.x, C.GROUND_Y, f.scale, flip,
        f.flashColor || C.PALETTE.linen, Math.min(0.8, f.flashFrames / 10));
    }
  }

  drawProjectiles(ctx, match) {
    match.projectiles.forEach((p) => {
      if (!p.sheet) return;
      const frame = Math.floor(p.age / 4) % p.sheet.count;
      const scale = p.def.w / Math.max(1, p.sheet.frames[frame].sw);
      drawCentered(ctx, p.sheet, frame, p.x, p.y, scale * 1.6, p.facing < 0);
    });
  }

  drawSuperFreeze(ctx, match) {
    const t = match.superFreeze / 42;
    ctx.save();
    ctx.globalAlpha = 0.45 * t;
    ctx.fillStyle = C.PALETTE.loam;
    ctx.fillRect(0, 0, C.VIEW_W, C.VIEW_H);
    ctx.restore();
    const bar = 74 * Math.min(1, (1 - t) * 3 + 0.35);
    ctx.save();
    ctx.fillStyle = C.PALETTE.loam;
    ctx.fillRect(0, 0, C.VIEW_W, bar);
    ctx.fillRect(0, C.VIEW_H - bar, C.VIEW_W, bar);
    ctx.restore();
  }

  drawDebugBoxes(ctx, match) {
    const tmp = { x: 0, y: 0, w: 0, h: 0 };
    for (const f of match.fighters) {
      const hb = f.hurtboxWorld(tmp);
      ctx.strokeStyle = '#4ad';
      ctx.lineWidth = 2;
      ctx.strokeRect(hb.x, hb.y, hb.w, hb.h);
      const at = f.activeHitbox(tmp);
      if (at) {
        ctx.strokeStyle = '#e44';
        ctx.strokeRect(at.x, at.y, at.w, at.h);
      }
    }
    ctx.strokeStyle = '#0f08';
    ctx.beginPath();
    ctx.moveTo(0, C.GROUND_Y);
    ctx.lineTo(C.VIEW_W, C.GROUND_Y);
    ctx.stroke();
  }
}
