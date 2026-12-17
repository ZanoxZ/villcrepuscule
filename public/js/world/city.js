// Immeubles, vitrines et trottoirs.
import * as THREE from 'three';
import { glow as glowing } from './glow.js';
import { CELL, ROAD_HALF, SIDEWALK, CURB, BLOCKS, HALF_MAP, makeRandom } from '../config.js';
import { facadeTextures, shopTexture, sidewalkTexture, friezeTexture } from './textures.js';
import { Batch, tiledPlane } from './batch.js';
import { addBuildingColliders } from '../shared/map.js';

const STYLES = [
  { brick: true, mortar: '#3b2a3a', colors: ['#8a4a50', '#7b3f49', '#955556', '#6f3a48'], trim: '#a78a93' },
  { brick: false, mortar: '#4a4266', colors: ['#6e628c', '#665a84', '#766a94'], trim: '#8f86ac' },
  { brick: true, mortar: '#2c2438', colors: ['#5d4358', '#543b52', '#684a5c'], trim: '#81687c' },
  { brick: false, mortar: '#40445f', colors: ['#565d7e', '#4f5676', '#5e6587'], trim: '#8b93b3' },
];

const SHOPS = [
  { name: 'CABARET  DANCE', band: '#8f1f2e', text: '#ffd98a', wall: '#5a2634', font: 'bold italic' },
  { name: 'Atelier', band: '#2b2a4a', text: '#ffe6b8', wall: '#3a3558', font: 'italic' },
  { name: 'BISTRO', band: '#1f4a45', text: '#ffd27a', wall: '#2f4a4c', font: 'bold' },
  { name: 'GROCERY', band: '#2e5a37', text: '#f4f0c0', wall: '#3b4a3c', font: 'bold' },
  { name: 'LE JAZZ', band: '#4a1e52', text: '#ff8be0', wall: '#3d2448', font: 'bold italic' },
  { name: 'ROLLER CLUB', band: '#14365c', text: '#7ff5ff', wall: '#2a3356', font: 'bold', poster: 'LOCATION' },
  { name: 'DISQUES  OCTAVE', band: '#7a4a12', text: '#fff0c8', wall: '#4d3426', font: 'bold' },
  { name: 'STUDIO DE DANSE', band: '#6a1f55', text: '#ffc4ec', wall: '#47263f', font: 'italic' },
  { name: 'CAFÉ  LUNA', band: '#512c1e', text: '#ffcf7d', wall: '#4a302c', font: 'italic' },
];

export function buildCity(scene, colliders, lights) {
  const rand = makeRandom(2026);
  const batch = new Batch();

  const facades = STYLES.map((style) => {
    const { map, glow } = facadeTextures(style);
    return glowing(new THREE.MeshStandardMaterial({ map, emissiveMap: glow, emissive: 0xffffff, emissiveIntensity: 1.15, roughness: 0.85 }), 1.15, 0.12);
  });
  const shops = SHOPS.map((shop) => {
    const { map, glow } = shopTexture(shop);
    return {
      color: new THREE.Color(shop.text),
      front: glowing(new THREE.MeshStandardMaterial({ map, emissiveMap: glow, emissive: 0xffffff, emissiveIntensity: 0.8, roughness: 0.5 }), 0.8, 0.3),
      awning: new THREE.MeshStandardMaterial({ color: shop.band, roughness: 0.8 }),
    };
  });
  const roof = new THREE.MeshStandardMaterial({ color: 0x241f38, roughness: 1 });
  const stone = new THREE.MeshStandardMaterial({ color: 0x776a86, roughness: 0.8 });

  const paving = sidewalkTexture();
  const walk = new THREE.MeshStandardMaterial({ map: paving, roughness: 0.36, metalness: 0.12 });
  const frieze = new THREE.MeshStandardMaterial({ map: friezeTexture(), roughness: 0.45 });

  const half = CELL / 2 - ROAD_HALF;      // demi-cote d'un pate de maisons, trottoir compris
  const inner = half - SIDEWALK;          // demi-cote bati
  let shopIndex = 0;

  // Les 4 faces : normale (nx,nz) et rotation d'un plan tourne vers l'exterieur.
  const SIDES = [[0, 1, 0], [1, 0, Math.PI / 2], [0, -1, Math.PI], [-1, 0, -Math.PI / 2]];

  function building(cx, cz, size, height, streetSides) {
    const material = facades[Math.floor(rand() * facades.length)];
    const ground = 4.2;
    const s = size / 2;
    for (const [nx, nz, ry] of SIDES) {
      const x = cx + nx * s;
      const z = cz + nz * s;
      batch.add(material, tiledPlane(size, height - ground, 12, 12.8), x, ground + (height - ground) / 2, z, ry);
      const street = streetSides.some(([a, b]) => a === nx && b === nz);
      if (!street) {
        batch.add(material, tiledPlane(size, ground, 12, 12.8), x, ground / 2, z, ry);
        continue;
      }
      for (const offset of [-s / 2, s / 2]) {
        const ox = x + nz * offset;
        const oz = z - nx * offset;
        // Le pate situe a l'angle de depart recoit le cabaret, visible des l'apparition.
        const hero = Math.abs(ox - 12) < 1 && Math.abs(oz + 17) < 7;
        const shop = hero ? shops[0] : shops[1 + (shopIndex++ % (shops.length - 1))];
        batch.add(shop.front, new THREE.PlaneGeometry(s, ground), ox, ground / 2, oz, ry);
        batch.box(shop.awning, s - 0.6, 0.18, 1.1, ox + nx * 0.5, 3.0 + 0.0, oz + nz * 0.5, ry);
        lights.push({ x: ox + nx * 2.2, y: 2.6, z: oz + nz * 2.2, color: shop.color, intensity: 9, distance: 12 });
      }
      // Corniches et pilastres
      batch.box(stone, size + 0.3, 0.35, 0.45, x, ground + 0.1, z, ry);
      batch.box(stone, size + 0.5, 0.5, 0.7, x, height, z, ry);
      for (const offset of [-s, 0, s]) batch.box(stone, 0.45, height, 0.3, x + nz * offset, height / 2, z - nx * offset, ry);
    }
    batch.add(roof, new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), cx, height, cz);
    batch.box(roof, 3 + rand() * 3, 1.5 + rand() * 2, 3 + rand() * 3, cx + (rand() - 0.5) * 8, height + 1, cz + (rand() - 0.5) * 8);
  }

  for (let i = 0; i < BLOCKS; i++) {
    for (let j = 0; j < BLOCKS; j++) {
      const bx = -HALF_MAP + CELL * (i + 0.5);
      const bz = -HALF_MAP + CELL * (j + 0.5);

      // Trottoir sureleve
      const top = tiledPlane(half * 2, half * 2, 4, 4).rotateX(-Math.PI / 2);
      batch.add(walk, top, bx, CURB, bz);
      for (const [nx, nz, ry] of SIDES) {
        batch.add(stone, new THREE.PlaneGeometry(half * 2, CURB), bx + nx * half, CURB / 2, bz + nz * half, ry);
        const strip = tiledPlane(half * 2 - 5, 0.55, 1.1, 0.55).rotateX(-Math.PI / 2);
        batch.add(frieze, strip, bx + nx * (half - 2.5), CURB + 0.006, bz + nz * (half - 2.5), ry);
      }

      const lot = inner / 2;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const nearSpawn = Math.abs(bx) < 40 && Math.abs(bz) < 40;
          const height = 13 + Math.floor(rand() * 5) * 3.2 + (!nearSpawn && rand() < 0.15 ? 19.2 : 0);
          building(bx + sx * lot, bz + sz * lot, inner, height, [[sx, 0], [0, sz]]);
        }
      }
    }
  }

  // Ceinture d'immeubles qui ferme l'horizon et limite la carte.
  const edge = HALF_MAP + ROAD_HALF;
  for (let t = -edge - 20; t < edge + 20; t += 24) {
    for (const [x, z, sx, sz] of [[t + 12, edge + 12, 0, -1], [t + 12, -edge - 12, 0, 1], [edge + 12, t + 12, -1, 0], [-edge - 12, t + 12, 1, 0]]) {
      building(x, z, 24, 22 + Math.floor(rand() * 7) * 3.2, [[sx, sz]]);
    }
  }
  addBuildingColliders(colliders);

  batch.flush(scene, { chunk: 128 });
}
