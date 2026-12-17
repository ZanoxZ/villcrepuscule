// Etat d'ambiance partage (nuit, pluie) et materiaux dont l'eclat depend de l'heure.
import * as THREE from 'three';

export const env = { night: 1, rain: 0, wet: 0.6, lightning: 0 };

const glowing = [];

// Un materiau emissif : `day` = part de l'eclat conservee en plein jour (0 = eteint).
export function glow(material, base, day = 0.1) {
  glowing.push({ material, base, day });
  return material;
}

export function applyGlow() {
  for (const g of glowing) g.material.emissiveIntensity = g.base * THREE.MathUtils.lerp(g.day, 1, env.night);
}
