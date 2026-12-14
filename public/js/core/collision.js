// Collisions 2D (plan XZ) : cercles contre boites alignees, avec index spatial.
const SIZE = 16;

export class Colliders {
  constructor() {
    this.grid = new Map();
    this.boxes = [];
  }

  add(minX, minZ, maxX, maxZ, height = 3) {
    const box = { minX, minZ, maxX, maxZ, height };
    this.boxes.push(box);
    for (let i = Math.floor(minX / SIZE); i <= Math.floor(maxX / SIZE); i++) {
      for (let j = Math.floor(minZ / SIZE); j <= Math.floor(maxZ / SIZE); j++) {
        const key = `${i},${j}`;
        if (!this.grid.has(key)) this.grid.set(key, []);
        this.grid.get(key).push(box);
      }
    }
    return box;
  }

  // Renvoie la correction {x, z} qui sort le cercle des obstacles, ou null.
  resolve(x, z, radius) {
    let px = x;
    let pz = z;
    const near = this.grid.get(`${Math.floor(x / SIZE)},${Math.floor(z / SIZE)}`) || [];
    const around = new Set(near);
    for (const [dx, dz] of [[radius, 0], [-radius, 0], [0, radius], [0, -radius]]) {
      for (const b of this.grid.get(`${Math.floor((x + dx) / SIZE)},${Math.floor((z + dz) / SIZE)}`) || []) around.add(b);
    }
    for (const b of around) {
      const cx = Math.max(b.minX, Math.min(px, b.maxX));
      const cz = Math.max(b.minZ, Math.min(pz, b.maxZ));
      const dx = px - cx;
      const dz = pz - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= radius * radius) continue;
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2);
        px = cx + (dx / d) * radius;
        pz = cz + (dz / d) * radius;
      } else {
        // Centre a l'interieur : sortie par la face la plus proche.
        const exits = [
          [px - b.minX, b.minX - radius, pz],
          [b.maxX - px, b.maxX + radius, pz],
          [pz - b.minZ, px, b.minZ - radius],
          [b.maxZ - pz, px, b.maxZ + radius],
        ].sort((a, c) => a[0] - c[0]);
        [, px, pz] = exits[0];
      }
    }
    return px === x && pz === z ? null : { x: px - x, z: pz - z };
  }

  // Fraction (0..1) du segment a->b libre avant le premier batiment (pour la camera).
  rayFraction(a, b) {
    let best = 1;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    for (const box of this.boxes) {
      if (box.height < 4) continue;
      let t0 = 0;
      let t1 = best;
      for (const [o, d, lo, hi] of [[a.x, dx, box.minX - 0.3, box.maxX + 0.3], [a.z, dz, box.minZ - 0.3, box.maxZ + 0.3]]) {
        if (Math.abs(d) < 1e-6) {
          if (o < lo || o > hi) { t0 = 2; break; }
          continue;
        }
        const u = (lo - o) / d;
        const v = (hi - o) / d;
        t0 = Math.max(t0, Math.min(u, v));
        t1 = Math.min(t1, Math.max(u, v));
      }
      if (t0 < t1) best = t0;
    }
    return best;
  }
}
