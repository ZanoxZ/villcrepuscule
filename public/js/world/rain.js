// Pluie visible : des milliers de traits animes entierement par le GPU, centres sur la camera.
import * as THREE from 'three';

const COUNT = 3200;
const BOX = new THREE.Vector3(40, 24, 40);

export function buildRain(scene) {
  const seed = new Float32Array(COUNT * 2 * 4);
  const end = new Float32Array(COUNT * 2);
  const position = new Float32Array(COUNT * 2 * 3);
  for (let i = 0; i < COUNT; i++) {
    const s = [Math.random(), Math.random(), Math.random(), Math.random()];
    for (let v = 0; v < 2; v++) {
      seed.set(s, (i * 2 + v) * 4);
      end[i * 2 + v] = v;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
  geometry.setAttribute('tail', new THREE.BufferAttribute(end, 1));

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    uniforms: {
      time: { value: 0 },
      center: { value: new THREE.Vector3() },
      box: { value: BOX },
      amount: { value: 0 },
      tint: { value: new THREE.Color(0.55, 0.62, 0.8) },
    },
    vertexShader: `
      attribute vec4 seed; attribute float tail;
      uniform float time, amount; uniform vec3 center, box;
      varying float vAlpha;
      void main() {
        if (seed.w > amount) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vAlpha = 0.0; return; }
        vec3 p;
        p.xz = mod(seed.xz * box.xz - center.xz, box.xz) + center.xz - box.xz * 0.5;
        float speed = 18.0 + seed.z * 6.0;
        p.y = mod(seed.y * box.y - time * speed, box.y);
        p.x += p.y * 0.12;                       // petit vent oblique
        p.xyz += vec3(0.12, 1.0, 0.0) * tail * (0.55 + seed.x * 0.5);
        vAlpha = (0.25 + 0.5 * seed.z) * smoothstep(0.0, 1.5, p.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `uniform vec3 tint; varying float vAlpha;
      void main() { gl_FragColor = vec4(tint, vAlpha); }`,
  });
  const lines = new THREE.LineSegments(geometry, material);
  lines.frustumCulled = false;
  lines.renderOrder = 10;
  lines.visible = false;
  scene.add(lines);

  return {
    update(time, camera, rain, night) {
      lines.visible = rain > 0.02;
      if (!lines.visible) return;
      material.uniforms.time.value = time;
      material.uniforms.center.value.copy(camera.position);
      material.uniforms.amount.value = Math.min(1, rain * 1.1);
      // Les gouttes se voient moins de nuit : plus sombres que le jour.
      material.uniforms.tint.value.setRGB(0.5, 0.58, 0.78).multiplyScalar(0.55 + 0.45 * (1 - night));
    },
  };
}
