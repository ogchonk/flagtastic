// Decides how a picture goes onto the balloon. Plain numbers in and out, so it can be tested without a browser.
import { bounds, inside, outline, PAGE, RING_BOX } from './heart.js';

const EDGE = outline(), BOX = bounds(EDGE);

/** The size an SVG declares: { box: [x, y, w, h] }, or null when it declares none. */
export function declaredSize({ viewBox, width, height }) {
  const box = (viewBox ?? '').trim().split(/[\s,]+/).map(Number);
  if (box.length === 4 && box.every(Number.isFinite) && box[2] > 0 && box[3] > 0) return { box };
  const unit = { '': 1, px: 1, pt: 4 / 3, pc: 16, mm: 96 / 25.4, cm: 96 / 2.54, in: 96 };
  const [w, h] = [width, height].map((v) => {
    const m = /^\s*([\d.]+(?:e[+-]?\d+)?)\s*([a-z]*)\s*$/i.exec(v ?? '');
    return m && m[2].toLowerCase() in unit ? m[1] * unit[m[2].toLowerCase()] : 0;
  });
  return w > 0 && h > 0 ? { box: [0, 0, w, h] } : null;
}

/** Where anything is painted, in pixels, or null for a blank picture. `alpha` has one value per pixel. */
export function painted(alpha, w, h) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (alpha[y * w + x] > 24) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** 'heart' for art already cut to a heart, 'cut' for art that fills its box, 'fit' for art on a clear background. */
export function kindOf(alpha, w, box) {
  const N = 64, at = (u, v) => alpha[Math.min(box.y + box.h - 1, Math.floor(box.y + v * box.h)) * w + Math.min(box.x + box.w - 1, Math.floor(box.x + u * box.w))] > 24;
  let rim = 0, total = 0;
  for (let i = 0; i < N; i++) for (const [u, v] of [[(i + .5) / N, .01], [(i + .5) / N, .99], [.01, (i + .5) / N], [.99, (i + .5) / N]]) { total++; rim += at(u, v); }
  if (rim / total > 0.9) return 'cut';
  const ratio = box.w / box.h;
  if (ratio > 0.7 && ratio < 1.45) {
    // Each column counts from its first to its last painted point, so holes in the art do not matter but the notch does.
    let both = 0, either = 0;
    const top = [];
    for (let i = 0; i < N; i++) {
      let a = -1, b = -1;
      for (let j = 0; j < N; j++) if (at((i + .5) / N, (j + .5) / N)) { if (a < 0) a = j; b = j; }
      top.push(a < 0 ? N : a);
      for (let j = 0; j < N; j++) {
        const mine = a >= 0 && j >= a && j <= b, heart = inside(EDGE, BOX.x + (i + .5) / N * BOX.w, BOX.y + (j + .5) / N * BOX.h);
        both += mine && heart; either += mine || heart;
      }
    }
    const notch = Math.min(top[N / 2], top[N / 2 - 1]) - Math.max(Math.min(...top.slice(0, N / 2)), Math.min(...top.slice(N / 2)));
    if (notch >= N * 0.05 && notch < N * 0.45 && both / either > 0.78) return 'heart';
  }
  return 'fit';
}

/** Where the painted box goes in the 1,200 by 1,260 space: { x, y, w, h }. `page` is the whole picture's size. */
export function place(kind, box, page) {
  if (kind === 'heart') {
    // A heart from the sets stays exactly where it is. The balloon's edge runs just inside its ring.
    const s = PAGE[0] / page.w, own = { x: box.x * s, y: box.y * s, w: box.w * s, h: box.h * s };
    const near = (a, b) => Math.abs(a - b) < 8;
    if (near(page.h * s, PAGE[1]) && near(own.x, RING_BOX.x) && near(own.w, RING_BOX.w) && near(own.y + own.h, RING_BOX.y + RING_BOX.h)) return own;
    const grow = 1.015;   // a little past the edge, so the seam shows art and not the fill
    return { x: BOX.x - BOX.w * (grow - 1) / 2, y: BOX.y - BOX.h * (grow - 1) / 2, w: BOX.w * grow, h: BOX.h * grow };
  }
  if (kind === 'cut') {
    // Halfway (weighted to fitting) between covering the heart's box and fitting inside it, so a wide flag keeps
    // most of itself; the gaps left at the lobes and the point take the art's own edge colours (see `around`).
    const cover = Math.max(BOX.w / box.w, BOX.h / box.h), contain = Math.min(BOX.w / box.w, BOX.h / box.h);
    const s = cover ** 0.4 * contain ** 0.6, w = box.w * s, h = box.h * s;
    return { x: BOX.x + (BOX.w - w) / 2, y: BOX.y + BOX.h * 0.46 - h / 2, w, h };
  }
  // The largest size at which the whole box, with some air round it, is inside the heart.
  let best = { s: 0, y: 590 };
  const fits = (s, cy) => {
    const w = box.w * s * 1.14 / 2, h = box.h * s * 1.14 / 2;
    for (let i = 0; i <= 12; i++) { const k = i / 6 - 1; for (const [x, y] of [[k * w, -h], [k * w, h], [-w, k * h], [w, k * h]]) if (!inside(EDGE, 600 + x, cy + y)) return false; }
    return true;
  };
  for (let cy = 380; cy <= 720; cy += 10) {
    let lo = 0, hi = 1200 / Math.max(box.w, box.h);
    for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2; fits(m, cy) ? lo = m : hi = m; }
    if (lo > best.s) best = { s: lo, y: cy };
  }
  const w = box.w * best.s, h = box.h * best.s;
  return { x: 600 - w / 2, y: best.y - h / 2, w, h };
}

/**
 * The art's edges drawn out to the page's edges, for art placed at `to` that does not cover the page: each side's
 * outermost line of pixels stretched outward, and each corner pixel over its corner. A list of { from, to }, where
 * `from` is a part of the painted box in pixels (`px` is one pixel) and `to` is where it goes on the page. Each part
 * reaches `bleed` page units over the art's own edge, which is part see-through where the drawing is smoothed, so
 * drawn after the art it leaves no hairline where they meet.
 */
export function around(to, box, px = 1, bleed = 0) {
  const [W, H] = PAGE, x1 = to.x + to.w, y1 = to.y + to.h, b = bleed;
  // Each column and row: where it goes on the page, and which line of pixels fills it (null for the art's own span).
  // The line is one in from the edge, as the outermost is part see-through.
  const cols = [[0, to.x + b, box.x + px], [to.x, to.w, null], [x1 - b, W - x1 + b, box.x + box.w - 2 * px]];
  const rows = [[0, to.y + b, box.y + px], [to.y, to.h, null], [y1 - b, H - y1 + b, box.y + box.h - 2 * px]];
  const out = [];
  for (const [i, [dx, dw, sx]] of cols.entries()) for (const [j, [dy, dh, sy]] of rows.entries()) {
    if ((i === 1 && j === 1) || (i !== 1 && dw <= b) || (j !== 1 && dh <= b)) continue;
    out.push({
      from: { x: sx ?? box.x, y: sy ?? box.y, w: sx === null ? box.w : px, h: sy === null ? box.h : px },
      to: { x: dx, y: dy, w: dw, h: dh },
    });
  }
  return out;
}

/** The colour behind the art, as #rrggbb. `rgba` is the picture's pixels. */
export function backing(kind, rgba, w, box) {
  const count = new Map(); let light = 0, seen = 0;
  const step = Math.max(1, Math.floor(Math.min(box.w, box.h) / 160));
  for (let y = box.y; y < box.y + box.h; y += step) {
    let first = true;
    for (let x = box.x; x < box.x + box.w; x += step) {
      const i = (y * w + x) * 4;
      if (rgba[i + 3] < 250) continue;
      light += (rgba[i] * .299 + rgba[i + 1] * .587 + rgba[i + 2] * .114) / 255; seen++;
      if (first) { first = false; const key = (rgba[i] >> 3) << 10 | (rgba[i + 1] >> 3) << 5 | rgba[i + 2] >> 3, c = count.get(key) ?? [0, i]; c[0]++; count.set(key, c); }
    }
  }
  if (kind === 'fit') return seen && light / seen > 0.72 ? '#1f3a8a' : '#ffffff';
  const top = [...count.values()].sort((a, b) => b[0] - a[0])[0];
  return top ? `#${[0, 1, 2].map((k) => rgba[top[1] + k].toString(16).padStart(2, '0')).join('')}` : '#ffffff';
}
