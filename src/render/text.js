// Canvas text helpers. All UI typography is code-drawn (gdd.md §11) — no text
// is ever baked into generated art.

import { PALETTE } from '../config.js';

export const FONT_DISPLAY = '"Trebuchet MS", "Verdana", "DejaVu Sans", system-ui, sans-serif';
export const FONT_BODY = '"Verdana", "DejaVu Sans", system-ui, sans-serif';

export function setFont(ctx, size, weight = 'bold', family = FONT_DISPLAY) {
  ctx.font = `${weight} ${size}px ${family}`;
}

/** Text with a soft dark outline so it stays legible over any arena. */
export function outlined(ctx, text, x, y, size, {
  fill = PALETTE.linen, stroke = PALETTE.loam, width = 0, align = 'center',
  baseline = 'middle', weight = 'bold', family = FONT_DISPLAY, alpha = 1, letterSpacing = 0,
} = {}) {
  ctx.save();
  ctx.globalAlpha = alpha;
  setFont(ctx, size, weight, family);
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  if (letterSpacing && 'letterSpacing' in ctx) ctx.letterSpacing = `${letterSpacing}px`;
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  ctx.lineWidth = width || Math.max(3, size * 0.14);
  ctx.strokeStyle = stroke;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
  ctx.restore();
}

export function plain(ctx, text, x, y, size, {
  fill = PALETTE.linen, align = 'left', baseline = 'middle',
  weight = 'normal', family = FONT_BODY, alpha = 1,
} = {}) {
  ctx.save();
  ctx.globalAlpha = alpha;
  setFont(ctx, size, weight, family);
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
  ctx.restore();
}

export function measure(ctx, text, size, weight = 'bold', family = FONT_DISPLAY) {
  setFont(ctx, size, weight, family);
  return ctx.measureText(text).width;
}

/** Word-wrap into `maxWidth`, returning the number of lines drawn. */
export function wrapped(ctx, text, x, y, maxWidth, size, lineHeight, opts = {}) {
  const words = String(text).split(' ');
  let line = '';
  let ly = y;
  let n = 0;
  setFont(ctx, size, opts.weight || 'normal', opts.family || FONT_BODY);
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      plain(ctx, line, x, ly, size, opts);
      line = w; ly += lineHeight; n++;
    } else line = test;
  }
  if (line) { plain(ctx, line, x, ly, size, opts); n++; }
  return n;
}

/** Line count `wrapped` would produce, without drawing — for sizing a panel to its content. */
export function measureWrapped(ctx, text, maxWidth, size, opts = {}) {
  const words = String(text).split(' ');
  let line = '';
  let n = 0;
  setFont(ctx, size, opts.weight || 'normal', opts.family || FONT_BODY);
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) { line = w; n++; } else line = test;
  }
  return line ? n + 1 : n;
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function panel(ctx, x, y, w, h, {
  fill = 'rgba(42,33,24,0.82)', stroke = PALETTE.gold, lineWidth = 3, radius = 14, alpha = 1,
} = {}) {
  ctx.save();
  ctx.globalAlpha = alpha;
  roundRect(ctx, x, y, w, h, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) { ctx.lineWidth = lineWidth; ctx.strokeStyle = stroke; ctx.stroke(); }
  ctx.restore();
}

/**
 * The accessible focus ring: a high-contrast animated double outline. Drawn on
 * every focused menu item so keyboard and gamepad users always know where they
 * are (gdd.md §7 accessibility).
 */
export function focusRing(ctx, x, y, w, h, timeMs, radius = 14) {
  const pulse = 0.5 + 0.5 * Math.sin(timeMs / 180);
  ctx.save();
  roundRect(ctx, x - 5, y - 5, w + 10, h + 10, radius + 5);
  ctx.lineWidth = 5;
  ctx.strokeStyle = PALETTE.loam;
  ctx.stroke();
  roundRect(ctx, x - 5, y - 5, w + 10, h + 10, radius + 5);
  ctx.lineWidth = 3;
  ctx.strokeStyle = PALETTE.linen;
  ctx.stroke();
  roundRect(ctx, x - 9, y - 9, w + 18, h + 18, radius + 9);
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.35 + 0.5 * pulse;
  ctx.strokeStyle = PALETTE.gold;
  ctx.stroke();
  ctx.restore();
}

export function ease(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
export function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
export function clamp01(t) { return t < 0 ? 0 : t > 1 ? 1 : t; }
