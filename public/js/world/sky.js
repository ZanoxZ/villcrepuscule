// Ciel de crepuscule, brouillard et eclairage general.
import * as THREE from 'three';
import { FOG_COLOR, FOG_DENSITY } from '../config.js';

export function buildSky(scene) {
  scene.fog = new THREE.FogExp2(FOG_COLOR, FOG_DENSITY);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(500, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { horizon: { value: new THREE.Color(FOG_COLOR) }, glow: { value: new THREE.Color(0x4c3c7a) }, top: { value: new THREE.Color(0x0d1033) } },
      vertexShader: `varying vec3 vDir;
        void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 horizon, glow, top; varying vec3 vDir;
        void main() {
          float h = clamp(vDir.y, 0.0, 1.0);
          vec3 c = mix(horizon, glow, smoothstep(0.02, 0.22, h));
          c = mix(c, top, smoothstep(0.2, 0.75, h));
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  dome.frustumCulled = false;
  scene.add(dome);

  scene.add(new THREE.HemisphereLight(0x7f86e0, 0x2a1c30, 1.25));
  scene.add(new THREE.AmbientLight(0x4a3f70, 0.5));

  const sun = new THREE.DirectionalLight(0xb9a0ff, 1.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 1, far: 140 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);

  return {
    follow(position) {
      dome.position.set(position.x, 0, position.z);
      sun.target.position.copy(position);
      sun.position.set(position.x - 25, position.y + 55, position.z - 18);
    },
  };
}
