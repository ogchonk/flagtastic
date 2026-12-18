// The balloon's outline, in a 1,200 by 1,260 space with y pointing down. The art is laid out in the same space.
export const PAGE = [1200, 1260], MIDDLE = [600, 590];

const CURVES = [
  [[600, 250], [480, 60], [70, 20], [70, 420]],
  [[70, 420], [70, 740], [320, 955], [600, 1190]],
  [[600, 1190], [880, 955], [1130, 740], [1130, 420]],
  [[1130, 420], [1130, 20], [720, 60], [600, 250]],
];

const NOTCH = 0, TIP = 60;   // the two corners, as places in the list of 120 coarse points

/** Points round the edge. `fine` multiplies them; the curve stays the same. */
export function outline(fine = 1) {
  const raw = CURVES.flatMap(([a, b, c, d]) => Array.from({ length: 30 }, (_, i) => {
    const t = i / 30, u = 1 - t;
    return [0, 1].map((k) => u ** 3 * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t ** 3 * d[k]);
  }));
  const n = raw.length;
  // Moved in by the width of a ring, so a heart with a ring shows only what is inside it.
  const coarse = raw.map(([x, y], i) => {
    const p = raw[(i + n - 1) % n], q = raw[(i + 1) % n], tx = q[0] - p[0], ty = q[1] - p[1], l = Math.hypot(tx, ty);
    return [x + (ty / l) * 42, y - (tx / l) * 42];
  });
  // The two sides now cross at each corner. Both are run on to the middle, and the points near it are spread out again.
  for (const corner of [NOTCH, TIP]) for (const way of [1, -1]) {
    const at = (i) => (corner + way * i + n) % n, side = corner === NOTCH ? -way : way;
    let k = 1;
    while ((coarse[at(k)][0] - 600) * side <= 0) k++;
    const a = coarse[at(k)], b = coarse[at(k + 1)];
    const meet = [600, a[1] + (600 - a[0]) * (b[1] - a[1]) / (b[0] - a[0])];
    for (let i = 1; i <= k; i++) coarse[at(i)] = [0, 1].map((j) => meet[j] + (b[j] - meet[j]) * i / (k + 1));
    if (way < 0) coarse[corner] = meet;
  }
  // A curve through the points, so a finer edge has no flat parts. It stops at each corner and starts afresh.
  const corner = (i) => i === NOTCH || i === TIP;
  return coarse.flatMap((p, i) => {
    const b = coarse[(i + 1) % n], a = corner(i) ? p : coarse[(i + n - 1) % n], c = corner((i + 1) % n) ? b : coarse[(i + 2) % n];
    return Array.from({ length: fine }, (_, k) => {
      const t = k / fine;
      return [0, 1].map((j) => p[j] + t / 2 * (b[j] - a[j] + t * (2 * a[j] - 5 * p[j] + 4 * b[j] - c[j] + t * (3 * (p[j] - b[j]) + c[j] - a[j]))));
    });
  });
}

/** The edge of the sets' own hearts, ring included, as drawn in this space. */
export const RING_BOX = { x: 20, y: 61, w: 1160, h: 1179 };

export function bounds(points) {
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

export function inside(points, x, y) {
  let hit = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i], [xj, yj] = points[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}
