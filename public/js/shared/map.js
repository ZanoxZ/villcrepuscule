// Donnees du monde communes au serveur et au client (aucune dependance graphique).
import { CELL, ROAD_HALF, SIDEWALK, BLOCKS, HALF_MAP } from '../config.js';

export const BLOCK_HALF = CELL / 2 - ROAD_HALF;          // trottoir compris
export const BUILDING_HALF = BLOCK_HALF - SIDEWALK;

export const blockCenter = (i) => -HALF_MAP + CELL * (i + 0.5);

export function addBuildingColliders(colliders) {
  const h = BUILDING_HALF + 0.15;
  for (let i = 0; i < BLOCKS; i++) {
    for (let j = 0; j < BLOCKS; j++) colliders.add(blockCenter(i) - h, blockCenter(j) - h, blockCenter(i) + h, blockCenter(j) + h, 40);
  }
  const edge = HALF_MAP + ROAD_HALF;
  const far = edge + 60;
  colliders.add(-far, edge, far, far, 40);
  colliders.add(-far, -far, far, -edge, 40);
  colliders.add(edge, -far, far, far, 40);
  colliders.add(-far, -far, -edge, far, 40);
}

// Voitures garees : [x, z, cap, couleur]
export const PARKED = [
  [-6.7, -13.5, 0, 0x9a93ad], [-6.7, -20.5, 0, 0x1c2647], [-6.7, 15, 0, 0x7a1f2c],
  [6.7, 19, Math.PI, 0xd8d4e0], [6.7, -30, Math.PI, 0x2b5a62], [20, -6.7, -Math.PI / 2, 0xb5651f],
  [-24, 6.7, Math.PI / 2, 0x3c3550], [70.7, 28, Math.PI, 0x8a2c33], [-70.7, -40, 0, 0x33415f],
  [34, 57.3, -Math.PI / 2, 0x6d6a78], [-40, -70.7, Math.PI / 2, 0x1f4a3a], [57.3, -20, 0, 0x202028],
];

export const SPAWNS = [[-9.6, -15, 0.15], [-9.6, 15, 0], [9.6, -26, 0], [-26, 9.6, 1.57], [26, -9.6, -1.57], [9.6, 40, 3.14], [-40, -9.6, 1.57], [54.4, 20, 0]];

// Feux : axe 0 pour la circulation nord-sud (z), axe 1 pour est-ouest (x). 2 = vert, 1 = orange, 0 = rouge.
export function signalState(time, axis) {
  const t = (time + axis * 10) % 20;
  return t < 8 ? 2 : t < 10 ? 1 : 0;
}

export const WEAPONS = {
  pistol: { name: 'Pistolet', damage: 26, delay: 0.3, clip: 12, reload: 1.1, spread: 0.008, auto: false },
  rifle: { name: "Fusil d'assaut", damage: 15, delay: 0.11, clip: 30, reload: 1.8, spread: 0.022, auto: true },
};
