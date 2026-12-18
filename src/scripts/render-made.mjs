// Renders the pool of balloons for "Made with Flagtastic" with Flagtastic itself: every national flag in the world set
// on up to three balloon colours, each with at least 3:1 contrast against the colours along most of the flag's edge
// (no one colour can clear 3:1 against navy, white and red at once). Each is trimmed on a clear background and saved as
// WebP in src/app/made/, with src/app/made/pool.json listing them. The page picks sixty at random on every load.
// Run after `npm run build`:
//   WORLD_FLAGS=<folder holding manifest.json and svg/> PLAYWRIGHT=<playwright-core package.json> CHROME=<Chrome for Testing> \
//   node src/scripts/render-made.mjs
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..'), DIST = path.join(ROOT, 'dist'), OUT = path.join(ROOT, 'src/app/made');
const WORLD = process.env.WORLD_FLAGS, BASE = 'https://robbychoate.com/tools/svg-to-flag-maker/';
// Left out: flags carrying religious script, and a flag with a rifle on it.
const LEFT_OUT = ['afghanistan', 'iran', 'iraq', 'saudi_arabia', 'mozambique'];
const NAMES = Object.fromEntries(JSON.parse(readFileSync(path.join(WORLD, 'manifest.json'), 'utf8')).map((f) => [f.slug, f.country]));
const FLAGS = readdirSync(path.join(WORLD, 'svg')).filter((f) => f.endsWith('.svg')).map((f) => f.slice(0, -4)).filter((f) => !LEFT_OUT.includes(f)).sort();
const COLORS = ['#d9dce4', '#e0262f', '#1f4fbf', '#f2c230', '#1e8a4c', '#f06aa8', '#6b3fa0', '#f28c28', '#14235a', '#1aa39a', '#f4f4f4', '#9ccc2e', '#222222', '#6ec1e4'];
const PER_FLAG = 3, TALL = 240;
const lum = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const TYPES = { 'text/html': 'html', 'text/javascript': 'js', 'text/css': 'css', 'image/svg+xml': 'svg', 'image/webp': 'webp', 'font/woff2': 'woff2' };
const mime = (f) => Object.keys(TYPES).find((k) => f.endsWith(`.${TYPES[k]}`)) ?? 'application/octet-stream';
const title = (slug) => slug.split('_').filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');

const pw = createRequire(process.env.PLAYWRIGHT)('playwright-core');
const browser = await pw.chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=metal'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
await context.route('**/*', (r) => {
  const url = r.request().url();
  if (/^(blob|data):/.test(url)) return r.continue();
  if (!url.startsWith(BASE)) return r.abort();
  const file = path.join(DIST, url.slice(BASE.length).split('?')[0] || 'index.html');
  return existsSync(file) ? r.fulfill({ body: readFileSync(file), contentType: mime(file) }) : r.fulfill({ status: 404 });
});
const page = await context.newPage();
await page.goto(BASE);
await page.waitForFunction(() => document.getElementById('dl-name').textContent === 'Texas flag, waving');
// Only the 3D is left to see: every background clear, the controls on the preview hidden.
await page.addStyleTag({ content: 'html, body, .first, .tool, .view, .frame { background: none !important; border-color: transparent !important; } .turn { display: none !important; }' });
rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true });

/** The colours along a flag's edge that cover at least 5% of a ring round its border, as [hex, share]. */
const edgeOf = (svg) => page.evaluate(async (text) => {
  const img = new Image(); img.src = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' })); await img.decode();
  const c = document.createElement('canvas'); c.width = 200; c.height = Math.round(200 * img.naturalHeight / img.naturalWidth) || 130;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height);
  const a = g.getImageData(0, 0, c.width, c.height).data, count = {}, ring = Math.round(c.height * 0.08);
  const q = (v) => Math.min(255, Math.round(v / 32) * 32).toString(16).padStart(2, '0');
  let n = 0;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
    if (x >= ring && x < c.width - ring && y >= ring && y < c.height - ring) continue;
    const i = (y * c.width + x) * 4, k = `#${q(a[i])}${q(a[i + 1])}${q(a[i + 2])}`; count[k] = (count[k] ?? 0) + 1; n++;
  }
  return Object.entries(count).filter(([, v]) => v / n >= 0.05).map(([k, v]) => [k, v / n]);
}, svg);

/** The balloon in the preview, trimmed to what is drawn, as WebP bytes. */
async function shoot() {
  await page.evaluate(() => window.scrollTo(0, 0));
  const shot = await page.locator('.frame').screenshot({ omitBackground: true });
  return Buffer.from(await page.evaluate(async ([b64, tall]) => {
    const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const a = g.getImageData(0, 0, c.width, c.height).data;
    let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (a[(y * c.width + x) * 4 + 3] > 8) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    const w = x1 - x0 + 1, h = y1 - y0 + 1, k = Math.min(1, tall / h), o = document.createElement('canvas');
    o.width = Math.round(w * k); o.height = Math.round(h * k);
    o.getContext('2d').drawImage(c, x0, y0, w, h, 0, 0, o.width, o.height);
    const blob = await new Promise((done) => o.toBlob(done, 'image/webp', 0.86));
    return [...new Uint8Array(await blob.arrayBuffer())];
  }, [shot.toString('base64'), TALL]));
}

const pool = [];
for (const slug of FLAGS) {
  const file = path.join(WORLD, 'svg', `${slug}.svg`), edge = await edgeOf(readFileSync(file, 'utf8'));
  // How much of the edge a colour clears 3:1 against; keep the colours that clear at least 60% (or the most any can).
  const share = (c) => edge.filter(([e]) => contrast(c, e) >= 3).reduce((t, [, v]) => t + v, 0);
  const need = Math.min(0.6, Math.max(...COLORS.map(share)) - 1e-9);
  const colors = COLORS.filter((c) => share(c) >= need).sort((a, b) => share(b) - share(a)).slice(0, PER_FLAG);
  await page.setInputFiles('#file', file);
  await page.locator('label:has([name=make][value=balloon])').click();
  await page.waitForFunction((s) => document.getElementById('dl-name').textContent.startsWith(s), title(slug));
  const entry = { slug, name: NAMES[slug] ?? title(slug), balloons: [] };
  for (const [i, color] of colors.entries()) {
    await page.locator('#color').evaluate((el, c) => { el.value = c; el.dispatchEvent(new Event('input', { bubbles: true })); }, color);
    await page.waitForTimeout(700);
    const name = `${slug}-${i + 1}.webp`;
    writeFileSync(path.join(OUT, name), await shoot());
    entry.balloons.push({ file: name, color, clears: Math.round(share(color) * 100) });
  }
  pool.push(entry);
  console.log(`${slug}: ${entry.balloons.map((b) => `${b.color} ${b.clears}%`).join(', ')}`);
}
writeFileSync(path.join(OUT, 'pool.json'), JSON.stringify(pool) + '\n');
await browser.close();
