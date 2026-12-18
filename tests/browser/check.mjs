// PLAYWRIGHT=… CHROME=… ENGINE=chromium node tests/browser/check.mjs
// Run `npm run build` first. This checker serves the existing dist/ without a server.
import { createRequire } from 'node:module';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { downloadLine, fileName } from '../../src/lib/names.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const dist = path.join(root, 'dist');
const results = path.join(root, 'tests/results/flagtastic');
const base = 'https://robbychoate.com/tools/svg-to-flag-maker/';
const engine = process.env.ENGINE;
if (!process.env.PLAYWRIGHT || !['chromium', 'webkit'].includes(engine) || (engine === 'chromium' && !process.env.CHROME)) {
  throw new Error('Set PLAYWRIGHT, ENGINE=chromium|webkit, and CHROME for chromium.');
}
const { [engine]: browserType } = createRequire(process.env.PLAYWRIGHT)('playwright-core');
const browser = await browserType.launch(engine === 'chromium'
  ? { executablePath: process.env.CHROME, args: ['--use-angle=metal'] } : {});
await mkdir(results, { recursive: true });

const report = { engine, runs: [], outside: [], notFound: [], csp: [], pageErrors: [], bytes: {} };
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', webp: 'image/webp', woff2: 'font/woff2', map: 'application/json' };
const pairs = [ ['heart', 'cut', 'kind'], ['heart', 'fit', 'kind'],
  ['balloon', 'shiny', 'finish'], ['balloon', 'matte', 'finish'],
  ['flag', 'waving', 'hang'], ['flag', 'straight', 'hang'] ];
const starterIds = ['texas', 'new_mexico', 'colorado', 'alaska', 'maryland', 'arizona', 'puerto_rico', 'hawaii'];
const fixture = (name) => path.join(root, 'tests/fixtures', name);
const measure = (page, selector = '.frame') => page.locator(selector).evaluate((el) => {
  const r = el.getBoundingClientRect();
  return [r.x, r.y, r.width, r.height].map(Math.round);
});
const waitLine = (page, line) => page.waitForFunction((want) => document.querySelector('#dl-name')?.textContent === want, line);
const select = async (page, make, style, group) => {
  await page.locator(`label:has([name=make][value=${make}])`).click();
  await page.locator(`label:has([name=${group}][value=${style}])`).click();
  await waitLine(page, downloadLine('Texas', make, style));
};
const restoreTexas = async (page) => {
  await page.locator('[data-svg=texas]').click();
  await page.waitForFunction(() => document.querySelector('[data-svg=texas]')?.getAttribute('aria-pressed') === 'true');
};

for (const [width, height] of [[1440, 900], [390, 844], [320, 700]]) {
  for (const motion of ['no-preference', 'reduce']) {
    const id = `${engine}-${width}-${motion}`;
    const run = { width, motion, checks: {} };
    report.runs.push(run);
    let firstView = true;
    let transfer = 0;
    const context = await browser.newContext({ viewport: { width, height }, reducedMotion: motion, acceptDownloads: true });
    await context.addInitScript(() => {
      window.__csp = [];
      addEventListener('securitypolicyviolation', (e) => window.__csp.push(`${e.violatedDirective}: ${e.blockedURI}`));
    });
    await context.route('**/*', async (route) => {
      const url = route.request().url();
      // The page's own in-memory pictures (WebKit routes these too) stay on the device.
      if (/^(blob|data):/.test(url)) { await route.continue(); return; }
      if (!url.startsWith(base)) {
        report.outside.push({ run: id, url });
        await route.abort();
        return;
      }
      const relative = decodeURIComponent(new URL(url).pathname.slice(new URL(base).pathname.length)) || 'index.html';
      const target = path.resolve(dist, relative);
      if (!target.startsWith(`${dist}${path.sep}`)) {
        report.notFound.push({ run: id, url });
        await route.fulfill({ status: 404, body: 'Not found' });
        return;
      }
      try {
        const body = await readFile(target);
        if (firstView) transfer += body.byteLength;
        const ext = path.extname(target).slice(1);
        await route.fulfill({ status: 200, contentType: mime[ext] || 'application/octet-stream', body });
      } catch {
        report.notFound.push({ run: id, url });
        await route.fulfill({ status: 404, body: 'Not found' });
      }
    });
    const page = await context.newPage();
    page.on('pageerror', (error) => report.pageErrors.push({ run: id, message: error.message }));
    page.on('console', (message) => {
      const line = message.text();
      if (line.includes('Content Security Policy')) report.csp.push({ run: id, message: line });
      else if (message.type() === 'error') report.pageErrors.push({ run: id, message: line });
    });
    const check = async (name, task) => {
      try {
        const result = await task();
        run.checks[name] = typeof result === 'object' && result !== null ? result : { pass: !!result, detail: String(result) };
      } catch (error) {
        run.checks[name] = { pass: false, detail: error.message };
      }
      const { pass, detail } = run.checks[name];
      console.log(`${id} ${pass ? 'PASS' : 'FAIL'} ${name}: ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`);
    };

    await check('opens', async () => {
      await page.goto(base, { waitUntil: 'domcontentloaded' });
      await waitLine(page, 'Texas flag, waving');
      firstView = false;
      report.bytes[`${width}-${motion}`] = transfer;
      await page.evaluate(() => document.fonts.ready);
      const state = await page.evaluate(() => ({
        line: document.querySelector('#dl-name').textContent,
        flag: document.querySelector('[name=make][value=flag]').checked,
        waving: document.querySelector('[name=hang][value=waving]').checked,
        texas: document.querySelector('[data-svg=texas]').getAttribute('aria-pressed'),
        upload: document.querySelector('#file-label').textContent.trim(),
      }));
      return { pass: state.line === 'Texas flag, waving' && state.flag && state.waving && state.texas === 'true' && state.upload === 'Upload SVG', detail: state };
    });
    await check('first-view transfer size', async () => ({ pass: transfer > 0, detail: `${transfer} bytes` }));
    await check('head', async () => {
      const head = await page.evaluate(() => ({ title: document.title,
        description: document.querySelector('meta[name=description]')?.content,
        noindex: [...document.querySelectorAll('meta[name=robots]')].some((m) => /noindex/i.test(m.content)),
        ogTitle: document.querySelector('meta[property="og:title"]')?.content }));
      return { pass: head.title === 'Flagtastic' && !!head.description && !head.noindex && !!head.ogTitle, detail: head };
    });
    await check('no sideways scroll', async () => {
      const size = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
      return { pass: size[0] <= size[1], detail: size };
    });
    await check('type scale', async () => {
      const bad = await page.evaluate(() => {
        const allowed = new Set([16, 18, 20, 24, 40, 48, 64, 80]);
        const skip = 'svg.big, .show h2, .open h2, #drop';
        const leaves = [...document.body.querySelectorAll('*')].filter((el) =>
          !el.closest(skip) && [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim()));
        return leaves.filter((el) => {
          const r = el.getBoundingClientRect(), s = getComputedStyle(el);
          return r.width && r.height && s.visibility !== 'hidden' && s.display !== 'none' && !allowed.has(parseFloat(s.fontSize));
        }).map((el) => ({ text: el.textContent.trim().slice(0, 60), size: getComputedStyle(el).fontSize }));
      });
      return { pass: bad.length === 0, detail: bad };
    });
    await check('targets', async () => {
      const small = await page.evaluate(() => [...document.querySelectorAll('button, .seg label span, #file-label, .gh, input[type=color], [data-svg]')]
        .filter((el) => { const s = getComputedStyle(el), r = el.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && r.width && r.height; })
        .map((el) => { const r = el.getBoundingClientRect(); return { target: el.id || el.textContent.trim() || el.getAttribute('aria-label') || el.tagName, width: Math.round(r.width), height: Math.round(r.height) }; })
        .filter((item) => item.width < 44 || item.height < 44));
      return { pass: small.length === 0, detail: small };
    });
    await check('screenshots', async () => {
      await page.screenshot({ path: path.join(results, `${id}.png`), fullPage: true });
      await page.screenshot({ path: path.join(results, `${id}-viewport.png`) });
      return { pass: true, detail: ['full page', 'viewport'] };
    });
    await check('keyboard', async () => {
      await page.evaluate(() => { document.body.tabIndex = -1; document.body.focus(); });
      const stops = [], failures = [];
      let previous = null;
      for (let i = 0; i < 60; i++) {
        await page.keyboard.press(engine === 'webkit' ? 'Alt+Tab' : 'Tab');
        const stop = await page.evaluate(() => {
          const el = document.activeElement;
          if (el === document.body) return { key: 'body', visible: false };
          const ring = el.matches('.seg input') ? el.nextElementSibling : el.id === 'file' ? document.querySelector('#file-label') : el;
          const s = getComputedStyle(ring);
          return { key: `${[...document.querySelectorAll('*')].indexOf(el)}:${el.tagName.toLowerCase()}#${el.id || ''}[${el.getAttribute('name') || ''}:${el.getAttribute('value') || el.getAttribute('data-svg') || ''}]`,
            visible: (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || (s.boxShadow !== 'none' && !!s.boxShadow) };
        });
        if (stop.key === 'body' && stops.length) break;
        if (stop.key === previous) failures.push(`unchanged ${stop.key}`);
        if (!stop.visible) failures.push(`no ring ${stop.key}`);
        if (stops.length && stop.key === stops[0]) break;
        stops.push(stop.key);
        previous = stop.key;
      }
      return { pass: stops.length > 0 && failures.length === 0, detail: { stops, failures } };
    });
    await check('copy', async () => {
      const lines = (await page.locator('body').innerText()).split(/\n+/).map((s) => s.trim()).filter(Boolean);
      const expected = ['3D heart', '3D balloon', 'Flag', 'Waving', 'Straight', 'Upload SVG',
        'Nothing is uploaded. Your file stays on your device.', 'Fill color', 'Flat drawing', 'SVG',
        '3D model', 'GLB', 'Made with Flagtastic', 'a super-fun SVG flag thang!', 'Free. Private. Open.', 'GitHub',
        'Shall we connect? Whether you’re ready to work together, have a question or are just waiting for the right opportunity, pick an option below.',
        '© 2026 Robby Choate · Growth & ecosystem engineering.'];
      const allowed = new Set([...expected, 'Flagtastic!', 'Download', 'Texas flag, waving',
        'Make', 'Heart style', 'Balloon style', 'Flag style', 'Clear parts of your art',
        'Cut to heart', 'Fit inside', 'Shiny', 'Matte', 'Fill clear parts', 'Cut them away',
        'Free', 'Private', 'Open', 'No sign-up, no watermark.',
        'Your SVG never leaves your browser.', 'Find it, fork it, f*ck it. Use it to do your thang!',
        'Free No sign-up, no watermark.', 'Private Your SVG never leaves your browser.',
        'Open Find it, fork it, f*ck it. Use it to do your thang!',
        // The robbychoate.com footer, as on the site.
        'Turn one into many.', 'Turn one', 'into many.', 'Message', 'Name', 'Email', 'Send message', 'Newsletter',
        'One email when there’s something worth sharing.', 'Sign up', 'Networking', 'Powerhouse Professionals', 'Visit Us',
        'Shop Local', 'Follow', 'LinkedIn', 'Instagram', 'LinkedIn (opens in a new tab)', 'Instagram (opens in a new tab)',
        'ROBBY', 'CHOATE', '(opens in a new tab)',
        // WebKit reads the title's spoken text and its front face as one line.
        'Turn one into many.Turn one']);
      const extra = lines.filter((line) => !allowed.has(line) && !/^Download Texas flag, waving$/.test(line)
        && !/^(Texas:|Downloaded |The flag waves in the GLB\.|The flag is straight and still in the GLB\.)/.test(line));
      // "Fill color" shows only when the art leaves something to fill; Texas covers the whole flag.
      const missing = expected.filter((line) => !lines.includes(line) && line !== 'Fill color');
      const warnings = lines.filter((line) => /^Download(?: |$)|^Texas flag, waving$|^Texas:|^Downloaded /.test(line));
      return { pass: extra.length === 0 && missing.length === 0, detail: { extra, missing, warnings } };
    });
    // The tool scrolls with the page; the preview keeps its size and stays fully on screen while the visitor
    // scrolls down to the last control, and nothing covers that control.
    await check('controls reachable', async () => {
      await page.evaluate(() => window.scrollTo(0, 0));
      const size = (await measure(page)).slice(2);
      const r = await page.evaluate(async () => {
        const g = document.getElementById('glb');
        for (let i = 0; i < 60 && g.getBoundingClientRect().bottom > innerHeight - 8; i++) { scrollBy(0, 60); await new Promise((d) => requestAnimationFrame(d)); }
        const b = g.getBoundingClientRect(), f = document.querySelector('.frame').getBoundingClientRect();
        return { glb: b.top >= 0 && b.bottom <= innerHeight, covered: !document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.closest('#glb'),
          frameOnScreen: f.top >= -1 && f.bottom <= innerHeight + 1, size: [f.width, f.height].map(Math.round) };
      });
      return { pass: r.glb && !r.covered && r.frameOnScreen && JSON.stringify(r.size) === JSON.stringify(size), detail: r };
    });
    await check('bunting', async () => {
      await page.waitForTimeout(6000);
      const states = await page.locator('.bunting li').evaluateAll((els) => els.map((el) => el.getAnimations().map((a) => a.playState)));
      const running = states.flat().filter((s) => s === 'running').length;
      return { pass: motion === 'reduce' ? running === 0 : running > 0, detail: { running, total: states.flat().length } };
    });
    await check('preview still', async () => {
      await page.evaluate(() => window.scrollTo(0, 0));
      const before = await measure(page), changed = [];
      // Same size every time, and fully on screen (on phones it pins to the top once the header has scrolled away).
      const compare = async (step) => {
        const now = await measure(page), onScreen = await page.locator('.frame').evaluate((el) => { const r = el.getBoundingClientRect(); return r.top >= -1 && r.bottom <= innerHeight + 1; });
        if (now[2] !== before[2] || now[3] !== before[3] || !onScreen) changed.push({ step, now, onScreen });
      };
      for (const [make, style, group] of pairs) {
        await page.locator(`label:has([name=make][value=${make}])`).click();
        await compare(`${make} type`);
        await page.locator(`label:has([name=${group}][value=${style}])`).click();
        await waitLine(page, downloadLine('Texas', make, style));
        await compare(`${make}/${style}`);
      }
      for (const starter of starterIds) {
        await page.locator(`[data-svg=${starter}]`).click();
        await page.waitForFunction((id) => document.querySelector(`[data-svg=${id}]`)?.getAttribute('aria-pressed') === 'true', starter);
        await compare(starter);
      }
      await page.locator('label:has([name=make][value=balloon])').click();
      await page.locator('#color').evaluate((el) => { el.value = '#00aa44'; el.dispatchEvent(new Event('input', { bubbles: true })); });
      await compare('color');
      await page.locator('#file').setInputFiles(fixture('broken.svg'));
      await page.waitForFunction(() => !!document.querySelector('#error')?.textContent);
      await compare('broken.svg');
      return { pass: changed.length === 0, detail: { before, changed, error: await page.locator('#error').textContent() } };
    });
    await check('download lines', async () => {
      await restoreTexas(page);
      const observed = [];
      for (const [make, style, group] of pairs) {
        await select(page, make, style, group);
        observed.push({ make, style, line: await page.locator('#dl-name').textContent(), expected: downloadLine('Texas', make, style) });
      }
      return { pass: observed.every((item) => item.line === item.expected), detail: observed };
    });
    await check('reset view', async () => {
      // Turn the model, then press the reset button on its icon: the preview returns to how it started. In a page of
      // its own, as a visitor has it (see docs/backlog.md on turning late in this long run).
      const fresh = await context.newPage();
      try {
        await fresh.goto(base);
        await fresh.waitForFunction(() => document.getElementById('dl-name').textContent.length > 0);
        const frame = fresh.locator('#stage canvas'), stage = fresh.locator('#stage'), observed = [];
        // A picture of the preview once it has stopped changing (its art may still be painting), within 8 seconds.
        const settled = async () => {
          let last = await frame.screenshot();
          for (let i = 0; i < 16; i++) { await fresh.waitForTimeout(500); const now = await frame.screenshot(); if (now.equals(last)) return now; last = now; }
          return last;
        };
        for (const [make, style, group] of [['heart', 'cut', 'kind'], ['flag', 'straight', 'hang']]) {
          await select(fresh, make, style, group);
          await stage.scrollIntoViewIfNeeded();
          await fresh.mouse.move(0, 0); await fresh.evaluate(() => document.activeElement?.blur());
          const start = await settled();
          await stage.focus(); for (let i = 0; i < 4; i++) await fresh.keyboard.press('ArrowRight'); await fresh.keyboard.press('ArrowDown');
          const turned = await settled();
          const icon = await fresh.locator('[data-turn="0"] svg').boundingBox();
          await fresh.mouse.click(icon.x + icon.width / 2, icon.y + icon.height / 2);
          // The button's own hover and focus look sits over the preview, so both are cleared before comparing.
          await fresh.mouse.move(0, 0); await fresh.evaluate(() => document.activeElement?.blur());
          const back = await settled();
          // Share of pixels that differ clearly, measured in the page: a turn moves a lot of them; after the reset only
          // the odd smoothed edge may differ, as the main page keeps drawing alongside this one.
          const share = (x, y) => fresh.evaluate(async ([p, q]) => {
            const load = async (b) => { const i = new Image(); i.src = `data:image/png;base64,${b}`; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; };
            const [d, e] = await Promise.all([load(p), load(q)]); if (d.length !== e.length) return 1;
            let n = 0; for (let k = 0; k < d.length; k += 4) if (Math.abs(d[k] - e[k]) + Math.abs(d[k + 1] - e[k + 1]) + Math.abs(d[k + 2] - e[k + 2]) > 48) n++;
            return n / (d.length / 4);
          }, [x.toString('base64'), y.toString('base64')]);
          const moved = await share(start, turned), left = await share(start, back);
          observed.push({ make, turned: moved > 0.03, back: left < 0.005, moved: +moved.toFixed(4), left: +left.toFixed(4) });
        }
        return { pass: observed.every((o) => o.turned && o.back), detail: observed };
      } finally { await fresh.close(); }
    });
    await check('no fill color on hearts', async () => {
      await restoreTexas(page);
      await select(page, 'heart', 'fit', 'kind');
      return { pass: await page.locator('#color').isHidden(), detail: 'Fill color hidden while a heart is chosen' };
    });
    await check('downloads', async () => {
      if (width !== 1440 || motion !== 'no-preference') return { pass: true, detail: 'covered at 1440/no-preference' };
      await restoreTexas(page);
      const failures = [], observed = [];
      for (const [make, style, group] of pairs) {
        await select(page, make, style, group);
        for (const [button, ext] of [['svg', 'svg'], ['glb', 'glb']]) {
          const pending = page.waitForEvent('download');
          await page.locator(`#${button}`).click();
          const download = await pending;
          const name = download.suggestedFilename(), expected = fileName('texas', make, ext);
          const data = await readFile(await download.path());
          const valid = ext === 'svg' ? !/<image\b/i.test(data.toString('utf8')) : data.subarray(0, 4).toString() === 'glTF';
          observed.push({ make, style, name, bytes: data.byteLength, valid });
          if (name !== expected || !valid) failures.push(`${make}/${style} ${ext}: ${name}, valid=${valid}`);
        }
      }
      return { pass: failures.length === 0, detail: { observed, failures } };
    });
    await check('fixtures', async () => {
      const outsideBefore = report.outside.length;
      await page.locator('#file').setInputFiles(fixture('hostile.svg'));
      await page.waitForFunction(() => /hostile/i.test(document.querySelector('#dl-name')?.textContent || '') || !!document.querySelector('#error')?.textContent);
      const hostile = { line: await page.locator('#dl-name').textContent(), error: await page.locator('#error').textContent(), outside: report.outside.length - outsideBefore };
      await page.locator('#file').setInputFiles(fixture('photo.png'));
      await page.waitForFunction(() => !!document.querySelector('#error')?.textContent);
      const photo = await page.locator('#error').textContent();
      const files = await Promise.all(['broken.svg', 'square.svg'].map((name) => readFile(fixture(name))));
      await page.evaluate(([a, b]) => {
        const dt = new DataTransfer();
        dt.items.add(new File([new Uint8Array(a)], 'broken.svg', { type: 'image/svg+xml' }));
        dt.items.add(new File([new Uint8Array(b)], 'square.svg', { type: 'image/svg+xml' }));
        dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
      }, files.map((b) => [...b]));
      const drop = await page.locator('#error').textContent();
      return { pass: hostile.outside === 0 && !hostile.error && /^Hostile\b/.test(hostile.line)
        && photo === 'Only SVG files work here. PNG and JPG are pictures; choose a file that ends in .svg.'
        && drop === 'Drop one SVG at a time.', detail: { hostile, photo, drop } };
    });
    await check('network and errors', async () => {
      const matching = (items) => items.filter((item) => item.run === id);
      const detail = { outside: matching(report.outside), notFound: matching(report.notFound),
        csp: matching(report.csp), pageErrors: matching(report.pageErrors), initCsp: await page.evaluate(() => window.__csp || []) };
      report.csp.push(...detail.initCsp.map((message) => ({ run: id, message })));
      return { pass: detail.outside.length === 0 && detail.notFound.length === 0 && detail.csp.length === 0 && detail.pageErrors.length === 0 && detail.initCsp.length === 0, detail };
    });
    await context.close();
  }
}

await browser.close();
await writeFile(path.join(results, `${engine}-report.json`), JSON.stringify(report, null, 2) + '\n');
const checks = report.runs.flatMap((run) => Object.values(run.checks));
const failed = checks.filter((item) => !item.pass).length;
console.log(`${engine}: ${checks.length - failed}/${checks.length} checks passed across ${report.runs.length} runs`);
if (failed) process.exitCode = 1;
