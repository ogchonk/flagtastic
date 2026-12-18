// The SVG download: a flat vector of what was made, built from the visitor's own drawing, not from a picture of it.
// The art sits where it sits on the 3D: cut to the heart or fitted inside it, or on the face of the balloon.
import { outline } from './heart.js';
import { around, place } from './layout.js';
import { balloonEdge } from './round-balloon.js';

const XMLNS = 'http://www.w3.org/2000/svg';
const path = (points) => `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`;

/** The visitor's drawing, trimmed to `b` (a part of the picture, in pixels; all it paints by default) and laid into `to`. */
function drawing(art, to, b = art.box) {
  const svg = new DOMParser().parseFromString(art.svgText, 'image/svg+xml').documentElement, [vx, vy, vw, vh] = art.view;
  const kx = vw / art.pic.width, ky = vh / art.pic.height;
  svg.setAttribute('viewBox', [vx + b.x * kx, vy + b.y * ky, b.w * kx, b.h * ky].join(' '));
  for (const [k, v] of Object.entries({ x: to.x, y: to.y, width: to.w, height: to.h })) svg.setAttribute(k, v.toFixed(2));
  svg.setAttribute('preserveAspectRatio', 'none'); svg.removeAttribute('style');
  return new XMLSerializer().serializeToString(svg);
}
/**
 * The art's edges drawn out to the heart's edge as plain rectangles, one for each run of a colour along each edge line
 * (clear runs are left to the heart's colour), laid a little over the art's own edge so its smoothing leaves no hairline.
 */
function edgeRects(art, to) {
  const g = art.pic.getContext('2d'), hex = (d, i) => d[i + 3] < 128 ? null : `#${[0, 1, 2].map((k) => d[i + k].toString(16).padStart(2, '0')).join('')}`;
  const n = (v) => v.toFixed(2), out = [];
  for (const p of around(to, art.box, 1, 2)) {
    const d = g.getImageData(p.from.x, p.from.y, p.from.w, p.from.h).data, long = Math.max(p.from.w, p.from.h), across = p.from.w > 1;
    const unit = (across ? p.to.w : p.to.h) / long;
    for (let i = 0; i < long;) {
      let j = i + 1;
      while (j < long && hex(d, j * 4) === hex(d, i * 4)) j++;
      const a = i * unit - (i ? 0.5 : 0), b = j * unit + (j < long ? 0.5 : 0);
      const [x, y, w, h] = across ? [p.to.x + a, p.to.y, b - a, p.to.h] : [p.to.x, p.to.y + a, p.to.w, b - a];
      if (hex(d, i * 4)) out.push(`<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${hex(d, i * 4)}"/>`);
      i = j;
    }
  }
  return out.join('');
}
const framed = (view, edge, color, inner) => `<svg xmlns="${XMLNS}" viewBox="${view}"><defs><clipPath id="edge"><path d="${edge}"/></clipPath></defs><g clip-path="url(#edge)"><path d="${edge}" fill="${color}"/>${inner}</g></svg>`;

/** `make` is 'heart', 'balloon' or 'flag'; `kind` is how the art sits on the heart; `color` fills the rest. */
export function vector(art, make, kind, color) {
  if (make === 'flag') return art.svgText;
  const page = { w: art.pic.width, h: art.pic.height };
  if (make === 'heart' && kind === 'cut') {
    const to = place(kind, art.box, page);
    return framed('0 0 1200 1260', path(outline(4)), color, drawing(art, to) + edgeRects(art, to));
  }
  if (make === 'heart') return framed('0 0 1200 1260', path(outline(4)), color, drawing(art, place(kind, art.box, page)));
  // The balloon's face uses the same page as the heart: x and y in balloon units map onto it as the 3D's print does.
  const edge = balloonEdge().map(([x, y]) => [(0.5 + x / 1.75) * 1200, (0.5 - (y - 0.12) / 1.75) * 1260]);
  const xs = edge.map((p) => p[0]), ys = edge.map((p) => p[1]), pad = 12;
  const view = [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) - Math.min(...xs) + pad * 2, Math.max(...ys) - Math.min(...ys) + pad * 2].map((v) => v.toFixed(1)).join(' ');
  return framed(view, path(edge), color, drawing(art, place('fit', art.box, page)));
}
