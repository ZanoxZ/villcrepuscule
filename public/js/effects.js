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
    // Vrai coup de feu enregistre ; le souffle synthetise sert de repli.
    fetch('audio/tir.ogg').then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
      .then((b) => this.ctx.decodeAudioData(b)).then((buf) => { this.shotBuffer = buf; }).catch(() => {});
  }

  shot(volume) {
    if (!this.ctx || volume <= 0.01) return;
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

  update(sirenVolume, time) {
    if (!this.ctx) return;
    this.siren.frequency.value = 760 + Math.sin(time * 5) * 190;
    this.sirenGain.gain.value = sirenVolume * 0.07;
  }
}
