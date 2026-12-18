// Copies visuelles des entites distantes, interpolees entre deux instantanes du serveur.
import * as THREE from 'three';
import { Car } from '../entities/car.js';
import { Character } from '../entities/character.js';
import { groundHeight } from '../config.js';
import { labelTexture } from '../world/textures.js';

const DELAY = 0.12;
const lerp = (a, b, t) => a + (b - a) * t;
const angle = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

export class Replicas {
  constructor(scene, colliders) {
    this.scene = scene;
    this.colliders = colliders;
    this.buffer = [];
    this.time = 0;
    this.latest = null;
    this.cars = new Map();
    this.peds = new Map();
    this.cops = new Map();
    this.players = new Map();
  }

  push(snapshot) {
    const index = (list) => new Map(list.map((e) => [e.id, e]));
    this.latest = snapshot;
    this.buffer.push({ t: snapshot.t, p: index(snapshot.p), c: index(snapshot.c), n: index(snapshot.n), o: index(snapshot.o ?? []) });
    if (this.buffer.length > 30) this.buffer.shift();
    // Horloge de rendu recalee en douceur sur celle du serveur.
    if (Math.abs(this.time - (snapshot.t - DELAY)) > 0.5) this.time = snapshot.t - DELAY;
  }

  // Parcourt une famille d'entites avec leur etat interpole.
  each(key, fn) {
    const b = this.buffer.find((s) => s.t >= this.time) ?? this.buffer[this.buffer.length - 1];
    const a = this.buffer[Math.max(0, this.buffer.indexOf(b) - 1)];
    const t = b.t > a.t ? THREE.MathUtils.clamp((this.time - a.t) / (b.t - a.t), 0, 1) : 1;
    for (const [id, next] of b[key]) {
      const prev = a[key].get(id) ?? next;
      // Une reapparition ne doit pas traverser la carte en glissant.
      const jump = Math.hypot(next.x - prev.x, next.z - prev.z) > 8;
      const u = jump ? 1 : t;
      fn(id, { ...next, x: lerp(prev.x, next.x, u), y: lerp(prev.y ?? 0, next.y ?? 0, u), z: lerp(prev.z, next.z, u), yaw: angle(prev.yaw, next.yaw, u) });
    }
  }

  prune(map, key) {
    const last = this.buffer[this.buffer.length - 1];
    for (const [id, view] of map) {
      if (last[key].has(id)) continue;
      view.dispose();
      map.delete(id);
    }
  }

  update(dt, { myId, activeCar, camera }) {
    if (!this.buffer.length) return;
    this.time += dt;
    const near = (o, d) => Math.hypot(o.x - camera.position.x, o.z - camera.position.z) < d;

    this.each('c', (id, s) => {
      let car = this.cars.get(id);
      if (!car) {
        car = new Car(this.scene, this.colliders, s.x, s.z, s.yaw, s.color, { police: s.kind === 'police' });
        car.id = id;
        this.cars.set(id, car);
      }
      car.info = this.latest.c.find((c) => c.id === id) ?? s;
      car.health = s.hp;
      car.setColor(s.wreck ? 0x101012 : s.color);
      if (s.wreck) { car.tailMaterial.emissiveIntensity = 0; car.headMaterial.emissiveIntensity = 0; }
      car.root.visible = near(s, 170);
      car.setShadow(near(s, 45));
      if (car === activeCar) return;                 // ma voiture : physique locale
      car.occupied = !!s.driver || s.kind !== 'parked';
      car.siren = s.siren;
      const local = car.velocity.lengthSq() > 0.05 && s.kind === 'parked' && !s.driver;
      if (local) return;                             // en train d'etre bousculee ici
      car.braking = s.braking;
      car.speed = s.speed;
      car.steer = s.steer;
      car.yaw = s.yaw;
      car.position.x = s.x;
      car.position.z = s.z;
      car.sync(dt);
    });

    this.each('n', (id, s) => {
      let ped = this.peds.get(id);
      if (!ped || ped.look !== s.look) {
        ped?.dispose();
        ped = new Character(this.scene, this.colliders, { look: s.look });
        this.peds.set(id, ped);
      }
      ped.root.visible = near(s, 90);
      ped.dead = s.dead;
      if (!ped.root.visible) return;
      ped.setShadow(near(s, 28));
      ped.position.set(s.x, groundHeight(s.x, s.z), s.z);
      ped.yaw = s.yaw;
      ped.speed = s.speed;
      ped.animate(dt);
      ped.sync();
    });

    this.each('o', (id, s) => {
      let cop = this.cops.get(id);
      if (!cop) {
        cop = new Character(this.scene, this.colliders, { look: 8 });
        cop.equip('pistol');
        this.cops.set(id, cop);
      }
      cop.root.visible = near(s, 110);
      cop.dead = s.dead;
      if (!cop.root.visible) return;
      cop.setShadow(near(s, 30));
      cop.position.set(s.x, groundHeight(s.x, s.z), s.z);
      cop.yaw = s.yaw;
      cop.speed = s.speed;
      cop.aiming = s.aim;
      cop.animate(dt);
      cop.sync();
    });

    this.each('p', (id, s) => {
      if (id === myId) return;
      let other = this.players.get(id);
      if (!other) {
        other = new Character(this.scene, this.colliders, { jacket: s.jacket });
        other.addNameTag(labelTexture(s.name, '#1a1030', '#ffcf8a', 160, 32, 'bold 18px sans-serif'));
        this.players.set(id, other);
      }
      other.setJacket(s.jacket);
      other.root.visible = !s.car;
      other.position.set(s.x, s.y, s.z);
      other.yaw = s.yaw;
      other.speed = s.speed;
      other.airborne = s.air;
      other.dead = s.dead;
      other.aiming = s.aim;
      other.aimPitch = s.pitch;
      other.setHealthBar(s.hp, s.armor);
      if (other.bar) other.bar.sprite.visible = !s.dead;
      if (other.tag) other.tag.visible = !s.dead;
      other.equip(s.weapon);
      other.animate(dt);
      other.sync();
    });

    this.prune(this.cars, 'c');
    this.prune(this.peds, 'n');
    this.prune(this.cops, 'o');
    this.prune(this.players, 'p');
  }
}
