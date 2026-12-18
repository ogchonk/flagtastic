// A solid 3D heart: a thick, even slab with a rounded edge and a slightly full face, cut from the balloon's own outline,
// so art laid out for the balloon fits it the same way.
import * as THREE from 'three';
import { MIDDLE as C, outline } from './heart.js';

export function solidHeart(fine = 2) {
  const rim = outline(fine), R = 40, N = rim.length, pos = [], uv = [], idx = [];
  for (const side of [1, -1]) {
    const base = pos.length / 3;
    for (let r = 0; r <= R; r++) for (let i = 0; i < N; i++) {
      const t = Math.sin(r / R * Math.PI / 2), x = C[0] + (rim[i][0] - C[0]) * t, y = C[1] + (rim[i][1] - C[1]) * t, e = Math.min(1, (1 - t) / 0.1);
      pos.push((x - 600) / 600, (600 - y) / 600, side * (0.2 * Math.sqrt(1 - (1 - e) ** 2) + 0.1 * (1 - t * t)));
      uv.push(side > 0 ? x / 1200 : 1 - x / 1200, 1 - y / 1260);
    }
    for (let r = 0; r < R; r++) for (let i = 0; i < N; i++) {
      const a = base + r * N + i, b = base + r * N + (i + 1) % N, c = a + N, d = b + N;
      side > 0 ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
