// Itineraire (type GPS) le long des rues : Dijkstra sur la grille des carrefours.
import { CELL, BLOCKS, HALF_MAP } from './config.js';

const N = BLOCKS + 1;
const line = (k) => -HALF_MAP + k * CELL;
const clampIndex = (v) => Math.max(0, Math.min(N - 1, Math.round((v + HALF_MAP) / CELL)));
const clampCoord = (v) => Math.max(-HALF_MAP, Math.min(HALF_MAP, v));

// Point de la chaussee le plus proche, avec les deux carrefours qui l'encadrent.
function snap(x, z) {
  const i = clampIndex(x);
  const j = clampIndex(z);
  const dx = Math.abs(x - line(i));
  const dz = Math.abs(z - line(j));
  if (dx <= dz) {
    const pz = clampCoord(z);
    const a = Math.max(0, Math.min(N - 2, Math.floor((pz + HALF_MAP) / CELL)));
    return { x: line(i), z: pz, ends: [[i, a], [i, a + 1]], axis: 'v', fixed: i, a };
  }
  const px = clampCoord(x);
  const a = Math.max(0, Math.min(N - 2, Math.floor((px + HALF_MAP) / CELL)));
  return { x: px, z: line(j), ends: [[a, j], [a + 1, j]], axis: 'h', fixed: j, a };
}

const node = ([i, j]) => ({ x: line(i), z: line(j) });
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function computeRoute(from, to) {
  const s = snap(from.x, from.z);
  const e = snap(to.x, to.z);
  const head = [from, { x: s.x, z: s.z }];
  const tail = [{ x: e.x, z: e.z }, to];
  // Meme troncon de rue : tout droit.
  if (s.axis === e.axis && s.fixed === e.fixed && s.a === e.a) return [...head, ...tail];

  const cost = new Map();
  const previous = new Map();
  const open = [];
  const key = ([i, j]) => i * N + j;
  for (const n of s.ends) {
    cost.set(key(n), gap(s, node(n)));
    open.push(n);
  }
  const done = new Set();
  while (open.length) {
    open.sort((a, b) => cost.get(key(a)) - cost.get(key(b)));
    const current = open.shift();
    if (done.has(key(current))) continue;
    done.add(key(current));
    const [i, j] = current;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const next = [i + di, j + dj];
      if (next[0] < 0 || next[1] < 0 || next[0] >= N || next[1] >= N) continue;
      const total = cost.get(key(current)) + CELL;
      if (total < (cost.get(key(next)) ?? Infinity)) {
        cost.set(key(next), total);
        previous.set(key(next), current);
        open.push(next);
      }
    }
  }
  // Carrefour d'arrivee le moins couteux, trajet final compris.
  const last = e.ends.reduce((best, n) => (cost.get(key(n)) + gap(e, node(n)) < cost.get(key(best)) + gap(e, node(best)) ? n : best));
  const path = [];
  for (let n = last; n; n = previous.get(key(n))) path.unshift(node(n));
  return [...head, ...path, ...tail];
}
