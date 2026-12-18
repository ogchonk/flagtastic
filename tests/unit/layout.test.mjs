import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bounds, inside, outline, RING_BOX } from '../../src/lib/heart.js';
import { around, backing, declaredSize, kindOf, painted, place } from '../../src/lib/layout.js';

const EDGE = outline(), BOX = bounds(EDGE);
const paint = (w, h, on) => { const a = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (on(x / w, y / h)) a[y * w + x] = 255; return a; };
const kind = (w, h, on) => { const a = paint(w, h, on); return kindOf(a, w, painted(a, w, h)); };
const heart = (x, y) => inside(EDGE, x * 1200, y * 1260);

test('the edge goes round once without crossing itself', () => {
  for (const fine of [1, 2]) {
    const pts = outline(fine);
    for (let i = 0; i < pts.length; i++) {
      const [x, y] = pts[i], [u, v] = pts[(i + 1) % pts.length];
      assert.ok((x - 600) * (v - 590) - (y - 590) * (u - 600) < 0, `point ${i} turns back`);
    }
  }
});
test('size comes from the viewBox, then from width and height', () => {
  assert.deepEqual(declaredSize({ viewBox: '0 0 30 20', width: '100%' }).box, [0, 0, 30, 20]);
  assert.deepEqual(declaredSize({ viewBox: '-5,-5,10,10' }).box, [-5, -5, 10, 10]);
  assert.deepEqual(declaredSize({ width: '1in', height: '48px' }).box, [0, 0, 96, 48]);
  for (const bad of [{}, { width: '100%', height: '50%' }, { viewBox: '0 0 0 0' }, { viewBox: 'a b c d' }]) assert.equal(declaredSize(bad), null);
});
test('a blank picture has no painted box', () => assert.equal(painted(new Uint8Array(100), 10, 10), null));
test('tells hearts, full pictures and logos apart', () => {
  assert.equal(kind(300, 315, heart), 'heart');
  assert.equal(kind(300, 315, (x, y) => heart(x, y) && Math.hypot(x - .5, y - .45) > .1), 'heart', 'a heart with a hole');
  assert.equal(kind(300, 260, (x, y) => heart(x, y)), 'heart', 'a wide heart');
  assert.equal(kind(300, 200, () => true), 'cut');
  assert.equal(kind(300, 300, (x, y) => Math.hypot(x - .5, y - .5) < .48), 'fit', 'a circle');
  assert.equal(kind(300, 300, (x, y) => Math.abs(x - .5) < y / 2), 'fit', 'a triangle');
  assert.equal(kind(300, 300, (x, y) => Math.abs(x - .5) < (1 - y) / 2), 'fit', 'a triangle pointing down');
  assert.equal(kind(300, 300, (x, y) => y < .6 ? x < .4 || x > .6 : Math.abs(x - .5) < 1 - y), 'fit', 'a letter V');
});
test('a heart from the sets stays where it is, any other is fitted to the edge', () => {
  assert.deepEqual(place('heart', RING_BOX, { w: 1200, h: 1260 }), RING_BOX);
  const p = place('heart', { x: 2, y: 3, w: 20, h: 18.35 }, { w: 24, h: 24 });
  assert.ok(Math.abs(p.w / BOX.w - 1) < .02 && Math.abs(p.h / BOX.h - 1) < .02);
});
test('a cut keeps most of a wide flag inside the heart, and its edges reach every side of the page', () => {
  const EDGE = outline();
  for (const [w, h, least] of [[300, 200, 0.65], [190, 100, 0.6], [200, 300, 0.65], [1000, 100, 0.3]]) {
    const box = { x: 5, y: 7, w, h }, p = place('cut', box, { w: w + 10, h: h + 14 });
    assert.ok(Math.abs(p.w / p.h - w / h) < 1e-6);
    let shown = 0;
    for (let i = 0; i < 40; i++) for (let j = 0; j < 40; j++) shown += inside(EDGE, p.x + (i + .5) / 40 * p.w, p.y + (j + .5) / 40 * p.h);
    assert.ok(shown / 1600 >= least, `${w}x${h} shows ${shown / 1600}`);
    // The art and its drawn-out edges together cover the page with no gap and no overlap.
    const parts = [p, ...around(p, box).map((a) => a.to)];
    const area = parts.reduce((t, r) => t + Math.max(0, Math.min(r.x + r.w, 1200) - Math.max(r.x, 0)) * Math.max(0, Math.min(r.y + r.h, 1260) - Math.max(r.y, 0)), 0);
    assert.ok(Math.abs(area - 1200 * 1260) < 1, `${w}x${h} covers ${area}`);
    for (const a of around(p, box)) assert.ok(a.from.x >= box.x && a.from.y >= box.y && a.from.x + a.from.w <= box.x + box.w && a.from.y + a.from.h <= box.y + box.h);
  }
});
test('art that is fitted is wholly inside the heart', () => {
  for (const [w, h] of [[300, 300], [300, 60], [60, 300]]) {
    const p = place('fit', { x: 0, y: 0, w, h }, { w, h });
    for (const [x, y] of [[p.x, p.y], [p.x + p.w, p.y], [p.x, p.y + p.h], [p.x + p.w, p.y + p.h]]) assert.ok(inside(EDGE, x, y));
    assert.ok(p.w > 250 || p.h > 250);
  }
});
test('white art gets a dark backing, dark art a white one', () => {
  const fill = (v) => new Uint8ClampedArray(40 * 40 * 4).map((_, i) => (i % 4 === 3 ? 255 : v)), box = { x: 0, y: 0, w: 40, h: 40 };
  assert.equal(backing('fit', fill(250), 40, box), '#1f3a8a');
  assert.equal(backing('fit', fill(10), 40, box), '#ffffff');
  assert.equal(backing('heart', fill(16), 40, box), '#101010');
});
