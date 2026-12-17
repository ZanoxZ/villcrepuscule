// Nombre fixe de lumieres ponctuelles, deplacees vers les sources les plus proches du joueur.
import * as THREE from 'three';
import { env } from './glow.js';

export class LightPool {
  constructor(scene, sources, count = 10) {
    this.sources = sources;
    this.lights = Array.from({ length: count }, () => {
      const light = new THREE.PointLight(0xffffff, 0, 16, 1.7);
      scene.add(light);
      return light;
    });
    this.timer = 0;
    this.nearest = [];
  }

  update(dt, focus) {
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = 0.2;
      for (const s of this.sources) s.d = Math.hypot(s.x - focus.x, s.z - focus.z);
      this.nearest = [...this.sources].sort((a, b) => a.d - b.d).slice(0, this.lights.length + 1);
    }
    // La plus lointaine retenue sert de seuil de fondu : pas d'apparition brutale.
    const limit = this.nearest[this.lights.length]?.d ?? 100;
    this.lights.forEach((light, i) => {
      const s = this.nearest[i];
      if (!s) { light.intensity = 0; return; }
      light.position.set(s.x, s.y, s.z);
      light.color.copy(s.color);
      light.distance = s.distance;
      light.intensity = s.intensity * THREE.MathUtils.clamp((limit - s.d) / 6, 0, 1) * (0.08 + 0.92 * Math.max(env.night, env.rain * 0.25));
    });
  }
}
