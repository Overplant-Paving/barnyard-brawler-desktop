// How To Play — full control documentation for both players and gamepads, the
// Holler System, and every fighter's move list. Satisfies the pitch's "clear
// control remapping OR documentation" alongside the Settings remapper.

import * as C from '../config.js';
import { FIGHTERS, ROSTER, MOVE_ORDER, MOVE_INPUT_LABEL, superDamage } from '../data/fighters.js';
import { readNav } from './router.js';
import { outlined, plain, panel, wrapped } from '../render/text.js';
import * as bindings from '../core/bindings.js';
import * as input from '../core/input.js';

const PAGES = ['controls', 'system', 'roster'];

export class HowToScreen {
  constructor(services) { this.s = services; this.page = 0; this.rosterIx = 0; }

  srLabel() { return `How to play, page ${this.page + 1} of ${PAGES.length}: ${PAGES[this.page]}. Left and right to change page, Escape to go back.`; }

  enter() { this.page = 0; this.rosterIx = 0; }

  handleInput() {
    const nav = readNav();
    if (nav.back) { this.s.audio.menuBack(); this.router.pop(); return; }
    if (nav.right) { this.page = (this.page + 1) % PAGES.length; this.s.audio.menuMove(); this.router.announce(this.srLabel()); }
    if (nav.left) { this.page = (this.page - 1 + PAGES.length) % PAGES.length; this.s.audio.menuMove(); this.router.announce(this.srLabel()); }
    if (PAGES[this.page] === 'roster') {
      if (nav.down) { this.rosterIx = (this.rosterIx + 1) % ROSTER.length; this.s.audio.menuMove(); }
      if (nav.up) { this.rosterIx = (this.rosterIx - 1 + ROSTER.length) % ROSTER.length; this.s.audio.menuMove(); }
    }
  }

  draw(ctx) {
    // Fully opaque. This screen overlays whatever called it, and at 0.985 the title
    // wordmark and menu buttons ghosted through behind the controls table -- legible
    // enough to read, which made it read as a rendering fault rather than as depth.
    ctx.fillStyle = C.PALETTE.loam;
    ctx.fillRect(0, 0, C.VIEW_W, C.VIEW_H);
    outlined(ctx, 'HOW TO PLAY', C.VIEW_W / 2, 56, 42, { fill: C.PALETTE.gold });

    // Page tabs
    const labels = ['Controls', 'The Holler System', 'Roster & Moves'];
    labels.forEach((l, i) => {
      const w = 250, x = C.VIEW_W / 2 - (labels.length * w) / 2 + i * w;
      const on = i === this.page;
      panel(ctx, x + 8, 88, w - 16, 38, {
        fill: on ? 'rgba(242,193,78,0.24)' : 'rgba(0,0,0,0.3)',
        stroke: on ? C.PALETTE.gold : 'rgba(245,235,216,0.25)', radius: 8,
      });
      plain(ctx, l, x + w / 2, 107, 17,
        { align: 'center', fill: on ? C.PALETTE.gold : C.PALETTE.linen, weight: 'bold' });
    });

    if (PAGES[this.page] === 'controls') this.drawControls(ctx);
    else if (PAGES[this.page] === 'system') this.drawSystem(ctx);
    else this.drawRoster(ctx);

    plain(ctx, '← → change page  •  Esc to go back', C.VIEW_W / 2, C.VIEW_H - 30, 17,
      { align: 'center', fill: 'rgba(245,235,216,0.85)' });
  }

  drawControls(ctx) {
    const b = bindings.get();
    const rows = [
      ['Walk left', b.p1.left, b.p2.left, 'D-Pad / Stick ←'],
      ['Walk right', b.p1.right, b.p2.right, 'D-Pad / Stick →'],
      ['Block', 'hold away', 'hold away', 'hold away'],
      ['Dash / retreat', `double-tap ${bindings.prettyKey(b.p1.right)}/${bindings.prettyKey(b.p1.left)}`,
        `double-tap ${bindings.prettyKey(b.p2.right)}/${bindings.prettyKey(b.p2.left)}`, 'double-tap D-Pad'],
      ['Light attack', b.p1.light, b.p2.light, 'A'],
      ['Heavy attack', b.p1.heavy, b.p2.heavy, 'B'],
      ['Special', b.p1.special, b.p2.special, 'X'],
      ['Throw', b.p1.throw, b.p2.throw, 'Y'],
      ['Super (meter full)', `${bindings.prettyKey(b.p1.special)} + ${bindings.prettyKey(b.p1.heavy)}`,
        `${bindings.prettyKey(b.p2.special)} + ${bindings.prettyKey(b.p2.heavy)}`, 'RB'],
    ];
    const x = 180, y = 160, w = C.VIEW_W - 360;
    panel(ctx, x, y, w, 400, { fill: 'rgba(0,0,0,0.32)', stroke: C.PALETTE.gold, radius: 12 });
    const cols = [x + 24, x + 400, x + 700, x + 960];
    ['ACTION', 'PLAYER 1', 'PLAYER 2', 'GAMEPAD'].forEach((h, i) =>
      plain(ctx, h, cols[i], y + 28, 15, { fill: C.PALETTE.gold, weight: 'bold' }));
    rows.forEach((r, i) => {
      const ry = y + 60 + i * 36;
      if (i % 2 === 0) { ctx.fillStyle = 'rgba(245,235,216,0.05)'; ctx.fillRect(x + 12, ry - 15, w - 24, 32); }
      plain(ctx, r[0], cols[0], ry, 17, { fill: C.PALETTE.linen, weight: 'bold' });
      plain(ctx, r[1].length > 12 ? r[1] : bindings.prettyKey(r[1]), cols[1], ry, 16, { fill: C.PALETTE.linen });
      plain(ctx, r[2].length > 12 ? r[2] : bindings.prettyKey(r[2]), cols[2], ry, 16, { fill: C.PALETTE.linen });
      plain(ctx, r[3], cols[3], ry, 16, { fill: C.PALETTE.linen });
    });

    const sys = 'System keys:  Enter confirm / rematch  •  Esc pause or back  •  M mute all audio  •  F1 this screen  •  F3 debug boxes';
    plain(ctx, sys, C.VIEW_W / 2, y + 428, 16, { align: 'center', fill: C.PALETTE.gold });
    plain(ctx, 'Every keyboard binding above is remappable in Settings → Controls.',
      C.VIEW_W / 2, y + 456, 16, { align: 'center', fill: C.PALETTE.linen });
  }

  drawSystem(ctx) {
    const x = 200, w = C.VIEW_W - 400;
    panel(ctx, x, 160, w, 500, { fill: 'rgba(0,0,0,0.32)', stroke: C.PALETTE.gold, radius: 12 });
    let y = 200;
    outlined(ctx, 'THE HOLLER SYSTEM', x + w / 2, y, 30, { fill: C.PALETTE.gold }); y += 44;
    y += wrapped(ctx, 'No motion inputs. Every special is one button press with an optional direction held — so anyone can do every move on their first try, on keyboard or gamepad.',
      x + 30, y, w - 60, 18, 26, { fill: C.PALETTE.linen }) * 26 + 14;

    const rows = [
      ['Special alone', 'Special I — usually a projectile or a ranged control tool'],
      ['Forward + Special', 'Special II — the advancing pressure tool'],
      ['Back + Special', 'Special III — reversal, anti-air, or counter'],
      ['Special + Heavy (meter full)', 'Super — one per fighter, cinematic, big damage'],
    ];
    for (const r of rows) {
      plain(ctx, r[0], x + 30, y, 19, { fill: C.PALETTE.gold, weight: 'bold' });
      plain(ctx, r[1], x + 350, y, 17, { fill: C.PALETTE.linen });
      y += 34;
    }
    y += 14;
    const notes = [
      ['Blocking', 'Hold away from your opponent. Normals do no damage when blocked; specials and supers chip.'],
      ['Throws', 'Unblockable and close range — they beat turtling. Press Throw as you are grabbed to tech out.'],
      ['Combos', 'Chain hits with no gap. Damage scales down each hit, so long strings trade damage for control.'],
      ['Super meter', 'Builds when you deal damage, take damage, and block. Spend it all on your Super.'],
      ['No jumping', 'Barnyard Brawler is a grounded footsies fighter: spacing, dashes, throws and the Holler System carry the depth.'],
    ];
    for (const n of notes) {
      plain(ctx, n[0], x + 30, y, 17, { fill: C.PALETTE.green, weight: 'bold' });
      y += wrapped(ctx, n[1], x + 190, y, w - 220, 16, 21, { fill: C.PALETTE.linen }) * 21 + 8;
    }
  }

  drawRoster(ctx) {
    const id = ROSTER[this.rosterIx];
    const f = FIGHTERS[id];
    // list
    ROSTER.forEach((rid, i) => {
      const y = 170 + i * 46;
      const on = i === this.rosterIx;
      panel(ctx, 120, y, 320, 40, {
        fill: on ? 'rgba(242,193,78,0.22)' : 'rgba(0,0,0,0.3)',
        stroke: on ? C.PALETTE.gold : 'rgba(245,235,216,0.2)', radius: 8,
      });
      plain(ctx, FIGHTERS[rid].name, 140, y + 20, 18,
        { fill: on ? C.PALETTE.gold : C.PALETTE.linen, weight: 'bold' });
    });
    plain(ctx, '↑ ↓ to browse', 280, 170 + ROSTER.length * 46 + 16, 15,
      { align: 'center', fill: 'rgba(245,235,216,0.7)' });

    const x = 470, w = C.VIEW_W - 470 - 120;
    panel(ctx, x, 160, w, 470, { fill: 'rgba(0,0,0,0.32)', stroke: C.PALETTE.gold, radius: 12 });
    outlined(ctx, f.name.toUpperCase(), x + 24, 196, 28, { align: 'left', fill: C.PALETTE.gold });
    plain(ctx, `“${f.epithet}” — ${f.archetype}`, x + 24, 226, 17, { fill: C.PALETTE.linen });
    plain(ctx, `HP ${f.hp}   •   Walk ${f.walkSpeed}   •   Reach ${f.reach}px`, x + 24, 250, 15,
      { fill: C.PALETTE.gold });
    let y = 284;
    for (const key of MOVE_ORDER) {
      const mv = key === 'throw' ? { name: 'Country Throw', damage: C.THROW.damage } : f.moves[key];
      if (!mv) continue;
      const dmg = key === 'superMove' ? superDamage(f) : mv.damage;
      plain(ctx, mv.name, x + 24, y, 17, { fill: C.PALETTE.linen, weight: 'bold' });
      plain(ctx, MOVE_INPUT_LABEL[key], x + 300, y, 15, { fill: C.PALETTE.gold });
      if (dmg) plain(ctx, `${dmg} dmg`, x + w - 24, y, 14, { fill: 'rgba(245,235,216,0.6)', align: 'right' });
      y += 30;
    }
    y += 6;
    plain(ctx, 'STRENGTHS', x + 24, y, 14, { fill: C.PALETTE.green, weight: 'bold' }); y += 20;
    y += wrapped(ctx, f.strengths.join(' · '), x + 24, y, w - 48, 15, 19, { fill: C.PALETTE.linen }) * 19 + 8;
    plain(ctx, 'WEAKNESSES', x + 24, y, 14, { fill: C.PALETTE.red, weight: 'bold' }); y += 20;
    wrapped(ctx, f.weaknesses.join(' · '), x + 24, y, w - 48, 15, 19, { fill: C.PALETTE.linen });
  }
}
