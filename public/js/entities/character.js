// Personnage articule low-poly : un maillage par membre (couleurs par sommet) et animations procedurales.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundHeight } from '../config.js';

// Les deux dernieres vestes s'achetent a la boutique.
export const JACKETS = [0x23305c, 0x7a2440, 0x1f5a52, 0x2a2a30, 0xa4601c, 0xd4a017, 0xe6e4ee];

const LOOKS = [
  [0x5a4a78, 0xc98d6b, 0x2b2b38, 0x2a1a14], [0x8a5a34, 0x7a4a34, 0x3b3f55, 0x141014], [0x2f6a62, 0xe0ac8a, 0x25304e, 0x8a5a2a], [0x963d48, 0xb57556, 0x30303a, 0x181216],
  [0x6d6d80, 0xf0c4a4, 0x44352e, 0xc99a4a], [0x35507e, 0x8c5840, 0x202028, 0x0f0c10], [0xb08a3a, 0xd49a76, 0x34426e, 0x3a2418], [0x4a2f55, 0x6b4030, 0x52525e, 0x1d1218],
  [0x1b2a55, 0xc98d6b, 0x10173a, 0x12100f],   // uniforme de police (look 8)
];

const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
material.onBeforeCompile = (shader) => {
  // Leger auto-eclairage pour que les silhouettes restent lisibles de nuit.
  shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.1;');
};
const cache = new Map();

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const limb = (r1, r2, length) => new THREE.CylinderGeometry(r1, r2, length, 7).translate(0, -length / 2, 0);

function paint(geometry, color, x = 0, y = 0, z = 0, rx = 0) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  if (rx) g.rotateX(rx);
  g.translate(x, y, z);
  g.deleteAttribute('uv');
  const c = new THREE.Color(color);
  const colors = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

// Geometries partagees entre tous les personnages de meme tenue.
// `hero` : capuche, eclair et baskets rouges, reserves aux joueurs.
function bodyParts(jacket, skin, jeans, hair, hero) {
  const key = [jacket, skin, jeans, hair, hero].join();
  if (cache.has(key)) return cache.get(key);
  const accent = hero ? 0xe0452f : 0x2a2730;
  const white = 0xd9d6e0;
  const bolt = new THREE.Shape([[0.02, 0.11], [-0.07, -0.01], [-0.01, -0.01], [-0.03, -0.11], [0.08, 0.03], [0.02, 0.03], [0.05, 0.11]].map(([x, y]) => new THREE.Vector2(x, y)));
  const parts = {
    hips: mergeGeometries([paint(box(0.32, 0.18, 0.2), jeans)]),
    torso: mergeGeometries([
      paint(new THREE.CylinderGeometry(0.24, 0.2, 0.56, 8).scale(1, 1, 0.66), jacket, 0, 0.28, 0),
      ...(hero ? [
        paint(box(0.3, 0.2, 0.12), accent, 0, 0.5, -0.15, 0.35),
        paint(new THREE.ShapeGeometry(bolt).rotateY(Math.PI), 0x9ff0ff, 0, 0.26, -0.168),
      ] : []),
    ]),
    head: mergeGeometries([
      paint(new THREE.CylinderGeometry(0.06, 0.07, 0.12, 8), skin, 0, -0.04, 0),
      paint(new THREE.SphereGeometry(0.15, 9, 7), skin, 0, 0.12, 0),
      paint(new THREE.SphereGeometry(0.165, 9, 7, 0, Math.PI * 2, 0, Math.PI * 0.62).rotateX(-0.45), hair, 0, 0.14, -0.015),
      paint(new THREE.IcosahedronGeometry(0.1, 0), hair, 0, 0.29, -0.07),
      paint(box(0.03, 0.022, 0.01), 0x150c10, -0.055, 0.13, 0.148),
      paint(box(0.03, 0.022, 0.01), 0x150c10, 0.055, 0.13, 0.148),
    ]),
    upperArm: mergeGeometries([paint(limb(0.075, 0.062, 0.3), jacket)]),
    foreArm: mergeGeometries([paint(limb(0.06, 0.045, 0.27), jacket), paint(box(0.07, 0.11, 0.06), skin, 0, -0.32, 0)]),
    thigh: mergeGeometries([paint(limb(0.095, 0.07, 0.42), jeans)]),
    shin: mergeGeometries([paint(limb(0.07, 0.055, 0.38), jeans), paint(box(0.14, 0.11, 0.28), accent, 0, -0.415, 0.05), paint(box(0.15, 0.035, 0.29), white, 0, -0.465, 0.05)]),
  };
  cache.set(key, parts);
  return parts;
}

const gunMaterial = new THREE.MeshStandardMaterial({ color: 0x17161c, roughness: 0.35, metalness: 0.8 });
let guns = null;
function gunGeometries() {
  // L'arme prolonge l'avant-bras (axe -Y).
  guns ??= {
    pistol: mergeGeometries([box(0.05, 0.24, 0.07).translate(0, -0.42, 0.02), box(0.045, 0.06, 0.13).translate(0, -0.34, -0.02)]),
    rifle: mergeGeometries([box(0.07, 0.5, 0.11).translate(0, -0.45, 0.03), box(0.035, 0.32, 0.035).translate(0, -0.85, 0.05), box(0.05, 0.08, 0.2).translate(0, -0.42, -0.09), box(0.06, 0.18, 0.08).translate(0, -0.14, 0.02)]),
  };
  return guns;
}

export class Character {
  constructor(scene, colliders, { jacket = 0, look = null } = {}) {
    this.scene = scene;
    this.colliders = colliders;
    this.position = new THREE.Vector3(-9.6, 0.15, -15);
    this.yaw = 0.15;
    this.velocityY = 0;
    this.speed = 0;
    this.phase = Math.random() * 6;
    this.airborne = false;
    this.aiming = false;
    this.aimPitch = 0;
    this.weapon = null;
    this.dead = false;
    this.fall = 0;
    this.look = look;
    this.jacketIndex = jacket;
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    this.build();
    scene.add(this.root);
    this.sync();
  }

  palette() {
    return this.look === null ? [JACKETS[this.jacketIndex % JACKETS.length], 0x9a5f43, 0x34426e, 0x1d1218] : LOOKS[this.look % LOOKS.length];
  }

  build() {
    const parts = bodyParts(...this.palette(), this.look === null);
    this.meshes = [];
    const part = (parent, name) => {
      const mesh = new THREE.Mesh(parts[name], material);
      mesh.userData.part = name;
      mesh.castShadow = true;
      parent.add(mesh);
      this.meshes.push(mesh);
      return mesh;
    };
    const joint = (parent, x, y, z) => {
      const g = new THREE.Group();
      g.position.set(x, y, z);
      parent.add(g);
      return g;
    };
    this.hips = joint(this.body, 0, 0.93, 0);
    part(this.hips, 'hips');
    this.torso = joint(this.hips, 0, 0.06, 0);
    part(this.torso, 'torso');
    this.head = joint(this.torso, 0, 0.64, 0);
    part(this.head, 'head');
    // Le personnage regarde vers +Z : son bras droit est du cote -X.
    this.arms = [-1, 1].map((side) => {
      const shoulder = joint(this.torso, side * 0.27, 0.5, 0);
      part(shoulder, 'upperArm');
      const elbow = joint(shoulder, 0, -0.3, 0);
      part(elbow, 'foreArm');
      shoulder.rotation.z = side * 0.09;
      return { shoulder, elbow, side };
    });
    this.legs = [-1, 1].map((side) => {
      const hip = joint(this.hips, side * 0.11, -0.04, 0);
      part(hip, 'thigh');
      const knee = joint(hip, 0, -0.42, 0);
      part(knee, 'shin');
      return { hip, knee };
    });
    this.gun = new THREE.Mesh(gunGeometries().pistol, gunMaterial);
    this.gun.visible = false;
    this.arms[0].elbow.add(this.gun);
  }

  setJacket(index) {
    if (index === this.jacketIndex) return;
    this.jacketIndex = index;
    const parts = bodyParts(...this.palette(), this.look === null);
    for (const mesh of this.meshes) mesh.geometry = parts[mesh.userData.part];
  }

  nextJacket(owned = []) {
    const allowed = [0, 1, 2, 3, 4, ...(owned.includes('gold') ? [5] : []), ...(owned.includes('white') ? [6] : [])];
    this.setJacket(allowed[(allowed.indexOf(this.jacketIndex) + 1) % allowed.length]);
  }

  equip(weapon) {
    this.weapon = weapon;
    this.gun.visible = !!weapon;
    if (weapon) this.gun.geometry = gunGeometries()[weapon];
  }

  addNameTag(texture) {
    this.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthWrite: false }));
    this.tag.scale.set(1.2, 0.24, 1);
    this.tag.position.y = 2.2;
    this.root.add(this.tag);
  }

  // Barre de vie (et armure) au-dessus de la tete, redessinee seulement quand elle change.
  setHealthBar(hp, armor = 0) {
    if (!this.bar) {
      const canvas = document.createElement('canvas');
      canvas.width = 64;
      canvas.height = 10;
      const texture = new THREE.CanvasTexture(canvas);
      texture.magFilter = THREE.NearestFilter;
      texture.minFilter = THREE.NearestFilter;
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthWrite: false }));
      sprite.scale.set(1.1, 0.17, 1);
      sprite.position.y = 2.02;
      this.root.add(sprite);
      this.bar = { canvas, texture, sprite, key: '' };
    }
    const key = `${Math.round(hp)}|${Math.round(armor)}`;
    if (key === this.bar.key) return;
    this.bar.key = key;
    const g = this.bar.canvas.getContext('2d');
    g.clearRect(0, 0, 64, 10);
    g.fillStyle = '#0c0a14';
    g.fillRect(0, 0, 64, 10);
    const ratio = Math.max(0, Math.min(1, hp / 100));
    g.fillStyle = ratio > 0.5 ? '#5be37d' : ratio > 0.25 ? '#ffb347' : '#ff4a55';
    g.fillRect(1, 1, Math.round(62 * ratio), armor > 0 ? 5 : 8);
    if (armor > 0) {
      g.fillStyle = '#6ab7ff';
      g.fillRect(1, 6, Math.round(62 * Math.min(1, armor / 100)), 3);
    }
    this.bar.texture.needsUpdate = true;
  }

  setShadow(on) { for (const mesh of this.meshes) mesh.castShadow = on; }

  dispose() {
    this.scene.remove(this.root);
    this.tag?.material.map.dispose();
    this.tag?.material.dispose();
    if (this.bar) { this.bar.texture.dispose(); this.bar.sprite.material.dispose(); }
  }

  // Deplacement du joueur local. `aim` = vise ou tire : le corps suit la camera.
  update(dt, input, cameraYaw, cars, aim = false) {
    const f = input.axisForward();
    const l = input.axisLeft();
    const moving = f !== 0 || l !== 0;
    const sprint = !aim && input.down('ShiftLeft', 'ShiftRight');
    const wanted = moving ? (aim ? 2.1 : sprint ? 6.8 : 2.6) : 0;
    this.speed += (wanted - this.speed) * Math.min(1, dt * 10);
    if (moving) this.heading = cameraYaw + Math.atan2(l, f);

    const facing = aim ? cameraYaw : moving ? this.heading : this.yaw;
    const delta = Math.atan2(Math.sin(facing - this.yaw), Math.cos(facing - this.yaw));
    this.yaw += delta * Math.min(1, dt * (aim ? 22 : 12));
    const travel = aim ? this.heading ?? this.yaw : this.yaw;
    this.position.x += Math.sin(travel) * this.speed * dt;
    this.position.z += Math.cos(travel) * this.speed * dt;

    const push = this.colliders.resolve(this.position.x, this.position.z, 0.32);
    if (push) { this.position.x += push.x; this.position.z += push.z; }
    for (const car of cars) {
      for (const c of car.circles()) {
        const dx = this.position.x - c.x;
        const dz = this.position.z - c.z;
        const d = Math.hypot(dx, dz);
        const min = c.r + 0.3;
        if (d < min && d > 1e-4) {
          this.position.x = c.x + (dx / d) * min;
          this.position.z = c.z + (dz / d) * min;
        }
      }
    }

    const floor = groundHeight(this.position.x, this.position.z);
    if (input.hit('Space') && !this.airborne) {
      this.velocityY = 4.6;
      this.airborne = true;
    }
    if (this.airborne) {
      this.velocityY -= 13 * dt;
      this.position.y += this.velocityY * dt;
      if (this.position.y <= floor) { this.position.y = floor; this.airborne = false; }
    } else {
      this.position.y += (floor - this.position.y) * Math.min(1, dt * 18);
    }
    this.aiming = aim;
    this.animate(dt);
    this.sync();
  }

  animate(dt) {
    this.fall = THREE.MathUtils.clamp(this.fall + (this.dead ? dt * 3 : -dt * 20), 0, 1);
    this.body.rotation.x = -this.fall * Math.PI / 2;
    this.body.position.y = this.fall * 0.16;

    const run = THREE.MathUtils.clamp((this.speed - 2.6) / 4.2, 0, 1);
    const amount = this.dead ? 0 : Math.min(1, this.speed / 1.5);
    this.phase += dt * (this.speed > 0.1 ? 3.2 + this.speed * 1.25 : 1.8);
    const s = Math.sin(this.phase);
    const swing = (0.5 + run * 0.45) * amount;

    this.legs.forEach((leg, i) => {
      const v = i ? -s : s;
      const lift = Math.max(0, Math.cos(this.phase + (i ? Math.PI : 0)));
      leg.hip.rotation.x = this.airborne ? (i ? -0.7 : 0.2) : v * swing;
      leg.knee.rotation.x = this.airborne ? 1.0 : lift * (0.9 + run * 0.9) * amount;
    });
    this.arms.forEach((arm, i) => {
      const v = i ? s : -s;
      arm.shoulder.rotation.x = this.airborne ? -0.9 : v * swing * 0.9;
      arm.shoulder.rotation.z = arm.side * 0.09;
      arm.elbow.rotation.x = -(0.12 + run * 1.2);
    });
    if (this.aiming && this.weapon) {
      // Bras droit tendu vers la cible, main gauche en soutien.
      const [right, left] = this.arms;
      right.shoulder.rotation.set(-Math.PI / 2 + this.aimPitch, 0, -0.22);
      right.elbow.rotation.x = 0;
      left.shoulder.rotation.set(-1.25 + this.aimPitch, 0, -0.62);
      left.elbow.rotation.x = -0.35;
    }
    const breathe = Math.sin(this.phase) * 0.008 * (1 - amount);
    this.hips.position.y = 0.93 + Math.abs(Math.cos(this.phase)) * 0.05 * amount + breathe;
    this.torso.rotation.x = run * 0.28 + amount * 0.04;
    this.torso.rotation.y = this.aiming ? 0 : s * 0.08 * amount;
  }

  sync() {
    this.root.position.copy(this.position);
    this.root.rotation.y = this.yaw;
  }
}
