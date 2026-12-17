// Sons synthetises dans le navigateur (aucun fichier, aucun droit d'auteur) :
// moteur, pneus, klaxon, pluie, chocs et trois stations de radio composees ici.
const midi = (m) => 440 * 2 ** ((m - 69) / 12);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pick = (list) => list[Math.floor(Math.random() * list.length)];

function makeNoise(ctx, seconds) {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

function loopNoise(ctx, buffer) {
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.start();
  return source;
}

// ---------- Stations ----------
const LOFI = [[50, 57, 60, 64], [43, 53, 59, 64], [48, 55, 59, 64], [45, 52, 60, 64]];
const PENTATONIC = [57, 60, 62, 64, 67, 69, 72, 76];

const lofi = {
  name: 'Lo-Fi Crépuscule', level: 1, steps: 16, dur: () => 60 / 76 / 4,
  tick(r, s, bar, t) {
    const sd = 60 / 76 / 4;
    const lazy = (s % 2) * sd * 0.28;
    const chord = LOFI[bar % 4];
    if (s === 0) {
      chord.forEach((m, i) => r.tone(t + i * 0.025, m, sd * 15, { type: 'triangle', gain: 0.055, lp: 1800, detune: (i - 1.5) * 6, attack: 0.04 }));
    }
    if (s === 0 || s === 10) { r.tone(t + lazy, chord[0] - 12, sd * 5, { gain: 0.32 }); r.kick(t, 0.75); }
    if (s === 6 || s === 14) chord.slice(1).forEach((m) => r.tone(t + lazy, m + 12, sd * 4, { gain: 0.04, lp: 2500 }));
    if (s === 4 || s === 12) r.snare(t + lazy, 0.35);
    if (s % 2 === 0) r.hit(t + lazy, 0.05, { freq: 7000, gain: 0.07 + Math.random() * 0.04 });
    if (s % 4 === 2 && Math.random() < 0.45) r.tone(t + lazy, pick(PENTATONIC), sd * 3, { gain: 0.07, lp: 3000 });
    if (Math.random() < 0.25) r.hit(t, 0.02, { freq: 4500, gain: 0.025 });     // craquements de vinyle
  },
};

const SYNTH_ROOTS = [45, 41, 48, 43];
const SYNTH_CHORDS = [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]];
const synth = {
  name: 'Néon FM', level: 0.55, steps: 16, dur: () => 60 / 108 / 4,
  tick(r, s, bar, t) {
    const sd = 60 / 108 / 4;
    const root = SYNTH_ROOTS[bar % 4];
    const chord = SYNTH_CHORDS[bar % 4];
    if (s % 2 === 0) r.tone(t, s % 4 === 0 ? root - 24 : root - 12, sd * 1.8, { type: 'sawtooth', gain: 0.15, lp: 500 });
    const note = chord[[0, 1, 2, 1][s % 4]] + 12 + (s >= 8 ? 12 : 0);
    r.tone(t, note, sd * 1.5, { type: 'sawtooth', gain: 0.045, lp: 2200 + (bar % 4) * 300, detune: (s % 2 ? 7 : -7) });
    if (s === 0) chord.forEach((m) => r.tone(t, m, sd * 16, { type: 'sawtooth', gain: 0.025, lp: 900, attack: 0.25 }));
    if (s % 4 === 0) r.kick(t, 0.85);
    if (s === 4 || s === 12) r.snare(t, 0.5);
    if (s % 4 === 2) r.hit(t, 0.09, { freq: 7500, gain: 0.09 });
    if (bar % 4 === 3 && s === 0) r.tone(t, chord[2] + 24, sd * 14, { type: 'triangle', gain: 0.07, lp: 3500, attack: 0.1 });
  },
};

const JAZZ = [
  { bass: [38, 41, 45, 43], chord: [53, 57, 60, 64] },
  { bass: [43, 47, 50, 48], chord: [53, 59, 62, 65] },
  { bass: [36, 40, 43, 41], chord: [55, 59, 64, 67] },
  { bass: [45, 49, 52, 50], chord: [55, 61, 64, 67] },
];
const DORIAN = [62, 64, 65, 67, 69, 72, 74, 76];
const jazz = {
  name: 'Jazz Club', level: 1.5, steps: 12, dur: () => 60 / 128 / 3,
  tick(r, s, bar, t) {
    const { bass, chord } = JAZZ[bar % 4];
    if (s % 3 === 0) r.tone(t, bass[s / 3], 0.4, { type: 'triangle', gain: 0.3, lp: 600 });
    if ([0, 3, 5, 6, 9, 11].includes(s)) r.hit(t, 0.18, { freq: 6500, gain: s % 3 === 0 ? 0.06 : 0.04 });
    if (s === 0) r.kick(t, 0.22);
    if ((s === 5 || s === 11) && Math.random() < 0.7) chord.forEach((m) => r.tone(t, m, 0.35, { type: 'triangle', gain: 0.04, lp: 2200 }));
    if (s % 3 === 0 && Math.random() < 0.45) r.tone(t, pick(DORIAN), 0.5, { gain: 0.09, lp: 2600 });
  },
};

// Pistes reelles (public/audio). Voir README pour les licences.
export const TRACKS = [
  { name: 'Néon FM', file: 'audio/radio1.ogg', level: 0.8 },
  { name: 'Rue 78', file: 'audio/radio2.ogg', level: 0.8 },
  { name: 'Carrefour FM', file: 'audio/radio3.ogg', level: 0.8 },
];

export const STATIONS = [lofi, synth, jazz];

export class Radio {
  constructor(ctx, destination) {
    this.ctx = ctx;
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 6500;
    this.out.connect(tone).connect(destination);
    this.noise = makeNoise(ctx, 1);
    this.tracks = TRACKS.map((t, i) => this.makeTrack(t, i));
    this.station = -1;
    this.active = false;
    this.bus = null;
    this.step = 0;
    this.bar = 0;
    this.nextTime = 0;
  }

  // Piste enregistree : lue en flux (pas de decodage complet en memoire). Si le fichier
  // est introuvable (jouer.html ouvert hors serveur), la station synthetique prend le relais.
  makeTrack(info) {
    try {
      const el = new Audio();
      el.src = info.file;
      el.loop = true;
      el.preload = 'auto';
      const track = { el, ok: true, info };
      el.addEventListener('error', () => { track.ok = false; });
      const gain = this.ctx.createGain();
      gain.gain.value = info.level;
      this.ctx.createMediaElementSource(el).connect(gain).connect(this.out);
      return track;
    } catch { return { ok: false, info }; }
  }

  track() { const t = this.tracks[this.station]; return t && t.ok ? t : null; }

  syncTracks() {
    this.tracks.forEach((t, i) => {
      if (!t.el) return;
      if (i === this.station && this.active && t.ok) t.el.play().catch(() => {});
      else if (!t.el.paused) t.el.pause();
    });
  }

  startTimer() {
    // Un minuteur (et non l'animation) garde la musique reguliere meme si l'onglet est cache.
    this.timer = setInterval(() => this.pump(), 50);
  }

  tune(index) {
    this.cutBus();
    this.station = index;
    this.step = 0;
    this.bar = 0;
    this.nextTime = this.ctx.currentTime + 0.08;
    if (index >= 0) {
      this.bus = this.ctx.createGain();
      this.bus.gain.value = STATIONS[index].level;      // volumes egalises entre stations
      this.bus.connect(this.out);
    }
    this.syncTracks();
  }

  cutBus() {
    if (!this.bus) return;
    const bus = this.bus;
    bus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    setTimeout(() => bus.disconnect(), 700);
    this.bus = null;
  }

  stationName() { return this.track()?.info.name ?? STATIONS[this.station]?.name ?? ''; }

  next() {
    this.tune(this.station >= STATIONS.length - 1 ? -1 : this.station + 1);
    return this.station >= 0 ? this.stationName() : null;
  }

  setActive(on) {
    if (on === this.active) return;
    this.active = on;
    this.out.gain.setTargetAtTime(on ? 0.9 : 0, this.ctx.currentTime, 0.12);
    if (on) this.nextTime = this.ctx.currentTime + 0.08;
    this.syncTracks();
  }

  pump(now = this.ctx.currentTime, ahead = 0.25) {
    if (!this.active || this.station < 0 || !this.bus || this.track()) return;
    const station = STATIONS[this.station];
    if (this.nextTime < now - 0.1) this.nextTime = now + 0.05;
    while (this.nextTime < now + ahead) {
      station.tick(this, this.step, this.bar, this.nextTime);
      this.nextTime += station.dur(this.step);
      if (++this.step >= station.steps) { this.step = 0; this.bar++; }
    }
  }

  tone(t, m, dur, { type = 'sine', gain = 0.2, lp = 0, attack = 0.01, detune = 0 } = {}) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = midi(m);
    osc.detune.value = detune;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(gain, t + Math.min(attack, dur * 0.5));
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    if (lp) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lp;
      osc.connect(filter).connect(env);
    } else osc.connect(env);
    env.connect(this.bus);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  hit(t, dur, { freq = 5000, gain = 0.2 } = {}) {
    const ctx = this.ctx;
    const source = ctx.createBufferSource();
    source.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = freq;
    const env = ctx.createGain();
    env.gain.setValueAtTime(gain, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    source.connect(filter).connect(env).connect(this.bus);
    source.start(t, Math.random() * 0.6);
    source.stop(t + dur + 0.02);
  }

  kick(t, gain) {
    const osc = this.ctx.createOscillator();
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(gain, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    osc.connect(env).connect(this.bus);
    osc.start(t);
    osc.stop(t + 0.32);
  }

  snare(t, gain) {
    this.hit(t, 0.16, { freq: 1800, gain: gain * 0.8 });
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = 190;
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(gain * 0.5, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
    osc.connect(env).connect(this.bus);
    osc.start(t);
    osc.stop(t + 0.12);
  }
}

// ---------- Ambiance et vehicule ----------
export class GameAudio {
  constructor(sound) {
    this.sound = sound;
    this.ready = false;
    this.lastSpeed = 0;
    this.crashAt = 0;
  }

  start() {
    const ctx = this.sound.ctx;
    if (!ctx || this.ready) return;
    this.ctx = ctx;
    this.ready = true;
    ctx.resume?.();
    const noise = makeNoise(ctx, 2);
    this.noise = noise;

    // Moteur : trois oscillateurs filtres
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 400;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineFilter.connect(this.engineGain).connect(ctx.destination);
    this.engine = [['sawtooth', 1, 0.4], ['square', 0.5, 0.4], ['sine', 0.5, 0.8]].map(([type, mult, level]) => {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = 50 * mult;
      const g = ctx.createGain();
      g.gain.value = level;
      osc.connect(g).connect(this.engineFilter);
      osc.start();
      return { osc, mult };
    });

    // Pneus
    const screech = ctx.createBiquadFilter();
    screech.type = 'bandpass';
    screech.frequency.value = 1400;
    screech.Q.value = 3;
    this.screechGain = ctx.createGain();
    this.screechGain.gain.value = 0;
    loopNoise(ctx, noise).connect(screech).connect(this.screechGain).connect(ctx.destination);

    // Pluie
    const high = ctx.createBiquadFilter();
    high.type = 'highpass';
    high.frequency.value = 700;
    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 7000;
    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0.03;
    loopNoise(ctx, noise).connect(high).connect(low).connect(this.rainGain).connect(ctx.destination);

    // Klaxon
    const horn = ctx.createBiquadFilter();
    horn.type = 'lowpass';
    horn.frequency.value = 1800;
    this.hornGain = ctx.createGain();
    this.hornGain.gain.value = 0;
    horn.connect(this.hornGain).connect(ctx.destination);
    for (const f of [415, 523]) {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.value = f;
      osc.connect(horn);
      osc.start();
    }

    this.samples = {};
    this.buffers = {};
    this.launchUntil = 0;
    this.loadSample('moteur', 'audio/moteur.ogg');
    this.loadSample('pneus', 'audio/pneus.ogg');
    this.loadSample('vent', 'audio/vent.ogg');
    this.loadSample('pluie', 'audio/pluie.ogg');
    this.loadBuffer('acceleration', 'audio/acceleration.ogg');

    this.radio = new Radio(ctx, ctx.destination);
    this.radio.tune(0);
    this.radio.startTimer();
  }

  // Charge un enregistrement en boucle ; sans fichier, les sons synthetises restent en place.
  async loadSample(name, url) {
    try {
      const res = await fetch(url);
      if (!res.ok) return;
      const buffer = await this.ctx.decodeAudioData(await res.arrayBuffer());
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      source.connect(gain).connect(this.ctx.destination);
      source.start();
      this.samples[name] = { source, gain };
    } catch { /* repli sur la synthese */ }
  }

  async loadBuffer(name, url) {
    try {
      const res = await fetch(url);
      if (res.ok) this.buffers[name] = await this.ctx.decodeAudioData(await res.arrayBuffer());
    } catch { /* optionnel */ }
  }

  // Reprise des gaz depuis l'arret : vraie accelération enregistrée dans l'habitacle.
  launch() {
    const buffer = this.buffers.acceleration;
    if (!buffer) return;
    const now = this.ctx.currentTime;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.6;
    source.connect(gain).connect(this.ctx.destination);
    source.start(now);
    this.launchUntil = now + buffer.duration;
    this.launchSource = source;
  }

  // Tonnerre synthetise : grondement grave retarde selon la distance de l'eclair.
  thunder(delay = 1) {
    if (!this.ready) return;
    const start = this.ctx.currentTime + delay;
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const low = this.ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.setValueAtTime(420, start);
    low.frequency.exponentialRampToValueAtTime(70, start + 3.5);
    const env = this.ctx.createGain();
    const peak = 0.55 / (1 + delay * 0.5);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(peak, start + 0.12);
    env.gain.setTargetAtTime(peak * 0.5, start + 0.2, 0.5);
    env.gain.exponentialRampToValueAtTime(0.0001, start + 3.8);
    source.connect(low).connect(env).connect(this.ctx.destination);
    source.start(start);
    source.stop(start + 4);
  }

  // Touche N : station suivante, puis radio eteinte.
  nextStation() {
    if (!this.ready) return '';
    const name = this.radio.next();
    return name ? `Radio : ${name}` : 'Radio éteinte';
  }

  crash(strength) {
    const now = this.ctx.currentTime;
    if (now - this.crashAt < 0.3) return;
    this.crashAt = now;
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 700;
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.5 * strength, now);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);
    source.connect(filter).connect(env).connect(this.ctx.destination);
    source.start(now, Math.random());
    source.stop(now + 0.45);
  }

  update({ vehicle, driving, throttle, horn, rain = 0.5 }) {
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    const running = !!vehicle && vehicle.health > 0;
    const speed = vehicle ? Math.abs(vehicle.speed) : 0;
    // Quatre rapports : le regime remonte puis retombe a chaque changement.
    const gear = Math.min(4, Math.floor(speed / 9));
    const ratio = clamp((speed - gear * 9) / 9, 0, 1);
    const f = 46 + ratio * 58 + gear * 7 + throttle * 6;
    const real = this.samples.moteur;
    if (real) {
      // Vrai moteur : la hauteur suit le rapport engage, le volume suit l'acceleration.
      const rate = 0.75 + ratio * 0.85 + gear * 0.12 + throttle * 0.1;
      real.source.playbackRate.setTargetAtTime(rate, now, 0.06);
      const duck = now < this.launchUntil ? 0.35 : 1;
      real.gain.gain.setTargetAtTime(running ? Math.min(0.6, 0.2 + 0.25 * throttle + 0.004 * speed) * duck : 0, now, 0.1);
    }
    for (const { osc, mult } of this.engine) osc.frequency.setTargetAtTime(f * mult, now, 0.06);
    this.engineFilter.frequency.setTargetAtTime(320 + throttle * 650 + speed * 14, now, 0.08);
    this.engineGain.gain.setTargetAtTime(running && !real ? Math.min(0.16, 0.05 + 0.07 * throttle + 0.0015 * speed) : 0, now, 0.1);

    if (driving && running && throttle && speed < 2.5 && this.wasStill && now > this.launchUntil + 1) this.launch();
    this.wasStill = !vehicle || speed < 2.5;

    const slide = vehicle && speed > 4 ? clamp((Math.abs(vehicle.lateral ?? 0) - 2.5) / 6, 0, 1) : 0;
    const hardBrake = vehicle?.braking && speed > 14 ? 0.4 : 0;
    const skid = clamp(slide + hardBrake, 0, 1);
    const tires = this.samples.pneus;
    this.screechGain.gain.setTargetAtTime(tires ? 0 : skid * 0.12, now, 0.05);
    if (tires) tires.gain.gain.setTargetAtTime(skid * 0.5, now, 0.05);
    const wind = this.samples.vent;
    if (wind) wind.gain.gain.setTargetAtTime(vehicle ? clamp(speed / 30, 0, 1) * 0.5 : 0.08, now, 0.3);
    this.hornGain.gain.setTargetAtTime(horn && driving ? 0.09 : 0, now, 0.02);
    // La pluie s'entend selon la meteo : silence par temps sec, averse nette sous l'orage.
    const rainLoop = this.samples.pluie;
    const level = Math.pow(rain, 0.8);
    this.rainGain.gain.setTargetAtTime(rainLoop ? 0 : (vehicle ? 0.018 : 0.035) * level, now, 0.4);
    if (rainLoop) rainLoop.gain.gain.setTargetAtTime((vehicle ? 0.14 : 0.26) * level, now, 0.6);
    this.radio.setActive(!!vehicle);

    if (driving && this.lastSpeed - speed > 3.5) this.crash(clamp((this.lastSpeed - speed) / 12, 0.2, 1));
    this.lastSpeed = vehicle ? speed : 0;
  }
}
