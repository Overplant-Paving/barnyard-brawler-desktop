// Title screen: generated title illustration + code-drawn logotype, the visible
// "Desktop Edition" marker, and the main menu.

import * as C from '../config.js';
import { Menu, readNav } from './router.js';
import { outlined, plain, panel, focusRing, measure, easeOut, clamp01 } from '../render/text.js';

export class TitleScreen {
  constructor(services) {
    this.s = services;
    this.t = 0;
    this.menu = new Menu([
      { id: 'ai', label: 'Single Player', hint: 'Take on the county in a best-of-three against the CPU.' },
      { id: 'local', label: 'Two Player', hint: 'Two brawlers, one keyboard (or two gamepads).' },
      { id: 'howto', label: 'How To Play', hint: 'Controls, the Holler System, and every fighter’s move list.' },
      { id: 'settings', label: 'Settings', hint: 'Difficulty, audio, motion, and full control remapping.' },
    ], { onMove: () => this.s.audio.menuMove() });
  }

  srLabel() {
    return `${C.TITLE}, ${C.EDITION}. Main menu. ${this.menu.selected.label} selected. `
      + `Use arrow keys to choose and Enter to confirm.`;
  }

  enter() { this.t = 0; this.s.music.play('menu'); }

  step() { this.t++; }

  handleInput() {
    const nav = readNav();
    if (nav.up) { this.menu.move(-1); this.router.announce(this.srLabel()); }
    if (nav.down) { this.menu.move(1); this.router.announce(this.srLabel()); }
    if (nav.confirm) {
      this.s.audio.menuConfirm();
      const id = this.menu.selected.id;
      if (id === 'ai' || id === 'local') this.router.go('charselect', { mode: id });
      else if (id === 'howto') this.router.push('howto');
      else if (id === 'settings') this.router.push('settings');
    }
  }

  draw(ctx) {
    const scene = this.s.assets.titleScene && this.s.assets.titleScene();
    if (scene) ctx.drawImage(scene, 0, 0, C.VIEW_W, C.VIEW_H);
    else { ctx.fillStyle = C.PALETTE.holler; ctx.fillRect(0, 0, C.VIEW_W, C.VIEW_H); }

    // Readability scrim behind the logo and menu.
    const g = ctx.createLinearGradient(0, 0, 0, C.VIEW_H);
    g.addColorStop(0, 'rgba(42,33,24,0.55)');
    g.addColorStop(0.45, 'rgba(42,33,24,0.12)');
    g.addColorStop(1, 'rgba(42,33,24,0.75)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, C.VIEW_W, C.VIEW_H);

    // ── Logotype (code-drawn; the exact title string, never baked into art)
    const bob = Math.sin(this.t / 42) * 5;
    const intro = easeOut(clamp01(this.t / 40));
    ctx.save();
    ctx.translate(C.VIEW_W / 2, 168 + bob - (1 - intro) * 40);
    ctx.globalAlpha = intro;
    outlined(ctx, C.TITLE, 0, 0, 104, { fill: C.PALETTE.gold, stroke: C.PALETTE.loam, width: 16 });
    const w = measure(ctx, C.TITLE, 104);
    // Edition marker — required to be visible.
    panel(ctx, -128, 62, 256, 40, { fill: 'rgba(42,33,24,0.9)', stroke: C.PALETTE.linen, radius: 20 });
    outlined(ctx, C.EDITION.toUpperCase(), 0, 82, 22, { fill: C.PALETTE.linen, width: 4 });
    ctx.restore();

    // ── Menu
    const mx = 190, my = 430, iw = 430, ih = 62;
    this.menu.items.forEach((it, i) => {
      const y = my + i * (ih + 14);
      const on = i === this.menu.index;
      const slide = easeOut(clamp01((this.t - 12 - i * 5) / 26));
      ctx.save();
      ctx.globalAlpha = slide;
      ctx.translate(-(1 - slide) * 60, 0);
      panel(ctx, mx, y, iw, ih, {
        // Unselected items were 0.78 alpha, which let the barn wall and fence read straight
        // through the button and muddied the label. Enough translucency to keep the scene
        // present, opaque enough that the text sits on a flat field.
        fill: on ? 'rgba(242,193,78,0.22)' : 'rgba(42,33,24,0.90)',
        stroke: on ? C.PALETTE.gold : 'rgba(245,235,216,0.3)', radius: 12,
      });
      outlined(ctx, it.label, mx + 26, y + ih / 2, 30, { align: 'left', fill: on ? C.PALETTE.gold : C.PALETTE.linen });
      if (on) focusRing(ctx, mx, y, iw, ih, this.router.timeMs, 12);
      ctx.restore();
    });

    // Hint for the focused item
    const hint = this.menu.selected.hint;
    plain(ctx, hint, mx, my + this.menu.items.length * (ih + 14) + 26, 18,
      { fill: C.PALETTE.linen, align: 'left' });

    plain(ctx, 'Arrows / D-Pad to choose   •   Enter or A to confirm   •   M mutes audio',
      C.VIEW_W / 2, C.VIEW_H - 54, 17, { align: 'center', fill: 'rgba(245,235,216,0.85)' });
    plain(ctx, `v${C.VERSION}  •  Art generated with agent-sprite-forge via OpenAI Codex  •  design & code by Claude Fable 5`,
      C.VIEW_W / 2, C.VIEW_H - 24, 13, { align: 'center', fill: 'rgba(245,235,216,0.5)' });
  }
}
