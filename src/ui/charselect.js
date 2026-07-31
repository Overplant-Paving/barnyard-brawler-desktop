// Character select: roster grid with independent P1/P2 cursors, a large
// animated idle of the highlighted fighter, stat bars, and that fighter's
// full move list.

import * as C from '../config.js';
import { FIGHTERS, ROSTER, MOVE_ORDER, MOVE_INPUT_LABEL, superDamage } from '../data/fighters.js';
import { readNav } from './router.js';
import { outlined, plain, panel, focusRing, wrapped, measureWrapped, roundRect, easeOut, clamp01 } from '../render/text.js';
import { drawFitted, drawCell } from '../render/sprite.js';
import * as input from '../core/input.js';
import * as pads from '../core/gamepad.js';
import { BUTTON } from '../core/gamepad.js';
import { SYSTEM_KEYS } from '../core/bindings.js';

const COLS = 3, ROWS = 2;
const CELL = 168, GAP = 16;

export class CharSelectScreen {
  constructor(services) {
    this.s = services;
    this.t = 0;
    this.mode = 'ai';
    this.cursor = [0, 3];
    this.locked = [false, false];
    this.pick = [null, null];
  }

  srLabel() {
    const f = FIGHTERS[ROSTER[this.cursor[0]]];
    return `Character select. Player one highlighting ${f.name}, ${f.archetype}. `
      + `${f.blurb} Press Enter to lock in.`;
  }

  enter({ mode }) {
    this.mode = mode || 'ai';
    this.t = 0;
    this.cursor = [0, 3];
    this.locked = [false, false];
    this.pick = [null, null];
    this.s.music.play('menu');
  }

  step() { this.t++; }

  activePlayers() { return this.mode === 'local' ? [0, 1] : [0]; }

  handleInput() {
    // Back out
    if (input.anySystem(SYSTEM_KEYS.back)) {
      if (this.locked[0] || this.locked[1]) {
        this.locked = [false, false];
        this.s.audio.menuBack();
      } else { this.s.audio.menuBack(); this.router.go('title'); }
      return;
    }

    for (const p of this.activePlayers()) {
      if (this.locked[p]) continue;
      let dx = 0, dy = 0, confirm = false;
      if (p === 0) {
        if (input.wasPressed('KeyA') || input.wasPressed('ArrowLeft')) dx = -1;
        if (input.wasPressed('KeyD') || input.wasPressed('ArrowRight')) dx = 1;
        if (input.wasPressed('KeyW') || input.wasPressed('ArrowUp')) dy = -1;
        if (input.wasPressed('KeyS') || input.wasPressed('ArrowDown')) dy = 1;
        confirm = input.anySystem(SYSTEM_KEYS.confirm) || input.wasPressed('KeyF');
      } else {
        if (input.wasPressed('ArrowLeft')) dx = -1;
        if (input.wasPressed('ArrowRight')) dx = 1;
        if (input.wasPressed('ArrowUp')) dy = -1;
        if (input.wasPressed('ArrowDown')) dy = 1;
        confirm = input.wasPressed('Numpad1') || input.wasPressed('NumpadEnter');
      }
      if (pads.state(p)) {
        const d = pads.menuDir(p);
        if (d.edgeX) dx = d.edgeX;
        if (d.edgeY) dy = d.edgeY;
        if (pads.menuEdge(p, BUTTON.light)) confirm = true;
      }

      if (dx || dy) {
        const cur = this.cursor[p];
        let col = cur % COLS, row = Math.floor(cur / COLS);
        col = (col + dx + COLS) % COLS;
        row = (row + dy + ROWS) % ROWS;
        this.cursor[p] = row * COLS + col;
        this.s.audio.menuMove();
        if (p === 0) this.router.announce(this.srLabel());
      }
      if (confirm) {
        this.locked[p] = true;
        this.pick[p] = ROSTER[this.cursor[p]];
        this.s.audio.select();
      }
    }

    const need = this.activePlayers();
    if (need.every((p) => this.locked[p])) {
      const p1 = this.pick[0];
      const p2 = this.mode === 'local' ? this.pick[1] : ROSTER[this.cursor[1]];
      this.router.go('arenaselect', { mode: this.mode, p1, p2 });
    }
  }

  gridOrigin() {
    const w = COLS * CELL + (COLS - 1) * GAP;
    return { x: 86, y: 250, w, h: ROWS * CELL + (ROWS - 1) * GAP };
  }

  draw(ctx) {
    ctx.fillStyle = C.PALETTE.holler;
    ctx.fillRect(0, 0, C.VIEW_W, C.VIEW_H);
    const scene = this.s.assets.titleScene && this.s.assets.titleScene();
    if (scene) { ctx.save(); ctx.globalAlpha = 0.3; ctx.drawImage(scene, 0, 0, C.VIEW_W, C.VIEW_H); ctx.restore(); }
    ctx.fillStyle = 'rgba(42,33,24,0.72)';
    ctx.fillRect(0, 0, C.VIEW_W, C.VIEW_H);

    outlined(ctx, 'CHOOSE YOUR BRAWLER', C.VIEW_W / 2, 62, 44, { fill: C.PALETTE.gold });
    plain(ctx, this.mode === 'local' ? 'Player 1: W A S D + F      Player 2: Arrow Keys + Numpad 1'
      : 'Arrows or WASD to choose  •  Enter to lock in  •  Esc to go back',
      C.VIEW_W / 2, 102, 17, { align: 'center', fill: C.PALETTE.linen });

    this.drawGrid(ctx);
    this.drawShowcase(ctx, 0);
    if (this.mode === 'local') this.drawShowcase(ctx, 1);
    else this.drawMoveList(ctx);
  }

  drawGrid(ctx) {
    const o = this.gridOrigin();
    const portraits = this.s.assets.portraits && this.s.assets.portraits();
    ROSTER.forEach((id, i) => {
      const f = FIGHTERS[id];
      const col = i % COLS, row = Math.floor(i / COLS);
      const x = o.x + col * (CELL + GAP), y = o.y + row * (CELL + GAP);
      const p1On = this.cursor[0] === i, p2On = this.mode === 'local' && this.cursor[1] === i;
      const pop = easeOut(clamp01((this.t - i * 4) / 22));

      ctx.save();
      ctx.globalAlpha = pop;
      panel(ctx, x, y, CELL, CELL, {
        fill: p1On || p2On ? 'rgba(242,193,78,0.18)' : 'rgba(42,33,24,0.8)',
        stroke: p1On ? C.P1_COLOR : p2On ? C.P2_COLOR : 'rgba(245,235,216,0.28)',
        lineWidth: p1On || p2On ? 4 : 2, radius: 12,
      });

      const bustIx = this.s.assets.portraitIndex ? this.s.assets.portraitIndex(id) : -1;
      if (portraits && bustIx >= 0) {
        drawCell(ctx, portraits, bustIx, x + CELL / 2, y + CELL / 2 - 8, CELL - 26, CELL - 42);
      } else {
        const sheets = this.s.assets.fighter(id);
        if (sheets && sheets.idle) {
          drawFitted(ctx, sheets.idle, Math.floor(this.t / 9) % sheets.idle.count,
            x + CELL / 2, y + CELL / 2 - 6, CELL - 46);
        }
      }
      // Name plate
      ctx.fillStyle = 'rgba(42,33,24,0.85)';
      roundRect(ctx, x + 6, y + CELL - 34, CELL - 12, 28, 6);
      ctx.fill();
      outlined(ctx, f.name.split(' ')[0].toUpperCase(), x + CELL / 2, y + CELL - 20, 17,
        { fill: C.PALETTE.linen, width: 3 });

      if (p1On) focusRing(ctx, x, y, CELL, CELL, this.router.timeMs, 12);
      if (p1On || p2On) {
        const tags = [];
        if (p1On) tags.push({ t: this.locked[0] ? 'P1 ✓' : 'P1', c: C.P1_COLOR });
        if (p2On) tags.push({ t: this.locked[1] ? 'P2 ✓' : 'P2', c: C.P2_COLOR });
        tags.forEach((tag, k) => {
          const tx = x + 8 + k * 52;
          panel(ctx, tx, y + 8, 46, 24, { fill: tag.c, stroke: C.PALETTE.loam, radius: 6 });
          outlined(ctx, tag.t, tx + 23, y + 20, 14, { fill: C.PALETTE.loam, stroke: tag.c, width: 2 });
        });
      }
      ctx.restore();
    });
  }

  drawShowcase(ctx, p) {
    const id = ROSTER[this.cursor[p]];
    const f = FIGHTERS[id];
    const left = p === 0;
    const x = left ? 790 : 1190;
    const color = left ? C.P1_COLOR : C.P2_COLOR;
    const sheets = this.s.assets.fighter(id);

    if (sheets && sheets.idle) {
      drawFitted(ctx, sheets.idle, Math.floor(this.t / 9) % sheets.idle.count,
        x, 440, 300, !left, 1);
    }
    outlined(ctx, f.name.toUpperCase(), x, 590, 30, { fill: color });
    plain(ctx, `“${f.epithet}”`, x, 618, 19, { align: 'center', fill: C.PALETTE.linen });
    plain(ctx, f.archetype, x, 642, 16, { align: 'center', fill: C.PALETTE.gold, weight: 'bold' });

    // Stat bars
    const stats = [['POWER', f.stats.power], ['SPEED', f.stats.speed],
      ['RANGE', f.stats.range], ['DEFENCE', f.stats.defense]];
    stats.forEach((st, i) => {
      const sy = 668 + i * 22;
      plain(ctx, st[0], x - 128, sy, 13, { fill: C.PALETTE.linen, weight: 'bold' });
      for (let k = 0; k < 5; k++) {
        ctx.fillStyle = k < st[1] ? color : 'rgba(245,235,216,0.2)';
        ctx.fillRect(x - 46 + k * 34, sy - 6, 28, 12);
      }
    });
  }

  drawMoveList(ctx) {
    const id = ROSTER[this.cursor[0]];
    const f = FIGHTERS[id];
    const x = 1000, y = 250, w = 460;

    // Size the panel to its content. A fixed height was overflowing: seven moves plus two
    // wrapped strength/weakness blocks measure ~486px against the old hardcoded 420, so the
    // WEAKNESSES section rendered outside the gold border. Move counts and blurb lengths
    // differ per fighter, so measure rather than pick a new constant.
    const moveRows = MOVE_ORDER.filter((k) => k === 'throw' || f.moves[k]).length;
    const sLines = measureWrapped(ctx, f.strengths.join(' · '), w - 36, 13);
    const wLines = measureWrapped(ctx, f.weaknesses.join(' · '), w - 36, 13);
    const h = 96 + moveRows * 40 + 4 + 18 + sLines * 16 + 6 + 18 + wLines * 16 + 14;

    panel(ctx, x, y, w, h, { fill: 'rgba(42,33,24,0.86)', stroke: C.PALETTE.gold, radius: 12 });
    outlined(ctx, 'MOVE LIST', x + w / 2, y + 30, 24, { fill: C.PALETTE.gold });
    plain(ctx, f.blurb, x + 18, y + 62, 15, { fill: C.PALETTE.linen });

    let ly = y + 96;
    for (const key of MOVE_ORDER) {
      const mv = key === 'throw'
        ? { name: 'Country Throw', damage: C.THROW.damage }
        : f.moves[key];
      if (!mv) continue;
      const dmg = key === 'superMove' ? superDamage(f) : mv.damage;
      plain(ctx, mv.name, x + 18, ly, 17, { fill: C.PALETTE.linen, weight: 'bold' });
      plain(ctx, MOVE_INPUT_LABEL[key], x + w - 18, ly, 14,
        { fill: C.PALETTE.gold, align: 'right' });
      if (dmg) plain(ctx, `${dmg} dmg`, x + w - 18, ly + 17, 12,
        { fill: 'rgba(245,235,216,0.6)', align: 'right' });
      ly += 40;
    }

    ly += 4;
    plain(ctx, 'STRENGTHS', x + 18, ly, 13, { fill: C.PALETTE.green, weight: 'bold' }); ly += 18;
    ly += wrapped(ctx, f.strengths.join(' · '), x + 18, ly, w - 36, 13, 16,
      { fill: C.PALETTE.linen }) * 16;
    ly += 6;
    plain(ctx, 'WEAKNESSES', x + 18, ly, 13, { fill: C.PALETTE.red, weight: 'bold' }); ly += 18;
    wrapped(ctx, f.weaknesses.join(' · '), x + 18, ly, w - 36, 13, 16, { fill: C.PALETTE.linen });
  }
}
