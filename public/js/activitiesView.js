// Marqueurs 3D, boutique et objectifs a l'ecran.
import * as THREE from 'three';
import { MARKERS, MARKER_RADIUS, RACE_CHECKPOINTS, SHOP, PAINT_PRICE } from './shared/activities.js';
import { labelTexture } from './world/textures.js';

const hex = (c) => `#${c.toString(16).padStart(6, '0')}`;

export class ActivitiesView {
  constructor(scene) {
    const $ = (id) => document.getElementById(id);
    this.objective = $('objective');
    this.money = $('money');
    this.shop = $('shop');
    this.markers = MARKERS.map((m) => ({ ...m, object: this.beacon(scene, m.color, m.label, m.x, m.z, 1.8) }));
    this.target = this.beacon(scene, 0xffffff, 'OBJECTIF', 0, 0, 3);
    this.target.visible = false;
    this.shopOpen = false;
    this.shopKey = '';
  }

  // Colonne lumineuse surmontee d'un panneau.
  beacon(scene, color, label, x, z, radius) {
    const group = new THREE.Group();
    const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    const column = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 5, 24, 1, true), material);
    column.position.y = 2.5;
    const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTexture(label, '#161029', hex(color), 200, 34, 'bold 18px sans-serif'), depthWrite: false }));
    sign.scale.set(3.6, 0.62, 1);
    sign.position.y = 4;
    group.add(column, sign);
    group.position.set(x, 0, z);
    group.userData = { material, column };
    scene.add(group);
    return group;
  }

  // Texte d'aide quand on se tient dans un marqueur.
  hint(position, me, driving) {
    const m = MARKERS.find((k) => Math.hypot(k.x - position.x, k.z - position.z) < MARKER_RADIUS);
    if (!m) return { marker: null, text: '' };
    const text = {
      shop: 'V — Ouvrir la boutique',
      delivery: me?.job ? 'Mission en cours (X pour abandonner)' : 'V — Accepter une livraison',
      theft: me?.job ? 'Mission en cours (X pour abandonner)' : 'V — Accepter un vol sur commande',
      race: driving ? 'V — Participer à la course' : 'Course : viens au volant',
      garage: driving ? `V — Repeindre et semer la police (${PAINT_PRICE} $)` : 'Garage : viens au volant',
    }[m.id];
    return { marker: m.id, text };
  }

  renderShop(me) {
    const key = `${me.money}|${me.owned.join()}`;
    if (key === this.shopKey) return;
    this.shopKey = key;
    this.shop.textContent = '';
    const title = document.createElement('h2');
    title.textContent = `Boutique · ${me.money} $`;
    this.shop.append(title);
    SHOP.forEach((item, i) => {
      const row = document.createElement('p');
      const owned = item.once && me.owned.includes(item.id);
      row.textContent = `${i + 1}. ${item.name} — ${owned ? 'acheté' : `${item.price} $`}`;
      if (owned || me.money < item.price) row.className = 'off';
      this.shop.append(row);
    });
    const help = document.createElement('small');
    help.textContent = 'Touches 1 à 5 pour acheter · V pour fermer';
    this.shop.append(help);
  }

  // Renvoie la position a afficher sur la mini-carte (ou null).
  update(time, { me, race, myId, position }) {
    for (const m of this.markers) {
      m.object.userData.material.opacity = 0.18 + Math.sin(time * 3) * 0.05;
    }
    this.money.textContent = me ? `${me.money} $${me.armor ? `  ·  gilet ${me.armor}` : ''}` : '';

    let goal = null;
    let text = '';
    const entry = race?.racers.find((r) => r.id === myId);
    if (entry && race.in > 0) text = `Départ de la course dans ${Math.ceil(race.in)} s · ${race.racers.length} pilote(s)`;
    else if (entry && !entry.done) {
      const [x, z] = RACE_CHECKPOINTS[entry.checkpoint];
      goal = { x, z, radius: 9 };
      const ahead = race.racers.filter((r) => r.id !== myId && (r.checkpoint > entry.checkpoint || r.done)).length;
      text = `Course · point ${entry.checkpoint + 1}/${RACE_CHECKPOINTS.length} · position ${ahead + 1}/${race.racers.length}`;
    } else if (me?.job) {
      goal = { x: me.job.x, z: me.job.z, radius: me.job.type === 'delivery' ? 5 : 2.5 };
      const what = me.job.type === 'delivery' ? 'Livre le colis' : me.job.car && Math.hypot(me.job.x - MARKERS[4].x, me.job.z - MARKERS[4].z) < 1 ? 'Amène la voiture au garage' : 'Vole la voiture marquée';
      text = `${what} · ${me.job.left} s · ${me.job.reward} $`;
    }
    if (goal) {
      text += ` · ${Math.round(Math.hypot(goal.x - position.x, goal.z - position.z))} m`;
      this.target.position.set(goal.x, 0, goal.z);
      this.target.userData.column.scale.set(goal.radius / 3, 2, goal.radius / 3);
    }
    this.target.visible = !!goal;
    this.objective.hidden = !text;
    this.objective.textContent = text;
    return goal;
  }
}
