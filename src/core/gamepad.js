// Gamepad API polling. Pads are claimed in connection order: the first pad to
// appear becomes Player 1's, the second Player 2's. Merged into the same
// InputState the keyboard produces, so both paths are indistinguishable.

import { GAMEPAD_DEADZONE } from '../config.js';

// Standard-mapping button indices.
export const BUTTON = {
  light: 0,    // A / cross
  heavy: 1,    // B / circle
  special: 2,  // X / square
  throw: 3,    // Y / triangle
  super: 5,    // RB / R1
  back: 8,     // Select
  pause: 9,    // Start
  dpadUp: 12, dpadDown: 13, dpadLeft: 14, dpadRight: 15,
};

const slots = [
  { gpIndex: -1, id: '', dirX: 0, dirY: 0, light: false, heavy: false, special: false,
    throw: false, superBtn: false, pause: false, back: false, prev: 0 },
  { gpIndex: -1, id: '', dirX: 0, dirY: 0, light: false, heavy: false, special: false,
    throw: false, superBtn: false, pause: false, back: false, prev: 0 },
];

let installed = false;

export function install() {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  window.addEventListener('gamepadconnected', claim);
  window.addEventListener('gamepaddisconnected', (e) => {
    for (const s of slots) if (s.gpIndex === e.gamepad.index) { s.gpIndex = -1; s.id = ''; }
  });
  claim();
}

function list() {
  if (typeof navigator === 'undefined' || !navigator.getGamepads) return [];
  return Array.from(navigator.getGamepads() || []).filter(Boolean);
}

function claim() {
  for (const gp of list()) {
    if (slots.some((s) => s.gpIndex === gp.index)) continue;
    const free = slots.find((s) => s.gpIndex === -1);
    if (!free) return;
    free.gpIndex = gp.index;
    free.id = gp.id || 'Gamepad';
  }
}

/** Poll once per simulation frame, before controllers sample. */
export function poll() {
  if (!installed) return;
  claim();
  const all = list();
  for (const s of slots) {
    const gp = all.find((g) => g.index === s.gpIndex);
    if (!gp) {
      s.dirX = 0; s.dirY = 0; s.light = s.heavy = s.special = s.throw = false;
      s.superBtn = s.pause = s.back = false;
      continue;
    }
    const ax = gp.axes[0] ?? 0, ay = gp.axes[1] ?? 0;
    let dx = Math.abs(ax) > GAMEPAD_DEADZONE ? Math.sign(ax) : 0;
    let dy = Math.abs(ay) > GAMEPAD_DEADZONE ? Math.sign(ay) : 0;
    if (btn(gp, BUTTON.dpadLeft)) dx = -1;
    if (btn(gp, BUTTON.dpadRight)) dx = 1;
    if (btn(gp, BUTTON.dpadUp)) dy = -1;
    if (btn(gp, BUTTON.dpadDown)) dy = 1;
    s.dirX = dx; s.dirY = dy;
    s.light = btn(gp, BUTTON.light);
    s.heavy = btn(gp, BUTTON.heavy);
    s.special = btn(gp, BUTTON.special);
    s.throw = btn(gp, BUTTON.throw);
    s.superBtn = btn(gp, BUTTON.super);
    s.pause = btn(gp, BUTTON.pause);
    s.back = btn(gp, BUTTON.back);
    // The dedicated Super button presses Special+Heavy together.
    if (s.superBtn) { s.special = true; s.heavy = true; }
  }
}

export function state(index) {
  const s = slots[index];
  return s && s.gpIndex >= 0 ? s : null;
}

export function info(index) {
  const s = slots[index];
  return s && s.gpIndex >= 0 ? s.id : null;
}

export function connectedCount() {
  return slots.filter((s) => s.gpIndex >= 0).length;
}

/** Menu edge-detect for pads (rising edge on any of a set of buttons). */
const menuPrev = [new Set(), new Set()];
export function menuEdge(index, button) {
  const s = slots[index];
  if (!s || s.gpIndex < 0) return false;
  const gp = list().find((g) => g.index === s.gpIndex);
  if (!gp) return false;
  const now = btn(gp, button);
  const was = menuPrev[index].has(button);
  if (now) menuPrev[index].add(button); else menuPrev[index].delete(button);
  return now && !was;
}

export function menuDir(index) {
  const s = slots[index];
  if (!s || s.gpIndex < 0) return { x: 0, y: 0, edgeX: 0, edgeY: 0 };
  const key = `dir${index}`;
  const prevX = menuDir[`${key}x`] ?? 0, prevY = menuDir[`${key}y`] ?? 0;
  menuDir[`${key}x`] = s.dirX; menuDir[`${key}y`] = s.dirY;
  return {
    x: s.dirX, y: s.dirY,
    edgeX: s.dirX !== 0 && prevX === 0 ? s.dirX : 0,
    edgeY: s.dirY !== 0 && prevY === 0 ? s.dirY : 0,
  };
}

function btn(gp, i) {
  const b = gp.buttons[i];
  return !!b && (typeof b === 'object' ? b.pressed || b.value > 0.5 : b > 0.5);
}
