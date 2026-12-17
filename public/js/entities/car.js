// Berline low-poly et physique arcade : acceleration, freinage, marche arriere, derapage.
import * as THREE from 'three';
import { env } from '../world/glow.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundHeight } from '../config.js';
import { rimTexture, glowTexture } from '../world/textures.js';

const TOP_SPEED = 38;      // m/s (~137 km/h)
const WHEELBASE = 2.8;
const WIDTH = 1.9;

let shared = null;
function sharedAssets() {
  if (shared) return shared;
  // Profil lateral extrude : x = avant/arriere, y = hauteur.
  const extrude = (points, width, bevel) => {
    const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
    return new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 })
      .translate(0, 0, -width / 2).rotateY(-Math.PI / 2);
  };
  const body = extrude([[-2.35, 0.42], [-1.9, 0.34], [1.9, 0.34], [2.36, 0.46], [2.3, 0.8], [1.05, 1.0], [-1.45, 1.03], [-2.32, 0.92]], WIDTH - 0.16, 0.08);
  const glass = extrude([[-1.4, 1.0], [1.02, 0.98], [0.3, 1.5], [-0.82, 1.52]], WIDTH - 0.34, 0.04);
  const top = extrude([[-0.86, 1.51], [0.32, 1.49], [0.16, 1.58], [-0.68, 1.6]], WIDTH - 0.36, 0.05);
  const at = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const merge = (list) => mergeGeometries(list);
  const std = (params) => new THREE.MeshStandardMaterial(params);
  const rim = rimTexture();
  // Une seule matiere par roue : la bande de roulement pointe sur un coin sombre de la texture.
  const wheel = new THREE.CylinderGeometry(0.4, 0.4, 0.3, 14).rotateZ(Math.PI / 2);
  const side = wheel.groups[0];
  const touched = new Set(Array.from(wheel.index.array.slice(side.start, side.start + side.count)));
  for (const i of touched) wheel.attributes.uv.setXY(i, 0.02, 0.02);
  wheel.clearGroups();
  const cap = std({ map: rim, metalness: 0.5, roughness: 0.35, emissiveMap: rim, emissive: 0x222228 });
  shared = {
    body: merge([body, top]),
    glass,
    trim: merge([
      at(WIDTH + 0.02, 0.2, 0.3, 0, 0.47, 2.27), at(WIDTH + 0.02, 0.2, 0.3, 0, 0.47, -2.25),
      at(0.07, 0.56, 0.1, 0.8, 1.25, -0.25), at(0.07, 0.56, 0.1, -0.8, 1.25, -0.25),
      at(0.18, 0.13, 0.24, 1.02, 1.1, 0.82), at(0.18, 0.13, 0.24, -1.02, 1.1, 0.82),
      at(0.8, 0.17, 0.05, 0, 0.66, 2.4),
    ]),
    head: merge([at(0.42, 0.14, 0.08, 0.6, 0.7, 2.38), at(0.42, 0.14, 0.08, -0.6, 0.7, 2.38)]),
    tail: merge([at(0.52, 0.15, 0.08, 0.57, 0.8, -2.41), at(0.52, 0.15, 0.08, -0.57, 0.8, -2.41)]),
    wheel,
    wheelMaterial: cap,
    glassMaterial: std({ color: 0x18203c, roughness: 0.08, metalness: 0.85 }),
    trimMaterial: std({ color: 0x1b1a22, roughness: 0.5, metalness: 0.4 }),
    halo: glowTexture(),
  };
  return shared;
}

export class Car {
  constructor(scene, colliders, x, z, yaw, color, { police = false } = {}) {
    this.scene = scene;
    this.police = police;
    this.siren = false;
    this.health = 100;
    this.colliders = colliders;
    this.position = new THREE.Vector3(x, 0, z);
    this.velocity = new THREE.Vector2();   // (x, z) monde
    this.yaw = yaw;
    this.yawRate = 0;
    this.steer = 0;
    this.speed = 0;
    this.lateral = 0;
    this.occupied = false;
    this.braking = false;
    this.spin = 0;
    this.build(color);
    if (police) this.addSiren();
    scene.add(this.root);
    this.sync(0);
  }

  build(color) {
    const a = sharedAssets();
    this.root = new THREE.Group();
    this.chassis = new THREE.Group();
    this.root.add(this.chassis);
    this.color = color;
    const paint = (this.paint = new THREE.MeshStandardMaterial({ color, roughness: 0.24, metalness: 0.6 }));
    this.headMaterial = new THREE.MeshStandardMaterial({ color: 0x8a8a96, emissive: 0xfff1cc, emissiveIntensity: 0.15 });
    this.tailMaterial = new THREE.MeshStandardMaterial({ color: 0x55080c, emissive: 0xff1a24, emissiveIntensity: 0.7 });
    for (const [geometry, material] of [[a.body, paint], [a.glass, a.glassMaterial], [a.trim, a.trimMaterial], [a.head, this.headMaterial], [a.tail, this.tailMaterial]]) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.chassis.add(mesh);
    }
    this.wheels = [[-0.9, 1.45], [0.9, 1.45], [-0.9, -1.4], [0.9, -1.4]].map(([x, z]) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, 0.4, z);
      const wheel = new THREE.Mesh(a.wheel, a.wheelMaterial);
      wheel.castShadow = true;
      pivot.add(wheel);
      this.root.add(pivot);
      return { pivot, wheel, front: z > 0 };
    });
    this.tailGlow = [-0.57, 0.57].map((x) => {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: a.halo, color: 0xff2030, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }));
      sprite.position.set(x, 0.8, -2.5);
      sprite.scale.setScalar(0.7);
      this.chassis.add(sprite);
      return sprite;
    });
  }

  // Livree de police : portieres blanches et rampe de gyrophares.
  addSiren() {
    const white = new THREE.MeshStandardMaterial({ color: 0xdfe3f0, roughness: 0.3, metalness: 0.3 });
    for (const x of [-0.95, 0.95]) {
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.42, 1.9), white);
      door.position.set(x, 0.68, -0.1);
      this.chassis.add(door);
    }
    this.sirens = [[-0.34, 0xff1830], [0.34, 0x2050ff]].map(([x, color]) => {
      const lamp = new THREE.MeshStandardMaterial({ color: 0x15151c, emissive: color, emissiveIntensity: 0.1 });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.17, 0.3), lamp);
      mesh.position.set(x, 1.69, -0.25);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: sharedAssets().halo, color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      halo.position.set(x, 1.8, -0.25);
      halo.scale.setScalar(3.4);
      this.chassis.add(mesh, halo);
      return { lamp, halo };
    });
  }

  flash(time) {
    this.sirens?.forEach(({ lamp, halo }, i) => {
      const on = this.siren && Math.floor(time * 6) % 2 === i;
      lamp.emissiveIntensity = on ? 6 : 0.1;
      halo.material.opacity = on ? 0.8 : 0;
    });
  }

  setShadow(on) {
    if (this.shadowed === on) return;
    this.shadowed = on;
    this.root.traverse((o) => { if (o.isMesh) o.castShadow = on; });
  }

  dispose() {
    this.scene.remove(this.root);
    // Materiaux propres a cette voiture (les geometries sont partagees).
    const shared = new Set([sharedAssets().glassMaterial, sharedAssets().trimMaterial, sharedAssets().wheelMaterial]);
    this.root.traverse((o) => { if (o.material) [o.material].flat().forEach((m) => { if (!shared.has(m)) m.dispose(); }); });
  }

  setColor(color) {
    if (color === this.color) return;
    this.color = color;
    this.paint.color.setHex(color);
  }

  // Empreinte au sol : trois cercles le long du chassis.
  circles() {
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    return [1.5, 0, -1.5].map((o) => ({ x: this.position.x + fx * o, z: this.position.z + fz * o, r: 1.02, o }));
  }

  update(dt, controls, others) {
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    let forward = this.velocity.x * fx + this.velocity.y * fz;
    let lateral = this.velocity.x * fz - this.velocity.y * fx;   // positif = vers la gauche

    let { throttle = 0, steer = 0, handbrake = false } = controls ?? {};
    if (this.health <= 0) throttle = 0;                 // moteur hors service
    this.braking = handbrake || (throttle < 0 && forward > 0.8) || (throttle > 0 && forward < -0.8);

    if (throttle > 0) {
      forward += (forward < -0.8 ? 24 : 13 * (1 - Math.max(0, forward) / TOP_SPEED)) * dt;
    } else if (throttle < 0) {
      forward -= (forward > 0.8 ? 24 : forward > -11 ? 7 : 0) * dt;
    }
    const drag = (throttle === 0 ? 2.2 : 0.4) + (handbrake ? 7 : 0) + (this.occupied ? 0 : 6);
    forward -= Math.sign(forward) * Math.min(Math.abs(forward), drag * dt);

    // Direction moins vive a haute vitesse.
    const maxSteer = 0.6 / (1 + Math.abs(forward) * 0.055);
    this.steer += (steer * maxSteer - this.steer) * Math.min(1, dt * 7);
    let wantedYaw = (forward / WHEELBASE) * Math.tan(this.steer);
    if (handbrake) wantedYaw *= 1.6;
    this.yawRate += (wantedYaw - this.yawRate) * Math.min(1, dt * (handbrake ? 4 : 10));

    // Adherence laterale : faible au frein a main, la voiture glisse.
    const grip = handbrake && Math.abs(forward) > 6 ? 1.4 : 7.5;
    lateral *= Math.exp(-grip * dt);

    this.velocity.set(fx * forward + fz * lateral, fz * forward - fx * lateral);
    this.yaw += this.yawRate * dt;
    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.y * dt;

    this.collide(others);
    this.speed = this.velocity.x * Math.sin(this.yaw) + this.velocity.y * Math.cos(this.yaw);
    this.lateral = lateral;
    this.sync(dt);
  }

  impact(nx, nz, restitution) {
    const into = this.velocity.x * nx + this.velocity.y * nz;
    if (into >= 0) return 0;
    this.velocity.x -= (1 + restitution) * into * nx;
    this.velocity.y -= (1 + restitution) * into * nz;
    return -into;
  }

  collide(others) {
    for (const c of this.circles()) {
      const push = this.colliders.resolve(c.x, c.z, c.r);
      if (push) {
        const length = Math.hypot(push.x, push.z);
        if (length > 1e-6) {
          this.position.x += push.x;
          this.position.z += push.z;
          const nx = push.x / length;
          const nz = push.z / length;
          const force = this.impact(nx, nz, 0.25);
          // Un choc de l'avant ou de l'arriere fait pivoter la voiture.
          this.yawRate += (Math.cos(this.yaw) * nx - Math.sin(this.yaw) * nz) * c.o * force * 0.04;
        }
      }
      for (const other of others) {
        if (other === this) continue;
        for (const o of other.circles()) {
          const dx = c.x - o.x;
          const dz = c.z - o.z;
          const d = Math.hypot(dx, dz);
          const overlap = c.r + o.r - d;
          if (overlap <= 0 || d < 1e-4) continue;
          const nx = dx / d;
          const nz = dz / d;
          this.position.x += nx * overlap * 0.6;
          this.position.z += nz * overlap * 0.6;
          other.position.x -= nx * overlap * 0.4;
          other.position.z -= nz * overlap * 0.4;
          const force = this.impact(nx, nz, 0.1);
          other.velocity.x -= nx * force * 0.6;
          other.velocity.y -= nz * force * 0.6;
        }
      }
    }
  }

  sync(dt) {
    const y = groundHeight(this.position.x, this.position.z);
    this.position.y += (y - this.position.y) * Math.min(1, dt ? dt * 12 : 1);
    this.root.position.copy(this.position);
    this.root.rotation.y = this.yaw;
    // Roulis et tangage de la caisse
    this.chassis.rotation.z = THREE.MathUtils.clamp(this.yawRate * this.speed * 0.004, -0.06, 0.06);
    this.chassis.rotation.x = THREE.MathUtils.lerp(this.chassis.rotation.x, this.braking && this.speed > 3 ? 0.025 : 0, Math.min(1, dt * 8));
    this.spin += (this.speed / 0.4) * dt;
    for (const w of this.wheels) {
      w.wheel.rotation.x = this.spin;
      if (w.front) w.pivot.rotation.y = this.steer;
    }
    const dark = 0.3 + 0.7 * env.night;     // feux moins eclatants en plein jour
    this.tailMaterial.emissiveIntensity = (this.braking ? 3 : this.occupied ? 1.4 : 0.7) * dark;
    this.headMaterial.emissiveIntensity = (this.occupied ? 4 : 0.15) * dark;
    for (const s of this.tailGlow) {
      s.material.opacity = (this.braking ? 0.65 : this.occupied ? 0.45 : 0.2) * dark;
      s.scale.setScalar(this.braking ? 1.05 : 0.7);
    }
  }
}

// Phares : un seul jeu de projecteurs, rattache a la voiture du joueur.
// Les feux rouges, emissifs, se refletent d'eux-memes sur la chaussee mouillee.
export class CarLights {
  constructor(scene) {
    this.spots = [-0.6, 0.6].map((x) => {
      const spot = new THREE.SpotLight(0xfff0d0, 0, 45, 0.48, 0.55, 1.3);
      spot.userData.x = x;
      scene.add(spot, spot.target);
      return spot;
    });
  }

  update(car) {
    if (!car) {
      for (const s of this.spots) s.intensity = 0;
      return;
    }
    car.root.updateMatrixWorld();
    for (const s of this.spots) {
      car.root.localToWorld(s.position.set(s.userData.x, 0.75, 2.45));
      car.root.localToWorld(s.target.position.set(s.userData.x * 1.6, 0.1, 14));
      s.intensity = 130 * (0.12 + 0.88 * Math.max(env.night, env.rain * 0.8));
    }
  }
}
