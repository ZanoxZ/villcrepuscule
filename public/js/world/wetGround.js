// Asphalte mouille : materiau PBR + reflet plan (camera miroir) module par des flaques procedurales.
import * as THREE from 'three';
import { CELL, HALF_MAP, ROAD_HALF } from '../config.js';
import { roadTexture } from './textures.js';
import { env } from './glow.js';

export function createWetGround(scene, renderer) {
  const target = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType });
  const uniforms = {
    tMirror: { value: target.texture },
    mirrorMatrix: { value: new THREE.Matrix4() },
    mirrorTexel: { value: new THREE.Vector2(1 / 512, 1 / 512) },
    mirrorStrength: { value: 1 },
    wetness: { value: 0.6 },
  };

  const size = 2 * (HALF_MAP + ROAD_HALF);
  const geometry = new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2);
  const position = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getX(i) / CELL, -position.getZ(i) / CELL);

  const material = new THREE.MeshStandardMaterial({ map: roadTexture(), roughness: 0.42, metalness: 0.15 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform mat4 mirrorMatrix; varying vec4 vMirror; varying vec3 vGround;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vGround = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vMirror = mirrorMatrix * vec4(vGround, 1.0);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D tMirror; uniform vec2 mirrorTexel; uniform float mirrorStrength; uniform float wetness;
        varying vec4 vMirror; varying vec3 vGround;
        float hash21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float vnoise(vec2 p) {
          vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + 1.0), f.x), f.y);
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float puddle = smoothstep(0.52, 0.68, vnoise(vGround.xz * 0.22) * 0.7 + vnoise(vGround.xz * 0.9) * 0.3 + (wetness - 0.6) * 0.35) * smoothstep(0.0, 0.35, wetness);
        roughnessFactor = mix(roughnessFactor, 0.12, puddle);
        diffuseColor.rgb *= mix(1.0, 0.5, puddle);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          vec2 wobble = vec2(vnoise(vGround.xz * 7.0), vnoise(vGround.xz * 7.0 + 31.0)) - 0.5;
          vec2 base = vMirror.xy / vMirror.w + wobble * mix(0.018, 0.003, puddle);
          float spread = mix(5.0, 1.0, puddle);
          vec3 sum = vec3(0.0);
          // Trainees verticales, typiques d'une route humide.
          for (int k = -3; k <= 3; k++) sum += texture2D(tMirror, base + vec2(0.0, float(k)) * mirrorTexel * spread * 1.6).rgb;
          vec3 toEye = normalize(cameraPosition - vGround);
          float fresnel = 0.25 + 0.75 * pow(1.0 - clamp(toEye.y, 0.0, 1.0), 3.0);
          totalEmissiveRadiance += sum / 7.0 * fresnel * mix(0.38, 1.0, puddle) * mirrorStrength * (0.4 + 0.6 * wetness);
        }`);
  };

  const road = new THREE.Mesh(geometry, material);
  road.receiveShadow = true;
  scene.add(road);

  const mirrorCamera = new THREE.PerspectiveCamera();
  const normal = new THREE.Vector3(0, 1, 0);
  const plane = new THREE.Plane();
  const clip = new THREE.Vector4();
  const q = new THREE.Vector4();
  const forward = new THREE.Vector3();
  const look = new THREE.Vector3();

  return {
    setSize(width, height) {
      target.setSize(Math.floor(width / 2), Math.floor(height / 2));
      uniforms.mirrorTexel.value.set(2 / width, 2 / height);
    },
    setWetness(v) { uniforms.wetness.value = v; },
    setEnabled(on) { uniforms.mirrorStrength.value = on ? 1 : 0; },
    render(camera, hidden) {
      if (!uniforms.mirrorStrength.value) return;
      // Camera symetrique par rapport au plan y = 0.
      mirrorCamera.position.set(camera.position.x, -camera.position.y, camera.position.z);
      camera.getWorldDirection(forward);
      look.copy(camera.position).add(forward);
      look.y = -look.y;
      mirrorCamera.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
      mirrorCamera.up.y = -mirrorCamera.up.y;
      mirrorCamera.lookAt(look);
      mirrorCamera.updateMatrixWorld();
      mirrorCamera.projectionMatrix.copy(camera.projectionMatrix);
      uniforms.mirrorMatrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
        .multiply(mirrorCamera.projectionMatrix).multiply(mirrorCamera.matrixWorldInverse);

      // Plan de coupe oblique : rien sous la chaussee n'apparait dans le reflet.
      plane.set(normal, 0).applyMatrix4(mirrorCamera.matrixWorldInverse);
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const p = mirrorCamera.projectionMatrix.elements;
      q.set((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
      clip.multiplyScalar(2 / clip.dot(q));
      p[2] = clip.x; p[6] = clip.y; p[10] = clip.z + 1; p[14] = clip.w;

      const visible = [road, ...hidden].map((o) => [o, o.visible]);
      visible.forEach(([o]) => { o.visible = false; });
      const shadows = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, mirrorCamera);
      renderer.setRenderTarget(null);
      renderer.shadowMap.autoUpdate = shadows;
      visible.forEach(([o, v]) => { o.visible = v; });
    },
  };
}
