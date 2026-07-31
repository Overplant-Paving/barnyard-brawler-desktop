// Settings: difficulty, audio sliders, motion, and full keyboard remapping for
// both players. Everything persists to localStorage.

import * as C from '../config.js';
import { Menu, readNav } from './router.js';
import { outlined, plain, panel, focusRing } from '../render/text.js';
import * as bindings from '../core/bindings.js';
import * as input from '../core/input.js';
import * as pads from '../core/gamepad.js';
import { STORAGE_KEYS } from '../config.js';
import * as storage from '../core/storage.js';

export const DEFAULT_SETTINGS = {
  difficulty: 'fair', reduceMotion: null, showFps: false,
};

export class SettingsScreen {
  constructor(services) {
    this.s = services;
    this.tab = 0;                 // 0 = general, 1 = controls
    this.rowIx = 0;
    this.capturing = null;        // { side, action }
    this.message = '';
    this.messageT = 0;
  }

  srLabel() {
    return this.tab === 0
      ? `Settings, general. ${this.rows()[this.rowIx].label} selected.`
      : `Settings, controls. Remapping ${this.controlRows()[this.rowIx].label}. Press Enter then a key.`;
  }

  enter() { this.tab = 0; this.rowIx = 0; this.capturing = null; }

  rows() {
    const st = this.s.settings;
    const a = this.s.audio.settings;
    return [
      { id: 'difficulty', label: 'CPU Difficulty', value: C.AI[st.difficulty].label,
        cycle: () => {
          const i = C.AI_ORDER.indexOf(st.difficulty);
          st.difficulty = C.AI_ORDER[(i + 1) % C.AI_ORDER.length];
          this.save();
        } },
      { id: 'master', label: 'Master Volume', slider: a.master,
        adjust: (d) => this.s.audio.set('master', clamp(a.master + d)) },
      { id: 'sfx', label: 'Sound Effects', slider: a.sfx,
        adjust: (d) => this.s.audio.set('sfx', clamp(a.sfx + d)) },
      { id: 'music', label: 'Music', slider: a.music,
        adjust: (d) => this.s.audio.set('music', clamp(a.music + d)) },
      { id: 'mute', label: 'Mute All Audio', value: a.muted ? 'On' : 'Off',
        cycle: () => { this.s.audio.toggleMute(); } },
      { id: 'motion', label: 'Reduce Motion (shake & zoom)',
        value: st.reduceMotion === null ? 'System' : st.reduceMotion ? 'On' : 'Off',
        cycle: () => {
          st.reduceMotion = st.reduceMotion === null ? true : st.reduceMotion ? false : null;
          this.s.applyMotion();
          this.save();
        } },
      { id: 'fps', label: 'Show FPS Counter', value: st.showFps ? 'On' : 'Off',
        cycle: () => { st.showFps = !st.showFps; this.save(); } },
      { id: 'controls', label: 'Controls — remap keys…', action: () => { this.tab = 1; this.rowIx = 0; } },
    ];
  }

  controlRows() {
    const out = [];
    for (const side of ['p1', 'p2']) {
      for (const a of bindings.PLAYER_ACTIONS) {
        out.push({ side, action: a.key, label: `${side === 'p1' ? 'P1' : 'P2'} ${a.label}` });
      }
    }
    out.push({ reset: true, label: 'Reset all bindings to defaults' });
    return out;
  }

  save() { storage.save(STORAGE_KEYS.settings, this.s.settings); }

  handleInput() {
    if (this.capturing) return;    // key capture is handled by the input module
    const nav = readNav();
    if (nav.back) {
      this.s.audio.menuBack();
      if (this.tab === 1) { this.tab = 0; this.rowIx = 0; return; }
      this.router.pop();
      return;
    }
    const list = this.tab === 0 ? this.rows() : this.controlRows();
    if (nav.up) { this.rowIx = (this.rowIx - 1 + list.length) % list.length; this.s.audio.menuMove(); }
    if (nav.down) { this.rowIx = (this.rowIx + 1) % list.length; this.s.audio.menuMove(); }

    const row = list[this.rowIx];
    if (this.tab === 0) {
      if (nav.left && row.adjust) { row.adjust(-0.1); this.s.audio.menuMove(); }
      if (nav.right && row.adjust) { row.adjust(0.1); this.s.audio.menuMove(); }
      if (nav.confirm) {
        this.s.audio.menuConfirm();
        if (row.cycle) row.cycle();
        else if (row.action) row.action();
        else if (row.adjust) row.adjust(0.1);
      }
    } else if (nav.confirm) {
      if (row.reset) {
        bindings.resetDefaults();
        input.refreshBoundCodes();
        this.notify('Bindings reset to defaults.');
        this.s.audio.menuConfirm();
        return;
      }
      this.s.audio.menuConfirm();
      this.capturing = { side: row.side, action: row.action };
      input.captureNextKey((code) => {
        const res = bindings.rebind(row.side, row.action, code);
        if (res.ok) {
          input.refreshBoundCodes();
          this.notify(`Bound to ${bindings.prettyKey(code)}.`);
          this.s.audio.select();
        } else {
          this.notify(res.reason);
          this.s.audio.menuDenied();
        }
        this.capturing = null;
      });
    }
  }

  notify(msg) { this.message = msg; this.messageT = 150; }

  step() { if (this.messageT > 0) this.messageT--; }

  draw(ctx) {
    ctx.fillStyle = 'rgba(42,33,24,0.95)';
    ctx.fillRect(0, 0, C.VIEW_W, C.VIEW_H);
    outlined(ctx, 'SETTINGS', C.VIEW_W / 2, 58, 42, { fill: C.PALETTE.gold });

    const list = this.tab === 0 ? this.rows() : this.controlRows();
    const perCol = 9;
    const colW = 620;
    const cols = Math.ceil(list.length / perCol);
    const x0 = C.VIEW_W / 2 - (cols * colW) / 2;

    list.forEach((row, i) => {
      const col = Math.floor(i / perCol), r = i % perCol;
      const x = x0 + col * colW + 20, y = 130 + r * 54, w = colW - 40, h = 46;
      const on = i === this.rowIx;
      panel(ctx, x, y, w, h, {
        fill: on ? 'rgba(242,193,78,0.2)' : 'rgba(0,0,0,0.3)',
        stroke: on ? C.PALETTE.gold : 'rgba(245,235,216,0.2)', lineWidth: on ? 3 : 1, radius: 8,
      });
      plain(ctx, row.label, x + 18, y + h / 2, 18,
        { fill: on ? C.PALETTE.gold : C.PALETTE.linen, weight: 'bold' });

      if (row.slider !== undefined) {
        const sx = x + w - 250, sw = 200;
        ctx.fillStyle = 'rgba(245,235,216,0.2)';
        ctx.fillRect(sx, y + h / 2 - 7, sw, 14);
        ctx.fillStyle = C.PALETTE.gold;
        ctx.fillRect(sx, y + h / 2 - 7, sw * row.slider, 14);
        plain(ctx, `${Math.round(row.slider * 100)}%`, x + w - 18, y + h / 2, 16,
          { align: 'right', fill: C.PALETTE.linen });
      } else if (this.tab === 1 && row.side) {
        const code = bindings.get()[row.side][row.action];
        const capturing = this.capturing && this.capturing.side === row.side
          && this.capturing.action === row.action;
        plain(ctx, capturing ? 'press a key…' : bindings.prettyKey(code), x + w - 18, y + h / 2, 18,
          { align: 'right', fill: capturing ? C.PALETTE.red : C.PALETTE.linen, weight: 'bold' });
      } else if (row.value !== undefined) {
        plain(ctx, row.value, x + w - 18, y + h / 2, 18,
          { align: 'right', fill: C.PALETTE.linen, weight: 'bold' });
      }
      if (on) focusRing(ctx, x, y, w, h, this.router.timeMs, 8);
    });

    if (this.tab === 1) {
      const p0 = pads.info(0), p1 = pads.info(1);
      plain(ctx, `Gamepads — P1: ${p0 || 'none'}     P2: ${p1 || 'none'}`,
        C.VIEW_W / 2, C.VIEW_H - 92, 16, { align: 'center', fill: C.PALETTE.gold });
      plain(ctx, 'Gamepad buttons are fixed: A light, B heavy, X special, Y throw, RB super, Start pause.',
        C.VIEW_W / 2, C.VIEW_H - 68, 15, { align: 'center', fill: 'rgba(245,235,216,0.75)' });
    }

    if (this.messageT > 0) {
      plain(ctx, this.message, C.VIEW_W / 2, C.VIEW_H - 118, 18,
        { align: 'center', fill: C.PALETTE.gold, weight: 'bold',
          alpha: Math.min(1, this.messageT / 30) });
    }
    plain(ctx, '↑ ↓ choose  •  ← → adjust  •  Enter select  •  Esc back',
      C.VIEW_W / 2, C.VIEW_H - 34, 17, { align: 'center', fill: 'rgba(245,235,216,0.85)' });
  }
}

function clamp(v) { return Math.max(0, Math.min(1, Math.round(v * 20) / 20)); }
