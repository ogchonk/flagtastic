// Decides the size of a flag and its pole, how the cloth hangs and how far back the camera stands.
// Plain numbers in and out, so it can be tested without a browser. Y points up and the pole stands on 0.
const { abs, ceil, cos, hypot, max, min, PI, sin, sqrt, tan } = Math;
const clamp = (v, a, b) => max(a, min(b, v));

/** Every size of a flag, for art of this shape (width over height). The longest side of the whole is 2. */
export function flagSize(ratio) {
  let w = sqrt(ratio), h = 1 / w;
  const r = min(0.022, h * 0.08, w * 0.1), below = 0.42 * h + 0.1 * w, above = 0.05 * h + r;
  const knob = r * 2.1, tall = below + h + above, scale = 2 / max(tall + knob * 2, w + r * 2);
  const of = (v) => v * scale;
  // The sleeve is the strip of plain cloth the pole runs through. The art starts beside it, so the pole hides none of it.
  const waves = clamp(0.4 + 0.85 * ratio, 0.6, 7);
  return {
    w: of(w), h: of(h), r: of(r), sleeve: of(r * 1.35), knob: of(knob), low: of(below), pole: of(tall), top: of(tall + knob * 1.9), waves,
    cols: ceil(clamp(waves * 36, 48, 240)), rows: ceil(clamp(24 / ratio, 12, 64)),
  };
}

/** How far the cloth swings from straight, at `u` of the way from the pole. 0 at the pole, most at the free end. */
export const swing = (u) => 1.2 * (1 - (1 - u) ** 2) * (0.55 + 0.45 * u);

/**
 * The cloth's points, row by row from the top, as x, y, z. `phase` runs from 0 to 1 and then repeats.
 * `stir` is 0 for straight and 1 for waving. Each row is bent, never stretched: its length stays the flag's width.
 */
export function cloth(size, phase, stir = 1, out = new Float32Array((size.cols + 1) * (size.rows + 1) * 3)) {
  const { w, h, low, sleeve, waves, cols, rows } = size, step = w / cols, turn = phase * 2 * PI;
  let n = 0;
  for (let j = 0; j <= rows; j++) {
    const v = j / rows, lag = (v - 0.5) * min(1.3, 1.3 * h / w);
    let x = sleeve, z = 0;
    for (let i = 0; i <= cols; i++) {
      const u = i / cols;
      out[n++] = x; out[n++] = low + h * (1 - v) - stir * 0.07 * min(w, h) * u * u; out[n++] = z;
      const m = (i + 0.5) / cols, way = m * waves * 2 * PI;
      const lean = stir * swing(m) * (0.85 * sin(way - turn - lag) + 0.2 * sin(way * 1.7 - 2 * turn + lag * 2.2 + 1));
      x += step * cos(lean); z += step * sin(lean);
    }
  }
  return out;
}

/** The furthest corners of the pole and the cloth through a whole wave: what the camera has to keep in view. */
export function corners(size) {
  let deep = 0, down = size.low;
  for (let k = 0; k < 12; k++) {
    const p = cloth(size, k / 12);
    for (let i = 0; i < p.length; i += 3) { deep = max(deep, abs(p[i + 2])); down = min(down, p[i + 1]); }
  }
  const x = size.sleeve + size.w, y = size.low + size.h, all = [];
  for (const z of [-deep, deep]) for (const b of [down, y]) all.push([x, b, z], [0, b, z]);
  for (const b of [0, size.top]) for (const a of [-size.knob, size.knob]) all.push([a, b, a], [a, b, -a]);
  return all;
}

/** The point the flag turns about: the middle of the whole thing. */
export const centre = (size) => [(size.sleeve + size.w - size.knob) / 2, size.top / 2, 0];

/** Turned by `yaw` and then tipped by `tilt`, the way three.js applies rotation.x and rotation.y. */
export function turned([x, y, z], yaw, tilt) {
  const a = x * cos(yaw) + z * sin(yaw), b = z * cos(yaw) - x * sin(yaw);
  return [a, y * cos(tilt) - b * sin(tilt), y * sin(tilt) + b * cos(tilt)];
}

export const TILT = 0.45;   // the furthest a flag tips up or down

/** How far back the camera must be so that no turn puts any part outside a view of this shape. `fov` is top to bottom, in degrees. */
export function standBack(size, fov, aspect, air = 1.05) {
  const up = tan(fov * PI / 360), side = up * aspect, c = centre(size);
  let far = 0;
  for (const p of corners(size)) {
    const q = p.map((v, i) => v - c[i]);
    for (let i = 0; i < 48; i++) for (const tilt of [-TILT, -TILT / 2, 0, TILT / 2, TILT]) {
      const [x, y, z] = turned(q, i / 48 * 2 * PI, tilt);
      far = max(far, abs(x) * air / side + z, abs(y) * air / up + z);
    }
  }
  return far;
}

/** The box round points on a screen that runs from -1 to 1, with `air` added: { x, y, w, h } in the same units, y down from the top. */
export function frame(points, air = 0.03) {
  let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity;
  for (const [x, y] of points) { l = min(l, x); r = max(r, x); t = min(t, -y); b = max(b, -y); }
  const pad = max(r - l, b - t) * air;
  return { x: l - pad, y: t - pad, w: r - l + pad * 2, h: b - t + pad * 2 };
}

/**
 * What a picture's clear parts mean for a flag. `alpha` has one value per pixel and `box` is where anything is painted.
 * { full } when there are none. Otherwise `way` is 'cut' for a flag with its own outline, such as a swallowtail, and
 * 'fill' for art on a clear background. `soft` is true when a good part of the art is see-through. `held` is true when the
 * art runs down the pole's side, so it would still hang there with its clear parts cut away.
 */
export function clearParts(alpha, w, h, box) {
  let clear = 0, soft = 0, painted = 0, gaps = 0, starts = 0;
  for (let y = box.y; y < box.y + box.h; y++) {
    let end = 0, seen = 0;
    for (let x = box.x; x < box.x + box.w; x++) {
      const a = alpha[y * w + x];
      if (a < 128) clear++;
      if (a > 24) { painted++; seen++; end = x - box.x + 1; if (a < 230) soft++; }
    }
    if (seen < end * 0.985) gaps++;
    let start = box.x; while (start < box.x + box.w && alpha[y * w + start] <= 24) start++;
    if (start - box.x <= max(2, box.w * 0.01)) starts++;
  }
  const area = box.w * box.h, margin = box.w < w - 2 || box.h < h - 2;
  // The first and last row and column are often half covered, so a pixel all round does not count as clear.
  const holes = clear > 2 * (box.w + box.h) + area * 0.0005, thin = soft > 2 * (box.w + box.h) + painted * 0.02;
  const whole = starts > box.h * 0.9 && gaps < box.h * 0.02 && painted > area * 0.45;
  return { full: !margin && !holes && !thin, way: whole && !thin ? 'cut' : 'fill', soft: thin, held: starts > box.h * 0.8 };
}

/**
 * The next view to try when looking for art that declares no size, or null when this one will do. `view` is
 * { x, y, w, h } in the drawing's own units, and `box` is where it painted on a picture of `pw` by `ph` pixels.
 */
export function closer(view, box, pw, ph) {
  const s = view.w / pw, t = view.h / ph;
  const cut = box.x === 0 || box.y === 0 || box.x + box.w === pw || box.y + box.h === ph;
  if (cut) return { x: view.x - view.w / 4, y: view.y - view.h / 4, w: view.w * 1.5, h: view.h * 1.5 };
  if (box.w + 12 > pw * 0.97 && box.h + 12 > ph * 0.9 || box.h + 12 > ph * 0.97 && box.w + 12 > pw * 0.9) return null;
  const edge = 3;
  return { x: view.x + (box.x - edge) * s, y: view.y + (box.y - edge) * t, w: (box.w + edge * 2) * s, h: (box.h + edge * 2) * t };
}
