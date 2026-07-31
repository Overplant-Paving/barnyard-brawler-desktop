// Sheet loading + drawing. EVERY geometric fact (grid shape, cell size, frame
// count, per-frame crop and paste offsets) comes from the asset's own
// pipeline-meta.json — nothing here is hardcoded, so a regenerated sheet with a
// different grid works with no code change (quality-bar §2).

import { GROUND_Y } from '../config.js';

/** Load + decode an image. Rejects loudly; the preloader turns that into a visible error. */
export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const done = () => resolve(img);
      if (img.decode) img.decode().then(done, done); else done();
    };
    img.onerror = () => reject(new Error(`failed to load image: ${src}`));
    img.src = src;
  });
}

export async function loadJSON(src) {
  const res = await fetch(src);
  if (!res.ok) throw new Error(`failed to load ${src} (HTTP ${res.status})`);
  return res.json();
}

/** Normalises the processor's field-name variants; throws if a required one is absent. */
function normaliseMeta(meta, src) {
  const rows = meta.rows ?? meta.grid?.rows;
  const cols = meta.cols ?? meta.grid?.cols;
  const cell = meta.cell_size ?? meta.cellSize ?? meta.frame_size;
  if (!rows || !cols) throw new Error(`${src}: pipeline-meta has no rows/cols`);
  if (!cell) throw new Error(`${src}: pipeline-meta has no cell_size`);
  const frames = meta.frames;
  if (!Array.isArray(frames) || frames.length === 0) {
    throw new Error(`${src}: pipeline-meta has no frames array`);
  }
  return { rows, cols, cellW: cell, cellH: cell, frames };
}

/**
 * @typedef {{image:HTMLImageElement, rows:number, cols:number, cellW:number, cellH:number,
 *            count:number, bodyHeight:number, frames:Array, meta:Object, path:string}} Sheet
 */

/**
 * Horizontal foot anchor, measured from the pixels.
 *
 * The processor centres each frame's BOUNDING BOX in its cell. For a fighter
 * holding a long prop that is badly wrong: when Jubal's banjo extends forward the
 * bbox grows forward, so centring it shoves his body backward — measured at 131 px
 * of drift across his 6 strike frames (~97 px on screen), a visible lurch every
 * time he attacks. Centring on the FEET instead gives a stable ground point, which
 * is what a foot-anchored fighter wants and what the vertical anchor already does.
 *
 * @returns {number[]} per-frame feet-centroid x, in pixels from each frame's own left edge
 */
function makeFootProbe(image) {
  const cv = document.createElement('canvas');
  cv.width = image.naturalWidth || image.width;
  cv.height = image.naturalHeight || image.height;
  const c = cv.getContext('2d', { willReadFrequently: true });
  c.drawImage(image, 0, 0);
  let data, W = cv.width;
  try {
    data = c.getImageData(0, 0, cv.width, cv.height).data;
  } catch (err) {
    // Tainted canvas (e.g. opened over file://). Degrade to bbox centring rather
    // than taking the whole preload down with us.
    console.warn('[sprite] foot probe unavailable, falling back to bbox centre:', err.message);
    return (x0, y0, ow) => ow / 2;
  }
  const FOOT_BAND = 14;          // rows above the feet line that count as "foot"

  /** @returns {number} feet-centroid x, in px from the frame's own left edge */
  return function footX(x0, y0, ow, oh) {
    let lo = Infinity, hi = -Infinity;
    for (let y = Math.max(0, oh - FOOT_BAND); y < oh; y++) {
      const row = (y0 + y) * W;
      for (let x = 0; x < ow; x++) {
        if (data[((row + x0 + x) << 2) + 3] > 16) {
          if (x < lo) lo = x;
          if (x > hi) hi = x;
        }
      }
    }
    return hi < lo ? ow / 2 : (lo + hi) / 2;   // empty band → fall back to bbox centre
  };
}

/** @returns {Promise<Sheet>} */
export async function loadSheet(dir) {
  const base = dir.replace(/\/$/, '');
  const [image, meta] = await Promise.all([
    loadImage(`${base}/sheet-transparent.png`),
    loadJSON(`${base}/pipeline-meta.json`),
  ]);
  const { rows, cols, cellW, cellH, frames } = normaliseMeta(meta, base);
  const footX = makeFootProbe(image);

  // The processor's `--align feet` puts every frame's feet on a common row inside
  // the cell, but that row is NOT the cell bottom — it leaves padding underneath
  // (Jubal: content bottom 474 in a 512 cell, i.e. 38 px of slack on every frame).
  // Anchoring off cellH would therefore float every sprite above the ground by that
  // padding, uniformly, so it reads as "the art is a bit high" rather than as a bug.
  // Take the baseline from the art itself: the lowest content bottom in the sheet.
  // Using each frame's own `oh` instead would flatten genuine vertical motion, so
  // measure the baseline once and offset every frame from it.
  const baseline = frames.reduce((lo, f, i) => {
    const [, oh] = f.output_size ?? [cellW, cellH];
    const [, py] = f.paste_position ?? [0, 0];
    return Math.max(lo, py + oh);
  }, 0) || cellH;

  const out = [];
  let bodyHeight = 0;
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    const grid = f.grid ?? [Math.floor(i / cols), i % cols];
    const [gr, gc] = grid;
    const [ow, oh] = f.output_size ?? [cellW, cellH];
    const [px, py] = f.paste_position ?? [0, 0];
    const sx = gc * cellW + px, sy = gr * cellH + py;
    out.push({
      sx, sy, sw: ow, sh: oh,
      // Offsets that place the frame relative to the fighter's feet anchor.
      offX: -footX(sx, sy, ow, oh),
      offBottom: baseline - py,  // px from the drawn top of content down to the feet line
    });
    if (oh > bodyHeight) bodyHeight = oh;
  }

  return { image, rows, cols, cellW, cellH, count: out.length, bodyHeight,
    frames: out, meta, path: base };
}

/**
 * Draw frame `index` of `sheet` with its feet anchored at (x, groundY).
 * Uses the 9-argument source-rect drawImage form — never a per-frame Image.
 */
export function drawFrame(ctx, sheet, index, x, groundY, scale, flip, alpha = 1) {
  const f = sheet.frames[index < 0 ? 0 : index % sheet.count];
  const dw = f.sw * scale;
  const dh = f.sh * scale;
  const dy = groundY - f.offBottom * scale;
  if (alpha !== 1) { ctx.save(); ctx.globalAlpha = alpha; }
  if (flip) {
    ctx.save();
    ctx.translate(x, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(sheet.image, f.sx, f.sy, f.sw, f.sh, f.offX * scale, dy, dw, dh);
    ctx.restore();
  } else {
    ctx.drawImage(sheet.image, f.sx, f.sy, f.sw, f.sh, x + f.offX * scale, dy, dw, dh);
  }
  if (alpha !== 1) ctx.restore();
}

// Scratch buffer for silhouette tinting. Grows to the largest frame it is asked
// for and is then reused, so the hot loop allocates nothing.
let tintCv = null, tintCtx = null;

/**
 * Draw frame `index` as a flat `color` silhouette, foot-anchored like drawFrame.
 *
 * Compositing `source-in` against the whole game canvas would key off everything
 * already drawn, so the sprite is isolated in a scratch buffer first. The buffer is
 * kept at SOURCE resolution and scaled on the way out, exactly as drawFrame does —
 * so the tint resamples identically to the sprite it covers and cannot look softer.
 */
export function drawFrameTinted(ctx, sheet, index, x, groundY, scale, flip, color, alpha) {
  const f = sheet.frames[index < 0 ? 0 : index % sheet.count];
  if (!tintCv) {
    tintCv = document.createElement('canvas');
    tintCtx = tintCv.getContext('2d');
  }
  if (tintCv.width < f.sw || tintCv.height < f.sh) {
    tintCv.width = Math.max(tintCv.width, f.sw);
    tintCv.height = Math.max(tintCv.height, f.sh);
  }
  tintCtx.globalCompositeOperation = 'source-over';
  tintCtx.clearRect(0, 0, f.sw, f.sh);
  tintCtx.drawImage(sheet.image, f.sx, f.sy, f.sw, f.sh, 0, 0, f.sw, f.sh);
  tintCtx.globalCompositeOperation = 'source-in';
  tintCtx.fillStyle = color;
  tintCtx.fillRect(0, 0, f.sw, f.sh);
  tintCtx.globalCompositeOperation = 'source-over';

  const dw = f.sw * scale, dh = f.sh * scale;
  const dy = groundY - f.offBottom * scale;
  ctx.save();
  ctx.globalAlpha = alpha;
  if (flip) {
    ctx.translate(x, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(tintCv, 0, 0, f.sw, f.sh, f.offX * scale, dy, dw, dh);
  } else {
    ctx.drawImage(tintCv, 0, 0, f.sw, f.sh, x + f.offX * scale, dy, dw, dh);
  }
  ctx.restore();
}

/** Draw an FX/projectile frame centred on (x, y) rather than foot-anchored. */
export function drawCentered(ctx, sheet, index, x, y, scale, flip, alpha = 1, rot = 0) {
  const f = sheet.frames[index < 0 ? 0 : index % sheet.count];
  const dw = f.sw * scale, dh = f.sh * scale;
  ctx.save();
  if (alpha !== 1) ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(sheet.image, f.sx, f.sy, f.sw, f.sh, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();
}

/** Fit-to-box draw for menus: scales a frame to fit `boxH` and centres at (cx, cy). */
export function drawFitted(ctx, sheet, index, cx, cy, boxH, flip = false, alpha = 1) {
  const scale = boxH / sheet.bodyHeight;
  const f = sheet.frames[index % sheet.count];
  const dw = f.sw * scale, dh = f.sh * scale;
  ctx.save();
  if (alpha !== 1) ctx.globalAlpha = alpha;
  ctx.translate(cx, cy);
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(sheet.image, f.sx, f.sy, f.sw, f.sh, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();
}

/** Draw one cell of a prop pack (portraits/emblems) fitted into a box. */
export function drawCell(ctx, sheet, index, cx, cy, boxW, boxH, alpha = 1) {
  const f = sheet.frames[index % sheet.count];
  const scale = Math.min(boxW / f.sw, boxH / f.sh);
  const dw = f.sw * scale, dh = f.sh * scale;
  ctx.save();
  if (alpha !== 1) ctx.globalAlpha = alpha;
  ctx.drawImage(sheet.image, f.sx, f.sy, f.sw, f.sh, cx - dw / 2, cy - dh / 2, dw, dh);
  ctx.restore();
}

export { GROUND_Y };
