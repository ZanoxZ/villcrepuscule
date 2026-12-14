// Camera a la troisieme personne : orbite a la souris, recul en voiture, anti-traversee des murs.
import * as THREE from 'three';

export class CameraRig {
  constructor(camera, colliders) {
    this.camera = camera;
    this.colliders = colliders;
    this.yaw = 0.38;
    this.pitch = 0.14;
    this.idle = 0;
    this.distance = 4.4;
    this.target = new THREE.Vector3();
    this.desired = new THREE.Vector3();
    this.initialised = false;
  }

  update(dt, input, subject, car, aim = false) {
    const sensitivity = aim ? 0.6 : 1;
    this.yaw -= input.mouseX * 0.0025 * sensitivity;
    this.pitch = THREE.MathUtils.clamp(this.pitch + input.mouseY * 0.002 * sensitivity, aim ? -0.45 : -0.1, 1.1);
    this.idle = input.mouseX || input.mouseY ? 0 : this.idle + dt;

    // En voiture, la camera revient derriere quand la souris est au repos.
    if (car && this.idle > 1.2 && Math.abs(car.speed) > 2) {
      const behind = car.speed < -2 ? car.yaw + Math.PI : car.yaw;
      const delta = Math.atan2(Math.sin(behind - this.yaw), Math.cos(behind - this.yaw));
      this.yaw += delta * Math.min(1, dt * 2.5);
      this.pitch += (0.2 - this.pitch) * Math.min(1, dt * 1.5);
    }

    const wanted = car ? 7.2 + Math.abs(car.speed) * 0.09 : aim ? 2.3 : 4.4;
    this.distance += (wanted - this.distance) * Math.min(1, dt * 4);

    const shoulder = car ? 0 : aim ? 0.75 : 0.55;
    const goal = this.desired.set(
      subject.x - Math.cos(this.yaw) * shoulder,
      subject.y + (car ? 1.5 : 1.55),
      subject.z + Math.sin(this.yaw) * shoulder,
    );
    if (!this.initialised) { this.target.copy(goal); this.initialised = true; }
    this.target.lerp(goal, 1 - Math.exp(-dt * (car ? 14 : 22)));

    const cp = Math.cos(this.pitch);
    const end = new THREE.Vector3(
      this.target.x - Math.sin(this.yaw) * cp * this.distance,
      this.target.y + Math.sin(this.pitch) * this.distance,
      this.target.z - Math.cos(this.yaw) * cp * this.distance,
    );
    const free = this.colliders.rayFraction(this.target, end);
    this.camera.position.lerpVectors(this.target, end, Math.max(0.12, free - 0.02));
    this.camera.position.y = Math.max(0.35, this.camera.position.y);
    // Visee : on regarde droit dans l'axe (le reticule est au centre de l'ecran).
    this.camera.lookAt(
      this.camera.position.x + Math.sin(this.yaw) * cp,
      this.camera.position.y - Math.sin(this.pitch) + (car ? 0 : 0.02),
      this.camera.position.z + Math.cos(this.yaw) * cp,
    );

    const fov = car ? 62 + Math.min(16, Math.abs(car.speed) * 0.5) : aim ? 46 : 62;
    this.camera.fov += (fov - this.camera.fov) * Math.min(1, dt * 3);
    this.camera.updateProjectionMatrix();
  }
}
