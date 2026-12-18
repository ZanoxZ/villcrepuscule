// Simulation autoritaire : trafic, pietons, police, tirs, sante et niveau de recherche.
// Elle tourne sur le serveur en multijoueur, ou dans le navigateur en solo.
import { CELL, ROAD_HALF, HALF_MAP, BLOCKS } from '../config.js';
import { Colliders } from '../core/collision.js';
import { Activities } from './activities.js';
import { addBuildingColliders, blockCenter, signalState, PARKED, SPAWNS, WEAPONS } from './map.js';

const TRAFFIC_COUNT = 24;
const PED_COUNT = 44;
const PED_LOOP = 21.6;           // demi-cote du circuit des pietons autour d'un pate de maisons
const COLORS = [0x9a93ad, 0x1c2647, 0x7a1f2c, 0xd8d4e0, 0x2b5a62, 0xb5651f, 0x3c3550, 0x6d6a78, 0x1f4a3a, 0x202028];
const LINES = Array.from({ length: BLOCKS + 1 }, (_, k) => -HALF_MAP + k * CELL);

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const random = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const num = (v, fallback = 0) => (Number.isFinite(v) ? v : fallback);
const nearestLine = (v) => clamp(Math.round(v / CELL) * CELL, -HALF_MAP, HALF_MAP);
// Decalage vers la voie de droite pour une direction (dx, dz).
const lane = (dx, dz) => [-dz * 2, dx * 2];
export const circlesOf = (car) => [1.5, 0, -1.5].map((o) => ({ x: car.x + Math.sin(car.yaw) * o, z: car.z + Math.cos(car.yaw) * o, r: 1.02 }));

export class World {
  constructor() {
    this.time = 0;
    this.nextId = 1;
    this.players = new Map();
    this.cars = new Map();
    this.peds = new Map();
    this.cops = new Map();
    this.events = [];
    this.colliders = new Colliders();
    addBuildingColliders(this.colliders);
    this.activities = new Activities(this);
    for (const [x, z, yaw, color] of PARKED) this.addCar('parked', x, z, yaw, color);
    for (let i = 0; i < TRAFFIC_COUNT; i++) this.spawnTraffic();
    for (let i = 0; i < PED_COUNT; i++) this.spawnPed();
  }

  emit(type, data, to = null) { this.events.push({ type, data, to }); }
  takeEvents() { const e = this.events; this.events = []; return e; }

  // ---------- Joueurs ----------
  addPlayer(id, name, save) {
    const p = { id, name: String(name || 'Joueur').slice(0, 16), jacket: 0, kills: 0 };
    this.activities.restore(p, save);
    this.players.set(id, p);
    this.respawn(p);
    this.activities.saved(p);
    this.emit('feed', `${p.name} a rejoint la ville`);
  }

  removePlayer(id) {
    const p = this.players.get(id);
    if (!p) return;
    this.activities.endJob(p);
    this.leaveCar(p);
    this.players.delete(id);
    this.emit('feed', `${p.name} est parti`);
  }

  respawn(p) {
    this.leaveCar(p);
    const [x, z, yaw] = pick(SPAWNS);
    Object.assign(p, { x, y: 0.15, z, yaw, speed: 0, air: false, aim: false, pitch: 0, weapon: null, health: 100, armor: 0, job: null, dead: false, respawnAt: 0, heat: 0, stars: 0, unseen: 0, lastShot: -1, lastHurt: -10, bumped: -10, arrest: 0 });
    this.emit('respawn', { x, z, yaw }, p.id);
  }

  leaveCar(p) {
    const car = this.cars.get(p.carId);
    if (car) {
      if (car.driver === p.id) { car.driver = null; car.speed = 0; car.braking = false; }
      car.passengers = car.passengers.filter((id) => id !== p.id);
    }
    p.carId = null;
  }

  // Supprime un vehicule en faisant descendre ses occupants.
  removeCar(car) {
    for (const id of [car.driver, ...car.passengers]) {
      const p = this.players.get(id);
      if (!p) continue;
      this.leaveCar(p);
      p.x = car.x + 2;
      p.z = car.z;
      this.emit('eject', { x: p.x, z: p.z }, p.id);
    }
    this.cars.delete(car.id);
  }

  handle(id, type, data = {}) {
    const p = this.players.get(id);
    if (!p || data === null) return;
    if (type === 'state') this.onState(p, data);
    else if (type === 'enter') this.onEnter(p, data.car);
    else if (type === 'exit') this.onExit(p, data);
    else if (type === 'shoot') this.onShoot(p, data);
    else if (type === 'ram') this.onRam(p, data);
    else if (type === 'crash') this.onCrash(p, data);
    else if (type === 'action') this.activities.action(p);
    else if (type === 'buy') this.activities.buy(p, data.item);
    else if (type === 'cancel') this.activities.endJob(p, 'Mission abandonnée');
    else if (type === 'chat') {
      const text = String(data.text ?? '').trim().slice(0, 140);
      if (text) this.emit('chat', { name: p.name, text });
    }
  }

  onState(p, s) {
    if (p.dead) return;
    p.jacket = num(s.jacket) | 0;
    p.weapon = WEAPONS[s.weapon] && (s.weapon !== 'rifle' || p.owned.includes('rifle')) ? s.weapon : null;
    p.aim = !!s.aim;
    p.pitch = clamp(num(s.pitch), -1, 1);
    const car = this.cars.get(p.carId);
    const limit = HALF_MAP + ROAD_HALF;
    if (car && car.driver !== p.id) {
      p.x = car.x; p.z = car.z; p.y = 0; p.speed = 0;      // passager
    } else if (car && s.carState) {
      const c = s.carState;
      car.x = clamp(num(c.x, car.x), -limit, limit);
      car.z = clamp(num(c.z, car.z), -limit, limit);
      car.yaw = num(c.yaw, car.yaw);
      car.speed = clamp(num(c.speed), -45, 45);
      car.steer = clamp(num(c.steer), -1, 1);
      car.braking = !!c.braking;
      p.x = car.x; p.z = car.z; p.yaw = car.yaw; p.y = 0; p.speed = 0;
    } else if (!car) {
      p.x = clamp(num(s.x, p.x), -limit, limit);
      p.z = clamp(num(s.z, p.z), -limit, limit);
      p.y = clamp(num(s.y), 0, 3);
      p.yaw = num(s.yaw, p.yaw);
      p.speed = clamp(num(s.speed), 0, 8);
      p.air = !!s.air;
    }
    // Voitures garees bousculees par ce joueur.
    for (const moved of Array.isArray(s.pushed) ? s.pushed.slice(0, 8) : []) {
      const other = this.cars.get(moved.id);
      if (!other || other.driver || other.kind !== 'parked' || dist(other, p) > 12) continue;
      other.x = num(moved.x, other.x); other.z = num(moved.z, other.z); other.yaw = num(moved.yaw, other.yaw);
    }
  }

  onEnter(p, carId) {
    const car = this.cars.get(carId);
    if (!car || p.dead || p.carId || dist(p, car) > 5 || Math.abs(car.speed) > 9 || car.exploded || car.burning) return;
    if (car.driver) {
      // Vehicule d'un autre joueur : on monte en passager.
      if (car.passengers.length >= 3) return;
      car.passengers.push(p.id);
      p.carId = car.id;
      this.emit('entered', { car: car.id, passenger: true }, p.id);
      return;
    }
    if (car.kind === 'traffic') {
      this.spawnDriver(car, p);
      this.addHeat(p, 1);
    } else if (car.kind === 'police') {
      this.addHeat(p, 2);
    }
    car.kind = car.kind === 'police' ? 'police' : 'parked';
    car.driver = p.id;
    car.siren = false;
    car.speed = 0;
    p.carId = car.id;
    this.emit('entered', { car: car.id }, p.id);
  }

  onExit(p, { x, z, yaw }) {
    const car = this.cars.get(p.carId);
    if (!car) return;
    this.leaveCar(p);
    if (Number.isFinite(x) && Number.isFinite(z) && Math.hypot(x - car.x, z - car.z) < 6) { p.x = x; p.z = z; p.yaw = num(yaw); }
  }

  // Le joueur a percute une voiture du trafic ou de la police.
  onRam(p, { car: id, vx, vz }) {
    const car = this.cars.get(id);
    const mine = this.cars.get(p.carId);
    if (!car || !mine || mine.driver !== p.id || car.driver || car.kind === 'parked' || car.block || dist(car, mine) > 9) return;
    car.kx = clamp(num(vx), -20, 20);
    car.kz = clamp(num(vz), -20, 20);
    car.stun = 1.2;
    this.damageCar(car, Math.hypot(car.kx, car.kz) * 0.8, p);
    if (car.kind === 'police') this.addHeat(p, 0.5);
  }

  // Tout degat inflige a une voiture passe par ici : a zero, elle prend feu puis explose.
  damageCar(car, amount, by = null) {
    if (car.exploded || !(amount > 0)) return;
    if (by) car.lastHitBy = by.id;
    car.health = Math.max(0, car.health - amount);
    if (car.health <= 0 && !car.burning) {
      car.burning = true;
      car.fuse = 3.2 + Math.random() * 1.6;
      car.burnHurt = 0;
    }
  }

  onCrash(p, { amount }) {
    const car = this.cars.get(p.carId);
    if (!car || car.driver !== p.id || car.exploded) return;
    if (this.time - (car.crashAt ?? -1) < 0.35) return;
    car.crashAt = this.time;
    this.damageCar(car, clamp(num(amount), 0, 45));
  }

  explode(car) {
    car.burning = false;
    car.exploded = true;
    car.health = 0;
    car.speed = 0;
    car.wreckUntil = this.time + 40;
    this.emit('boom', { x: car.x, z: car.z });
    const culprit = this.players.get(car.lastHitBy);
    const radius = 9;
    for (const id of [car.driver, ...car.passengers]) {
      const p = this.players.get(id);
      if (p) this.damagePlayer(p, 999, culprit && culprit !== p ? culprit : null);
    }
    for (const p of this.players.values()) {
      if (p.dead || p.carId) continue;
      const d = dist(p, car);
      if (d < radius) this.damagePlayer(p, 130 * (1 - d / radius), culprit && culprit !== p ? culprit : null);
    }
    for (const ped of this.peds.values()) {
      if (!ped.dead && dist(ped, car) < radius) { this.killPed(ped); if (culprit) this.addHeat(culprit, 0.3); }
    }
    for (const cop of this.cops.values()) if (!cop.dead && dist(cop, car) < radius) this.killCop(cop, culprit);
    for (const other of this.cars.values()) {
      if (other === car || other.exploded) continue;
      const d = dist(other, car);
      if (d >= radius) continue;
      this.damageCar(other, 70 * (1 - d / radius) + 10, culprit);
      const away = Math.atan2(other.x - car.x, other.z - car.z);
      if (!other.driver && other.kind !== 'parked') { other.kx = Math.sin(away) * 10; other.kz = Math.cos(away) * 10; other.stun = 1; }
    }
    if (culprit) { this.addHeat(culprit, 1.5); this.emit('feed', `${culprit.name} a fait exploser une voiture`); }
  }

  updateFires(dt) {
    for (const car of [...this.cars.values()]) {
      if (car.exploded) {
        if (this.time > car.wreckUntil) this.removeCar(car);
        continue;
      }
      if (!car.burning) continue;
      car.fuse -= dt;
      car.speed *= Math.exp(-1.5 * dt);
      // Les occupants brulent : il faut descendre vite.
      car.burnHurt += dt;
      if (car.burnHurt >= 0.5) {
        car.burnHurt = 0;
        for (const id of [car.driver, ...car.passengers]) {
          const p = this.players.get(id);
          if (p) this.damagePlayer(p, 5);
        }
      }
      if (car.fuse <= 0) this.explode(car);
    }
  }

  addHeat(p, amount) {
    p.heat = clamp(p.heat + amount, 0, 5);
    p.unseen = 0;
    p.stars = Math.ceil(p.heat - 0.05);
  }

  damagePlayer(p, amount, attacker = null) {
    if (p.dead) return;
    if (p.armor > 0) {
      const absorbed = Math.min(p.armor, amount * 0.7);
      p.armor -= absorbed;
      p.health -= amount - absorbed;
    } else p.health -= amount;
    p.lastHurt = this.time;
    this.emit('hurt', { amount }, p.id);
    if (p.health > 0) return;
    p.health = 0;
    p.dead = true;
    p.deaths = (p.deaths ?? 0) + 1;
    p.respawnAt = this.time + 4;
    this.leaveCar(p);
    p.heat = 0; p.stars = 0;
    this.emit('wasted', { reason: 'mort' }, p.id);
    if (attacker) { attacker.kills++; this.addHeat(attacker, 1); this.emit('feed', `${attacker.name} a éliminé ${p.name}`); }
    else this.emit('feed', `${p.name} est à terre`);
  }

  // ---------- Tirs ----------
  onShoot(p, data) {
    const weapon = WEAPONS[p.weapon];
    if (!weapon || p.dead || this.cars.get(p.carId)?.driver === p.id || this.time - p.lastShot < weapon.delay * 0.7) return;
    const o = { x: num(data.ox, NaN), y: num(data.oy, NaN), z: num(data.oz, NaN) };
    const d = { x: num(data.dx), y: num(data.dy), z: num(data.dz) };
    const length = Math.hypot(d.x, d.y, d.z);
    if (!length || !(Math.hypot(o.x - p.x, o.z - p.z) < (p.carId ? 18 : 8))) return;
    p.lastShot = this.time;
    d.x /= length; d.y /= length; d.z /= length;

    // On ignore ce qui se trouve entre la camera et le tireur.
    const minT = Math.max(0, (p.x - o.x) * d.x + (p.z - o.z) * d.z);
    const hit = this.raycast(o, d, minT, 90, p);
    const to = [o.x + d.x * hit.t, o.y + d.y * hit.t, o.z + d.z * hit.t];
    this.emit('shot', { by: p.id, from: [p.x, p.y + 1.35, p.z], to, hit: hit.kind === 'cop' ? 'ped' : hit.kind });

    if (hit.kind === 'cop') {
      this.addHeat(p, 0.5);
      hit.target.health -= weapon.damage;
      if (hit.target.health <= 0) this.killCop(hit.target, p);
    } else if (hit.kind === 'ped') {
      hit.target.health -= weapon.damage;
      this.addHeat(p, 0.4);
      if (hit.target.health <= 0) { this.killPed(hit.target); this.addHeat(p, 0.8); }
    } else if (hit.kind === 'player') {
      this.addHeat(p, 0.3);
      this.damagePlayer(hit.target, weapon.damage, p);
    } else if (hit.kind === 'car') {
      const car = hit.target;
      this.damageCar(car, weapon.damage * 0.45, p);
      if (car.kind === 'police') this.addHeat(p, 0.5);
      const driver = this.players.get(car.driver);
      if (driver && driver !== p) this.damagePlayer(driver, weapon.damage * 0.35, p);
    }

    // Les temoins s'enfuient ; un tir pres d'eux attire la police.
    let witnessed = false;
    for (const ped of this.peds.values()) {
      if (!ped.dead && dist(ped, p) < 35) { ped.fear = 7; ped.threat = { x: p.x, z: p.z }; witnessed = true; }
    }
    if (witnessed) this.addHeat(p, 0.12);
  }

  raycast(o, d, minT, maxT, shooter) {
    let best = { t: maxT, kind: null, target: null };
    const consider = (t, kind, target) => { if (t > minT && t < best.t) best = { t, kind, target }; };

    const cylinder = (x, z, r, y0, y1) => {
      const ox = o.x - x;
      const oz = o.z - z;
      const a = d.x * d.x + d.z * d.z;
      const b = 2 * (ox * d.x + oz * d.z);
      const c = ox * ox + oz * oz - r * r;
      const disc = b * b - 4 * a * c;
      if (disc < 0 || a < 1e-8) return Infinity;
      const t = (-b - Math.sqrt(disc)) / (2 * a);
      const y = o.y + d.y * t;
      return t > 0 && y >= y0 && y <= y1 ? t : Infinity;
    };

    if (d.y < 0) consider(-o.y / d.y, 'world', null);
    for (const box of this.colliders.boxes) {
      let t0 = 0;
      let t1 = maxT;
      for (const [from, dir, lo, hi] of [[o.x, d.x, box.minX, box.maxX], [o.y, d.y, 0, box.height], [o.z, d.z, box.minZ, box.maxZ]]) {
        const u = (lo - from) / (dir || 1e-9);
        const v = (hi - from) / (dir || 1e-9);
        t0 = Math.max(t0, Math.min(u, v));
        t1 = Math.min(t1, Math.max(u, v));
      }
      if (t0 < t1) consider(t0, 'world', null);
    }
    for (const ped of this.peds.values()) if (!ped.dead) consider(cylinder(ped.x, ped.z, 0.42, 0, 2), 'ped', ped);
    for (const cop of this.cops.values()) if (!cop.dead) consider(cylinder(cop.x, cop.z, 0.42, 0, 1.95), 'cop', cop);
    for (const q of this.players.values()) if (q !== shooter && !q.dead && !q.carId) consider(cylinder(q.x, q.z, 0.42, q.y, q.y + 1.85), 'player', q);
    for (const car of this.cars.values()) if (car.id !== shooter.carId) for (const c of circlesOf(car)) consider(cylinder(c.x, c.z, c.r, 0.2, 1.6), 'car', car);
    return best;
  }

  // ---------- Voitures ----------
  addCar(kind, x, z, yaw, color) {
    const car = { id: this.nextId++, kind, x, z, yaw, color, speed: 0, steer: 0, braking: false, driver: null, passengers: [], wanted: null, health: 100, siren: false, stun: 0, kx: 0, kz: 0, wait: 0, path: [], cooldown: 0 };
    this.cars.set(car.id, car);
    return car;
  }

  farFromPlayers(x, z, d) {
    return [...this.players.values()].every((p) => Math.hypot(p.x - x, p.z - z) > d);
  }

  // Point d'apparition sur une voie, hors de vue des joueurs.
  lanePoint(near = null) {
    for (let attempt = 0; attempt < 40; attempt++) {
      const alongX = Math.random() < 0.5;
      const sign = Math.random() < 0.5 ? 1 : -1;
      const [dx, dz] = alongX ? [sign, 0] : [0, sign];
      const [lx, lz] = lane(dx, dz);
      const line = pick(LINES);
      const t = pick(LINES.slice(0, -1)) + random(18, CELL - 18);
      const x = alongX ? t : line + lx;
      const z = alongX ? line + lz : t;
      if (near && Math.abs(Math.hypot(near.x - x, near.z - z) - 70) > 30) continue;
      if (!this.farFromPlayers(x, z, 40)) continue;
      if ([...this.cars.values()].some((c) => Math.hypot(c.x - x, c.z - z) < 9)) continue;
      return { x, z, dx, dz };
    }
    return null;
  }

  spawnTraffic() {
    // Le trafic apparait de preference autour d'un joueur.
    const around = pick([...this.players.values()]);
    const spot = (around && this.lanePoint(around)) ?? this.lanePoint();
    if (!spot) return;
    const car = this.addCar('traffic', spot.x, spot.z, Math.atan2(spot.dx, spot.dz), pick(COLORS));
    car.dx = spot.dx;
    car.dz = spot.dz;
    car.cruise = random(7, 11);
    this.planSegment(car);
  }

  // Jusqu'au prochain carrefour, puis tout droit ou virage en courbe.
  planSegment(car) {
    const along = car.dx ? car.x : car.z;
    const sign = car.dx || car.dz;
    const next = LINES.filter((l) => (l - along) * sign > 11).sort((a, b) => Math.abs(a - along) - Math.abs(b - along))[0];
    const cross = car.dx ? { x: next, z: nearestLine(car.z) } : { x: nearestLine(car.x), z: next };
    const options = [[car.dx, car.dz], [car.dz, -car.dx], [-car.dz, car.dx]].filter(([dx, dz]) => {
      const beyond = dx ? cross.x + dx * CELL : cross.z + dz * CELL;
      return Math.abs(beyond) <= HALF_MAP;
    });
    const [nx, nz] = options.length > 1 && options[0][0] === car.dx && options[0][1] === car.dz && Math.random() < 0.55 ? options[0] : pick(options);
    const [lx, lz] = lane(car.dx, car.dz);
    const [ox, oz] = lane(nx, nz);
    const start = { x: cross.x - car.dx * 9 + lx, z: cross.z - car.dz * 9 + lz, stop: car.dx ? 1 : 0 };
    const end = { x: cross.x + nx * 11 + ox, z: cross.z + nz * 11 + oz };
    const straight = nx === car.dx && nz === car.dz;
    const control = straight ? { x: (start.x + end.x) / 2, z: (start.z + end.z) / 2 }
      : car.dx ? { x: end.x, z: start.z } : { x: start.x, z: end.z };
    car.path = [start];
    for (let i = 1; i <= 8; i++) {
      const t = i / 8;
      const u = 1 - t;
      car.path.push({ x: u * u * start.x + 2 * u * t * control.x + t * t * end.x, z: u * u * start.z + 2 * u * t * control.z + t * t * end.z });
    }
    car.nextDir = [nx, nz];
  }

  obstacleAhead(car) {
    const fx = Math.sin(car.yaw);
    const fz = Math.cos(car.yaw);
    const reach = 6 + Math.abs(car.speed) * 0.7;
    const blocks = (o, width) => {
      const rx = o.x - car.x;
      const rz = o.z - car.z;
      const forward = rx * fx + rz * fz;
      return forward > 1 && forward < reach && Math.abs(rx * fz - rz * fx) < width;
    };
    for (const other of this.cars.values()) if (other !== car && blocks(other, 1.8)) return true;
    for (const p of this.players.values()) if (!p.dead && !p.carId && blocks(p, 1.5)) return true;
    for (const ped of this.peds.values()) if (!ped.dead && blocks(ped, 1.4)) return true;
    return false;
  }

  updateTraffic(car, dt) {
    let target = car.cruise;
    const point = car.path[0];
    if (point.stop !== undefined) {
      const d = dist(car, point);
      if (signalState(this.time, point.stop) !== 2 && d < 9 && d > 1.5) target = d < 3 ? 0 : d;
    }
    if (this.obstacleAhead(car)) {
      car.wait += dt;
      // Apres un long blocage, avance au pas pour debloquer le carrefour.
      target = car.wait > 7 ? 2 : 0;
      if (car.wait > 9) car.wait = 0;
    } else car.wait = Math.max(0, car.wait - dt);

    car.braking = target < car.speed - 0.5;
    car.speed += clamp(target - car.speed, -18 * dt, 5 * dt);
    let travel = car.speed * dt;
    while (travel > 0 && car.path.length) {
      const next = car.path[0];
      const d = dist(car, next);
      if (d > 0.05) {
        const wanted = Math.atan2(next.x - car.x, next.z - car.z);
        car.yaw += Math.atan2(Math.sin(wanted - car.yaw), Math.cos(wanted - car.yaw)) * Math.min(1, dt * 9);
      }
      if (d <= travel) {
        car.x = next.x; car.z = next.z; travel -= d; car.path.shift();
      } else {
        car.x += ((next.x - car.x) / d) * travel; car.z += ((next.z - car.z) / d) * travel; travel = 0;
      }
    }
    if (!car.path.length) {
      [car.dx, car.dz] = car.nextDir;
      this.planSegment(car);
    }
  }

  // ---------- Police ----------
  updatePolice(car, dt) {
    let target = null;
    for (const p of this.players.values()) if (p.stars > 0 && !p.dead && (!target || dist(car, p) < dist(car, target))) target = p;
    car.siren = !!target;
    if (!target) { car.speed *= Math.exp(-2 * dt); return; }

    const d = dist(car, target);
    const sight = d < 45 && this.colliders.rayFraction(car, target) >= 1;
    let goal = target;
    if (!sight || d > 32) {
      const onX = Math.abs(car.z - nearestLine(car.z)) < 5;   // sur une rue est-ouest
      const onZ = Math.abs(car.x - nearestLine(car.x)) < 5;   // sur une rue nord-sud
      if (!onX && !onZ) {
        car.goal = null;
        goal = Math.abs(car.x - nearestLine(car.x)) < Math.abs(car.z - nearestLine(car.z))
          ? { x: nearestLine(car.x), z: car.z } : { x: car.x, z: nearestLine(car.z) };
      } else {
        if (!car.goal || dist(car, car.goal) < 4) {
          const here = { x: nearestLine(car.x), z: nearestLine(car.z) };
          let choices = [here];
          if (dist(car, here) < 5) choices = [[CELL, 0], [-CELL, 0], [0, CELL], [0, -CELL]].map(([x, z]) => ({ x: here.x + x, z: here.z + z }));
          else if (onX) choices = [Math.floor(car.x / CELL), Math.ceil(car.x / CELL)].map((i) => ({ x: i * CELL, z: here.z }));
          else choices = [Math.floor(car.z / CELL), Math.ceil(car.z / CELL)].map((j) => ({ x: here.x, z: j * CELL }));
          choices = choices.filter((c) => Math.abs(c.x) <= HALF_MAP && Math.abs(c.z) <= HALF_MAP);
          car.goal = choices.sort((a, b) => dist(a, target) - dist(b, target))[0];
        }
        goal = car.goal;
      }
    }

    const wanted = Math.atan2(goal.x - car.x, goal.z - car.z);
    const turn = Math.atan2(Math.sin(wanted - car.yaw), Math.cos(wanted - car.yaw));
    car.steer = clamp(turn, -0.5, 0.5);
    car.yaw += clamp(turn, -2.8 * dt, 2.8 * dt);
    const top = 13 + target.stars * 2.4;
    let desired = Math.abs(turn) > 0.8 ? 6 : top;
    if (sight && d < 14) desired = target.carId ? Math.min(top, Math.abs(this.cars.get(target.carId)?.speed ?? 0) + 3) : Math.max(0, (d - 7) * 1.5);
    if (car.health <= 0) desired = 0;
    car.braking = desired < car.speed - 1;
    car.speed += clamp(desired - car.speed, -22 * dt, 9 * dt);
    car.x += Math.sin(car.yaw) * car.speed * dt;
    car.z += Math.cos(car.yaw) * car.speed * dt;
    for (const c of circlesOf(car)) {
      const push = this.colliders.resolve(c.x, c.z, c.r);
      if (push) { car.x += push.x; car.z += push.z; car.speed *= 0.9; car.goal = null; }
    }
    for (const other of this.cars.values()) {
      if (other === car) continue;
      const gap = dist(car, other);
      if (gap < 2.8 && gap > 0.01) { car.x += ((car.x - other.x) / gap) * (2.8 - gap) * 0.5; car.z += ((car.z - other.z) / gap) * (2.8 - gap) * 0.5; }
    }

    // Tirs a partir de deux etoiles.
    car.cooldown -= dt;
    if (sight && d < 28 && target.stars >= 2 && car.cooldown <= 0 && car.health > 0) {
      car.cooldown = random(0.9, 1.8) - target.stars * 0.1;
      const hit = Math.random() < 0.55 - d / 80;
      const miss = () => (hit ? 0 : random(-2.5, 2.5));
      this.emit('shot', { by: null, from: [car.x, 1.5, car.z], to: [target.x + miss(), 1.1, target.z + miss()], hit: hit ? (target.carId ? 'car' : 'player') : 'world' });
      if (hit) {
        const own = this.cars.get(target.carId);
        if (own) this.damageCar(own, 4);
        this.damagePlayer(target, target.carId ? 3 : 8);
      }
    }
  }

  managePolice() {
    let stars = 0;
    for (const p of this.players.values()) stars = Math.max(stars, p.stars);
    const police = [...this.cars.values()].filter((c) => c.kind === 'police' && !c.driver && !c.passengers.length && !c.block);
    const wanted = stars ? Math.min(6, stars + 1) : 0;
    const suspect = [...this.players.values()].find((p) => p.stars === stars && stars);
    if (police.length < wanted && this.time > (this.nextPolice ?? 0)) {
      const spot = this.lanePoint(suspect) ?? this.lanePoint();
      if (spot) {
        const car = this.addCar('police', spot.x, spot.z, Math.atan2(spot.dx, spot.dz), 0x10131f);
        car.siren = true;
        this.nextPolice = this.time + 2;
      }
    }
    for (const car of police) {
      car.idle = stars ? 0 : (car.idle ?? 0) + this.lastDt;
      if ((!stars && (car.idle > 8 || this.farFromPlayers(car.x, car.z, 30))) || car.health <= 0 && this.farFromPlayers(car.x, car.z, 50)) this.cars.delete(car.id);
    }
  }

  // ---------- Policiers a pied et barrages ----------
  // A partir de 3 etoiles, des policiers a pied convergent sur le suspect ; a 4 etoiles, la police
  // barre la rue devant lui avec des voitures et des agents postes derriere.
  spawnCop(suspect, post = null) {
    for (let attempt = 0; attempt < 24; attempt++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = post ? 0 : random(36, 60);
      const x = clamp((post ? post.x : suspect.x) + Math.sin(angle) * radius + (post ? random(-3, 3) : 0), -HALF_MAP, HALF_MAP);
      const z = clamp((post ? post.z : suspect.z) + Math.cos(angle) * radius + (post ? random(-3, 3) : 0), -HALF_MAP, HALF_MAP);
      if (this.colliders.resolve(x, z, 0.6) || !this.farFromPlayers(x, z, post ? 18 : 28)) continue;
      const cop = { id: this.nextId++, x, z, yaw: 0, speed: 0, health: 60, dead: false, deadAt: 0, cooldown: random(0.8, 1.6), post, aim: false, idle: 0 };
      this.cops.set(cop.id, cop);
      return cop;
    }
    return null;
  }

  killCop(cop, by = null) {
    if (cop.dead) return;
    cop.dead = true;
    cop.deadAt = this.time;
    cop.speed = 0;
    cop.aim = false;
    if (by) this.addHeat(by, 0.8);
  }

  manageCops(dt) {
    let stars = 0;
    let suspect = null;
    for (const p of this.players.values()) if (!p.dead && p.stars > stars) { stars = p.stars; suspect = p; }
    const alive = [...this.cops.values()].filter((c) => !c.dead && !c.post);
    const wanted = stars >= 3 ? (stars - 2) * 3 : 0;
    if (suspect && alive.length < wanted && this.time > (this.nextCop ?? 0)) {
      this.spawnCop(suspect);
      this.nextCop = this.time + 1.2;
    }
    this.manageBlockades(stars, suspect);

    for (const cop of this.cops.values()) {
      if (cop.dead) {
        if (this.time - cop.deadAt > 8) this.cops.delete(cop.id);
        continue;
      }
      let target = null;
      for (const p of this.players.values()) if (!p.dead && p.stars >= 3 && (!target || dist(cop, p) < dist(cop, target))) target = p;
      // Plus de recherche : les agents se dispersent peu a peu.
      if (!target) {
        cop.idle += dt;
        cop.aim = false;
        cop.speed = 0;
        if (cop.idle > 6 || this.farFromPlayers(cop.x, cop.z, 120)) this.cops.delete(cop.id);
        continue;
      }
      cop.idle = 0;
      const d = dist(cop, target);
      const sight = d < 40 && this.colliders.rayFraction({ x: cop.x, z: cop.z }, target) >= 1;
      const want = Math.atan2(target.x - cop.x, target.z - cop.z);
      cop.yaw = want;
      const stop = cop.post ? 99 : target.carId ? 9 : 5;
      let moving = false;
      if (d > stop && !(cop.post && dist(cop, cop.post) > 6)) {
        // Cherche la premiere direction degagee la plus proche du cap voulu.
        for (const turn of [0, 0.5, -0.5, 1.0, -1.0, 1.6, -1.6, 2.3]) {
          const a = want + turn;
          const next = { x: cop.x + Math.sin(a) * 2.2, z: cop.z + Math.cos(a) * 2.2 };
          if (this.colliders.rayFraction({ x: cop.x, z: cop.z }, next) < 1) continue;
          const speed = cop.post ? 0 : 5 + stars * 0.35;
          cop.x += Math.sin(a) * speed * dt;
          cop.z += Math.cos(a) * speed * dt;
          cop.yaw = a;
          cop.speed = speed;
          moving = speed > 0;
          break;
        }
      } else if (cop.post && dist(cop, cop.post) > 6) {
        // Un agent de barrage qui s'est eloigne revient a son poste.
        const back = Math.atan2(cop.post.x - cop.x, cop.post.z - cop.z);
        cop.x += Math.sin(back) * 3 * dt;
        cop.z += Math.cos(back) * 3 * dt;
        moving = true;
        cop.speed = 3;
      }
      if (!moving) cop.speed = 0;
      for (const other of this.cops.values()) {
        if (other === cop || other.dead) continue;
        const gap = dist(cop, other);
        if (gap < 0.9 && gap > 0.001) { cop.x += ((cop.x - other.x) / gap) * 2 * dt; cop.z += ((cop.z - other.z) / gap) * 2 * dt; }
      }
      const push = this.colliders.resolve(cop.x, cop.z, 0.4);
      if (push) { cop.x += push.x; cop.z += push.z; }
      cop.x = clamp(cop.x, -HALF_MAP, HALF_MAP);
      cop.z = clamp(cop.z, -HALF_MAP, HALF_MAP);

      // Tir : l'agent s'arrete pour viser.
      cop.aim = sight && d < 30;
      cop.cooldown -= dt;
      if (cop.aim && cop.cooldown <= 0) {
        cop.cooldown = random(1.0, 1.9) - target.stars * 0.1;
        const hit = Math.random() < clamp(0.5 - d / 70, 0.12, 0.5);
        const miss = () => (hit ? 0 : random(-2.2, 2.2));
        this.emit('shot', { by: null, from: [cop.x, 1.4, cop.z], to: [target.x + miss(), 1.1, target.z + miss()], hit: hit ? (target.carId ? 'car' : 'player') : 'world' });
        if (hit) {
          const own = this.cars.get(target.carId);
          if (own) this.damageCar(own, 3);
          this.damagePlayer(target, target.carId ? 2.5 : 7);
        }
      }
    }
  }

  manageBlockades(stars, suspect) {
    const blocks = [...this.cars.values()].filter((c) => c.block);
    if (stars < 4) {
      for (const car of blocks) {
        car.idle = (car.idle ?? 0) + this.lastDt;
        if (car.idle > 10) this.cars.delete(car.id);
      }
      return;
    }
    for (const car of blocks) car.idle = 0;
    const groups = new Set(blocks.map((c) => c.block));
    const wanted = stars >= 5 ? 2 : 1;
    if (!suspect || groups.size >= wanted || this.time < (this.nextBlock ?? 0)) return;
    this.nextBlock = this.time + 10;

    // Rue devant le suspect : on vise le milieu d'un troncon a 70-130 m dans sa direction.
    const car = this.cars.get(suspect.carId);
    const heading = car ? car.yaw : suspect.yaw;
    const alongX = Math.abs(Math.sin(heading)) > Math.abs(Math.cos(heading));
    const sign = (alongX ? Math.sin(heading) : Math.cos(heading)) >= 0 ? 1 : -1;
    const along = alongX ? suspect.x : suspect.z;
    const mids = LINES.slice(0, -1).map((l) => l + CELL / 2).filter((m) => (m - along) * sign > 70 && (m - along) * sign < 140);
    if (!mids.length) return;
    const mid = pick(mids);
    const line = nearestLine(alongX ? suspect.z : suspect.x);
    const at = alongX ? { x: mid, z: line } : { x: line, z: mid };
    if (groups.size && [...blocks].some((c) => dist(c, at) < 40)) return;
    const group = this.nextId++;
    // Les voitures sont posees en travers de la rue (longueur perpendiculaire a la route).
    for (const offset of [-5.2, 0, 5.2]) {
      const x = at.x + (alongX ? 0 : offset);
      const z = at.z + (alongX ? offset : 0);
      for (const other of [...this.cars.values()]) {
        if (other.driver || other.passengers.length || other.block || other.kind === 'parked' || dist(other, { x, z }) > 7) continue;
        this.cars.delete(other.id);
      }
      const barrier = this.addCar('police', x, z, alongX ? 0 : Math.PI / 2, 0x10131f);
      barrier.block = group;
      barrier.siren = true;
    }
    for (let i = 0; i < 3; i++) this.spawnCop(suspect, { x: at.x + (alongX ? -sign * 6 : random(-5, 5)), z: at.z + (alongX ? random(-5, 5) : -sign * 6) });
  }

  // ---------- Pietons ----------
  pedPosition(ped) {
    const side = 2 * PED_LOOP;
    const s = ((ped.s % (4 * side)) + 4 * side) % (4 * side);
    const edge = Math.floor(s / side);
    const t = (s % side) - PED_LOOP;
    const [x, z, dx, dz] = [[t, -PED_LOOP, 1, 0], [PED_LOOP, t, 0, 1], [-t, PED_LOOP, -1, 0], [-PED_LOOP, -t, 0, -1]][edge];
    ped.x = ped.bx + x;
    ped.z = ped.bz + z;
    ped.yaw = Math.atan2(dx * ped.dir, dz * ped.dir);
  }

  spawnPed(ped = null) {
    const p = ped ?? { id: this.nextId++ };
    for (let attempt = 0; attempt < 20; attempt++) {
      // Autour d'un joueur s'il y en a, sinon dans les quartiers du centre.
      const around = pick([...this.players.values()]);
      const index = (v) => clamp(Math.floor((v + HALF_MAP) / CELL) + Math.floor(random(-1, 2)), 0, BLOCKS - 1);
      const central = () => 2 + Math.floor(Math.random() * (BLOCKS - 4));
      Object.assign(p, {
        bx: blockCenter(around ? index(around.x) : central()), bz: blockCenter(around ? index(around.z) : central()),
        s: Math.random() * 8 * PED_LOOP, dir: Math.random() < 0.5 ? 1 : -1, pace: random(1, 1.6),
        look: Math.floor(Math.random() * 8), health: 50, dead: false, deadAt: 0, fear: 0, threat: null, speed: 0,
      });
      this.pedPosition(p);
      if (this.farFromPlayers(p.x, p.z, 30)) break;
    }
    this.peds.set(p.id, p);
    return p;
  }

  // Le conducteur ejecte devient un pieton affole (il remplace le plus lointain).
  spawnDriver(car, thief) {
    const farthest = [...this.peds.values()].sort((a, b) => dist(b, thief) - dist(a, thief))[0];
    const block = (v) => blockCenter(clamp(Math.floor((v + HALF_MAP) / CELL), 0, BLOCKS - 1));
    farthest.bx = block(car.x);
    farthest.bz = block(car.z);
    let best = 0;
    let bestDistance = Infinity;
    for (let s = 0; s < 8 * PED_LOOP; s += 2) {
      farthest.s = s;
      this.pedPosition(farthest);
      const d = dist(farthest, car);
      if (d < bestDistance) { best = s; bestDistance = d; }
    }
    Object.assign(farthest, { s: best, fear: 9, threat: { x: thief.x, z: thief.z }, dead: false, health: 50 });
    this.pedPosition(farthest);
  }

  killPed(ped) {
    ped.dead = true;
    ped.deadAt = this.time;
    ped.speed = 0;
  }

  updatePed(ped, dt) {
    if (this.players.size && !ped.dead && this.farFromPlayers(ped.x, ped.z, 140)) { this.spawnPed(ped); return; }
    if (ped.dead) {
      if (this.time - ped.deadAt > 10) this.spawnPed(ped);
      return;
    }
    if (ped.fear > 0) {
      ped.fear -= dt;
      const ahead = { ...ped, s: ped.s + ped.dir * 3 };
      this.pedPosition(ahead);
      const away = { ...ped, s: ped.s - ped.dir * 3 };
      this.pedPosition(away);
      if (ped.threat && dist(away, ped.threat) > dist(ahead, ped.threat) + 1) ped.dir *= -1;
    }
    ped.speed = ped.fear > 0 ? 4.8 : ped.pace;
    ped.s += ped.dir * ped.speed * dt;
    this.pedPosition(ped);
  }

  // Pietons et joueurs renverses.
  runOver() {
    for (const car of this.cars.values()) {
      const speed = Math.abs(car.speed);
      if (speed < 4) continue;
      const driver = this.players.get(car.driver);
      const circles = circlesOf(car);
      const touches = (o) => circles.some((c) => Math.hypot(c.x - o.x, c.z - o.z) < c.r + 0.35);
      for (const cop of this.cops.values()) {
        if (cop.dead || !touches(cop)) continue;
        this.killCop(cop, driver);
        this.emit('bump', { x: cop.x, z: cop.z });
      }
      for (const ped of this.peds.values()) {
        if (ped.dead || !touches(ped)) continue;
        this.killPed(ped);
        this.emit('bump', { x: ped.x, z: ped.z });
        if (driver) this.addHeat(driver, 1);
      }
      for (const p of this.players.values()) {
        if (p.dead || p.carId || p === driver || this.time - p.bumped < 1 || !touches(p)) continue;
        p.bumped = this.time;
        this.damagePlayer(p, speed * 3, driver);
      }
    }
  }

  tick(dt) {
    const before = this.time;
    this.time += dt;
    this.lastDt = dt;
    for (const car of this.cars.values()) {
      if (car.driver) continue;
      if (car.stun > 0) {
        car.stun -= dt;
        car.x += car.kx * dt;
        car.z += car.kz * dt;
        car.kx *= Math.exp(-4 * dt);
        car.kz *= Math.exp(-4 * dt);
        car.speed = 0;
        for (const c of circlesOf(car)) {
          const push = this.colliders.resolve(c.x, c.z, c.r);
          if (push) { car.x += push.x; car.z += push.z; }
        }
        // Retour vers la voie apres le choc.
        if (car.stun <= 0 && car.kind === 'traffic') car.path.unshift({ x: car.path[0].x, z: car.path[0].z });
      } else if (car.kind === 'traffic') {
        if (car.health > 0 && !car.exploded) this.updateTraffic(car, dt);
        else {
          car.speed = 0;
          if (!car.wanted && this.farFromPlayers(car.x, car.z, 60)) this.cars.delete(car.id);
        }
      } else if (car.kind === 'police' && !car.passengers.length && !car.block) this.updatePolice(car, dt);
    }
    // Les passagers suivent leur vehicule.
    for (const p of this.players.values()) {
      const car = this.cars.get(p.carId);
      if (car) { p.x = car.x; p.z = car.z; }
    }
    this.updateFires(dt);
    this.activities.tick(before);
    this.runOver();
    // Recycle les voitures trop eloignees de tout le monde.
    if (this.players.size) {
      for (const car of this.cars.values()) if (car.kind === 'traffic' && !car.driver && !car.wanted && this.farFromPlayers(car.x, car.z, 160)) this.cars.delete(car.id);
    }
    for (const ped of this.peds.values()) this.updatePed(ped, dt);
    this.manageCops(dt);
    this.managePolice();
    if ([...this.cars.values()].filter((c) => c.kind === 'traffic').length < TRAFFIC_COUNT) this.spawnTraffic();

    for (const p of this.players.values()) {
      if (p.dead) {
        if (this.time >= p.respawnAt) this.respawn(p);
        continue;
      }
      if (this.time - p.lastHurt > 8) p.health = Math.min(100, p.health + 6 * dt);
      if (!p.heat) continue;
      let seen = false;
      let arresting = false;
      for (const car of this.cars.values()) {
        if (car.kind !== 'police' || car.driver || car.health <= 0) continue;
        const d = dist(car, p);
        if (d < 45 && this.colliders.rayFraction(car, p) >= 1) seen = true;
        if (d < 7 && !p.carId && p.speed < 0.5 && !p.aim && this.time - p.lastShot > 3) arresting = true;
      }
      // Arrestation : immobile a pied a cote d'une patrouille.
      for (const cop of this.cops.values()) {
        if (cop.dead) continue;
        const d = dist(cop, p);
        if (d < 45 && this.colliders.rayFraction({ x: cop.x, z: cop.z }, p) >= 1) seen = true;
        if (d < 3 && !p.carId && p.speed < 0.5 && !p.aim && this.time - p.lastShot > 2) arresting = true;
      }
      p.arrest = arresting && p.stars > 0 ? p.arrest + dt : 0;
      if (p.arrest > 3) {
        p.dead = true; p.respawnAt = this.time + 4; p.heat = 0; p.stars = 0; p.speed = 0;
        this.emit('wasted', { reason: 'arrete' }, p.id);
        this.emit('feed', `${p.name} a été arrêté`);
        continue;
      }
      p.unseen = seen ? 0 : p.unseen + dt;
      if (p.unseen > 10) p.heat = Math.max(0, p.heat - 0.2 * dt);
      p.stars = Math.ceil(p.heat - 0.05);
    }
  }

  snapshot() {
    const r = (v) => Math.round(v * 100) / 100;
    return {
      t: r(this.time),
      race: this.activities.snapshot(),
      p: [...this.players.values()].map((p) => ({ id: p.id, name: p.name, x: r(p.x), y: r(p.y), z: r(p.z), yaw: r(p.yaw), speed: r(p.speed), air: p.air, aim: p.aim, pitch: r(p.pitch), weapon: p.weapon, car: p.carId, hp: Math.round(p.health), dead: p.dead, jacket: p.jacket, stars: p.stars, kills: p.kills, deaths: p.deaths ?? 0, money: p.money, owned: p.owned, armor: Math.round(p.armor), job: p.job && { type: p.job.type, car: p.job.car, x: r(p.job.x), z: r(p.job.z), left: Math.ceil(p.job.until - this.time), reward: p.job.reward } })),
      c: [...this.cars.values()].map((c) => ({ id: c.id, kind: c.kind, x: r(c.x), z: r(c.z), yaw: r(c.yaw), speed: r(c.speed), steer: r(c.steer), braking: c.braking, color: c.color, driver: c.driver, hp: Math.round(c.health), siren: c.siren, fire: c.burning ? 1 : 0, wreck: c.exploded ? 1 : 0 })),
      o: [...this.cops.values()].map((o) => ({ id: o.id, x: r(o.x), z: r(o.z), yaw: r(o.yaw), speed: r(o.speed), dead: o.dead, aim: o.aim })),
      n: [...this.peds.values()].map((n) => ({ id: n.id, x: r(n.x), z: r(n.z), yaw: r(n.yaw), speed: r(n.speed), dead: n.dead, look: n.look })),
    };
  }
}
