// A round latex party balloon. First written by a local model (qwen3.8:27b) from a written brief, then checked here.
import * as THREE from 'three';

/** The balloon's side, as [radius, height] points from the top of its dome down to its knot. */
export const PROFILE = [
  // The body is an egg, a little fuller above its middle, sampled from the top of the dome down to where it narrows.
  ...Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * 0.8 * Math.PI; return new THREE.Vector3(0.8 * Math.sin(a) * (1 + 0.1 * Math.cos(a)), 0.12 + 0.86 * Math.cos(a), 0); }),
  new THREE.Vector3(0.2, -0.8, 0),
  new THREE.Vector3(0.05, -0.93, 0),
  new THREE.Vector3(0.085, -1.0, 0),
  new THREE.Vector3(0, -1.12, 0),
];

/** The flat outline of the balloon, both sides, as [x, y] points in the same units. */
export const balloonEdge = (n = 160) => { const side = new THREE.CatmullRomCurve3(PROFILE, false, 'centripetal').getPoints(n).map((p) => [p.x, p.y]); return [...side, ...side.slice(1, -1).reverse().map(([x, y]) => [-x, y])]; };

/** A round party balloon with its knot, about 2 units tall, with the art printed on its face. */
export function roundBalloon(segs = 96, rings = 80) {
  const profilePoints = PROFILE;

  const curve = new THREE.CatmullRomCurve3(profilePoints, false, 'centripetal');
  const samples = curve.getPoints(rings);

  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= rings; i++) {
    const sample = samples[i];
    const r = sample.x;
    const y = sample.y;

    for (let j = 0; j <= segs; j++) {
      const angle = (j / segs) * Math.PI * 2;
      const x = r * Math.sin(angle);
      const z = r * Math.cos(angle);

      positions.push(x, y, z);

      let u = 0.5 + x / 1.75;
      const v = 0.5 + (y - 0.12) / 1.75;

      if (z < 0) {
        u = 1 - u;
      }

      uvs.push(u, v);
    }
  }

  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < segs; j++) {
      const a = i * (segs + 1) + j;
      const b = a + 1;
      const c = (i + 1) * (segs + 1) + j;
      const d = c + 1;

      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  // Sized to stand in the same view as the heart, knot included.
  geometry.translate(0, 0.06, 0); geometry.scale(0.86, 0.86, 0.86);
  geometry.computeVertexNormals();

  return geometry;
}
