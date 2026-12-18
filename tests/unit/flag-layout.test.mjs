import assert from 'node:assert/strict';
import { test } from 'node:test';
import { centre, clearParts, closer, cloth, corners, flagSize, frame, standBack, swing, TILT, turned } from '../../src/lib/flag-layout.js';
import { painted } from '../../src/lib/layout.js';

const SHAPES = [1 / 20, 1 / 3, 1, 1.5, 1.9, 5, 20];
const near = (a, b, by = 1e-3) => assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`);
const row = (s, p, j) => Array.from({ length: s.cols + 1 }, (_, i) => [...p.subarray((j * (s.cols + 1) + i) * 3, (j * (s.cols + 1) + i) * 3 + 3)]);

test('the cloth has the shape of the art, for any art', () => {
  for (const ratio of SHAPES) { const s = flagSize(ratio); near(s.w / s.h / ratio, 1, 1e-9); }
});
test('the whole flag is the same size on screen, and the pole is longer than the cloth but thin', () => {
  for (const ratio of SHAPES) {
    const s = flagSize(ratio);
    assert.ok(s.top <= 2.001 && s.w + s.r * 2 <= 2.001 && Math.max(s.top, s.w + s.r * 2) > 1.95);
    assert.ok(s.low > s.h * .4 && s.pole > s.low + s.h && s.r * 2 < s.h * .2 && s.r * 2 < s.w * .25);
    assert.ok(s.sleeve > s.r, 'the pole fits in the sleeve, so it hides no art');
  }
});
test('straight cloth is flat and held out', () => {
  const s = flagSize(1.5), p = cloth(s, .3, 0);
  for (let i = 0; i < p.length; i += 3) assert.equal(Math.abs(p[i + 2]), 0);
  near(p[s.cols * 3], s.sleeve + s.w); near(p[1], s.low + s.h); near(p.at(-2), s.low);
});
test('waving cloth never leaves the pole and is never stretched', () => {
  for (const ratio of SHAPES) {
    const s = flagSize(ratio);
    for (const phase of [0, .2, .7]) {
      const p = cloth(s, phase);
      for (const j of [0, s.rows >> 1, s.rows]) {
        const pts = row(s, p, j);
        near(pts[0][0], s.sleeve); near(pts[0][2], 0); near(pts[0][1], s.low + s.h * (1 - j / s.rows));
        let long = 0; for (let i = 1; i < pts.length; i++) long += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]);
        near(long, s.w, 2e-3);
      }
    }
  }
});
test('the wave grows toward the free end', () => {
  assert.equal(swing(0), 0);
  for (let i = 1; i <= 20; i++) assert.ok(swing(i / 20) > swing((i - 1) / 20));
  const s = flagSize(1.5), moves = [.1, .5, 1].map((u) => {
    const zs = Array.from({ length: 24 }, (_, k) => row(s, cloth(s, k / 24), s.rows >> 1)[Math.round(u * s.cols)][2]);
    return Math.max(...zs) - Math.min(...zs);
  });
  assert.ok(moves[0] < moves[1] && moves[1] < moves[2], moves.join());
});
test('the wave repeats with no jump', () => {
  const s = flagSize(1.5), a = cloth(s, 0), b = cloth(s, 1);
  a.forEach((v, i) => near(v, b[i]));
});
test('nothing leaves the view at any turn, in a wide, square or tall view', () => {
  for (const ratio of SHAPES) for (const aspect of [.5, 1, 1.8]) {
    const s = flagSize(ratio), d = standBack(s, 24, aspect), c = centre(s), up = Math.tan(12 * Math.PI / 180);
    const all = [...corners(s)];
    for (const k of [.05, .4, .8]) { const p = cloth(s, k); for (let i = 0; i < p.length; i += 21) all.push([p[i], p[i + 1], p[i + 2]]); }
    for (let yaw = 0; yaw < 6.3; yaw += .37) for (const tilt of [-TILT, .1, TILT]) for (const p of all) {
      const [x, y, z] = turned(p.map((v, i) => v - c[i]), yaw, tilt);
      assert.ok(Math.abs(y) / ((d - z) * up) < 1 && Math.abs(x) / ((d - z) * up * aspect) < 1, `${ratio} in ${aspect}`);
    }
  }
});
test('a picture is framed round every point, with air', () => {
  const f = frame([[-.5, .2], [.3, -.6]], .1);
  near(f.x, -.58); near(f.y, -.28); near(f.w, .96); near(f.h, .96);
});

const look = (w, h, on) => { const a = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) a[y * w + x] = Number(on(x / w, y / h)) * 255; return clearParts(a, w, h, painted(a, w, h)); };
test('tells full art, cut flags and see-through art apart', () => {
  assert.equal(look(300, 200, () => 1).full, true);
  assert.equal(look(300, 200, (x, y) => x > .003 && y < .996).full, true, 'a faint edge');
  const swallow = look(300, 200, (x, y) => x < .75 + Math.abs(y - .5) / 2);
  assert.deepEqual([swallow.full, swallow.way], [false, 'cut']);
  assert.equal(look(200, 250, (x, y) => (y < .55 ? x < y * 1.8 : x < (y - .4) * 1.6)).way, 'cut', 'two pennants');
  assert.equal(look(300, 200, (x, y) => x > .1 && x < .9 && y > .1 && y < .9).way, 'cut', 'a full flag with clear margins');
  assert.equal(look(300, 300, (x, y) => Math.hypot(x - .5, y - .5) < .48).way, 'fill', 'a circle');
  assert.equal(look(300, 300, (x, y) => x < .3 || y < .2 || y > .8 || x > .7).way, 'fill', 'a frame with a hole');
  assert.equal(swallow.held, true);
  assert.equal(look(300, 300, (x, y) => Math.hypot(x - .5, y - .5) < .48).held, false, 'a circle would fall off the pole');
  const pale = look(300, 200, () => .5);
  assert.deepEqual([pale.full, pale.way, pale.soft], [false, 'fill', true]);
});
test('art with no size is found, whole, wherever it is drawn', () => {
  for (const art of [[10, 10, 160, 160], [0, 0, 24, 24], [-40, -900, 80, 30], [3000, 100, 9000, 500], [2, 2, 1.5, 300]]) {
    let view = { x: -2048, y: -2048, w: 6144, h: 6144 }, box, pw, ph, n = 0;
    for (; n < 16; n++) {
      const k = 1024 / Math.max(view.w, view.h); pw = Math.max(1, Math.round(view.w * k)); ph = Math.max(1, Math.round(view.h * k));
      const px = (v) => (v - view.x) / view.w * pw, py = (v) => (v - view.y) / view.h * ph;
      const x = Math.max(0, Math.floor(px(art[0]))), y = Math.max(0, Math.floor(py(art[1])));
      box = { x, y, w: Math.min(pw, Math.ceil(px(art[0] + art[2]))) - x, h: Math.min(ph, Math.ceil(py(art[1] + art[3]))) - y };
      const next = closer(view, box, pw, ph);
      if (!next) break;
      view = next;
    }
    assert.ok(n < 16, `never settled on ${art}`);
    assert.ok(view.x <= art[0] && view.y <= art[1] && view.x + view.w >= art[0] + art[2] && view.y + view.h >= art[1] + art[3], `${art} is cut`);
    assert.ok(Math.max(box.w / pw, box.h / ph) > .9, `${art} is small in the view`);
  }
});
