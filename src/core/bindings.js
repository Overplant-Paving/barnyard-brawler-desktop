// Keyboard bindings for both players + fixed system keys, with full remapping.

import { STORAGE_KEYS } from '../config.js';
import * as storage from './storage.js';

/** Actions a player can bind. Order drives the Settings remap list. */
export const PLAYER_ACTIONS = [
  { key: 'left', label: 'Walk Left' },
  { key: 'right', label: 'Walk Right' },
  { key: 'up', label: 'Menu Up' },
  { key: 'down', label: 'Menu Down' },
  { key: 'light', label: 'Light Attack' },
  { key: 'heavy', label: 'Heavy Attack' },
  { key: 'special', label: 'Special' },
  { key: 'throw', label: 'Throw' },
];

export const DEFAULT_BINDINGS = {
  p1: {
    left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS',
    light: 'KeyF', heavy: 'KeyG', special: 'KeyH', throw: 'KeyT',
  },
  p2: {
    left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown',
    light: 'Numpad1', heavy: 'Numpad2', special: 'Numpad3', throw: 'Numpad0',
  },
};

/** Fixed, non-remappable system keys. */
export const SYSTEM_KEYS = {
  confirm: ['Enter', 'NumpadEnter', 'Space'],
  back: ['Escape'],
  pause: ['Escape'],
  mute: ['KeyM'],
  help: ['F1'],
  fps: ['F3'],
};

let bindings = storage.load(STORAGE_KEYS.bindings, DEFAULT_BINDINGS);

export function get() { return bindings; }

export function forPlayer(i) { return bindings[i === 0 ? 'p1' : 'p2']; }

/** All key codes the game actively binds — used to scope preventDefault. */
export function boundCodes() {
  const out = new Set();
  for (const side of ['p1', 'p2']) {
    for (const code of Object.values(bindings[side])) out.add(code);
  }
  for (const list of Object.values(SYSTEM_KEYS)) for (const c of list) out.add(c);
  return out;
}

/**
 * Try to bind `code` to `action` for player `side` ('p1'|'p2').
 * Returns { ok:true } or { ok:false, reason, conflict } — conflicts are rejected,
 * never silently stolen, so a player can't accidentally unbind their own movement.
 */
export function rebind(side, action, code) {
  if (isReserved(code)) {
    return { ok: false, reason: `${prettyKey(code)} is reserved by the game` };
  }
  for (const other of ['p1', 'p2']) {
    for (const [act, c] of Object.entries(bindings[other])) {
      if (c === code && !(other === side && act === action)) {
        const who = other === 'p1' ? 'Player 1' : 'Player 2';
        const label = PLAYER_ACTIONS.find((a) => a.key === act)?.label ?? act;
        return { ok: false, reason: `${prettyKey(code)} is already ${who}'s ${label}`,
          conflict: { side: other, action: act } };
      }
    }
  }
  bindings[side][action] = code;
  storage.save(STORAGE_KEYS.bindings, bindings);
  return { ok: true };
}

export function isReserved(code) {
  for (const list of Object.values(SYSTEM_KEYS)) if (list.includes(code)) return true;
  return false;
}

export function resetDefaults() {
  bindings = structuredClone(DEFAULT_BINDINGS);
  storage.save(STORAGE_KEYS.bindings, bindings);
  return bindings;
}

const PRETTY = {
  ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓',
  Space: 'Space', Enter: 'Enter', NumpadEnter: 'Num Enter', Escape: 'Esc',
  ShiftLeft: 'L Shift', ShiftRight: 'R Shift', ControlLeft: 'L Ctrl', ControlRight: 'R Ctrl',
  AltLeft: 'L Alt', AltRight: 'R Alt', Backslash: '\\', Slash: '/', Comma: ',', Period: '.',
  Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=',
  Backquote: '`', Tab: 'Tab', CapsLock: 'Caps',
};

export function prettyKey(code) {
  if (!code) return '—';
  if (PRETTY[code]) return PRETTY[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return `Num ${code.slice(6)}`;
  return code;
}
