// The files a visitor can keep.
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { camera, light } from './balloon.js';
import { frame, standBack } from './flag-layout.js';
import { flagLight, keepsake } from './flag.js';

/** Draws once on a canvas of its own, at the largest size the device can manage: { blob, width, height }. `build` is given the renderer and gives back [scene, camera]. */
async function shoot(wide, high, build) {
  for (const size of [2600, 2048, 1024]) {
    const width = Math.max(1, Math.round(size * wide)), height = Math.max(1, Math.round(size * high));
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      renderer.setPixelRatio(1); renderer.setSize(width, height, false);
      const gl = renderer.getContext();
      if (gl.drawingBufferWidth !== width || gl.drawingBufferHeight !== height) continue;
      renderer.render(...build(renderer));
      if (gl.isContextLost()) continue;
      const blob = await new Promise((r) => renderer.domElement.toBlob(r, 'image/png'));
      if (blob) return { blob, width, height };
    } catch { /* try the next size down */ } finally { renderer?.dispose(); renderer?.forceContextLoss(); }
  }
  throw new Error('This device could not make the picture. Close other tabs and try again.');
}

/** A square PNG with a clear background, at the angle on screen: { blob, size }. Smaller when the device cannot draw 2,600 px. */
export async function png(mesh) {
  const { blob, width } = await shoot(1, 1, (renderer) => {
    const scene = new THREE.Scene(), copy = new THREE.Mesh(mesh.geometry, mesh.material);
    copy.rotation.copy(mesh.rotation); light(renderer, scene); scene.add(copy);
    return [scene, camera()];
  });
  return { blob, size: width };
}

export async function glb(mesh, name) {
  const copy = new THREE.Mesh(mesh.geometry, mesh.material); copy.name = `${name}-balloon`;
  return new Blob([await new GLTFExporter().parseAsync(copy, { binary: true, maxTextureSize: 2048 })], { type: 'model/gltf-binary' });
}

/** A PNG of the whole flag and pole with a clear background, as they are on screen and trimmed to fit: { blob, width, height }. */
export async function flagPng(flag) {
  const copy = flag.root.clone(true), eye = camera(), points = [], v = new THREE.Vector3();
  eye.position.z = standBack(flag.size, eye.fov, 1); eye.updateMatrixWorld(); copy.updateMatrixWorld(true);
  copy.traverse((m) => {
    const at = m.geometry?.attributes.position;
    for (let i = 0; i < (at?.count ?? 0); i++) { v.fromBufferAttribute(at, i).applyMatrix4(m.matrixWorld).project(eye); points.push([v.x, v.y]); }
  });
  const f = frame(points), long = Math.max(f.w, f.h);
  eye.setViewOffset(2, 2, f.x + 1, f.y + 1, f.w, f.h);
  return shoot(f.w / long, f.h / long, (renderer) => {
    const scene = new THREE.Scene(); flagLight(renderer, scene); scene.add(copy);
    return [scene, eye];
  });
}

/** The pole, the cloth and the art. Waving cloth moves in apps that play animation and is a still wave in the rest. */
export async function flagGlb(flag, waving, name) {
  const { scene, clips, done } = keepsake(flag, waving, name);
  try { return new Blob([await new GLTFExporter().parseAsync(scene, { binary: true, maxTextureSize: 2048, animations: clips })], { type: 'model/gltf-binary' }); } finally { done(); }
}
