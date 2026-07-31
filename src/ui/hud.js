// Fight HUD — all code-drawn (gdd.md §11): health bars with chip ghosts, super
// meters, round pips, timer, combo counter, name plates and the edition marker.

import * as C from '../config.js';
import { outlined, plain, panel, roundRect, easeOut, clamp01 } from '../render/text.js';
import { drawCell } from '../render/sprite.js';

const BAR_W = 560, BAR_H = 34, BAR_Y = 42;
const METER_W = 460, METER_H = 15;

export class HUD {
  constructor() {
    // Chip ghosts trail the real health so damage stays readable.
    this.ghost = [1, 1];
    this.shownMeter = [0, 0];
    this.comboShown = [0, 0];
  }

  reset(match) {
    this.ghost = [1, 1];
    this.shownMeter = [0, 0];
  }

  update(match, dtMs) {
    const k = Math.min(1, dtMs / 260);
    for (let i = 0; i < 2; i++) {
      const f = match.fighters[i];
      const target = f.health / f.def.hp;
      if (this.ghost[i] > target) this.ghost[i] += (target - this.ghost[i]) * k * 0.55;
      else this.ghost[i] = target;
      this.shownMeter[i] += (f.meter - this.shownMeter[i]) * Math.min(1, dtMs / 120);
    }
  }

  /**
   * `transients` is false when the fight screen is drawing beneath a stacked screen (pause,
   * How To Play). The bars, timer, portraits, name plates and edition marker are the frame the
   * pause scrim is translucent in order to keep showing, so they always draw. The combo counter
   * and the announcement are timed from Match.step(), which pause halts — leave them on and a
   * transient caught mid-flight freezes at full opacity underneath the menu instead of fading
   * out. See the layer split in ui/fight.js draw().
   */
  draw(ctx, match, assets, timeMs, transients = true) {
    this.drawBar(ctx, match, 0, assets, timeMs);
    this.drawBar(ctx, match, 1, assets, timeMs);
    this.drawTimer(ctx, match);
    if (transients) {
      this.drawCombo(ctx, match, 0);
      this.drawCombo(ctx, match, 1);
      this.drawAnnounce(ctx, match, timeMs);
    }
    this.drawEdition(ctx);
  }

  drawBar(ctx, match, side, assets, timeMs) {
    const f = match.fighters[side];
    const left = side === 0;
    const x = left ? 46 : C.VIEW_W - 46 - BAR_W;
    const color = side === 0 ? C.P1_COLOR : C.P2_COLOR;
    const pct = clamp01(f.health / f.def.hp);
    const ghost = clamp01(this.ghost[side]);

    // Frame
    ctx.save();
    roundRect(ctx, x - 4, BAR_Y - 4, BAR_W + 8, BAR_H + 8, 8);
    ctx.fillStyle = 'rgba(42,33,24,0.86)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = C.PALETTE.loam;
    ctx.stroke();
    ctx.restore();

    const fillX = (p) => (left ? x : x + BAR_W * (1 - p));
    // Chip ghost (red trail)
    ctx.fillStyle = '#8E2F1C';
    ctx.fillRect(fillX(ghost), BAR_Y, BAR_W * ghost, BAR_H);
    // Real health
    const grad = ctx.createLinearGradient(0, BAR_Y, 0, BAR_Y + BAR_H);
    grad.addColorStop(0, color);
    grad.addColorStop(1, shade(color, -0.28));
    ctx.fillStyle = grad;
    ctx.fillRect(fillX(pct), BAR_Y, BAR_W * pct, BAR_H);
    // Danger pulse under 25 %
    if (pct > 0 && pct < 0.25) {
      ctx.save();
      ctx.globalAlpha = 0.25 + 0.25 * Math.sin(timeMs / 90);
      ctx.fillStyle = C.PALETTE.linen;
      ctx.fillRect(fillX(pct), BAR_Y, BAR_W * pct, BAR_H);
      ctx.restore();
    }
    ctx.strokeStyle = 'rgba(245,235,216,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, BAR_Y, BAR_W, BAR_H);

    // Super meter
    const mx = left ? x : x + BAR_W - METER_W;
    const my = BAR_Y + BAR_H + 9;
    ctx.fillStyle = 'rgba(42,33,24,0.8)';
    ctx.fillRect(mx - 2, my - 2, METER_W + 4, METER_H + 4);
    const m = clamp01(this.shownMeter[side] / C.METER_MAX);
    const full = this.shownMeter[side] >= C.METER_MAX - 0.5;
    ctx.fillStyle = full
      ? (Math.floor(timeMs / 110) % 2 ? C.PALETTE.linen : C.PALETTE.gold)
      : C.PALETTE.gold;
    const mFillX = left ? mx : mx + METER_W * (1 - m);
    ctx.fillRect(mFillX, my, METER_W * m, METER_H);
    // Segment ticks
    ctx.strokeStyle = 'rgba(42,33,24,0.7)';
    ctx.lineWidth = 2;
    for (let i = 1; i < 4; i++) {
      const sx = mx + (METER_W / 4) * i;
      ctx.beginPath(); ctx.moveTo(sx, my); ctx.lineTo(sx, my + METER_H); ctx.stroke();
    }
    if (full) {
      outlined(ctx, 'SUPER READY', left ? mx + METER_W + 78 : mx - 78, my + METER_H / 2, 15,
        { align: 'center', fill: C.PALETTE.linen });
    }

    // Portrait bust + name
    const px = left ? x - 4 : x + BAR_W + 4;
    const portraits = assets.portraits && assets.portraits();
    const bustIx = assets.portraitIndex ? assets.portraitIndex(f.id) : -1;
    if (portraits && bustIx >= 0) {
      ctx.save();
      roundRect(ctx, left ? px : px - 78, BAR_Y + BAR_H + 30, 78, 78, 10);
      ctx.fillStyle = 'rgba(42,33,24,0.75)';
      ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = color; ctx.stroke();
      ctx.clip();
      drawCell(ctx, portraits, bustIx, (left ? px : px - 78) + 39, BAR_Y + BAR_H + 69, 74, 74);
      ctx.restore();
    }
    outlined(ctx, f.def.name.toUpperCase(), left ? x + 2 : x + BAR_W - 2, BAR_Y + BAR_H + 38, 20,
      { align: left ? 'left' : 'right', fill: C.PALETTE.linen });

    // Round pips
    const pipY = BAR_Y - 18;
    for (let i = 0; i < C.ROUNDS_TO_WIN; i++) {
      const pipX = left ? x + 12 + i * 26 : x + BAR_W - 12 - i * 26;
      const won = match.wins[side] > i;
      ctx.save();
      ctx.beginPath();
      ctx.arc(pipX, pipY, 9, 0, Math.PI * 2);
      ctx.fillStyle = won ? color : 'rgba(42,33,24,0.7)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = C.PALETTE.linen;
      ctx.stroke();
      ctx.restore();
    }

    // Controller hint
    plain(ctx, side === 0 ? 'P1' : (match.ai ? 'CPU' : 'P2'),
      left ? x + BAR_W - 2 : x + 2, BAR_Y - 18, 16,
      { align: left ? 'right' : 'left', fill: C.PALETTE.linen, weight: 'bold' });
  }

  drawTimer(ctx, match) {
    const cx = C.VIEW_W / 2;
    ctx.save();
    roundRect(ctx, cx - 62, BAR_Y - 12, 124, 78, 12);
    ctx.fillStyle = 'rgba(42,33,24,0.86)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = match.count <= 10 ? C.PALETTE.red : C.PALETTE.gold;
    ctx.stroke();
    ctx.restore();
    const txt = String(match.count).padStart(2, '0');
    outlined(ctx, txt, cx, BAR_Y + 28, 54,
      { fill: match.count <= 10 ? C.PALETTE.red : C.PALETTE.linen });
    plain(ctx, `ROUND ${match.round + 1}`, cx, BAR_Y + 60, 13,
      { align: 'center', fill: C.PALETTE.gold, weight: 'bold' });
  }

  drawCombo(ctx, match, side) {
    const c = match.combo[side];
    if (c.hits < 2 || c.timer <= 0) return;
    const left = side === 0;
    const x = left ? 120 : C.VIEW_W - 120;
    const y = 260;
    const pop = 1 + 0.35 * clamp01((60 - c.timer) / 8 > 1 ? 0 : 1 - (60 - c.timer) / 8);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(pop, pop);
    outlined(ctx, `${c.hits}`, 0, 0, 62, { fill: C.PALETTE.gold });
    outlined(ctx, 'HIT COMBO', 0, 42, 20, { fill: C.PALETTE.linen });
    plain(ctx, `${Math.round(c.damage)} dmg`, 0, 68, 16,
      { align: 'center', fill: C.PALETTE.linen });
    ctx.restore();
    if (c.bannerTimer > 0) {
      const t = 1 - c.bannerTimer / 70;
      outlined(ctx, c.banner, x, y + 104 - easeOut(clamp01(t * 3)) * 12, 26,
        { fill: C.PALETTE.red, alpha: clamp01(c.bannerTimer / 20) });
    }
  }

  drawAnnounce(ctx, match, timeMs) {
    if (match.announceTimer <= 0 || !match.announce) return;
    const t = clamp01(1 - match.announceTimer / 60);
    const scale = 0.7 + easeOut(clamp01(t * 4)) * 0.3;
    const alpha = match.announceTimer < 16 ? match.announceTimer / 16 : 1;
    ctx.save();
    ctx.translate(C.VIEW_W / 2, 300);
    ctx.scale(scale, scale);
    outlined(ctx, match.announce, 0, 0, 82, { fill: C.PALETTE.gold, alpha, width: 12 });
    ctx.restore();
  }

  drawEdition(ctx) {
    plain(ctx, `${C.TITLE} — ${C.EDITION}`, C.VIEW_W / 2, C.VIEW_H - 18, 14,
      { align: 'center', fill: 'rgba(245,235,216,0.55)', weight: 'bold' });
  }
}

export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  r = Math.max(0, Math.min(255, Math.round(r + 255 * amt)));
  g = Math.max(0, Math.min(255, Math.round(g + 255 * amt)));
  b = Math.max(0, Math.min(255, Math.round(b + 255 * amt)));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}
