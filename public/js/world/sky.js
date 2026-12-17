// Ciel de crepuscule, brouillard et eclairage general.
import * as THREE from 'three';
import { FOG_COLOR, FOG_DENSITY } from '../config.js';

export function buildSky(scene) {
  const light = new THREE.Vector3(-25, 55, -18).normalize();
  scene.fog = new THREE.FogExp2(FOG_COLOR, FOG_DENSITY);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(500, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        horizon: { value: new THREE.Color(FOG_COLOR) }, glow: { value: new THREE.Color(0x4c3c7a) }, top: { value: new THREE.Color(0x0d1033) },
        sunDir: { value: new THREE.Vector3(0, 1, 0) }, moonDir: { value: new THREE.Vector3(0, -1, 0) }, sunColor: { value: new THREE.Color(0xffffff) },
        stars: { value: 0 }, dayness: { value: 0 },
      },
      vertexShader: `varying vec3 vDir;
        void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 horizon, glow, top, sunColor, sunDir, moonDir; uniform float stars, dayness; varying vec3 vDir;
        float hash31(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        void main() {
          float h = clamp(vDir.y, 0.0, 1.0);
          vec3 c = mix(horizon, glow, smoothstep(0.02, 0.22, h));
          c = mix(c, top, smoothstep(0.2, 0.75, h));
          // Soleil : halo large et disque ; lune : disque pale.
          float ds = max(dot(vDir, sunDir), 0.0);
          c += sunColor * (pow(ds, 24.0) * 0.45 + pow(ds, 600.0) * 0.6 + smoothstep(0.9994, 0.9997, ds) * 2.5) * (0.35 + 0.65 * dayness);
          float dm = max(dot(vDir, moonDir), 0.0);
          c += vec3(0.75, 0.82, 1.0) * (smoothstep(0.9993, 0.9996, dm) * 1.6 + pow(dm, 90.0) * 0.12) * stars;
          // Etoiles : petits points fixes sur la voute, visibles de nuit par temps clair.
          vec3 cell = floor(vDir * 170.0);
          float star = step(0.9965, hash31(cell)) * smoothstep(0.08, 0.35, vDir.y) * stars;
          c += vec3(0.8, 0.85, 1.0) * star * (0.5 + 0.5 * hash31(cell + 3.0));
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  dome.frustumCulled = false;
  scene.add(dome);

  const hemi = new THREE.HemisphereLight(0x7f86e0, 0x2a1c30, 1.25);
  const ambient = new THREE.AmbientLight(0x4a3f70, 0.5);
  scene.add(hemi, ambient);

  const sun = new THREE.DirectionalLight(0xb9a0ff, 1.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 1, far: 140 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);

  return {
    dome, hemi, ambient, sun,
    light,                                           // direction vers l'astre eclairant (mise a jour par Atmosphere)
    follow(position) {
      dome.position.set(position.x, 0, position.z);
      sun.target.position.copy(position);
      sun.position.copy(position).addScaledVector(light, 62);
    },
  };
}
