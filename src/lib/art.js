// Reads an SVG file and paints it onto the picture the balloon or the flag wears.
import { clearParts, closer } from './flag-layout.js';
import { PAGE } from './heart.js';
import { around, backing, declaredSize, kindOf, painted, place } from './layout.js';

export const MAX_BYTES = 10 * 1024 * 1024;
const LONG = 2048, WIDE = 2048;

/** A problem the visitor can act on. The message is shown as it is. */
export class ArtError extends Error {}

const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

/** The SVG's drawing, checked and with nothing in it that could run. */
function parse(text) {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml'), svg = doc.documentElement;
  if (svg.localName !== 'svg' || doc.querySelector('parsererror')) throw new ArtError('This file is not a working SVG. Open it in your drawing app and export it as SVG again.');
  if (!svg.namespaceURI) throw new ArtError('This SVG is missing its xmlns line, so browsers cannot draw it. Export it again from your drawing app.');
  // Web pages inside an SVG stop the browser from letting the picture be used; scripts would not run anyway.
  for (const e of doc.querySelectorAll('foreignObject, script')) e.remove();
  return { doc, svg, size: declaredSize({ viewBox: svg.getAttribute('viewBox'), width: svg.getAttribute('width'), height: svg.getAttribute('height') }) };
}

/** One part of the drawing on a canvas, its long side `long` pixels. An image element never runs an SVG's scripts or loads the files it points to. */
async function render(doc, box, long = LONG) {
  const svg = doc.documentElement, k = long / Math.max(box[2], box[3]);
  const w = Math.max(1, Math.round(box[2] * k)), h = Math.max(1, Math.round(box[3] * k));
  svg.setAttribute('viewBox', box.join(' ')); svg.setAttribute('width', w); svg.setAttribute('height', h);
  svg.style.removeProperty('width'); svg.style.removeProperty('height');
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(doc)], { type: 'image/svg+xml' }));
  try {
    const img = new Image(); img.src = url;
    await img.decode();
    const c = canvas(w, h); c.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0, w, h);
    return c;
  } catch { throw new ArtError('Your browser cannot draw this SVG. Export it again as a plain SVG.'); } finally { URL.revokeObjectURL(url); }
}

async function draw(text) {
  const { doc, size } = parse(text);
  return render(doc, size?.box ?? [0, 0, LONG, LONG]);
}

const opacity = (pic) => {
  const rgba = pic.getContext('2d').getImageData(0, 0, pic.width, pic.height).data, alpha = new Uint8Array(pic.width * pic.height);
  for (let i = 0; i < alpha.length; i++) alpha[i] = rgba[i * 4 + 3];
  return { rgba, alpha };
};

/** Everything the page needs to know about a file: its picture, how to place it, and the colour behind it. */
export async function readArt(file) {
  if (file.size > MAX_BYTES) throw new ArtError('This file is over 10 MB. Simplify it in your drawing app and try again.');
  if (!/\.svg$/i.test(file.name ?? '') && file.type !== 'image/svg+xml') throw new ArtError('Only SVG files work here. PNG and JPG are pictures; choose a file that ends in .svg.');
  const text = await file.text(), { doc, size } = parse(text), view = size?.box ?? [0, 0, LONG, LONG];
  // The drawing itself, cleaned, kept for the SVG download.
  const svgText = new XMLSerializer().serializeToString(doc.documentElement);
  const pic = await render(doc, view);
  let rgba;
  try { rgba = pic.getContext('2d').getImageData(0, 0, pic.width, pic.height).data; } catch { throw new ArtError('Your browser will not let this page read the SVG. Export it again as a plain SVG.'); }
  const alpha = new Uint8Array(pic.width * pic.height);
  for (let i = 0; i < alpha.length; i++) alpha[i] = rgba[i * 4 + 3];
  const box = painted(alpha, pic.width, pic.height);
  if (!box) throw new ArtError('This SVG draws nothing. It may be empty, or its pictures may be linked files that are not inside it.');
  const kind = kindOf(alpha, pic.width, box);
  const colors = Object.fromEntries(['heart', 'cut', 'fit'].map((k) => [k, backing(k, rgba, pic.width, box)]));
  return { name: (file.name ?? 'art').replace(/\.svg$/i, ''), pic, box, kind, colors, svgText, view };
}

/** The picture wrapped round the balloon, with no clear parts left. */
export function wrap(art, kind, color) {
  const s = WIDE / PAGE[0], c = canvas(WIDE, Math.round(PAGE[1] * s)), g = c.getContext('2d');
  const to = place(kind, art.box, { w: art.pic.width, h: art.pic.height });
  g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingQuality = 'high';
  g.drawImage(art.pic, art.box.x, art.box.y, art.box.w, art.box.h, to.x * s, to.y * s, to.w * s, to.h * s);
  if (kind === 'cut') for (const p of around(to, art.box, 1, 2)) g.drawImage(art.pic, p.from.x, p.from.y, p.from.w, p.from.h, p.to.x * s, p.to.y * s, p.to.w * s, p.to.h * s);
  return c;
}

/** Where the art sits on the balloon's page: black under the art, white on the bare foil. Used so only the bare foil is metal. */
export function mask(art, kind) {
  const s = WIDE / PAGE[0], c = canvas(WIDE, Math.round(PAGE[1] * s)), g = c.getContext('2d');
  const to = place(kind, art.box, { w: art.pic.width, h: art.pic.height });
  g.drawImage(art.pic, art.box.x, art.box.y, art.box.w, art.box.h, to.x * s, to.y * s, to.w * s, to.h * s);
  g.globalCompositeOperation = 'source-in'; g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  return c;
}

/** A drawing with no size of its own, found and drawn close up with nothing round it. Null when it cannot be found. */
async function search(text) {
  const { doc, svg } = parse(text);
  // The drawing goes inside a second svg of a fixed size, so lengths in percent stay put while the view moves.
  const outer = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${LONG} ${LONG}`); svg.setAttribute('width', LONG); svg.setAttribute('height', LONG);
  svg.style.overflow = 'visible';
  doc.replaceChild(outer, svg); outer.append(svg);
  let view = { x: -LONG, y: -LONG, w: LONG * 3, h: LONG * 3 }, box;
  const at = (v) => [v.x, v.y, v.w, v.h];
  for (let i = 0; i < 16; i++) {
    const pic = await render(doc, at(view), LONG / 2);
    box = painted(opacity(pic).alpha, pic.width, pic.height);
    if (!box) return null;
    const next = closer(view, box, pic.width, pic.height);
    if (!next) break;
    view = next;
  }
  const pic = await render(doc, at(view));
  box = painted(opacity(pic).alpha, pic.width, pic.height);
  return box && crop(pic, box);
}

const crop = (pic, b) => { const c = canvas(b.w, b.h); c.getContext('2d', { willReadFrequently: true }).drawImage(pic, -b.x, -b.y); return c; };

/**
 * What a flag needs to know about a file that `readArt` has read: { pic, box, sized, full, way, soft, held, color }.
 * `way` says what to do with clear parts: 'fill' them with the colour, or 'cut' them away.
 */
export async function readFlag(file, art) {
  const sized = Boolean(parse(await file.text()).size);
  const pic = sized ? art.pic : await search(await file.text()).catch(() => null) ?? crop(art.pic, art.box);
  const { rgba, alpha } = opacity(pic), box = painted(alpha, pic.width, pic.height);
  return { pic, box, sized, ...clearParts(alpha, pic.width, pic.height, box), color: backing('fit', rgba, pic.width, box) };
}

/** The picture printed on the cloth, whole and in its own shape. */
export function print({ pic, box, sized, full, soft }, way, color) {
  if (full) {
    const c = canvas(pic.width, pic.height), g = c.getContext('2d');
    g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
    // Drawn over itself, so a half-covered pixel at the edge takes the art's colour and not the cloth's.
    for (let i = 0; i < 4; i++) g.drawImage(pic, 0, 0);
    return c;
  }
  if (way === 'fill') {
    const air = sized ? 0 : 0.12, x = Math.round(pic.width * air), y = Math.round(pic.height * air);
    const c = canvas(pic.width + x * 2, pic.height + y * 2), g = c.getContext('2d');
    g.fillStyle = color; g.fillRect(0, 0, c.width, c.height); g.drawImage(pic, x, y);
    return c;
  }
  const art = crop(pic, box), c = canvas(box.w, box.h), g = c.getContext('2d');
  // The art's colours run a little past its edge, too faint to show, so the cut has no dark line round it.
  const run = canvas(box.w, box.h), r = run.getContext('2d');
  for (const far of [8, 4, 2]) for (let i = 0; i < 16; i++) r.drawImage(art, far * Math.cos(i * Math.PI / 8), far * Math.sin(i * Math.PI / 8));
  g.globalAlpha = 0.4; g.drawImage(run, 0, 0); g.globalAlpha = 1;
  if (soft) {
    // See-through paint needs cloth under it, only where there is paint.
    const under = canvas(box.w, box.h), u = under.getContext('2d');
    for (let i = 0; i < 12; i++) u.drawImage(art, 0, 0);
    u.globalCompositeOperation = 'source-in'; u.fillStyle = color; u.fillRect(0, 0, box.w, box.h);
    g.drawImage(under, 0, 0);
  }
  g.drawImage(art, 0, 0);
  return c;
}
