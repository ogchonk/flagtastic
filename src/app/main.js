import * as THREE from 'three';
import { mask, print, readArt, readFlag, wrap, ArtError } from '../lib/art.js';
import { blank, camera as makeCamera, foil, FOIL, light, matte, metalFoil, POSE, shape, texture } from '../lib/balloon.js';
import { roundBalloon } from '../lib/round-balloon.js';
import { solidHeart } from '../lib/solid-heart.js';
import { flagGlb, glb } from '../lib/export.js';
import { vector } from '../lib/vector.js';
import { FLAG_POSE, flagLight, LOOP, makeFlag } from '../lib/flag.js';
import { standBack, TILT } from '../lib/flag-layout.js';
import sample from './sample.svg';
import texas from './flags/texas.svg';
import newMexico from './flags/new_mexico.svg';
import colorado from './flags/colorado.svg';
import alaska from './flags/alaska.svg';
import maryland from './flags/maryland.svg';
import arizona from './flags/arizona.svg';
import puertoRico from './flags/puerto_rico.svg';
import hawaii from './flags/hawaii.svg';
import { downloadLine, fileName, title } from '../lib/names.js';
import pool from './made/pool.json';

const $ = (id) => document.getElementById(id), stage = $('stage');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const FLAT = 0.16;   // how thick the empty balloon lies

const chosen = (name) => document.querySelector(`[name=${name}]:checked`).value;
const flying = () => chosen('make') === 'flag', waving = () => chosen('hang') === 'waving';

// ---- the view. It draws only when something changed, and only while it is on screen ----
let renderer, scene, camera, mesh, frame = 0, air = null, seen = true;
let flag, flagScene, flagCamera, phase = 0, stir = 1, then = 0;
const speed = { x: 0, y: 0 };
let held = false;

function setUp() {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.domElement.setAttribute('aria-hidden', 'true');
  stage.append(renderer.domElement);
  scene = new THREE.Scene(); camera = makeCamera(); light(renderer, scene);
  mesh = new THREE.Mesh(shape(), blank()); mesh.rotation.set(...POSE); mesh.scale.z = FLAT; scene.add(mesh);
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    scene.clear(); light(renderer, scene); scene.add(mesh);
    if (flag) { flagScene.clear(); flagLight(renderer, flagScene); flagScene.add(flag.root); }
    redraw();
  });
  new ResizeObserver(fitView).observe(stage);
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; redraw(); }).observe(stage);
}
function setUpFlag() {
  flag = makeFlag(); flagScene = new THREE.Scene(); flagCamera = makeCamera();
  flagLight(renderer, flagScene); flagScene.add(flag.root);
}
function fitView() {
  const w = stage.clientWidth, h = stage.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false); camera.aspect = w / h;
  camera.position.z = 5.6 * Math.max(1, h / w); camera.updateProjectionMatrix();
  if (flag) { flagCamera.aspect = w / h; flagCamera.position.z = standBack(flag.size, flagCamera.fov, w / h); flagCamera.updateProjectionMatrix(); }
  redraw();
}
const redraw = () => { if (seen) frame ||= requestAnimationFrame(draw); };
function draw(now) {
  frame = 0;
  if (!seen) { then = 0; return; }
  let more = false;
  if (air) {
    const t = Math.min(1, (now - (air.start ??= now)) / 1100);
    // Fills fast, strains a little past full, then settles.
    mesh.scale.z = air.from + (1 - air.from) * (1 - Math.exp(-6 * t) * Math.cos(t * 9)) ;
    if (t < 1) more = true; else { mesh.scale.z = 1; air = null; }
  }
  if (!held && (Math.abs(speed.x) > 1e-4 || Math.abs(speed.y) > 1e-4)) { turn(speed.x, speed.y); speed.x *= 0.94; speed.y *= 0.94; more = true; }
  if (flying()) {
    if (blowing(now)) more = true;
    renderer.render(flagScene, flagCamera);
  } else renderer.render(scene, camera);
  then = more ? now : 0;
  if (more) redraw();
}
/** Moves the cloth on, and says whether it has further to go. */
function blowing(now) {
  const goal = waving() ? 1 : 0, gone = then ? Math.min(0.05, (now - then) / 1000) : 0;
  if (calm.matches) { stir = goal; phase = 0; } else { stir += Math.max(-gone / 0.6, Math.min(gone / 0.6, goal - stir)); phase = (phase + gone / LOOP) % 1; }
  flag.hang(phase, stir * stir * (3 - 2 * stir));
  return !calm.matches && (goal === 1 || stir !== goal);
}
const model = () => (flying() ? flag.root : mesh);
function turn(y, x) { const r = model().rotation, most = flying() ? TILT : 1.2; r.y += y; r.x = Math.max(-most, Math.min(most, r.x + x)); }
const reset = () => { speed.x = speed.y = 0; model().rotation.set(...(flying() ? FLAG_POSE : POSE)); redraw(); };
calm.addEventListener('change', () => { if (mesh) redraw(); });

function blowUp() {
  if (calm.matches) { mesh.scale.z = 1; air = null; } else { mesh.scale.z = FLAT; air = { from: FLAT }; }
  redraw();
}

let last;
stage.addEventListener('pointerdown', (e) => { if (!mesh || e.button) return; held = true; last = [e.clientX, e.clientY]; speed.x = speed.y = 0; stage.setPointerCapture(e.pointerId); });
stage.addEventListener('pointermove', (e) => {
  if (!held) return;
  speed.x = (e.clientX - last[0]) * 0.009; speed.y = (e.clientY - last[1]) * 0.006; last = [e.clientX, e.clientY];
  turn(speed.x, speed.y); redraw();
});
for (const end of ['pointerup', 'pointercancel']) stage.addEventListener(end, () => { held = false; if (calm.matches) speed.x = speed.y = 0; if (mesh) redraw(); });
stage.addEventListener('keydown', (e) => {
  const way = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, -0.1], ArrowDown: [0, 0.1] }[e.key];
  if (!mesh || (!way && e.key !== 'Home')) return;
  e.preventDefault();
  if (way) { turn(...way); redraw(); } else reset();
});
document.querySelector('.turn').addEventListener('click', (e) => {
  const by = e.target.closest('[data-turn]')?.dataset.turn;
  if (!mesh || by === undefined) return;
  if (by === '0') reset();
});

// ---- the art ----
let art = null, latest = 0;
const kinds = [...document.querySelectorAll('[name=kind]')], clears = [...document.querySelectorAll('[name=clear]')], color = $('color');
const shade = { heart: '#ffffff', balloon: FOIL, flag: '#ffffff' }, bare = { heart: false, balloon: false, flag: false };   // bare: new art is waiting to go on
// The shape for each thing that is not a flag, made the first time it is wanted.
const shapes = {}, body = (make) => (shapes[make] ??= make === 'balloon' ? roundBalloon() : solidHeart());
const says = {
  cut: 'A plain heart is cut from the middle, so the edges of your art are lost.',
  fit: 'Your art is whole, on a color that fills the rest.',
  heart: 'Your heart covers the whole balloon.',
};
const flies = {
  full: 'Your art is whole and covers the flag.',
  fill: 'Your art is whole, on cloth of one color.',
  cut: 'The flag is cut to the shape of your art.',
};
const kind = () => kinds.find((k) => k.checked).value;
// What the preview is called by screen readers, and what its turn controls turn.
const NAMED = { heart: '3D heart', balloon: '3D balloon', flag: 'Flag on a pole' }, TURNED = { heart: 'heart', balloon: 'balloon', flag: 'flag' };

function dress() {
  if (flying()) dressFlag(); else {
    const make = chosen('make'), old = mesh.material, map = texture(wrap(art, make === 'balloon' ? 'fit' : kind(), shade[make]));
    mesh.geometry = body(make);
    mesh.material = make !== 'balloon' ? foil(map) : chosen('finish') === 'matte' ? matte(map) : metalFoil(map, mask(art, 'fit'));
    old.map?.dispose(); old.metalnessMap?.dispose(); old.dispose();
  }
  bare[chosen('make')] = false;
  words(); redraw();
}
function dressFlag() {
  const way = chosen('clear'), c = print(art.flag, way, shade.flag), ratio = c.width / c.height;
  if (Math.abs(flag.ratio - ratio) > 1e-9) { flag.fit(ratio); fitView(); }
  flag.dress(texture(c), way === 'cut' && !art.flag.full);
}

/** Everything on the page that depends on what is being made. */
function words() {
  const fly = flying(), make = chosen('make');
  $('hang').hidden = !fly; $('fits').hidden = make !== 'heart'; $('finish').hidden = make !== 'balloon';
  stage.setAttribute('aria-label', `${NAMED[make]}. Arrow keys turn it, Home resets it.`);
  $('turn').setAttribute('aria-label', `Turn the ${TURNED[make]}`);
  $('let-go').textContent = fly ? 'Let go to fly it' : 'Let go to blow it up';
  if (!art) return;
  const { full, held, soft, sized } = art.flag, way = chosen('clear');
  $('clear').hidden = !fly || full || !held;
  // A heart has no fill color: the art covers it.
  color.parentElement.hidden = make === 'heart' || (fly && (full || (way === 'cut' && !soft)));
  color.value = shade[chosen('make')];
  $('moves').textContent = !fly ? '' : waving() ? ' The flag waves in the GLB. Apps that do not play animation show it as a still wave.' : ' The flag is straight and still in the GLB.';
  const said = fly ? flies[full ? 'full' : way] + (sized ? '' : ' Your SVG has no size, so the flag is sized to the drawing.') : says[make === 'balloon' ? 'fit' : kind()];
  $('status').textContent = `${title(art.name) || art.name}: ${said}`;
  $('dl-name').textContent = downloadLine(title(art.name), make, { flag: chosen('hang'), balloon: chosen('finish'), heart: kind() }[make]);
}

/** Switches between the balloon and the flag, and puts waiting art on. */
function show() {
  speed.x = speed.y = 0;
  if (flying() && !flag) { setUpFlag(); fitView(); }
  const make = chosen('make');
  // The heart and the balloon share one mesh, so going between them always dresses it again.
  if (art && (bare[make] || !flying())) { reset(); dress(); if (make === 'balloon') blowUp(); else if (!flying()) mesh.scale.z = 1; } else words();
  redraw();
}

async function load(file, starter = null) {
  const mine = ++latest;
  $('error').textContent = '';
  try {
    const next = await readArt(file);
    next.flag = await readFlag(file, next);
    if (mine !== latest) return;
    art = next;
    for (const b of starters) b.setAttribute('aria-pressed', String(b.dataset.svg === starter));
    kinds.forEach((k) => { k.checked = k.value === art.kind; });
    clears.forEach((k) => { k.checked = k.value === art.flag.way; });
    shade.heart = art.colors[art.kind]; shade.balloon = FOIL; shade.flag = art.flag.color; bare.heart = bare.balloon = bare.flag = true;
    $('made').hidden = false;
    show();
  } catch (e) {
    if (mine !== latest) return;
    $('error').textContent = e instanceof ArtError ? e.message : 'Something went wrong with this file. Try another SVG.';
    if (!(e instanceof ArtError)) console.error(e);
  }
}

$('file').addEventListener('change', (e) => { const [f] = e.target.files; if (f) load(f); e.target.value = ''; });
$('sample').addEventListener('click', () => load(new File([sample], 'sample.svg', { type: 'image/svg+xml' })));
kinds.forEach((k) => k.addEventListener('change', () => { shade.heart = art.colors[k.value]; dress(); }));
document.querySelectorAll('[name=finish]').forEach((k) => k.addEventListener('change', () => { if (art) dress(); }));
clears.forEach((k) => k.addEventListener('change', dress));
color.addEventListener('input', () => { shade[chosen('make')] = color.value; dress(); });
document.querySelectorAll('[name=make]').forEach((k) => k.addEventListener('change', show));
document.querySelectorAll('[name=hang]').forEach((k) => k.addEventListener('change', () => { words(); redraw(); }));

// The state flags to start from. Each loads like a file the visitor chose.
const STARTERS = { texas, new_mexico: newMexico, colorado, alaska, maryland, arizona, puerto_rico: puertoRico, hawaii };
const starters = [...document.querySelectorAll('[data-svg]')];
const start = (id) => load(new File([STARTERS[id]], `${id}.svg`, { type: 'image/svg+xml' }), id);
for (const b of starters) b.addEventListener('click', () => start(b.dataset.svg));

let over = 0;
const files = (e) => e.dataTransfer?.types.includes('Files');
addEventListener('dragenter', (e) => { if (files(e)) { e.preventDefault(); over++; $('drop').classList.add('on'); } });
addEventListener('dragover', (e) => { if (files(e)) e.preventDefault(); });
addEventListener('dragleave', (e) => { if (files(e) && --over <= 0) { over = 0; $('drop').classList.remove('on'); } });
addEventListener('drop', (e) => {
  if (!files(e)) return;
  e.preventDefault(); over = 0; $('drop').classList.remove('on');
  const list = e.dataTransfer.files;
  if (list.length > 1) { $('error').textContent = 'Drop one SVG at a time.'; return; }
  if (list[0] && mesh) load(list[0]);
});

// ---- the files to keep ----
const save = (blob, name) => {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
};
const keep = (button, make) => button.addEventListener('click', async () => {
  button.disabled = true; $('error').textContent = '';
  try { $('status').textContent = await make(); } catch (e) { $('error').textContent = 'The file could not be made. Close other tabs and try again.'; console.error(e); }
  button.disabled = false; button.focus();
});
keep($('svg'), async () => {
  const make = chosen('make'), name = fileName(art.name, make, 'svg');
  save(new Blob([vector(art, make, kind(), shade[make])], { type: 'image/svg+xml' }), name); return `Downloaded ${name}.`;
});
keep($('glb'), async () => {
  const name = fileName(art.name, chosen('make'), 'glb');
  save(flying() ? await flagGlb(flag, waving(), name.replace(/\.glb$/, '')) : await glb(mesh, art.name), name); return `Downloaded ${name}.`;
});

try { setUp(); } catch (e) {
  console.error(e);
  stage.innerHTML = '<p>This browser cannot show 3D. Turn on hardware acceleration, or try another browser.</p>';
  $('file').disabled = $('sample').disabled = true;
  for (const b of starters) b.disabled = true;
  document.querySelectorAll('[name=make]').forEach((k) => { k.disabled = true; });
}
// "Made with Flagtastic": 120 balloons, a different set of world flags on every load, on one of each flag's
// contrasting colours. Thirty people stand along the bottom; each lets go of three to five balloons, one after another
// over the first four seconds. The balloons are put in when the section is near, so their pictures load only then, and they are
// let go each time it comes into view.
const made = document.querySelector('.show'), sky = made.querySelector('.sky');
const any = (list) => list[Math.floor(Math.random() * list.length)], between = (a, b) => a + Math.random() * (b - a);
function fill() {
  const flags = [...pool].sort(() => Math.random() - 0.5).slice(0, 120);
  const people = Array.from({ length: 30 }, () => ({ x: between(1, 93), at: between(0, 3.6) }));
  sky.replaceChildren(...flags.map((flag) => {
    const who = any(people), b = any(flag.balloons), li = document.createElement('li'), img = new Image();
    li.style.cssText = `--x:${(who.x + between(-1.5, 1.5)).toFixed(1)}%;--d:${(who.at + between(0, 0.25)).toFixed(2)}s;--t:${between(2.6, 4.2).toFixed(2)}s;--s:${between(0.75, 1.15).toFixed(2)};--z:${any([0, 2])};--w:${Math.round(between(-80, 80))}px`;
    img.src = `made/${b.file}`; img.alt = `${flag.name} flag balloon`;
    li.append(img); return li;
  }));
}
new IntersectionObserver(([near], watch) => { if (near.isIntersecting) { fill(); watch.disconnect(); } }, { rootMargin: '800px 0px' }).observe(made);
new IntersectionObserver(([seen]) => {
  if (seen.isIntersecting && sky.childElementCount) { made.style.setProperty('--rise', `${made.offsetHeight}px`); made.classList.add('up'); } else made.classList.remove('up');
}, { threshold: 0.3 }).observe(made);

// The footer: its title turns over when it comes into view, and its forms check their fields. They are not
// connected to a mail or newsletter service yet, so nothing is sent, and they say so.
const foot = document.querySelector('.foot');
new IntersectionObserver(([seen]) => foot.classList.toggle('over', seen.isIntersecting), { threshold: 0.6 }).observe(foot.querySelector('.flip-h'));
for (const form of foot.querySelectorAll('form[data-connect]')) {
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const said = form.querySelector('.said'), fields = [...form.elements].filter((f) => f.willValidate);
    for (const f of fields) f.setAttribute('aria-invalid', String(!f.checkValidity()));
    const wrong = fields.find((f) => !f.checkValidity());
    if (wrong) { said.textContent = wrong.type === 'email' && wrong.value ? 'Please enter a valid email address.' : 'Please fill in every field.'; wrong.focus(); return; }
    said.textContent = 'This form isn’t connected yet, so nothing was sent.';
  });
}

// The page opens on Texas, flying and waving.
if (renderer) {
  for (const [n, v] of [['make', 'flag'], ['hang', 'waving']]) document.querySelector(`[name=${n}][value=${v}]`).checked = true;
  show(); start('texas');
}
