// Lampadaires, feux tricolores suspendus, arbres d'automne, feuilles, poubelles et plaques de rue.
import * as THREE from 'three';
import { glow as glowing } from './glow.js';
import { CELL, ROAD_HALF, CURB, HALF_MAP, makeRandom } from '../config.js';
import { leafTexture, labelTexture, glowTexture } from './textures.js';
import { Batch } from './batch.js';
import { signalState } from '../shared/map.js';

export function buildProps(scene, colliders, lights) {
  const rand = makeRandom(99);
  const batch = new Batch();
  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.25, ...extra });
  const pole = mat(0x2b2b3d);
  const yellow = mat(0x9a6b1f);
  const bin = mat(0x5d2634);
  const lid = mat(0x8d8a99, { metalness: 0.6, roughness: 0.35 });
  const bulb = glowing(mat(0x221408, { emissive: 0xffb45e, emissiveIntensity: 4 }), 4, 0.15);
  const trunk = mat(0x3a2630, { metalness: 0 });
  const hydrant = mat(0xb4382f);

  // Feux : deux axes en opposition de phase, materiaux partages pour changer d'etat d'un coup.
  const lamp = (color) => new THREE.MeshStandardMaterial({ color: 0x140a0a, emissive: color, emissiveIntensity: 0.08 });
  const signals = [0, 1].map(() => [lamp(0xff2b2b), lamp(0xffb020), lamp(0x2bff8a)]);

  const halo = glowTexture();
  const additive = (color, opacity) => new THREE.MeshBasicMaterial({ map: halo, color, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const poolMaterial = additive(0xff9a48, 0.3);
  const haloMaterial = new THREE.SpriteMaterial({ map: halo, color: 0xffa04a, opacity: 0.55, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const decals = new THREE.Group();
  const pools = new Batch();

  function streetLamp(x, z, dx, dz) {
    batch.add(pole, new THREE.CylinderGeometry(0.09, 0.16, 6.4, 8), x, 3.2, z);
    const ry = Math.atan2(dx, dz);
    batch.box(pole, 0.1, 0.1, 1.6, x + dx * 0.75, 6.35, z + dz * 0.75, ry);
    const lx = x + dx * 1.55;
    const lz = z + dz * 1.55;
    batch.box(pole, 0.5, 0.18, 0.7, lx, 6.32, lz, ry);
    batch.box(bulb, 0.34, 0.1, 0.48, lx, 6.2, lz, ry);
    const sprite = new THREE.Sprite(haloMaterial);
    sprite.position.set(lx, 6.15, lz);
    sprite.scale.setScalar(2.6);
    scene.add(sprite);
    pools.add(poolMaterial, new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), lx, CURB + 0.02, lz);
    lights.push({ x: lx, y: 5.8, z: lz, color: new THREE.Color(0xffa254), intensity: 70, distance: 19 });
    colliders.add(x - 0.18, z - 0.18, x + 0.18, z + 0.18);
  }

  function signalHead(x, y, z, ry, axis) {
    batch.box(yellow, 0.42, 1.15, 0.36, x, y, z, ry);
    signals[axis].forEach((material, i) => {
      batch.add(material, new THREE.SphereGeometry(0.13, 8, 6), x + Math.sin(ry) * 0.18, y + 0.36 - i * 0.36, z + Math.cos(ry) * 0.18);
    });
  }

  function trafficLight(x, z, sx, sz, name) {
    batch.add(yellow, new THREE.CylinderGeometry(0.13, 0.2, 7.4, 8), x, 3.7, z);
    batch.box(pole, 5.4, 0.14, 0.14, x - sx * 2.7, 6.9, z);
    signalHead(x - sx * 5.2, 6.2, z, sz > 0 ? Math.PI : 0, 0);
    signalHead(x, 4.3, z - sz * 0.32, sx > 0 ? -Math.PI / 2 : Math.PI / 2, 1);
    const plate = new THREE.MeshBasicMaterial({ map: labelTexture(name, '#12664f', '#e9fff6'), color: 0xaaaaaa });
    for (const turn of [0, Math.PI]) {             // deux faces lisibles
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.42), plate);
      sign.position.set(x - sx * 1.0, 5.45, z + (turn ? -0.02 : 0.02));
      sign.rotation.y = turn;
      scene.add(sign);
    }
    colliders.add(x - 0.22, z - 0.22, x + 0.22, z + 0.22);
  }

  function trashCan(x, z) {
    batch.add(bin, new THREE.CylinderGeometry(0.34, 0.28, 0.92, 10), x, CURB + 0.46, z);
    batch.add(lid, new THREE.CylinderGeometry(0.24, 0.37, 0.18, 10), x, CURB + 1.0, z);
    colliders.add(x - 0.4, z - 0.4, x + 0.4, z + 0.4, 1.2);
  }

  const foliage = [[], [], []];
  function tree(x, z) {
    batch.add(trunk, new THREE.CylinderGeometry(0.14, 0.26, 4, 7), x, 2, z);
    batch.add(trunk, new THREE.CylinderGeometry(0.06, 0.1, 2, 5).rotateZ(0.6), x - 0.5, 4.2, z);
    batch.add(trunk, new THREE.CylinderGeometry(0.06, 0.1, 2, 5).rotateZ(-0.6), x + 0.5, 4.2, z);
    const tone = Math.floor(rand() * 3);
    for (let i = 0; i < 70; i++) {
      const a = rand() * Math.PI * 2;
      const b = Math.acos(2 * rand() - 1);
      const r = 0.6 + Math.cbrt(rand()) * 1.6;
      foliage[tone].push([x + r * Math.sin(b) * Math.cos(a), 5.3 + r * Math.cos(b) * 0.8, z + r * Math.sin(b) * Math.sin(a)]);
    }
    colliders.add(x - 0.25, z - 0.25, x + 0.25, z + 0.25);
  }

  const names = ['Riving St', 'Mercer St', 'Laurel St', 'Orchard St'];
  const lines = [];
  for (let k = -3; k <= 3; k++) lines.push(k * CELL);
  const inside = (v) => Math.abs(v) < HALF_MAP + ROAD_HALF;

  // Feux aux carrefours
  for (const x of lines) {
    for (const z of lines) {
      for (const [sx, sz] of [[-1, -1], [1, 1], [-1, 1], [1, -1]]) {
        const px = x + sx * (ROAD_HALF + 0.7);
        const pz = z + sz * (ROAD_HALF + 0.7);
        if (inside(px) && inside(pz) && sx * sz > 0) trafficLight(px, pz, sx, sz, names[Math.abs(Math.round((x + z) / CELL)) % names.length]);
      }
    }
  }

  // Mobilier le long des rues (les deux orientations)
  for (const line of lines) {
    for (let t = -HALF_MAP + 18; t < HALF_MAP; t += 16) {
      const along = ((t + HALF_MAP) % CELL);
      if (along < 14 || along > CELL - 14) continue;
      const slot = Math.round((t + HALF_MAP - 18) / 16);
      for (const side of [-1, 1]) {
        const off = line + side * (ROAD_HALF + 0.8);
        if (!inside(off)) continue;
        for (const vertical of [true, false]) {
          const [x, z] = vertical ? [off, t] : [t, off];
          if ((slot + (side > 0 ? 1 : 0)) % 2 === 0) streetLamp(x, z, vertical ? -side : 0, vertical ? 0 : -side);
          else if (rand() < 0.75) tree(x, z);
        }
      }
    }
    for (const other of lines) {
      for (const side of [-1, 1]) {
        const x = line + side * (ROAD_HALF + 1.2);
        const z = other - 14.5;
        if (inside(x) && inside(z)) trashCan(x, z);
        if (inside(x) && inside(z) && rand() < 0.4) {
          batch.add(hydrant, new THREE.CylinderGeometry(0.17, 0.22, 0.7, 8), x, CURB + 0.35, other + 15);
          batch.add(hydrant, new THREE.SphereGeometry(0.2, 8, 6), x, CURB + 0.72, other + 15);
          colliders.add(x - 0.22, other + 14.8, x + 0.22, other + 15.2, 1);
        }
      }
    }
  }
  // Arbres et poubelle de la vue de depart
  tree(9.2, 17);
  tree(9.4, 24);
  trashCan(-9.0, -7.5);
  streetLamp(8.8, -13, -1, 0);

  // Feuillage instancie : des milliers de petits quads pixelises.
  const card = new THREE.PlaneGeometry(1.15, 1.15);
  const palettes = [['#d9641e', '#b8481c', '#ee8a2a'], ['#e0a422', '#c9841a', '#f0c244'], ['#6f8a3a', '#8c9a35', '#b08a2a']];
  const dummy = new THREE.Object3D();
  foliage.forEach((points, i) => {
    const texture = leafTexture(palettes[i]);
    const material = new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0x3a3a3a, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1 });
    const mesh = new THREE.InstancedMesh(card, material, points.length);
    points.forEach(([x, y, z], n) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(rand() * 3, rand() * 3, rand() * 3);
      dummy.scale.setScalar(0.7 + rand() * 0.6);
      dummy.updateMatrix();
      mesh.setMatrixAt(n, dummy.matrix);
    });
    scene.add(mesh);

    // Feuilles mortes au sol, autour des memes arbres
    const count = Math.floor(points.length / 6);
    const fallen = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.2, 0.2), material, count);
    for (let n = 0; n < count; n++) {
      const [x, , z] = points[n * 6];
      const px = x + (rand() - 0.5) * 5;
      const pz = z + (rand() - 0.5) * 5;
      const onWalk = Math.abs(px - Math.round(px / CELL) * CELL) > ROAD_HALF && Math.abs(pz - Math.round(pz / CELL) * CELL) > ROAD_HALF;
      dummy.position.set(px, (onWalk ? CURB : 0) + 0.015 + rand() * 0.01, pz);
      dummy.rotation.set(-Math.PI / 2, 0, rand() * 6);
      dummy.scale.setScalar(0.6 + rand() * 0.7);
      dummy.updateMatrix();
      fallen.setMatrixAt(n, dummy.matrix);
    }
    decals.add(fallen);
  });

  batch.flush(scene, { cast: true, chunk: 128 });
  pools.flush(decals, { receive: false, chunk: 128 });
  scene.add(decals);

  // Cycle des feux : vert 8 s, orange 2 s, rouge 10 s.
  const INTENSITY = 4;
  return {
    decals,
    update(time) {
      signals.forEach((set, axis) => {
        const state = signalState(time, axis);
        set.forEach((material, i) => { material.emissiveIntensity = i === state ? INTENSITY : 0.08; });
      });
    },
  };
}
