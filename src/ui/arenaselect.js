// Arena select + the difficulty choice for single player.

import * as C from '../config.js';
import { ARENA_IDS, ARENA_META } from '../data/arenas.js';
import { FIGHTERS } from '../data/fighters.js';
import { Menu, readNav } from './router.js';
import { outlined, plain, panel, focusRing, easeOut, clamp01 } from '../render/text.js';
import { drawFitted } from '../render/sprite.js';
import * as input from '../core/input.js';
import { SYSTEM_KEYS } from '../core/bindings.js';

export class ArenaSelectScreen {
  constructor(services) {
    this.s = services;
    this.t = 0;
    this.index = 0;
    this.stage = 'arena';      // 'arena' -> 'difficulty' (single player only)
    this.diff = new Menu(C.AI_ORDER.map((k) => ({ id: k, label: C.AI[k].label, hint: C.AI[k].blurb })),
      { onMove: () => this.s.audio.menuMove() });
    this.diff.index = 1;
  }

  srLabel() {
    if (this.stage === 'difficulty') {
      return `Choose difficulty. ${this.diff.selected.label}. ${this.diff.selected.hint}`;
    }
    // An empty list is only reachable if every arena failed to load, but an
    // unguarded index here throws inside Router.go and takes the screen down with it.
    const a = ARENA_META[this.available()[this.index]];
    if (!a) return 'No arenas are available. Press Escape to go back.';
    return `Choose an arena. ${a.name}. ${a.blurb}`;
  }

  available() { return ARENA_IDS.filter((id) => this.s.assets.hasArena(id)); }

  enter(payload) {
    this.cfg = payload;
    this.t = 0;
    this.index = 0;
    this.stage = 'arena';
    this.s.music.play('menu');
  }

  step() { this.t++; }

  handleInput() {
    const nav = readNav();
    if (nav.back) {
      this.s.audio.menuBack();
      if (this.stage === 'difficulty') { this.stage = 'arena'; return; }
      this.router.go('charselect', { mode: this.cfg.mode });
      return;
    }
    if (this.stage === 'arena') {
      const list = this.available();
      if (!list.length) return;          // nothing to pick; Esc above is the way out
      if (nav.left) { this.index = (this.index - 1 + list.length) % list.length; this.s.audio.menuMove(); this.router.announce(this.srLabel()); }
      if (nav.right) { this.index = (this.index + 1) % list.length; this.s.audio.menuMove(); this.router.announce(this.srLabel()); }
      if (nav.confirm) {
        this.s.audio.menuConfirm();
        if (this.cfg.mode === 'ai') { this.stage = 'difficulty'; this.router.announce(this.srLabel()); }
        else this.start(null);
      }
      return;
    }
    if (nav.up) { this.diff.move(-1); this.router.announce(this.srLabel()); }
    if (nav.down) { this.diff.move(1); this.router.announce(this.srLabel()); }
    if (nav.confirm) { this.s.audio.menuConfirm(); this.start(this.diff.selected.id); }
  }

  start(difficulty) {
    const arenaId = this.available()[this.index];
    if (!arenaId) return;              // never hand the fight screen an undefined stage
    this.router.go('fight', {
      ...this.cfg,
      arenaId,
      difficulty: difficulty || this.diff.selected.id,
    });
  }

  draw(ctx) {
    ctx.fillStyle = C.PALETTE.loam;
    ctx.fillRect(0, 0, C.VIEW_W, C.VIEW_H);
    const list = this.available();
    const cur = list[this.index];
    if (!list.length) {
      outlined(ctx, 'NO ARENAS AVAILABLE', C.VIEW_W / 2, C.VIEW_H / 2 - 16, 40, { fill: C.PALETTE.red });
      plain(ctx, 'No stage data could be loaded. Press Escape to go back.',
        C.VIEW_W / 2, C.VIEW_H / 2 + 30, 20, { align: 'center', fill: C.PALETTE.linen });
      return;
    }

    // Full-bleed preview of the highlighted arena
    const plates = this.s.assets.arenaPlates(cur);
    if (plates) {
      ctx.save();
      ctx.globalAlpha = 0.9;
      for (const name of ['sky', 'far_bg', 'mid_bg', 'near_bg']) {
        if (plates[name]) ctx.drawImage(plates[name], 0, 0, C.VIEW_W, C.VIEW_H);
      }
      ctx.restore();
    }
    ctx.fillStyle = 'rgba(42,33,24,0.62)';
    ctx.fillRect(0, 0, C.VIEW_W, C.VIEW_H);

    // The two chosen fighters, facing off
    const f1 = this.s.assets.fighter(this.cfg.p1), f2 = this.s.assets.fighter(this.cfg.p2);
    if (f1 && f1.idle) drawFitted(ctx, f1.idle, Math.floor(this.t / 9) % f1.idle.count, 300, 470, 290, false, 0.95);
    if (f2 && f2.idle) drawFitted(ctx, f2.idle, Math.floor(this.t / 9) % f2.idle.count, C.VIEW_W - 300, 470, 290, true, 0.95);
    outlined(ctx, FIGHTERS[this.cfg.p1].name.toUpperCase(), 300, 630, 24, { fill: C.P1_COLOR });
    outlined(ctx, FIGHTERS[this.cfg.p2].name.toUpperCase(), C.VIEW_W - 300, 630, 24, { fill: C.P2_COLOR });
    outlined(ctx, 'VS', C.VIEW_W / 2, 470, 62, { fill: C.PALETTE.linen });

    if (this.stage === 'arena') this.drawArenaPicker(ctx, list);
    else this.drawDifficulty(ctx);
  }

  drawArenaPicker(ctx, list) {
    outlined(ctx, 'CHOOSE AN ARENA', C.VIEW_W / 2, 62, 40, { fill: C.PALETTE.gold });
    const tw = 300, th = 132, gap = 26;
    const total = list.length * tw + (list.length - 1) * gap;
    const x0 = (C.VIEW_W - total) / 2;
    list.forEach((id, i) => {
      const x = x0 + i * (tw + gap), y = 118;
      const on = i === this.index;
      const pop = easeOut(clamp01((this.t - i * 5) / 20));
      ctx.save();
      ctx.globalAlpha = pop;
      panel(ctx, x, y, tw, th, {
        fill: 'rgba(42,33,24,0.85)',
        stroke: on ? C.PALETTE.gold : 'rgba(245,235,216,0.3)', lineWidth: on ? 4 : 2, radius: 10,
      });
      const plates = this.s.assets.arenaPlates(id);
      if (plates) {
        ctx.save();
        ctx.beginPath(); ctx.rect(x + 4, y + 4, tw - 8, th - 34); ctx.clip();
        for (const n of ['sky', 'far_bg', 'mid_bg', 'near_bg']) {
          if (plates[n]) ctx.drawImage(plates[n], x + 4, y + 4, tw - 8, (tw - 8) * (864 / 1536));
        }
        ctx.restore();
      }
      outlined(ctx, ARENA_META[id].name.toUpperCase(), x + tw / 2, y + th - 16, 18,
        { fill: on ? C.PALETTE.gold : C.PALETTE.linen });
      if (on) focusRing(ctx, x, y, tw, th, this.router.timeMs, 10);
      ctx.restore();
    });
    plain(ctx, ARENA_META[list[this.index]].blurb, C.VIEW_W / 2, 274, 18,
      { align: 'center', fill: C.PALETTE.linen });
    plain(ctx, '← → to choose  •  Enter to confirm  •  Esc to go back',
      C.VIEW_W / 2, C.VIEW_H - 40, 17, { align: 'center', fill: 'rgba(245,235,216,0.85)' });
  }

  drawDifficulty(ctx) {
    outlined(ctx, 'CHOOSE DIFFICULTY', C.VIEW_W / 2, 62, 40, { fill: C.PALETTE.gold });
    const w = 480, h = 62;
    this.diff.items.forEach((it, i) => {
      const x = (C.VIEW_W - w) / 2, y = 130 + i * (h + 12);
      const on = i === this.diff.index;
      panel(ctx, x, y, w, h, {
        fill: on ? 'rgba(242,193,78,0.22)' : 'rgba(42,33,24,0.85)',
        stroke: on ? C.PALETTE.gold : 'rgba(245,235,216,0.3)', lineWidth: on ? 4 : 2, radius: 10,
      });
      outlined(ctx, it.label, x + 22, y + 24, 24, { align: 'left', fill: on ? C.PALETTE.gold : C.PALETTE.linen });
      plain(ctx, it.hint, x + 22, y + 46, 14, { fill: C.PALETTE.linen });
      if (on) focusRing(ctx, x, y, w, h, this.router.timeMs, 10);
    });
    plain(ctx, '↑ ↓ to choose  •  Enter to brawl  •  Esc to go back',
      C.VIEW_W / 2, C.VIEW_H - 40, 17, { align: 'center', fill: 'rgba(245,235,216,0.85)' });
  }
}
