// Activites et economie (cote autoritaire) : livraisons, vols sur commande, courses, boutique, garage.
export const MARKERS = [
  { id: 'shop', x: -10, z: -30, color: 0x4dff9a, icon: '$', label: 'BOUTIQUE' },
  { id: 'delivery', x: 10, z: 28, color: 0xffd23a, icon: 'L', label: 'LIVRAISON' },
  { id: 'theft', x: -30, z: 10, color: 0xff5a5a, icon: 'V', label: 'VOL SUR COMMANDE' },
  { id: 'race', x: 2, z: 44, color: 0x55c8ff, icon: 'C', label: 'COURSE' },
  { id: 'garage', x: 40, z: 5.5, color: 0xd27bff, icon: 'G', label: 'GARAGE' },
];
export const MARKER_RADIUS = 4;
export const RACE_CHECKPOINTS = [[0, 64], [64, 64], [64, -64], [-64, -64], [-64, 64], [0, 64], [0, 44]];
export const SHOP = [
  { id: 'rifle', name: "Fusil d'assaut", price: 800, once: true },
  { id: 'armor', name: 'Gilet pare-balles', price: 300 },
  { id: 'heal', name: 'Trousse de soins', price: 100 },
  { id: 'gold', name: 'Veste dorée', price: 500, once: true, jacket: 5 },
  { id: 'white', name: 'Veste blanche', price: 250, once: true, jacket: 6 },
];
export const PAINT_PRICE = 200;

const DROPS = [[10, -100], [-100, 10], [74, 54], [-54, -74], [118, -54], [-118, 74], [54, 138], [-10, 150], [150, 10], [-150, -54], [-74, -138], [96, 118]];
const PAINTS = [0xe8c13a, 0xd8d4e0, 0x7a1f2c, 0x2b5a62, 0x1f4a3a, 0x8a2fa0, 0x1c2647, 0xe0662a];
const marker = (id) => MARKERS.find((m) => m.id === id);
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

export class Activities {
  constructor(world) {
    this.world = world;
    this.race = null;
  }

  // Progression rendue par le navigateur du joueur (bornee : partie entre amis).
  restore(p, save) {
    const money = Number(save?.money);
    p.money = Number.isFinite(money) ? Math.max(0, Math.min(100000, Math.round(money))) : 0;
    p.owned = Array.isArray(save?.owned) ? SHOP.filter((i) => i.once && save.owned.includes(i.id)).map((i) => i.id) : [];
  }

  saved(p) { this.world.emit('save', { money: p.money, owned: p.owned }, p.id); }
  tell(p, text) { this.world.emit('feed', text, p.id); }

  pay(p, amount, reason) {
    p.money += amount;
    this.tell(p, `+${amount} $ · ${reason}`);
    this.saved(p);
  }

  // Le conducteur est paye, et chaque passager touche la moitie en plus.
  payCrew(p, amount, reason) {
    this.pay(p, amount, reason);
    const car = this.world.cars.get(p.carId);
    if (!car || car.driver !== p.id) return;
    for (const id of car.passengers) {
      const mate = this.world.players.get(id);
      if (mate) this.pay(mate, Math.round(amount / 2), `équipage de ${p.name}`);
    }
  }

  near(p) {
    return MARKERS.find((m) => dist(p, m) < MARKER_RADIUS);
  }

  action(p) {
    if (p.dead) return;
    const spot = this.near(p);
    if (!spot) return;
    const car = this.world.cars.get(p.carId);
    const driving = car && car.driver === p.id;
    if (spot.id === 'garage') return this.paint(p, driving ? car : null);
    if (spot.id === 'race') return this.joinRace(p, driving);
    if (spot.id === 'shop') return;                 // la boutique passe par `buy`
    if (p.job) return this.tell(p, "Mission déjà en cours (X pour l'abandonner)");
    if (spot.id === 'delivery') this.startDelivery(p);
    else this.startTheft(p);
  }

  startDelivery(p) {
    const [x, z] = pick(DROPS.filter(([x, z]) => Math.hypot(x - p.x, z - p.z) > 90));
    const length = Math.abs(x - p.x) + Math.abs(z - p.z);
    p.job = { type: 'delivery', x, z, until: this.world.time + 20 + length / 9, reward: Math.round(120 + length) };
    this.tell(p, `Livraison : ${p.job.reward} $ si tu arrives à temps`);
  }

  startTheft(p) {
    const targets = [...this.world.cars.values()].filter((c) => !c.driver && !c.passengers.length && c.kind !== 'police' && c.health > 0 && dist(c, p) > 50 && dist(c, p) < 170);
    if (!targets.length) return this.tell(p, 'Aucune cible pour le moment, reviens dans un instant');
    const car = pick(targets);
    car.wanted = p.id;                              // protegee contre le recyclage du trafic
    p.job = { type: 'theft', car: car.id, x: car.x, z: car.z, until: this.world.time + 150, reward: 600 };
    this.tell(p, 'Vole la voiture marquée et amène-la au garage');
  }

  endJob(p, message) {
    if (!p.job) return;
    const car = this.world.cars.get(p.job.car);
    if (car) car.wanted = null;
    p.job = null;
    if (message) this.tell(p, message);
  }

  buy(p, id) {
    const item = SHOP.find((i) => i.id === id);
    if (!item || p.dead || dist(p, marker('shop')) > MARKER_RADIUS + 1) return;
    if (item.once && p.owned.includes(id)) return this.tell(p, 'Tu possèdes déjà cet article');
    if (p.money < item.price) return this.tell(p, `Il te manque ${item.price - p.money} $`);
    p.money -= item.price;
    if (item.once) p.owned.push(id);
    else if (id === 'armor') p.armor = 100;
    else p.health = 100;
    this.tell(p, `Acheté : ${item.name}`);
    this.saved(p);
  }

  paint(p, car) {
    if (!car) return this.tell(p, 'Viens au volant pour repeindre la voiture');
    if (p.money < PAINT_PRICE) return this.tell(p, `Peinture : il faut ${PAINT_PRICE} $`);
    const watched = [...this.world.cars.values()].some((c) => c.kind === 'police' && !c.driver && !c.passengers.length && c.health > 0 && dist(c, car) < 28);
    if (p.stars && watched) return this.tell(p, "La police te voit : sème-la avant d'entrer au garage");
    p.money -= PAINT_PRICE;
    car.color = pick(PAINTS.filter((c) => c !== car.color));
    car.kind = 'parked';
    if (!car.exploded) { car.health = 100; car.burning = false; }
    for (const id of [car.driver, ...car.passengers]) {
      const q = this.world.players.get(id);
      if (q) { q.heat = 0; q.stars = 0; }
    }
    this.tell(p, 'Voiture repeinte et réparée, la police a perdu ta trace');
    this.saved(p);
  }

  joinRace(p, driving) {
    if (!driving) return this.tell(p, 'Il faut être au volant pour courir');
    if (!this.race) {
      this.race = { startAt: this.world.time + 15, racers: new Map(), winner: null };
      this.world.emit('feed', `${p.name} lance une course ! Au marqueur bleu dans 15 s`);
    }
    if (this.world.time >= this.race.startAt) return this.tell(p, 'Course en cours, attends la prochaine');
    if (!this.race.racers.has(p.id)) this.race.racers.set(p.id, { checkpoint: 0, done: false });
  }

  updateRace(before) {
    const race = this.race;
    if (!race) return;
    const now = this.world.time;
    for (const [id, entry] of race.racers) {
      const p = this.world.players.get(id);
      const driving = p && this.world.cars.get(p.carId)?.driver === id;
      if (!p || p.dead) { race.racers.delete(id); continue; }
      if (now < race.startAt) continue;
      // Depart anticipe ou pilote trop loin de la ligne : disqualifie.
      if (before < race.startAt && dist(p, marker('race')) > 16) {
        race.racers.delete(id);
        this.tell(p, 'Disqualifié : tu n’étais pas sur la ligne de départ');
        continue;
      }
      if (entry.done || !driving) continue;
      const [x, z] = RACE_CHECKPOINTS[entry.checkpoint];
      if (Math.hypot(p.x - x, p.z - z) > 11) continue;
      entry.checkpoint++;
      if (entry.checkpoint < RACE_CHECKPOINTS.length) continue;
      entry.done = true;
      const seconds = now - race.startAt;
      if (!race.winner) {
        race.winner = id;
        const prize = race.racers.size > 1 ? 400 * race.racers.size : seconds < 45 ? 300 : 100;
        this.world.emit('feed', `${p.name} remporte la course en ${seconds.toFixed(1)} s`);
        this.payCrew(p, prize, 'course');
      } else this.pay(p, 100, `course terminée en ${seconds.toFixed(1)} s`);
    }
    const over = now >= race.startAt && ([...race.racers.values()].every((e) => e.done) || now - race.startAt > 150);
    if (over || (!race.racers.size && now >= race.startAt)) this.race = null;
  }

  tick(before) {
    const world = this.world;
    this.updateRace(before);
    const garage = marker('garage');
    for (const p of world.players.values()) {
      const job = p.job;
      if (!job) continue;
      if (p.dead) { this.endJob(p, 'Mission échouée'); continue; }
      if (world.time > job.until) { this.endJob(p, 'Trop tard, mission échouée'); continue; }
      if (job.type === 'delivery') {
        if (Math.hypot(p.x - job.x, p.z - job.z) < 6) {
          this.payCrew(p, job.reward, 'livraison');
          this.endJob(p);
        }
        continue;
      }
      const car = world.cars.get(job.car);
      if (!car || car.health <= 0) { this.endJob(p, 'La voiture est perdue'); continue; }
      const driving = car.driver === p.id;
      job.x = driving ? garage.x : car.x;
      job.z = driving ? garage.z : car.z;
      if (driving && dist(car, garage) < MARKER_RADIUS + 1 && Math.abs(car.speed) < 3) {
        this.payCrew(p, job.reward, 'voiture livrée');
        this.endJob(p);
        world.removeCar(car);
      }
    }
  }

  snapshot() {
    if (!this.race) return null;
    return {
      in: Math.round((this.race.startAt - this.world.time) * 10) / 10,
      racers: [...this.race.racers].map(([id, e]) => ({ id, checkpoint: e.checkpoint, done: e.done })),
    };
  }
}
