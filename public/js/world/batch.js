// Fusionne les geometries qui partagent un materiau : des milliers d'objets, peu de draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export class Batch {
  constructor() { this.groups = new Map(); }

  add(material, geometry, x = 0, y = 0, z = 0, ry = 0) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    if (!this.groups.has(material)) this.groups.set(material, []);
    this.groups.get(material).push(g);
  }

  box(material, w, h, d, x, y, z, ry = 0) {
    this.add(material, new THREE.BoxGeometry(w, h, d), x, y, z, ry);
  }

  flush(parent, { cast = false, receive = true, chunk = 0 } = {}) {
    for (const [material, list] of this.groups) {
      // Le decoupage en secteurs permet a Three.js d'ignorer ce qui est hors champ.
      const sectors = new Map();
      for (const g of list) {
        g.computeBoundingSphere();
        const c = g.boundingSphere.center;
        const key = chunk ? `${Math.floor(c.x / chunk)},${Math.floor(c.z / chunk)}` : '0';
        if (!sectors.has(key)) sectors.set(key, []);
        sectors.get(key).push(g);
      }
      for (const geometries of sectors.values()) {
        const mesh = new THREE.Mesh(mergeGeometries(geometries), material);
        mesh.castShadow = cast;
        mesh.receiveShadow = receive;
        parent.add(mesh);
      }
    }
    this.groups.clear();
  }
}

// Plan dont les UV repetent une texture tous les `tw` x `th` metres.
export function tiledPlane(w, h, tw, th) {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w / tw), uv.getY(i) * (h / th));
  return g;
}
