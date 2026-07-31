// Screen stack + the shared menu/focus model every screen uses.
// Focus is never trapped: Esc always steps back, and keyboard, gamepad and
// mouse all drive the same focus index (gdd.md §7 accessibility).

import * as input from '../core/input.js';
import * as pads from '../core/gamepad.js';
import { SYSTEM_KEYS } from '../core/bindings.js';
import { BUTTON } from '../core/gamepad.js';

export class Router {
  constructor(services) {
    this.screens = new Map();
    this.stack = [];
    this.services = services;
    this.timeMs = 0;
    this.liveRegion = document.getElementById('sr-live');
  }

  add(name, screen) { this.screens.set(name, screen); screen.router = this; return this; }

  get current() { return this.stack[this.stack.length - 1] || null; }
  get currentName() { return this.stack.length ? this.stack[this.stack.length - 1].name : ''; }

  go(name, payload) {
    const s = this.screens.get(name);
    if (!s) throw new Error(`no screen "${name}"`);
    const prev = this.current;
    if (prev && prev.exit) prev.exit();
    this.stack = [s];
    s.name = name;
    if (s.enter) s.enter(payload || {});
    this.announce(s.srLabel ? s.srLabel() : name);
  }

  push(name, payload) {
    const s = this.screens.get(name);
    if (!s) throw new Error(`no screen "${name}"`);
    s.name = name;
    this.stack.push(s);
    if (s.enter) s.enter(payload || {});
    this.announce(s.srLabel ? s.srLabel() : name);
  }

  pop() {
    if (this.stack.length <= 1) return;
    const s = this.stack.pop();
    if (s.exit) s.exit();
    const c = this.current;
    if (c && c.resumed) c.resumed();
    this.announce(c && c.srLabel ? c.srLabel() : '');
  }

  /** Mirror screen state into an offscreen ARIA live region for screen readers. */
  announce(text) {
    if (this.liveRegion && text) this.liveRegion.textContent = text;
  }

  step(frame) {
    // Only the top screen simulates; screens below are frozen (real pause).
    const c = this.current;
    if (c && c.step) c.step(frame);
  }

  draw(ctx, alpha, dtMs) {
    this.timeMs += dtMs;
    for (let i = 0; i < this.stack.length; i++) {
      const s = this.stack[i];
      if (s.draw) s.draw(ctx, alpha, dtMs, i < this.stack.length - 1);
    }
  }

  handleInput() {
    const c = this.current;
    if (c && c.handleInput) c.handleInput();
  }
}

// ───────────────────────────────────────────────────────── shared menu model
export class Menu {
  constructor(items, opts = {}) {
    this.items = items;              // [{ id, label, hint, disabled }]
    this.index = 0;
    this.columns = opts.columns || 1;
    this.wrap = opts.wrap !== false;
    this.onMove = opts.onMove || null;
  }

  set(items) {
    this.items = items;
    this.index = Math.min(this.index, Math.max(0, items.length - 1));
  }

  get selected() { return this.items[this.index]; }

  move(delta) {
    const n = this.items.length;
    if (!n) return false;
    let i = this.index;
    for (let step = 0; step < n; step++) {
      i += delta;
      if (i < 0) i = this.wrap ? n - 1 : 0;
      if (i >= n) i = this.wrap ? 0 : n - 1;
      if (!this.items[i].disabled) break;
    }
    if (i === this.index) return false;
    this.index = i;
    if (this.onMove) this.onMove(this.items[i]);
    return true;
  }
}

/** Read menu navigation from keyboard + both gamepads at once. */
export function readNav(playerIndex = -1) {
  const nav = { up: false, down: false, left: false, right: false,
    confirm: false, back: false, any: false };
  nav.up = input.wasPressed('ArrowUp') || input.wasPressed('KeyW');
  nav.down = input.wasPressed('ArrowDown') || input.wasPressed('KeyS');
  nav.left = input.wasPressed('ArrowLeft') || input.wasPressed('KeyA');
  nav.right = input.wasPressed('ArrowRight') || input.wasPressed('KeyD');
  nav.confirm = input.anySystem(SYSTEM_KEYS.confirm);
  nav.back = input.anySystem(SYSTEM_KEYS.back);

  const range = playerIndex >= 0 ? [playerIndex] : [0, 1];
  for (const p of range) {
    if (!pads.state(p)) continue;
    const d = pads.menuDir(p);
    if (d.edgeY < 0) nav.up = true;
    if (d.edgeY > 0) nav.down = true;
    if (d.edgeX < 0) nav.left = true;
    if (d.edgeX > 0) nav.right = true;
    if (pads.menuEdge(p, BUTTON.light)) nav.confirm = true;
    if (pads.menuEdge(p, BUTTON.pause)) nav.confirm = true;
    if (pads.menuEdge(p, BUTTON.heavy) || pads.menuEdge(p, BUTTON.back)) nav.back = true;
  }
  nav.any = nav.up || nav.down || nav.left || nav.right || nav.confirm || nav.back;
  return nav;
}
