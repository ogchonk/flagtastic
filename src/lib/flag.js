// A cloth flag on a pole. The cloth's points come from flag-layout.js; this turns them into things to draw.
import * as THREE from 'three';
import { light } from './balloon.js';
import { centre, cloth, flagSize } from './flag-layout.js';

export const FLAG_POSE = [0.05, -0.38, 0];
export const LOOP = 2.6;   // seconds for one whole wave

const FRAMES = 24;   // steps of the wave kept in a GLB

const plain = (over) => new THREE.MeshStandardMaterial({ color: 0xe9ebef, roughness: 0.85, metalness: 0, side: THREE.DoubleSide, ...over });

function sheet(size) {
  const { cols, rows } = size, uv = [], idx = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) uv.push(i / cols, 1 - j / rows);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = j * (cols + 1) + i, b = a + cols + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(uv.length / 2 * 3), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** The flag: `root` turns about its middle, and inside it `body` stands with the foot of the pole on 0. */
export function makeFlag() {
  const root = new THREE.Group(), body = new THREE.Group();
  const part = (name, material) => { const m = new THREE.Mesh(new THREE.BufferGeometry(), material); m.name = name; m.castShadow = m.receiveShadow = true; body.add(m); return m; };
  const pole = part('pole', new THREE.MeshStandardMaterial({ color: 0xd3d7de, roughness: 0.32, metalness: 0.75 }));
  const knob = part('knob', new THREE.MeshStandardMaterial({ color: 0xf2bf45, roughness: 0.3, metalness: 0.55 }));
  const sleeve = part('sleeve', plain({ color: 0xf4f2ec })), sail = part('cloth', plain());
  sail.frustumCulled = false;   // its points move, so a box worked out once would be wrong
  root.add(body); root.rotation.set(...FLAG_POSE);

  const flag = {
    root, body, sail, size: null, ratio: 0,
    /** Cuts new cloth and a pole for art of this shape. */
    fit(ratio) {
      const s = flag.size = flagSize(flag.ratio = ratio);
      const swap = (mesh, geometry) => { mesh.geometry.dispose(); mesh.geometry = geometry; };
      swap(pole, new THREE.CylinderGeometry(s.r, s.r, s.pole, 32).translate(0, s.pole / 2, 0));
      swap(knob, new THREE.SphereGeometry(s.knob, 32, 20).translate(0, s.pole + s.knob * 0.85, 0));
      swap(sleeve, new THREE.CylinderGeometry(s.sleeve, s.sleeve, s.h, 32, 1, true).translate(0, s.low + s.h / 2, 0));
      swap(sail, sheet(s));
      body.position.set(...centre(s).map((v) => -v));
    },
    /** Puts art on the cloth. `cut` leaves out the clear parts of the art. */
    dress(map, cut) {
      const old = sail.material;
      sail.material = plain({ color: 0xffffff, map, ...(cut && { alphaTest: 0.5, alphaToCoverage: true, premultipliedAlpha: true }) });
      old.map?.dispose(); old.dispose();
    },
    /** Hangs the cloth: see `cloth` in flag-layout.js. */
    hang(phase, stir) {
      const at = sail.geometry.attributes.position;
      cloth(flag.size, phase, stir, at.array); at.needsUpdate = true;
      sail.geometry.computeVertexNormals();
    },
  };
  flag.fit(1.5);
  return flag;
}

/** The same studio as the balloon, with the lamp to one side so that the folds show, and with shadows. */
export function flagLight(renderer, scene) {
  const lamp = light(renderer, scene);
  scene.environmentIntensity = 0.42;
  lamp.intensity = 3.4; lamp.position.set(-6.5, 4.5, 5);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  lamp.castShadow = true; lamp.shadow.mapSize.set(2048, 2048); lamp.shadow.radius = 4;
  Object.assign(lamp.shadow.camera, { left: -1.6, right: 1.6, top: 1.6, bottom: -1.6, near: 4, far: 13 });
  // No offset along the normal: on the back of the cloth it would push the wrong way and put the whole side in shadow.
  lamp.shadow.bias = -0.004;
}

/** The flag as a thing to save, standing on 0. Waving cloth carries one whole wave as an animation that repeats: { scene, clips }. */
export function keepsake(flag, waving, name) {
  const scene = flag.body.clone(true), sail = scene.getObjectByName('cloth'), g = sail.geometry.clone(), clips = [];
  scene.position.set(0, 0, 0); scene.name = name; sail.geometry = g;
  const pose = (phase) => {
    const p = new THREE.BufferGeometry(); p.setIndex(g.index);
    p.setAttribute('position', new THREE.BufferAttribute(cloth(flag.size, phase, waving ? 1 : 0), 3)); p.computeVertexNormals();
    return p.attributes;
  };
  const rest = pose(0); g.setAttribute('position', rest.position); g.setAttribute('normal', rest.normal);
  if (waving) {
    const steps = Array.from({ length: FRAMES - 1 }, (_, i) => pose((i + 1) / FRAMES));
    g.morphAttributes = { position: steps.map((s) => s.position), normal: steps.map((s) => s.normal) };
    sail.updateMorphTargets();
    const times = Array.from({ length: FRAMES + 1 }, (_, i) => i / FRAMES * LOOP);
    const weights = times.flatMap((_, t) => steps.map((_, i) => Number(i === t - 1)));
    clips.push(new THREE.AnimationClip('Wave', LOOP, [new THREE.NumberKeyframeTrack('cloth.morphTargetInfluences', times, weights)]));
  }
  return { scene, clips, done: () => g.dispose() };
}
