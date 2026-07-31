// Pause overlay. Pushed on top of the fight screen; because Router.step() only
// steps the TOP screen, simulation time genuinely halts (quality-bar §4).

import * as C from '../config.js';
import { Menu, readNav } from './router.js';
import { outlined, plain, panel, focusRing } from '../render/text.js';

export class PauseScreen {
  constructor(services) {
    this.s = services;
    this.menu = new Menu([
      { id: 'resume', label: 'Resume' },
      { id: 'restart', label: 'Restart Match' },
      { id: 'controls', label: 'Controls' },
      { id: 'quit', label: 'Quit to Title' },
    ], { onMove: () => this.s.audio.menuMove() });
  }

  srLabel() { return `Paused. ${this.menu.selected.label} selected.`; }

  enter({ fight }) {
    this.fight = fight;
    this.menu.index = 0;
    this.s.loop.timeScale = 1;
  }

  step() { /* nothing simulates while paused */ }

  handleInput() {
    const nav = readNav();
    if (nav.back) { this.close(); return; }
    if (nav.up) { this.menu.move(-1); this.router.announce(this.srLabel()); }
    if (nav.down) { this.menu.move(1); this.router.announce(this.srLabel()); }
    if (nav.confirm) {
      const id = this.menu.selected.id;
      this.s.audio.menuConfirm();
      if (id === 'resume') this.close();
      else if (id === 'restart') {
        this.fight.match.rematch();
        this.fight.hud.reset(this.fight.match);
        this.s.fx.clear();
        this.fight.vsFrames = 60;
        this.close();
      } else if (id === 'controls') this.router.push('howto');
      else { this.router.go('title'); }
    }
  }

  close() { this.s.audio.pauseOff(); this.router.pop(); }

  draw(ctx) {
    ctx.save();
    ctx.fillStyle = 'rgba(42,33,24,0.78)';
    ctx.fillRect(0, 0, C.VIEW_W, C.VIEW_H);
    ctx.restore();
    outlined(ctx, 'PAUSED', C.VIEW_W / 2, 190, 68, { fill: C.PALETTE.gold });
    plain(ctx, 'Simulation halted', C.VIEW_W / 2, 236, 18, { align: 'center', fill: C.PALETTE.linen });

    const w = 380, h = 58;
    this.menu.items.forEach((it, i) => {
      const x = (C.VIEW_W - w) / 2, y = 300 + i * (h + 12);
      const on = i === this.menu.index;
      panel(ctx, x, y, w, h, {
        fill: on ? 'rgba(242,193,78,0.24)' : 'rgba(42,33,24,0.9)',
        stroke: on ? C.PALETTE.gold : 'rgba(245,235,216,0.32)', lineWidth: on ? 4 : 2, radius: 12,
      });
      outlined(ctx, it.label, C.VIEW_W / 2, y + h / 2, 25, { fill: on ? C.PALETTE.gold : C.PALETTE.linen });
      if (on) focusRing(ctx, x, y, w, h, this.router.timeMs, 12);
    });
    plain(ctx, 'Esc to resume  •  M to mute', C.VIEW_W / 2, C.VIEW_H - 44, 17,
      { align: 'center', fill: 'rgba(245,235,216,0.85)' });
  }
}
