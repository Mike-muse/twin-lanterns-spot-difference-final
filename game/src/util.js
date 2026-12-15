// util.js — small shared helpers for Twin Lanterns.
// Everything here is deterministic: the two panels of a scene must render
// pixel-identical art except for the deliberate differences, so all
// "random" texture (stars, snow, petals, ripples) comes from seeded RNGs
// that are reset on every draw, never from Math.random().

export const STAGE_W = 1280;
export const STAGE_H = 480;

// Panel geometry in stage coordinates. The header sits above the panels,
// the feedback banner below them; the two pictures share one size so a
// difference coordinate means the same thing on both sides.
export const PANEL_W = 616;
export const PANEL_H = 356;
export const PANEL_Y = 78;
export const PANEL_LX = 16;
export const PANEL_RX = STAGE_W - 16 - PANEL_W; // 648
export const HEADER_H = 70;

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const TAU = Math.PI * 2;

/** mulberry32: tiny fast seeded PRNG, good enough for texture scatter. */
export function rng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stable 0..1 hash of an integer, for per-object variation without state. */
export function hash01(n) {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

/** Vertical linear gradient between colour stops [[pos, colour], ...]. */
export function vgrad(ctx, y0, y1, stops) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  for (const [pos, colour] of stops) g.addColorStop(pos, colour);
  return g;
}

/** Radial gradient centred at (x, y). */
export function rgrad(ctx, x, y, r0, r1, stops) {
  const g = ctx.createRadialGradient(x, y, r0, x, y, r1);
  for (const [pos, colour] of stops) g.addColorStop(pos, colour);
  return g;
}

/** Rounded-rectangle path (does not fill or stroke). */
export function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.arcTo(x + w, y, x + w, y + rad, rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.arcTo(x + w, y + h, x + w - rad, y + h, rad);
  ctx.lineTo(x + rad, y + h);
  ctx.arcTo(x, y + h, x, y + h - rad, rad);
  ctx.lineTo(x, y + rad);
  ctx.arcTo(x, y, x + rad, y, rad);
  ctx.closePath();
}

export function circ(ctx, x, y, r, fill) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
}

export function ell(ctx, x, y, rx, ry, fill, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
}

export function poly(ctx, points, fill) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
}

export function seg(ctx, x1, y1, x2, y2, stroke, width = 2, cap = 'round') {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.lineCap = cap;
  ctx.stroke();
}

/** Quadratic curve stroke, handy for strings, ropes and branches. */
export function quad(ctx, x1, y1, cx, cy, x2, y2, stroke, width = 2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(cx, cy, x2, y2);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.stroke();
}

/** A soft round glow: layered radial gradient, no shadowBlur (slow). */
export function glow(ctx, x, y, r, colour, alpha = 0.55) {
  const g = rgrad(ctx, x, y, 0, r, [
    [0, colour],
    [1, 'rgba(0,0,0,0)'],
  ]);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** Five-pointed star path centred at (x, y). */
export function starPath(ctx, x, y, r, rot = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = rot + (i * Math.PI) / 5;
    const px = x + Math.cos(a) * rad;
    const py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/** Four-point sparkle (a diamond star), used for find bursts and glints. */
export function sparkle(ctx, x, y, r, fill, rot = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.quadraticCurveTo(r * 0.16, -r * 0.16, r, 0);
  ctx.quadraticCurveTo(r * 0.16, r * 0.16, 0, r);
  ctx.quadraticCurveTo(-r * 0.16, r * 0.16, -r, 0);
  ctx.quadraticCurveTo(-r * 0.16, -r * 0.16, 0, -r);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
}

/** Crescent moon: a disc with an offset disc of sky colour punched out. */
export function crescent(ctx, x, y, r, fill, skyColour, flip = 1) {
  circ(ctx, x, y, r, fill);
  circ(ctx, x + flip * r * 0.55, y - r * 0.22, r * 0.85, skyColour);
}

/** Scatter `count` tiny stars in a box, twinkling gently with time `t`. */
export function starField(ctx, seed, count, x, y, w, h, t, colour = '#ffffff') {
  const rand = rng(seed);
  for (let i = 0; i < count; i++) {
    const sx = x + rand() * w;
    const sy = y + rand() * h;
    const sr = 0.6 + rand() * 1.5;
    const tw = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 1.7 + i * 1.93));
    ctx.save();
    ctx.globalAlpha = tw * (0.35 + rand() * 0.65);
    circ(ctx, sx, sy, sr, colour);
    ctx.restore();
  }
}

/** Wavy horizontal water shimmer lines inside a box. */
export function ripples(ctx, seed, count, x, y, w, h, t, colour, alpha = 0.35) {
  const rand = rng(seed);
  ctx.save();
  ctx.strokeStyle = colour;
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const rx = x + rand() * w;
    const ry = y + rand() * h;
    const len = 8 + rand() * 30;
    const drift = Math.sin(t * 0.9 + i * 2.1) * 3;
    ctx.globalAlpha = alpha * (0.4 + rand() * 0.6);
    ctx.lineWidth = 1.4 + rand() * 1.4;
    ctx.beginPath();
    ctx.moveTo(rx + drift, ry);
    ctx.quadraticCurveTo(rx + drift + len / 2, ry - 2.2, rx + drift + len, ry);
    ctx.stroke();
  }
  ctx.restore();
}

/** Text with a chosen font stack; returns the measured width. */
export function text(ctx, str, x, y, opts = {}) {
  const {
    size = 16,
    weight = 600,
    colour = '#ffffff',
    align = 'left',
    baseline = 'middle',
    family = '"Avenir Next", "Segoe UI", system-ui, sans-serif',
    alpha = 1,
    shadow = null,
  } = opts;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `${weight} ${size}px ${family}`;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  if (shadow) {
    ctx.shadowColor = shadow;
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 1;
  }
  ctx.fillStyle = colour;
  ctx.fillText(str, x, y);
  const w = ctx.measureText(str).width;
  ctx.restore();
  return w;
}

export function textWidth(ctx, str, size = 16, weight = 600) {
  ctx.save();
  ctx.font = `${weight} ${size}px "Avenir Next", "Segoe UI", system-ui, sans-serif`;
  const w = ctx.measureText(str).width;
  ctx.restore();
  return w;
}

/** mm:ss formatting for the level timer. */
export function fmtTime(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

/** Ease-out cubic, for pop-in animations. */
export const easeOut = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
/** Ease-out-back: slight overshoot, used for rings and stars. */
export function easeBack(t) {
  const c = 1.70158;
  const u = clamp(t, 0, 1) - 1;
  return 1 + (c + 1) * u * u * u + c * u * u;
}
