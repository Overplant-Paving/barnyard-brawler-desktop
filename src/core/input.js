// Input: keyboard + gamepad + AI all funnel into one identical InputState shape,
// so nothing downstream can tell them apart (gdd.md §4 "fair AI").
//
// Every player owns a rolling INPUT_BUFFER_FRAMES ring of press-edges plus the
// direction held on that frame. Buffered presses fire the instant the fighter
// becomes actionable, which is what makes the game feel responsive during
// hitstop, blockstun and move recovery.

import { INPUT_BUFFER_FRAMES } from '../config.js';
import * as bindings from './bindings.js';
import * as pads from './gamepad.js';

export const ACTIONS = ['light', 'heavy', 'special', 'throw'];

// ───────────────────────────────────────────────────────────── keyboard state
const down = new Set();
const pressedThisTick = new Set();
let boundCodes = bindings.boundCodes();
let keyCaptureHandler = null;

export function refreshBoundCodes() { boundCodes = bindings.boundCodes(); }

/** Route the very next keydown to `fn` instead of the game (Settings remapping). */
export function captureNextKey(fn) { keyCaptureHandler = fn; }
export function cancelCapture() { keyCaptureHandler = null; }

export function installKeyboard(target = window) {
  target.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (keyCaptureHandler) {
      e.preventDefault();
      const fn = keyCaptureHandler;
      keyCaptureHandler = null;
      fn(e.code);
      return;
    }
    if (boundCodes.has(e.code)) e.preventDefault();
    if (!down.has(e.code)) pressedThisTick.add(e.code);
    down.add(e.code);
  });
  target.addEventListener('keyup', (e) => {
    if (boundCodes.has(e.code)) e.preventDefault();
    down.delete(e.code);
  });
  // Never leave a key stuck held when the window loses focus mid-match.
  target.addEventListener('blur', () => { down.clear(); pressedThisTick.clear(); });
}

export function isDown(code) { return down.has(code); }
export function wasPressed(code) { return pressedThisTick.has(code); }
export function anySystem(list) { return list.some((c) => pressedThisTick.has(c)); }
export function clearEdges() { pressedThisTick.clear(); }

// ─────────────────────────────────────────────────────────────── InputState
function blankState() {
  return { dirX: 0, dirY: 0, light: false, heavy: false, special: false, throw: false };
}

export class Controller {
  /** @param {number} index 0 = P1, 1 = P2 @param {'keyboard'|'gamepad'|'ai'} source */
  constructor(index, source = 'keyboard') {
    this.index = index;
    this.source = source;
    this.held = blankState();
    this.prev = blankState();
    this.edge = blankState();
    // Ring buffer — preallocated, never grows, zero per-frame allocation.
    this.ring = new Array(INPUT_BUFFER_FRAMES);
    for (let i = 0; i < INPUT_BUFFER_FRAMES; i++) this.ring[i] = { dirX: 0, mask: 0, age: 999 };
    this.ringHead = 0;
    // Double-tap dash detection
    this.lastTapDir = 0;
    this.lastTapFrame = -999;
    this.dashRequest = 0;   // -1 back, +1 forward (in world terms: -1 left, +1 right)
    this.frame = 0;
    /** AI writes here; sample() copies it across. */
    this.aiState = blankState();
  }

  /** Read the raw device (or AI) once per simulation frame. */
  sample(padIndex) {
    const h = this.held;
    this.prev.dirX = h.dirX; this.prev.dirY = h.dirY;
    for (const a of ACTIONS) this.prev[a] = h[a];

    if (this.source === 'ai') {
      const s = this.aiState;
      h.dirX = s.dirX; h.dirY = s.dirY;
      for (const a of ACTIONS) h[a] = s[a];
    } else {
      const b = bindings.forPlayer(this.index);
      let dx = 0, dy = 0;
      if (down.has(b.left)) dx -= 1;
      if (down.has(b.right)) dx += 1;
      if (down.has(b.up)) dy -= 1;
      if (down.has(b.down)) dy += 1;
      // Held OR pressed-since-the-last-sample. Reading only `down` drops any press that
      // goes down AND up inside one 16.7ms simulation frame: the key is added to and
      // removed from `down` between two sample() calls, so the fight layer never sees it.
      // The menus were immune because they read `pressedThisTick` via wasPressed(), which
      // is why quick taps navigated fine but attacks silently vanished. Latching here also
      // feeds the edge detector and the input ring correctly, so a sub-frame tap still
      // buffers through hitstop and recovery like any other press.
      let light = down.has(b.light) || pressedThisTick.has(b.light);
      let heavy = down.has(b.heavy) || pressedThisTick.has(b.heavy);
      let special = down.has(b.special) || pressedThisTick.has(b.special);
      let thr = down.has(b.throw) || pressedThisTick.has(b.throw);

      const pad = pads.state(padIndex);
      if (pad) {
        dx += pad.dirX; dy += pad.dirY;
        light = light || pad.light; heavy = heavy || pad.heavy;
        special = special || pad.special; thr = thr || pad.throw;
      }
      h.dirX = Math.sign(dx); h.dirY = Math.sign(dy);
      h.light = light; h.heavy = heavy; h.special = special; h.throw = thr;
    }

    // Edges
    let mask = 0;
    for (let i = 0; i < ACTIONS.length; i++) {
      const a = ACTIONS[i];
      this.edge[a] = h[a] && !this.prev[a];
      if (this.edge[a]) mask |= 1 << i;
    }
    this.edge.dirX = h.dirX !== this.prev.dirX ? h.dirX : 0;

    // Push into the ring
    this.frame++;
    this.ringHead = (this.ringHead + 1) % INPUT_BUFFER_FRAMES;
    const slot = this.ring[this.ringHead];
    slot.dirX = h.dirX; slot.mask = mask; slot.age = this.frame;

    // Double-tap dash
    this.dashRequest = 0;
    if (this.edge.dirX !== 0) {
      if (this.edge.dirX === this.lastTapDir && this.frame - this.lastTapFrame <= 14) {
        this.dashRequest = this.edge.dirX;
        this.lastTapFrame = -999;
        this.lastTapDir = 0;
      } else {
        this.lastTapDir = this.edge.dirX;
        this.lastTapFrame = this.frame;
      }
    }
  }

  /** True if `action` was pressed within the buffer window; consumes it. */
  consume(action) {
    const bit = 1 << ACTIONS.indexOf(action);
    for (let i = 0; i < INPUT_BUFFER_FRAMES; i++) {
      const slot = this.ring[i];
      if (slot.mask & bit && this.frame - slot.age < INPUT_BUFFER_FRAMES) {
        slot.mask &= ~bit;
        return true;
      }
    }
    return false;
  }

  /** True if `action` was pressed in the buffer, WITHOUT consuming it. */
  peek(action) {
    const bit = 1 << ACTIONS.indexOf(action);
    for (let i = 0; i < INPUT_BUFFER_FRAMES; i++) {
      const slot = this.ring[i];
      if (slot.mask & bit && this.frame - slot.age < INPUT_BUFFER_FRAMES) return true;
    }
    return false;
  }

  /**
   * Direction to pair with a buffered Special press: the currently held
   * direction, else the most recent non-zero direction inside the buffer.
   * This is why "Forward + Special" never drops on a one-frame direction lag.
   */
  bufferedDir() {
    if (this.held.dirX !== 0) return this.held.dirX;
    let best = 0, bestAge = -1;
    for (let i = 0; i < INPUT_BUFFER_FRAMES; i++) {
      const slot = this.ring[i];
      if (slot.dirX !== 0 && this.frame - slot.age < INPUT_BUFFER_FRAMES && slot.age > bestAge) {
        best = slot.dirX; bestAge = slot.age;
      }
    }
    return best;
  }

  /** Wipe buffered intent (round transitions, pause, screen changes). */
  flush() {
    for (let i = 0; i < INPUT_BUFFER_FRAMES; i++) { this.ring[i].mask = 0; this.ring[i].age = -999; }
    this.dashRequest = 0;
    this.lastTapDir = 0;
    this.lastTapFrame = -999;
  }
}
