// Eclairs de bouche, traceurs, impacts, lumieres des gyrophares et sons synthetises.
import * as THREE from 'three';
import { glowTexture } from './world/textures.js';

export class Effects {
  constructor(scene) {
    this.scene = scene;
    const halo = glowTexture();
    const additive = (color) => new THREE.SpriteMaterial({ map: halo, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.items = Array.from({ length: 40 }, () => {
      const sprite = new THREE.Sprite(additive(0xffffff));
      sprite.visible = false;
      scene.add(sprite);
      return { object: sprite, life: 0, max: 1 };
    });
    this.tracers = Array.from({ length: 20 }, () => {
      const geometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: 0xffe6a8, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      line.visible = false;
      line.frustumCulled = false;
      scene.add(line);
      return { object: line, life: 0, max: 1 };
    });
    // Lumieres toujours presentes (intensite 0) : pas de recompilation des shaders.
    this.flashLight = new THREE.PointLight(0xffc36a, 0, 14, 1.6);
    this.sirenLights = [new THREE.PointLight(0xff1830, 0, 22, 1.6), new THREE.PointLight(0x2050ff, 0, 22, 1.6)];
    scene.add(this.flashLight, ...this.sirenLights);
    this.flashTime = 0;
    this.boomLight = new THREE.PointLight(0xff8a30, 0, 60, 1.4);
    this.boomTime = 0;
    scene.add(this.boomLight);
    // Particules de fumee (opaques) et de feu (additives).
    const make = (additiveBlend) => Array.from({ length: additiveBlend ? 60 : 90 }, () => {
      const material = new THREE.SpriteMaterial({ map: halo, color: 0xffffff, transparent: true, depthWrite: false, blending: additiveBlend ? THREE.AdditiveBlending : THREE.NormalBlending });
      const sprite = new THREE.Sprite(material);
      sprite.visible = false;
      scene.add(sprite);
      return { sprite, life: 0, max: 1, vx: 0, vy: 0, vz: 0, g: 0, grow: 0, size: 1, peak: 1 };
    });
    this.smoke = make(false);
    this.flames = make(true);
    this.smokeCursor = 0;
    this.flameCursor = 0;
    this.cursor = 0;
    this.tracerCursor = 0;
  }

  spark(x, y, z, color, size, life) {
    const item = this.items[this.cursor++ % this.items.length];
    item.object.position.set(x, y, z);
    item.object.material.color.setHex(color);
    item.object.scale.setScalar(size);
    item.object.visible = true;
    item.life = item.max = life;
  }

  puff(list, key, x, y, z, { vx = 0, vy = 1, vz = 0, g = 0, size = 1, grow = 1, life = 1.5, color = 0x303034, peak = 0.5 }) {
    const item = list[this[key]++ % list.length];
    item.sprite.position.set(x, y, z);
    item.sprite.material.color.setHex(color);
    item.sprite.visible = true;
    Object.assign(item, { life, max: life, vx, vy, vz, g, grow, size, peak });
  }

  // Fumee puis flammes selon l'etat de la voiture ; appele une fois par voiture et par image.
  burn(car, dt, camera) {
    const info = car.info;
    if (!info) return;
    const hp = info.hp ?? 100;
    if (hp >= 55 && !info.wreck) return;
    if (Math.hypot(car.position.x - camera.position.x, car.position.z - camera.position.z) > 90) return;
    // Cadence d'emission : plus la voiture est abimee, plus c'est dense.
    const rate = info.wreck ? 5 : info.fire ? 22 : hp < 25 ? 12 : 6;
    car._emit = (car._emit ?? 0) + dt * rate;
    const fx = Math.sin(car.yaw);
    const fz = Math.cos(car.yaw);
    while (car._emit >= 1) {
      car._emit -= 1;
      const x = car.position.x + fx * 1.5 + (Math.random() - 0.5) * 0.7;
      const z = car.position.z + fz * 1.5 + (Math.random() - 0.5) * 0.7;
      if (info.fire) {
        this.puff(this.flames, 'flameCursor', x, 0.9, z, { vx: (Math.random() - 0.5) * 0.8, vy: 1.8 + Math.random(), vz: (Math.random() - 0.5) * 0.8, size: 1.3, grow: -0.6, life: 0.55, color: Math.random() < 0.5 ? 0xff7a1a : 0xffc040, peak: 0.9 });
      }
      this.puff(this.smoke, 'smokeCursor', x, 1.1, z, { vx: (Math.random() - 0.5) * 0.6 + 0.3, vy: 1.4 + Math.random() * 0.8, vz: (Math.random() - 0.5) * 0.6, size: info.fire || info.wreck ? 1.2 : 0.8, grow: 1.6, life: info.fire ? 2.4 : 1.8, color: info.fire || info.wreck ? 0x141416 : hp < 25 ? 0x45454a : 0x707076, peak: 0.55 });
    }
  }

  explosion(x, z) {
    this.boomLight.position.set(x, 3, z);
    this.boomTime = 0.9;
    for (let i = 0; i < 9; i++) {
      this.puff(this.flames, 'flameCursor', x + (Math.random() - 0.5) * 2, 0.8 + Math.random() * 1.5, z + (Math.random() - 0.5) * 2, { vx: (Math.random() - 0.5) * 5, vy: 2 + Math.random() * 4, vz: (Math.random() - 0.5) * 5, size: 4 + Math.random() * 3, grow: 2.5, life: 0.7 + Math.random() * 0.4, color: i % 3 ? 0xff7a1a : 0xffd070, peak: 1 });
    }
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 5 + Math.random() * 9;
      this.puff(this.flames, 'flameCursor', x, 1, z, { vx: Math.cos(a) * v, vy: 5 + Math.random() * 8, vz: Math.sin(a) * v, g: 18, size: 0.5, grow: -0.3, life: 0.9, color: 0xffa030, peak: 1 });
    }
    for (let i = 0; i < 14; i++) {
      this.puff(this.smoke, 'smokeCursor', x + (Math.random() - 0.5) * 3, 1.5, z + (Math.random() - 0.5) * 3, { vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 2.5, vz: (Math.random() - 0.5) * 3, size: 3, grow: 3, life: 3.5 + Math.random() * 1.5, color: 0x18181a, peak: 0.7 });
    }
  }

  shot(from, to, hit) {
    const start = new THREE.Vector3(...from);
    const end = new THREE.Vector3(...to);
    const muzzle = start.clone().add(end.clone().sub(start).normalize().multiplyScalar(0.85));
    const tracer = this.tracers[this.tracerCursor++ % this.tracers.length];
    const p = tracer.object.geometry.attributes.position;
    p.setXYZ(0, muzzle.x, muzzle.y, muzzle.z);
    p.setXYZ(1, end.x, end.y, end.z);
    p.needsUpdate = true;
    tracer.object.visible = true;
    tracer.life = tracer.max = 0.09;
    this.spark(muzzle.x, muzzle.y, muzzle.z, 0xffb040, 0.9, 0.07);
    this.flashLight.position.copy(muzzle);
    this.flashTime = 0.07;
    if (!hit) return;
    const color = hit === 'ped' || hit === 'player' ? 0xc81e32 : hit === 'car' ? 0xfff0b0 : 0xb8aad0;
    this.spark(end.x, end.y, end.z, color, 0.55, 0.22);
    for (let i = 0; i < 4; i++) this.spark(end.x + (Math.random() - 0.5) * 0.4, end.y + Math.random() * 0.3, end.z + (Math.random() - 0.5) * 0.4, color, 0.16, 0.3);
  }

  update(dt, sirens, time) {
    for (const list of [this.items, this.tracers]) {
      for (const item of list) {
        if (item.life <= 0) continue;
        item.life -= dt;
        item.object.material.opacity = Math.max(0, item.life / item.max);
        if (item.life <= 0) item.object.visible = false;
      }
    }
    for (const list of [this.smoke, this.flames]) {
      for (const item of list) {
        if (item.life <= 0) continue;
        item.life -= dt;
        item.vy -= item.g * dt;
        const sprite = item.sprite;
        sprite.position.x += item.vx * dt;
        sprite.position.y = Math.max(0.1, sprite.position.y + item.vy * dt);
        sprite.position.z += item.vz * dt;
        item.size = Math.max(0.05, item.size + item.grow * dt);
        sprite.scale.setScalar(item.size);
        const t = Math.max(0, item.life / item.max);
        sprite.material.opacity = item.peak * Math.min(1, t * 3) * t;
        if (item.life <= 0) sprite.visible = false;
      }
    }
    this.boomTime -= dt;
    this.boomLight.intensity = this.boomTime > 0 ? 400 * this.boomTime : 0;
    this.flashTime -= dt;
    this.flashLight.intensity = this.flashTime > 0 ? 12 : 0;
    this.sirenLights.forEach((light, i) => {
      const car = sirens[i] ?? sirens[0];
      if (!car) { light.intensity = 0; return; }
      light.position.set(car.position.x, 2.4, car.position.z);
      light.intensity = Math.floor(time * 6) % 2 === i ? 60 : 0;
    });
  }
}

export class Sound {
  start() {
    if (this.ctx) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate * 0.3, this.ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (data.length * 0.18));
    this.siren = this.ctx.createOscillator();
    this.sirenGain = this.ctx.createGain();
    this.sirenGain.gain.value = 0;
    this.siren.connect(this.sirenGain).connect(this.ctx.destination);
    this.siren.start();
    // Explosion : un fichier audio/explosion.ogg est utilise s'il existe, sinon synthese.
    fetch('audio/explosion.ogg').then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
      .then((b) => this.ctx.decodeAudioData(b)).then((buf) => { this.boomBuffer = buf; }).catch(() => {});
    // Vrai coup de feu enregistre ; le souffle synthetise sert de repli.
    fetch('audio/tir.ogg').then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
      .then((b) => this.ctx.decodeAudioData(b)).then((buf) => { this.shotBuffer = buf; }).catch(() => {});
  }

  shot(volume) {
    if (!this.ctx || !(volume > 0.01)) return;
    if (this.shotBuffer) {
      const real = this.ctx.createBufferSource();
      real.buffer = this.shotBuffer;
      real.playbackRate.value = 0.95 + Math.random() * 0.1;
      const level = this.ctx.createGain();
      level.gain.value = Math.min(1, volume) * 0.7;
      real.connect(level).connect(this.ctx.destination);
      real.start();
      return;
    }
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 2200;
    const gain = this.ctx.createGain();
    gain.gain.value = volume * 0.5;
    source.connect(filter).connect(gain).connect(this.ctx.destination);
    source.start();
  }

  boom(volume) {
    if (!this.ctx || volume <= 0.02) return;
    const now = this.ctx.currentTime;
    const out = this.ctx.createGain();
    out.gain.value = Math.min(1, volume);
    out.connect(this.ctx.destination);
    if (this.boomBuffer) {
      const real = this.ctx.createBufferSource();
      real.buffer = this.boomBuffer;
      real.connect(out);
      real.start();
      return;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noise;
    noise.loop = true;
    const low = this.ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.setValueAtTime(1800, now);
    low.frequency.exponentialRampToValueAtTime(120, now + 1.4);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(1.2, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 1.6);
    noise.connect(low).connect(env).connect(out);
    noise.start(now);
    noise.stop(now + 1.7);
    const thump = this.ctx.createOscillator();
    thump.frequency.setValueAtTime(110, now);
    thump.frequency.exponentialRampToValueAtTime(28, now + 0.9);
    const tg = this.ctx.createGain();
    tg.gain.setValueAtTime(1, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 1.1);
    thump.connect(tg).connect(out);
    thump.start(now);
    thump.stop(now + 1.2);
  }

  update(sirenVolume, time) {
    if (!this.ctx) return;
    this.siren.frequency.value = 760 + Math.sin(time * 5) * 190;
    this.sirenGain.gain.value = sirenVolume * 0.07;
  }
}
