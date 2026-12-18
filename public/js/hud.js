// Mini-carte, vitesse, sante, armes, etoiles de recherche, chat et messages.
import { CELL, ROAD_HALF, HALF_MAP } from './config.js';
import { computeRoute } from './route.js';

const NAMES_X = ['Harbor', 'Mercer', 'Laurel', 'Riving', 'Orchard', 'Fulton', 'Bayside'];
const NAMES_Z = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th'];

export class Hud {
  constructor(colliders) {
    const $ = (id) => document.getElementById(id);
    this.el = Object.fromEntries(['speed', 'speedValue', 'prompt', 'street', 'stars', 'healthBar', 'weapon', 'crosshair', 'feed', 'chat', 'banner', 'hurt', 'scoreboard'].map((id) => [id, $(id)]));
    this.ctx = $('minimap').getContext('2d');
    this.blocks = colliders.boxes.filter((b) => b.height > 8);
    this.hurtLevel = 0;
    this.hitTime = 0;
  }

  // Les textes venant d'autres joueurs passent par textContent (jamais innerHTML).
  line(container, parts, life = 9000) {
    const row = document.createElement('div');
    for (const [tag, text] of parts) {
      const node = document.createElement(tag);
      node.textContent = text;
      row.append(node);
    }
    container.append(row);
    while (container.childElementCount > 6) container.firstElementChild.remove();
    setTimeout(() => row.remove(), life);
  }

  chat(name, text) { this.line(this.el.chat, [['b', `${name} : `], ['span', text]], 14000); }
  feed(text) { this.line(this.el.feed, [['span', text]], 6000); }
  hurt() { this.hurtLevel = 1; }
  // Tableau des scores (maintenir Tab) : reconstruit quatre fois par seconde seulement.
  scores(show, players, myId, dt) {
    const el = this.el.scoreboard;
    el.hidden = !show;
    if (!show) { this.scoreTimer = 0; return; }
    this.scoreTimer = (this.scoreTimer ?? 0) - dt;
    if (this.scoreTimer > 0) return;
    this.scoreTimer = 0.25;
    const rows = [...players].sort((a, b) => (b.kills - a.kills) || ((a.deaths ?? 0) - (b.deaths ?? 0)) || b.money - a.money);
    el.textContent = '';
    const title = document.createElement('h3');
    title.textContent = `Joueurs en ville · ${rows.length}`;
    const table = document.createElement('table');
    const head = table.insertRow();
    for (const label of ['Joueur', 'Kills', 'Morts', 'Argent', 'Recherché']) {
      const th = document.createElement('th');
      th.textContent = label;
      head.append(th);
    }
    for (const p of rows) {
      const tr = table.insertRow();
      if (p.id === myId) tr.className = 'me';
      if (p.dead) tr.classList.add('dead');
      const cells = [p.name, p.kills ?? 0, p.deaths ?? 0, `${p.money ?? 0} $`, '★'.repeat(p.stars ?? 0) || '—'];
      cells.forEach((value, i) => {
        const td = tr.insertCell();
        td.textContent = String(value);
        if (i === 4) td.className = 'stars';
      });
    }
    el.append(title, table);
  }

  hitMarker() { this.hitTime = 0.15; }
  banner(text) { this.el.banner.hidden = !text; this.el.banner.textContent = text ?? ''; }

  update(dt, { position, yaw, cars, players, activeCar, prompt, me, weaponText, aiming, time, markers = [], goal = null, cops = [] }) {
    const g = this.ctx;
    g.clearRect(0, 0, 200, 200);
    g.save();
    g.translate(100, 100);
    g.rotate(yaw);
    g.scale(1.7, 1.7);
    g.translate(-position.x, -position.z);
    g.fillStyle = '#55526b';
    g.fillRect(-HALF_MAP - ROAD_HALF, -HALF_MAP - ROAD_HALF, 2 * (HALF_MAP + ROAD_HALF), 2 * (HALF_MAP + ROAD_HALF));
    g.fillStyle = '#211d33';
    for (const b of this.blocks) g.fillRect(b.minX, b.minZ, b.maxX - b.minX, b.maxZ - b.minZ);
    const dot = (x, z, color, r) => {
      g.fillStyle = color;
      g.beginPath();
      g.arc(x, z, r, 0, Math.PI * 2);
      g.fill();
    };
    // Itineraire vers l'objectif, recalcule quand on bouge ou quand l'objectif change.
    if (goal) {
      const moved = !this.routeFrom || Math.hypot(position.x - this.routeFrom.x, position.z - this.routeFrom.z) > 2 || goal.x !== this.routeGoal?.x || goal.z !== this.routeGoal?.z;
      if (moved) {
        this.route = computeRoute({ x: position.x, z: position.z }, { x: goal.x, z: goal.z });
        this.routeFrom = { x: position.x, z: position.z };
        this.routeGoal = { x: goal.x, z: goal.z };
      }
      g.lineJoin = 'round';
      g.lineCap = 'round';
      for (const [width, color] of [[5.2, '#140d26'], [3.2, '#ffd23a']]) {
        g.strokeStyle = color;
        g.lineWidth = width / 1.7;
        g.beginPath();
        this.route.forEach((p, i) => (i ? g.lineTo(p.x, p.z) : g.moveTo(p.x, p.z)));
        g.stroke();
      }
    } else this.route = this.routeFrom = this.routeGoal = null;
    for (const car of cars) {
      if (car === activeCar) continue;
      const police = car.police && car.siren;
      dot(car.position.x, car.position.z, police ? (Math.floor(time * 4) % 2 ? '#ff3046' : '#3a6bff') : '#8f8ca8', police ? 2.6 : 1.4);
    }
    for (const o of cops) if (!o.dead) dot(o.x, o.z, Math.floor(time * 4) % 2 ? '#ff3046' : '#4a7bff', 1.9);
    for (const p of players) dot(p.x, p.z, '#ffe45e', 2.6);
    g.restore();

    // Lieux d'activite et objectif : ramenes au bord de la carte quand ils sont loin.
    const pin = (x, z, color, letter) => {
      const dx = x - position.x;
      const dz = z - position.z;
      let px = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) * 1.7;
      let py = (dx * Math.sin(yaw) + dz * Math.cos(yaw)) * 1.7;
      const d = Math.hypot(px, py);
      if (d > 88) { px *= 88 / d; py *= 88 / d; }
      dot(100 + px, 100 + py, color, 8);
      g.fillStyle = '#140d26';
      g.font = 'bold 11px sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(letter, 100 + px, 100 + py + 0.5);
    };
    for (const m of markers) pin(m.x, m.z, `#${m.color.toString(16).padStart(6, '0')}`, m.icon);
    if (goal) pin(goal.x, goal.z, '#ffffff', '★');

    g.fillStyle = '#ffb45e';
    g.beginPath();
    g.moveTo(100, 90);
    g.lineTo(107, 108);
    g.lineTo(100, 104);
    g.lineTo(93, 108);
    g.fill();

    const el = this.el;
    el.speed.hidden = !activeCar;
    if (activeCar) el.speedValue.textContent = Math.round(Math.abs(activeCar.speed) * 3.6);
    el.prompt.hidden = !prompt;
    if (prompt) el.prompt.textContent = prompt;
    el.healthBar.style.width = `${me?.hp ?? 100}%`;
    el.weapon.textContent = weaponText;
    el.crosshair.hidden = !aiming;
    this.hitTime -= dt;
    el.crosshair.classList.toggle('hit', this.hitTime > 0);
    this.hurtLevel = Math.max(0, this.hurtLevel - dt * 2);
    el.hurt.style.opacity = this.hurtLevel;

    const stars = me?.stars ?? 0;
    if (stars !== this.shownStars) {
      this.shownStars = stars;
      el.stars.textContent = '';
      for (let i = 0; i < 5; i++) {
        const star = document.createElement(i < stars ? 'b' : 'span');
        star.textContent = '★';
        el.stars.append(star);
      }
      el.stars.style.visibility = stars ? 'visible' : 'hidden';
    }

    const i = Math.round(position.x / CELL);
    const j = Math.round(position.z / CELL);
    const alongX = Math.abs(position.x - i * CELL) < Math.abs(position.z - j * CELL);
    el.street.textContent = alongX ? `${NAMES_X[i + 3] ?? 'Outer'} Street` : `${NAMES_Z[j + 3] ?? 'Outer'} Avenue`;
  }
}
