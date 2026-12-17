// Cycle jour/nuit (12 min reelles = 24 h de jeu) et meteo, tous deux calcules a partir de l'horloge
// du serveur : tous les joueurs voient la meme heure, la meme pluie et les memes eclairs.
import * as THREE from 'three';
import { env, applyGlow } from './glow.js';

export const CYCLE_SECONDS = 720;
export const START_HOUR = 18.5;

export const hourAt = (time) => (START_HOUR + (time / CYCLE_SECONDS) * 24) % 24;

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// Intensite de pluie 0..1 : deux ondes lentes, donc periodes seches, bruine et orages.
export function rainAt(time) {
  const v = 0.55 * Math.sin((time * Math.PI * 2) / 480 + 0.2) + 0.45 * Math.sin((time * Math.PI * 2) / 191 + 1.0);
  return smooth(-0.05, 0.85, v);
}

// Eclairs : un creneau de 6 s peut en contenir un, seulement par forte pluie.
export function lightningAt(time, rain) {
  const slot = Math.floor(time / 6);
  if (rain < 0.6 || hash(slot) > 0.5) return { flash: 0, slot };
  const d = time - (slot * 6 + hash(slot + 0.5) * 4);
  if (d < 0 || d > 1.4) return { flash: 0, slot };
  const flash = Math.exp(-d * 9) * 0.9 + (d > 0.2 ? Math.exp(-(d - 0.2) * 12) * 0.6 : 0);
  return { flash: Math.min(1, flash), slot, delay: 0.4 + hash(slot + 0.9) * 3 };
}

const key = (h, o) => ({ h, ...o });
const KEYS = [
  key(0, { fog: 0x0b0d1f, dens: 0.0085, hor: 0x0f1230, glow: 0x1a1f4a, top: 0x03040d, hs: 0x2a3566, hg: 0x0c0c18, hi: 0.62, am: 0x1c2244, ai: 0.35, sc: 0x7f94ff, si: 0.5, ex: 1.15, n: 1 }),
  key(5, { fog: 0x111530, dens: 0.0085, hor: 0x1a1d44, glow: 0x232a5c, top: 0x05061a, hs: 0x2a3566, hg: 0x0c0c18, hi: 0.62, am: 0x1c2244, ai: 0.35, sc: 0x7f94ff, si: 0.5, ex: 1.15, n: 1 }),
  key(6.4, { fog: 0x7a5a6a, dens: 0.011, hor: 0xf0a070, glow: 0xb06a8a, top: 0x3a4a8a, hs: 0x9aa0e0, hg: 0x3a2a30, hi: 0.95, am: 0x6a5a7a, ai: 0.4, sc: 0xffb080, si: 0.9, ex: 1.05, n: 0.45 }),
  key(9, { fog: 0xaab4c8, dens: 0.0068, hor: 0xc9d6e6, glow: 0x9fc0e8, top: 0x4a82cc, hs: 0xcfe0ff, hg: 0x5a4a40, hi: 2.2, am: 0x8090b0, ai: 0.8, sc: 0xfff0d8, si: 2.8, ex: 1.08, n: 0 }),
  key(13, { fog: 0xb6c4d6, dens: 0.0058, hor: 0xd6e2f0, glow: 0xa8c8ee, top: 0x3f7acb, hs: 0xd8e8ff, hg: 0x6a5a48, hi: 2.6, am: 0x8a98b8, ai: 0.9, sc: 0xffffff, si: 3.4, ex: 1.1, n: 0 }),
  key(16.5, { fog: 0xc8a888, dens: 0.0072, hor: 0xf2c48a, glow: 0xd8a090, top: 0x5a7ec0, hs: 0xe0d0c0, hg: 0x5a4030, hi: 2.0, am: 0x8a7a90, ai: 0.7, sc: 0xffd9a0, si: 2.6, ex: 1.05, n: 0.08 }),
  key(17.6, { fog: 0x6a4a58, dens: 0.009, hor: 0xff9a5a, glow: 0xc0607a, top: 0x2a2a6a, hs: 0xc09098, hg: 0x3a2428, hi: 1.3, am: 0x6a5078, ai: 0.45, sc: 0xff9a60, si: 1.4, ex: 1.0, n: 0.55 }),
  key(18.5, { fog: 0x2c2c58, dens: 0.0095, hor: 0x2c2c58, glow: 0x4c3c7a, top: 0x0d1033, hs: 0x7f86e0, hg: 0x2a1c30, hi: 1.25, am: 0x4a3f70, ai: 0.5, sc: 0xb9a0ff, si: 1.1, ex: 1.0, n: 0.9 }),
  key(20.5, { fog: 0x0f1228, dens: 0.0088, hor: 0x141838, glow: 0x1c2250, top: 0x04051a, hs: 0x2e3a70, hg: 0x0e0e1a, hi: 0.7, am: 0x1e2548, ai: 0.36, sc: 0x7f94ff, si: 0.55, ex: 1.12, n: 1 }),
  key(24, { fog: 0x0b0d1f, dens: 0.0085, hor: 0x0f1230, glow: 0x1a1f4a, top: 0x03040d, hs: 0x2a3566, hg: 0x0c0c18, hi: 0.62, am: 0x1c2244, ai: 0.35, sc: 0x7f94ff, si: 0.5, ex: 1.15, n: 1 }),
];
const COLOR_KEYS = ['fog', 'hor', 'glow', 'top', 'hs', 'hg', 'am', 'sc'];
const NUM_KEYS = ['dens', 'hi', 'ai', 'si', 'ex', 'n'];
const colorCache = KEYS.map((k) => Object.fromEntries(COLOR_KEYS.map((c) => [c, new THREE.Color(k[c])])));

const tmp = new THREE.Color();
const gray = new THREE.Color();

export class Atmosphere {
  constructor({ scene, dome, hemi, ambient, sun, renderer, wet }) {
    Object.assign(this, { scene, dome, hemi, ambient, sun, renderer, wet });
    this.cur = Object.fromEntries(COLOR_KEYS.map((c) => [c, new THREE.Color()]));
    this.dir = new THREE.Vector3(-0.4, 0.8, -0.3).normalize();
    this.target = new THREE.Vector3();
    this.lastSlot = -1;
    this.hour = START_HOUR;
  }

  sample(h) {
    let i = 0;
    while (i < KEYS.length - 2 && h >= KEYS[i + 1].h) i++;
    const a = KEYS[i];
    const b = KEYS[i + 1];
    const t = smooth(a.h, b.h, h);
    const out = {};
    for (const c of COLOR_KEYS) out[c] = this.cur[c].copy(colorCache[i][c]).lerp(colorCache[i + 1][c], t);
    for (const n of NUM_KEYS) out[n] = a[n] + (b[n] - a[n]) * t;
    return out;
  }

  // Retourne un eclair a annoncer (pour le tonnerre) ou null.
  update(time, dt) {
    const hour = hourAt(time);
    this.hour = hour;
    const rain = rainAt(time);
    const s = this.sample(hour);
    const { flash, slot, delay } = lightningAt(time, rain);

    env.night = s.n;
    env.rain = rain;
    env.wet += (rain - env.wet) * Math.min(1, dt * (rain > env.wet ? 0.25 : 0.03));
    env.lightning = flash;

    // Ciel couvert : les couleurs tirent vers un gris plus sombre.
    const overcast = rain * 0.7;
    for (const c of ['fog', 'hor', 'glow', 'top']) {
      const color = s[c];
      const l = color.r * 0.3 + color.g * 0.55 + color.b * 0.15;
      color.lerp(gray.setRGB(l * 0.95, l, l * 1.1), overcast);
    }
    const bolt = flash;
    s.hor.lerp(tmp.setRGB(0.8, 0.85, 1), bolt * 0.7);
    s.glow.lerp(tmp.setRGB(0.7, 0.75, 1), bolt * 0.6);

    this.scene.fog.color.copy(s.fog).lerp(tmp.setRGB(0.7, 0.75, 1), bolt * 0.4);
    this.scene.fog.density = s.dens * (1 + rain * 0.85);
    const u = this.dome.material.uniforms;
    u.horizon.value.copy(s.hor);
    u.glow.value.copy(s.glow);
    u.top.value.copy(s.top);

    this.hemi.color.copy(s.hs);
    this.hemi.groundColor.copy(s.hg);
    this.hemi.intensity = s.hi * (1 - rain * 0.12) + bolt * 3.2;
    this.ambient.color.copy(s.am);
    this.ambient.intensity = s.ai + bolt * 1.2;
    this.sun.color.copy(s.sc);
    this.sun.intensity = s.si * (1 - rain * 0.5);
    this.renderer.toneMappingExposure = s.ex;

    // Positions du soleil (6 h - 18 h) et de la lune (18 h - 6 h).
    const sunE = ((hour - 6) / 12) * Math.PI;
    const moonAngle = (((hour - 18 + 24) % 24) / 12) * Math.PI;
    u.sunDir.value.set(Math.cos(sunE) * 0.85, Math.sin(sunE), 0.45).normalize();
    u.moonDir.value.set(Math.cos(moonAngle) * 0.85, Math.sin(moonAngle), -0.45).normalize();
    u.sunColor.value.copy(s.sc);
    u.stars.value = Math.max(0, s.n - 0.35) / 0.65 * (1 - rain * 0.9);
    u.dayness.value = (1 - s.n) * (1 - rain * 0.8);

    // La lumiere directionnelle suit l'astre visible, jamais sous 20 degres (ombres lisibles).
    const body = hour >= 6 && hour < 18 ? u.sunDir.value : u.moonDir.value;
    this.target.copy(body);
    this.target.y = Math.max(this.target.y, 0.34);
    this.target.normalize();
    if (!this.started) { this.dir.copy(this.target); this.started = true; }
    else this.dir.lerp(this.target, Math.min(1, dt * 1.5)).normalize();

    applyGlow();

    if (flash > 0.5 && slot !== this.lastSlot) { this.lastSlot = slot; return { delay }; }
    return null;
  }

  clock() {
    const h = Math.floor(this.hour);
    const m = Math.floor((this.hour - h) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
}
