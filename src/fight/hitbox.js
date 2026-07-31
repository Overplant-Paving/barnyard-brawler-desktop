// Axis-aligned box maths in world space. Boxes are authored in fighter-local
// space in data/fighters.js and mirrored by facing here — never derived from
// sprite alpha bounds (quality-bar §2 "Collision from data").

/** Reusable scratch rects — the hot loop allocates nothing. */
const SCRATCH = [];
for (let i = 0; i < 8; i++) SCRATCH.push({ x: 0, y: 0, w: 0, h: 0 });
let scratchIx = 0;

function scratch() {
  const r = SCRATCH[scratchIx];
  scratchIx = (scratchIx + 1) % SCRATCH.length;
  return r;
}

/**
 * Resolve a fighter-local box to world space.
 * local.x is FORWARD of the fighter; local.y is measured up from the ground
 * (negative = above ground), spanning y .. y+h.
 */
export function toWorld(local, fighterX, groundY, facing, out = scratch()) {
  const w = local.w, h = local.h;
  out.x = facing > 0 ? fighterX + local.x : fighterX - local.x - w;
  out.y = groundY + local.y;
  out.w = w;
  out.h = h;
  return out;
}

/** Hurtbox: centred on the fighter, rising from the ground. */
export function hurtToWorld(box, fighterX, groundY, out = scratch()) {
  out.x = fighterX - box.w / 2;
  out.y = groundY - box.h;
  out.w = box.w;
  out.h = box.h;
  return out;
}

export function overlaps(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/** Centre of the intersection — where the impact FX spawns. */
export function contactPoint(a, b, out = { x: 0, y: 0 }) {
  const x1 = Math.max(a.x, b.x), x2 = Math.min(a.x + a.w, b.x + b.w);
  const y1 = Math.max(a.y, b.y), y2 = Math.min(a.y + a.h, b.y + b.h);
  out.x = (x1 + x2) / 2;
  out.y = (y1 + y2) / 2;
  return out;
}

export function horizontalGap(a, b) {
  if (a.x + a.w < b.x) return b.x - (a.x + a.w);
  if (b.x + b.w < a.x) return a.x - (b.x + b.w);
  return 0;
}
