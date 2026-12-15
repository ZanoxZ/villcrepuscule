// Deux transports, une seule interface : Socket.io (multijoueur) ou simulation locale (solo).
import { World } from '../shared/sim.js';

class Emitter {
  constructor() { this.handlers = {}; }
  on(type, fn) { this.handlers[type] = fn; }
  dispatch(type, data) { this.handlers[type]?.(data); }
}

class SocketNet extends Emitter {
  constructor(io) {
    super();
    this.online = true;
    this.name = null;
    this.save = null;
    this.socket = io();
    this.socket.onAny((type, data) => this.dispatch(type, data));
    // Apres une coupure, on rejoint automatiquement la partie.
    this.socket.on('connect', () => { if (this.name) this.socket.emit('join', { name: this.name, save: this.save }); });
  }
  get id() { return this.socket.id; }
  join(name, save) { this.name = name; this.save = save; if (this.socket.connected) this.socket.emit('join', { name, save }); }
  send(type, data) { if (this.socket.connected) this.socket.emit(type, data); }
  update() {}
}

class LocalNet extends Emitter {
  constructor() {
    super();
    this.online = false;
    this.id = 'solo';
    this.world = new World();
    this.lag = 0;
    this.count = 0;
  }
  join(name, save) { this.world.addPlayer(this.id, name, save); }
  send(type, data) { this.world.handle(this.id, type, data); }
  update(dt) {
    this.lag = Math.min(0.25, this.lag + dt);
    while (this.lag >= 1 / 30) {
      this.world.tick(1 / 30);
      this.lag -= 1 / 30;
      if (++this.count % 2 === 0) this.dispatch('snapshot', this.world.snapshot());
    }
    for (const { type, data } of this.world.takeEvents()) this.dispatch(type, data);
  }
}

export const createNet = () => (window.io ? new SocketNet(window.io) : new LocalNet());
