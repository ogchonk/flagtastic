// A foil balloon: two sheets welded at the edge and blown up.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { MIDDLE as C, outline } from './heart.js';

export function shape(fine = 2) {
  const rim = outline(fine), R = 22 * fine, N = rim.length, pos = [], uv = [], idx = [];
  for (const side of [1, -1]) {
    const base = pos.length / 3;
    for (let r = 0; r <= R; r++) for (let i = 0; i < N; i++) {
      const t = Math.sin((r / R) * Math.PI / 2), x = C[0] + (rim[i][0] - C[0]) * t, y = C[1] + (rim[i][1] - C[1]) * t;
      // Full in the middle, pinched at the seam, with the small puckers foil makes along a weld.
      const pucker = Math.sin((i / fine) * 2.1) * 0.05 * t ** 10 * (1 - t ** 60);
      const z = (0.62 * Math.sqrt(Math.max(0, 1 - t ** 2.6)) + pucker) * side;
      pos.push((x - 600) / 600, (600 - y) / 600, z); uv.push(side > 0 ? x / 1200 : 1 - x / 1200, 1 - y / 1260);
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

export const foil = (map) => new THREE.MeshPhysicalMaterial({ map, roughness: 0.24, metalness: 0.12, clearcoat: 1, clearcoatRoughness: 0.08 });
/** The balloon before any art is on it. */
export const blank = () => new THREE.MeshPhysicalMaterial({ color: 0xd9dce4, roughness: 0.22, metalness: 0.85, clearcoat: 1, clearcoatRoughness: 0.08 });

export function texture(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16;
  return t;
}

/** The studio the foil reflects. Gives back its one lamp. */
export function light(renderer, scene) {
  renderer.toneMapping = THREE.NeutralToneMapping;
  const make = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment();
  scene.environment = make.fromScene(room, 0.03).texture; scene.environmentIntensity = 0.85;
  room.dispose(); make.dispose();
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(-4, 7, 9); scene.add(key);
  return key;
}

export const camera = () => { const c = new THREE.PerspectiveCamera(24, 1, 0.1, 50); c.position.z = 5.05; return c; };
export const POSE = [0.06, -0.3, 0.05];
/** Rubber, for the matte balloon: soft light, no mirror. */
export const matte = (map) => new THREE.MeshPhysicalMaterial({ map, roughness: 0.62, metalness: 0, clearcoat: 0.25, clearcoatRoughness: 0.5, sheen: 0.3, sheenRoughness: 0.6 });
/** The balloon's foil colour, before the visitor picks another. */
export const FOIL = '#d9dce4';
/** Shiny foil: the bare foil is metal and the printed art is not, so the art keeps its colours. */
export function metalFoil(map, where) {
  const metal = new THREE.CanvasTexture(where); metal.anisotropy = 16;
  return new THREE.MeshPhysicalMaterial({ map, metalnessMap: metal, metalness: 0.85, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08 });
}
