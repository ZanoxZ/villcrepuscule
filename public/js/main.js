import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { CELL } from './config.js';
import { Input } from './core/input.js';
import { Colliders } from './core/collision.js';
import { CameraRig } from './core/cameraRig.js';
import { buildSky } from './world/sky.js';
import { Atmosphere } from './world/daycycle.js';
import { buildRain } from './world/rain.js';
import { env } from './world/glow.js';
import { buildCity } from './world/city.js';
import { buildProps } from './world/props.js';
import { createWetGround } from './world/wetGround.js';
import { LightPool } from './world/lightPool.js';
import { Character } from './entities/character.js';
import { CarLights } from './entities/car.js';
import { createNet } from './net/net.js';
import { Replicas } from './net/replicas.js';
import { WEAPONS } from './shared/map.js';
import { Effects, Sound } from './effects.js';
import { GameAudio } from './audio.js';
import { Hud } from './hud.js';
import { ActivitiesView } from './activitiesView.js';
import { MARKERS, SHOP } from './shared/activities.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const menu = $('menu');
const chatInput = $('chatInput');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 700);
const colliders = new Colliders();
const lightSources = [];

const sky = buildSky(scene);
buildCity(scene, colliders, lightSources);
const props = buildProps(scene, colliders, lightSources);
const ground = createWetGround(scene, renderer);
const atmosphere = new Atmosphere({ scene, dome: sky.dome, hemi: sky.hemi, ambient: sky.ambient, sun: sky.sun, renderer });
const rain = buildRain(scene);
const clockLabel = $('clock');
let clock = { t: 0, at: performance.now() };
const worldTime = () => clock.t + (performance.now() - clock.at) / 1000;
const lightPool = new LightPool(scene, lightSources);
const carLights = new CarLights(scene);
const effects = new Effects(scene);
const sound = new Sound();
const audio = new GameAudio(sound);
const radioLabel = $('radio');

const net = createNet();
const replicas = new Replicas(scene, colliders);
const input = new Input(canvas);
const player = new Character(scene, colliders);
const rig = new CameraRig(camera, colliders);
const hud = new Hud(colliders);
const activities = new ActivitiesView(scene);
const SAVE_KEY = 'ville-crepuscule-sauvegarde';
let ride = null;                     // voiture dont je suis passager

let joined = false;
let activeCar = null;
let me = null;                       // mon etat cote serveur
let weapon = null;
const ammo = { pistol: WEAPONS.pistol.clip, rifle: WEAPONS.rifle.clip };
let cooldown = 0;
let reloading = 0;
let shooting = 0;                    // garde l'arme levee apres un tir
let sendTimer = 0;
const ramCooldown = new Map();

$('mode').textContent = net.online ? 'Multijoueur : connecté au serveur' : 'Mode solo (lancez le serveur pour jouer à plusieurs)';

// ---------- Messages du serveur ----------
net.on('snapshot', (snapshot) => {
  replicas.push(snapshot);
  clock = { t: snapshot.t ?? clock.t, at: performance.now() };
  me = snapshot.p.find((p) => p.id === net.id) ?? null;
});
net.on('respawn', ({ x, z, yaw }) => {
  leaveCar();
  player.position.set(x, 0.15, z);
  player.yaw = rig.yaw = yaw;
  player.speed = 0;
  player.dead = false;
  player.airborne = false;
  rig.initialised = false;
  ammo.pistol = WEAPONS.pistol.clip;
  ammo.rifle = WEAPONS.rifle.clip;
  hud.banner(null);
});
net.on('wasted', ({ reason }) => {
  leaveCar();
  player.dead = true;
  hud.banner(reason === 'arrete' ? 'ARRÊTÉ' : 'K.O.');
});
net.on('entered', ({ car: id, passenger }) => {
  const car = replicas.cars.get(id);
  if (!car) return;
  if (passenger) {
    ride = car;
    player.root.visible = false;
    return;
  }
  activeCar = car;
  car.occupied = true;
  car.siren = false;
  car.velocity.set(0, 0);
  car.yawRate = 0;
  player.root.visible = false;
});
net.on('shot', ({ by, from, to, hit }) => {
  if (by === net.id) {
    if (hit === 'ped' || hit === 'player' || hit === 'car') hud.hitMarker();
    // Le traceur part de l'arme telle qu'affichee chez moi.
    from = [player.position.x, player.position.y + 1.4, player.position.z];
  } else {
    sound.shot(1 - Math.hypot(from[0] - camera.position.x, from[2] - camera.position.z) / 70);
  }
  effects.shot(from, to, hit);
});
net.on('hurt', () => hud.hurt());
net.on('save', (save) => {
  // Argent et achats conserves dans le navigateur.
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* stockage indisponible */ }
});
net.on('eject', ({ x, z }) => {
  leaveCar();
  player.position.set(x, 0.15, z);
  player.sync();
});
net.on('boom', ({ x, z }) => {
  effects.explosion(x, z);
  sound.boom(1 - Math.hypot(x - camera.position.x, z - camera.position.z) / 140);
});
net.on('bump', ({ x, z }) => effects.spark(x, 0.8, z, 0xc81e32, 1.2, 0.3));
net.on('chat', ({ name, text }) => hud.chat(name, text));
net.on('feed', (text) => hud.feed(text));

// ---------- Rendu ----------
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.45, 0.45, 0.9);
composer.addPass(bloom);
composer.addPass(new OutputPass());

let highQuality = true;
function resize() {
  const ratio = highQuality ? Math.min(devicePixelRatio, 1.5) : 0.75;
  renderer.setPixelRatio(ratio);
  renderer.setSize(innerWidth, innerHeight, false);
  composer.setPixelRatio(ratio);
  composer.setSize(innerWidth, innerHeight);
  ground.setSize(innerWidth * ratio, innerHeight * ratio);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

function play() {
  menu.hidden = true;
  input.active = true;
  input.lock();
  sound.start();
  audio.start();
  if (!joined) {
    joined = true;
    let save = null;
    try { save = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch { /* premiere partie */ }
    net.join($('name').value.trim() || `Joueur ${Math.floor(Math.random() * 900 + 100)}`, save);
  }
}
$('play').addEventListener('click', play);
$('name').addEventListener('keydown', (e) => { if (e.key === 'Enter') play(); });
canvas.addEventListener('click', () => input.lock());

// ---------- Chat ----------
function openChat() {
  input.typing = true;
  input.release();
  document.exitPointerLock?.();
  chatInput.hidden = false;
  chatInput.value = '';
  setTimeout(() => chatInput.focus(), 0);
}
function closeChat() {
  chatInput.hidden = true;
  input.typing = false;
  input.lock();
}
chatInput.addEventListener('keydown', (e) => {
  e.stopPropagation();
  if (e.key === 'Enter') {
    if (chatInput.value.trim()) net.send('chat', { text: chatInput.value });
    closeChat();
  } else if (e.key === 'Escape') closeChat();
});

// ---------- Voitures ----------
function nearestCar() {
  let best = null;
  let bestDistance = 3.6;
  for (const car of replicas.cars.values()) {
    const d = Math.hypot(car.position.x - player.position.x, car.position.z - player.position.z);
    if (d < bestDistance) { best = car; bestDistance = d; }
  }
  return best;
}

function leaveCar() {
  if (ride) {
    ride = null;
    player.root.visible = true;
  }
  if (!activeCar) return;
  activeCar.occupied = false;
  activeCar.braking = false;
  activeCar.velocity.set(0, 0);
  activeCar = null;
  player.root.visible = true;
}

function exitCar() {
  const car = activeCar ?? ride;
  if (Math.abs(car.speed) > 6 && !car.info?.fire) return;
  // Sortie cote conducteur (gauche), sinon cote droit, sinon derriere.
  const fx = Math.sin(car.yaw);
  const fz = Math.cos(car.yaw);
  const spots = [[fz * 1.9, -fx * 1.9], [-fz * 1.9, fx * 1.9], [-fx * 3.4, -fz * 3.4]];
  if (ride) [spots[0], spots[1]] = [spots[1], spots[0]];       // le passager sort a droite
  const free = spots.find(([dx, dz]) => !colliders.resolve(car.position.x + dx, car.position.z + dz, 0.4)) ?? spots[2];
  player.position.set(car.position.x + free[0], car.position.y, car.position.z + free[1]);
  player.yaw = car.yaw;
  player.speed = 0;
  player.airborne = false;
  net.send('exit', { x: player.position.x, z: player.position.z, yaw: player.yaw });
  leaveCar();
  player.sync();
}

function resetCar(car) {
  const i = Math.round(car.position.x / CELL) * CELL;
  const j = Math.round(car.position.z / CELL) * CELL;
  if (Math.abs(car.position.x - i) < Math.abs(car.position.z - j)) {
    car.position.x = i - 2;
    car.yaw = 0;
  } else {
    car.position.z = j + 2;
    car.yaw = Math.PI / 2;
  }
  car.velocity.set(0, 0);
  car.yawRate = 0;
}

function driveCars(dt, controls) {
  const cars = [...replicas.cars.values()];
  const steps = Math.ceil(dt / (1 / 120));
  for (let i = 0; i < steps; i++) {
    const h = dt / steps;
    for (const car of cars) {
      if (car === activeCar) {
        const before = { x: car.velocity.x, z: car.velocity.y };
        car.update(h, { throttle: controls.axisForward(), steer: controls.axisLeft(), handbrake: controls.down('Space') }, cars);
        // Choc violent contre un vehicule pilote par le serveur : on le signale.
        if (Math.hypot(before.x, before.z) > 5) reportRam(car, before, cars);
      } else if (car.info?.kind === 'parked' && !car.info.driver && car.velocity.lengthSq() > 0.05) {
        car.update(h, null, cars);
      } else if (car !== activeCar) {
        car.velocity.set(0, 0);
      }
    }
  }
}

// Choc violent contre un mur ou une voiture : le serveur en deduit les degats.
let lastCarSpeed = 0;
function reportCrash(car) {
  if (!car) { lastCarSpeed = 0; return; }
  const speed = Math.abs(car.speed);
  const drop = lastCarSpeed - speed;
  if (drop > 5 && car.health > 0) net.send('crash', { amount: drop * 2.4 });
  lastCarSpeed = speed;
}

function reportRam(mine, velocity, cars) {
  for (const other of cars) {
    if (other === mine || other.info?.driver || other.info?.kind === 'parked') continue;
    if (Math.hypot(other.position.x - mine.position.x, other.position.z - mine.position.z) > 4.6) continue;
    const now = performance.now();
    if (now - (ramCooldown.get(other.id) ?? 0) < 700) continue;
    ramCooldown.set(other.id, now);
    net.send('ram', { car: other.id, vx: velocity.x * 0.6, vz: velocity.z * 0.6 });
  }
}

// ---------- Armes ----------
function equip(next) {
  if (next === 'rifle' && !me?.owned.includes('rifle')) {
    hud.feed("Fusil d'assaut : à acheter à la boutique (800 $)");
    next = null;
  }
  weapon = next;
  reloading = 0;
  player.equip(next);
}

function reload() {
  if (weapon && !reloading && ammo[weapon] < WEAPONS[weapon].clip) reloading = WEAPONS[weapon].reload;
}

function handleWeapons(dt, controls) {
  cooldown -= dt;
  shooting -= dt;
  if (activities.shopOpen) return;             // les chiffres servent aux achats
  if (controls.hit('Digit1', 'Numpad1')) equip('pistol');
  if (controls.hit('Digit2', 'Numpad2')) equip('rifle');
  if (controls.hit('Digit3', 'Numpad3')) equip(null);
  if (input.wheel && !activeCar) {
    const order = me?.owned.includes('rifle') ? [null, 'pistol', 'rifle'] : [null, 'pistol'];
    equip(order[(order.indexOf(weapon) + input.wheel + order.length) % order.length]);
  }
  if (!weapon || activeCar || player.dead) return;
  if (reloading) {
    reloading = Math.max(0, reloading - dt);
    if (!reloading) ammo[weapon] = WEAPONS[weapon].clip;
    return;
  }
  if (controls.hit('KeyR')) reload();
  const spec = WEAPONS[weapon];
  const trigger = spec.auto ? input.fire : input.firePressed;
  if (!trigger || !controls.fire && !controls.firePressed || cooldown > 0) return;
  if (!ammo[weapon]) { reload(); return; }
  ammo[weapon]--;
  cooldown = spec.delay;
  shooting = 0.7;
  const direction = camera.getWorldDirection(new THREE.Vector3());
  const spread = spec.spread * (input.aim ? 0.4 : 1.4);
  direction.x += (Math.random() - 0.5) * spread * 2;
  direction.y += (Math.random() - 0.5) * spread * 2;
  direction.z += (Math.random() - 0.5) * spread * 2;
  sendState();                                   // le serveur doit connaitre l'arme et la position
  net.send('shoot', { ox: camera.position.x, oy: camera.position.y, oz: camera.position.z, dx: direction.x, dy: direction.y, dz: direction.z });
  sound.shot(0.8);
  rig.pitch -= weapon === 'rifle' ? 0.004 : 0.012;    // recul
  if (!ammo[weapon]) reload();
}

// ---------- Boucle ----------
function sendState() {
  if (!joined) return;
  const state = { x: player.position.x, y: player.position.y, z: player.position.z, yaw: player.yaw, speed: player.speed, air: player.airborne, aim: player.aiming, pitch: rig.pitch, weapon, jacket: player.jacketIndex };
  if (activeCar) {
    state.carState = { x: activeCar.position.x, z: activeCar.position.z, yaw: activeCar.yaw, speed: activeCar.speed, steer: activeCar.steer, braking: activeCar.braking };
  }
  state.pushed = [...replicas.cars.values()]
    .filter((c) => c !== activeCar && c.info?.kind === 'parked' && !c.info.driver && c.velocity.lengthSq() > 0.05)
    .map((c) => ({ id: c.id, x: c.position.x, z: c.position.z, yaw: c.yaw }));
  net.send('state', state);
}

const still = { axisForward: () => 0, axisLeft: () => 0, down: () => false, hit: () => false, fire: false, firePressed: false };
const timer = new THREE.Timer();
let elapsed = 0;
let frames = 0;
let fpsTime = 0;

function step(dt) {
  elapsed += dt;
  net.update(dt);
  const controls = input.active && !input.typing && !player.dead && joined ? input : still;

  if (input.active && !input.typing && input.hit('KeyT', 'Enter')) openChat();
  if (controls.hit('KeyE', 'KeyF')) {
    const car = !activeCar && !ride && nearestCar();
    if (activeCar || ride) exitCar();
    else if (car) net.send('enter', { car: car.id });
  }
  if (controls.hit('KeyC')) player.nextJacket(me?.owned);
  if (controls.hit('KeyX')) net.send('cancel', {});
  const here = activities.hint(player.position, me, !!activeCar);
  if (here.marker !== 'shop' || activeCar) activities.shopOpen = false;
  if (controls.hit('KeyV')) {
    if (here.marker === 'shop' && !activeCar) activities.shopOpen = !activities.shopOpen;
    else { sendState(); net.send('action', {}); }
  }
  if (activities.shopOpen) {
    SHOP.forEach((item, i) => { if (controls.hit(`Digit${i + 1}`, `Numpad${i + 1}`)) net.send('buy', { item: item.id }); });
    if (me) activities.renderShop(me);
  }
  activities.shop.hidden = !activities.shopOpen;
  if (controls.hit('KeyR') && activeCar) resetCar(activeCar);
  if (controls.hit('KeyG')) {
    highQuality = !highQuality;
    bloom.enabled = highQuality;
    renderer.shadowMap.enabled = highQuality;
    ground.setEnabled(highQuality);
    scene.traverse((o) => { if (o.material) [o.material].flat().forEach((m) => { m.needsUpdate = true; }); });
    resize();
  }

  driveCars(dt, controls);
  const armed = !!weapon && !player.dead && (controls === input && input.aim || shooting > 0);
  const aiming = !activeCar && !ride && armed;
  player.aimPitch = rig.pitch;
  const vehicle = activeCar ?? ride;
  if (vehicle) player.position.copy(vehicle.position);
  else if (player.dead) { player.speed = 0; player.animate(dt); player.sync(); }
  else player.update(dt, controls, rig.yaw, replicas.cars.values(), aiming);

  const focus = vehicle ? vehicle.position : player.position;
  rig.update(dt, input, focus, vehicle, aiming);
  replicas.update(dt, { myId: net.id, activeCar, camera });
  handleWeapons(dt, controls);

  sendTimer -= dt;
  if (sendTimer <= 0) { sendTimer = 1 / 20; sendState(); }

  // Gyrophares : lumiere et son selon la patrouille la plus proche.
  const sirens = [...replicas.cars.values()].filter((c) => c.siren && c !== activeCar)
    .sort((a, b) => a.position.distanceToSquared(focus) - b.position.distanceToSquared(focus));
  for (const car of replicas.cars.values()) { car.flash(elapsed); effects.burn(car, dt, camera); }
  reportCrash(activeCar);
  effects.update(dt, sirens, elapsed);
  sound.update(sirens.length ? Math.max(0, 1 - sirens[0].position.distanceTo(focus) / 90) : 0, elapsed);

  audio.update({ vehicle, driving: !!activeCar, throttle: activeCar && controls.axisForward() !== 0 ? 1 : 0, horn: !!activeCar && controls.down('KeyH'), rain: env.rain });
  if (vehicle && controls.hit('KeyN')) hud.feed(audio.nextStation());
  const station = audio.ready && vehicle && audio.radio.station >= 0 ? `RADIO · ${audio.radio.stationName()}` : '';
  if (radioLabel.textContent !== station) radioLabel.textContent = station;
  radioLabel.hidden = !station;

  carLights.update(activeCar);
  lightPool.update(dt, focus);
  props.update(replicas.time);
  // Heure, meteo et eclairs (calcules depuis l'horloge du serveur : identiques pour tous).
  const strike = atmosphere.update(worldTime(), dt);
  sky.light.copy(atmosphere.dir);
  ground.setWetness(env.wet);
  rain.update(performance.now() / 1000, camera, env.rain, env.night);
  if (strike) audio.thunder(strike.delay);
  const time = atmosphere.clock();
  if (clockLabel.textContent !== time) clockLabel.textContent = time;
  sky.follow(focus);

  const near = !vehicle && !player.dead && nearestCar();
  let prompt = near ? (near.info?.driver ? 'E — Monter en passager' : 'E — Monter dans la voiture') : vehicle && Math.abs(vehicle.speed) <= 6 ? 'E — Descendre' : '';
  if (here.text && !activities.shopOpen) prompt = here.text;
  if (ride && !prompt) prompt = 'Passager · tu peux tirer (1 pistolet, clic)';
  const goal = activities.update(elapsed, { me, race: replicas.latest?.race, myId: net.id, position: focus });
  if (activeCar?.info?.fire) prompt = 'La voiture va exploser — E pour sauter !';
  else if (activeCar && activeCar.health <= 0) prompt = 'Moteur hors service — E pour descendre';
  const others = (replicas.latest?.p ?? []).filter((p) => p.id !== net.id);
  const weaponText = !weapon ? 'Mains nues' : `${WEAPONS[weapon].name}  ${reloading ? 'rechargement…' : `${ammo[weapon]} / ${WEAPONS[weapon].clip}`}`;
  hud.scores(input.active && !input.typing && input.down('Tab'), replicas.latest?.p ?? [], net.id, dt);
  hud.update(dt, { position: focus, yaw: rig.yaw - Math.PI, cars: replicas.cars.values(), players: others, activeCar, prompt: input.active ? prompt : '', me, weaponText, aiming: aiming || (!!ride && armed), time: elapsed, markers: MARKERS, goal, cops: replicas.latest?.o ?? [] });
}

function draw() {
  ground.render(camera, [props.decals]);
  composer.render();
}

function frame(timestamp) {
  timer.update(timestamp);
  const dt = Math.min(timer.getDelta(), 0.05);
  step(dt);
  draw();
  input.endFrame();

  frames++;
  fpsTime += dt;
  if (fpsTime >= 0.5) {
    const count = replicas.latest?.p.length ?? 0;
    $('fps').textContent = `${Math.round(frames / fpsTime)} FPS · ${highQuality ? 'haute' : 'basse'}${net.online ? ` · ${count} joueur(s)` : ''}`;
    frames = 0;
    fpsTime = 0;
  }
}
renderer.setAnimationLoop(frame);

// Acces pour le debogage depuis la console du navigateur.
window.game = { audio, activities, get ride() { return ride; }, step, draw, input, player, rig, scene, renderer, camera, net, replicas, get activeCar() { return activeCar; }, get me() { return me; } };
