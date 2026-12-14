// Constantes partagees par le monde, la physique et le HUD (unites : metres).
export const CELL = 64;          // distance entre deux rues
export const ROAD_HALF = 8;      // demi-largeur d'une rue
export const SIDEWALK = 4;       // largeur d'un trottoir
export const CURB = 0.15;        // hauteur d'une bordure
export const BLOCKS = 6;         // nombre de pates de maisons par cote
export const HALF_MAP = (BLOCKS * CELL) / 2;
export const FOG_COLOR = 0x2c2c58;
export const FOG_DENSITY = 0.0095;

// Generateur pseudo-aleatoire seme : la ville est identique chez tous les joueurs.
export function makeRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Distance au milieu de la rue la plus proche, sur un axe.
export const roadOffset = (v) => Math.abs(v - Math.round(v / CELL) * CELL);

export function groundHeight(x, z) {
  return roadOffset(x) > ROAD_HALF && roadOffset(z) > ROAD_HALF ? CURB : 0;
}
