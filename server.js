// Serveur du jeu : fichiers statiques + simulation autoritaire diffusee par Socket.io.
import express from 'express';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { Server } from 'socket.io';
import { World } from './public/js/shared/sim.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, { maxHttpBufferSize: 1e4 });
const PORT = process.env.PORT || 3000;
const TICK = 1 / 30;
const MAX_PLAYERS = 24;

app.use(express.static(path.join(root, 'public')));
// Three.js servi depuis node_modules : aucun CDN requis.
app.use('/vendor/three', express.static(path.join(root, 'node_modules', 'three')));

const world = new World();

io.on('connection', (socket) => {
  // Serveur public : on ignore les clients qui inondent de messages.
  let windowStart = 0;
  let received = 0;
  let lastChat = 0;
  socket.use(([type], next) => {
    const now = Date.now();
    if (now - windowStart > 1000) { windowStart = now; received = 0; }
    if (++received > 90) return;
    if (type === 'chat') {
      if (now - lastChat < 800) return;
      lastChat = now;
    }
    next();
  });
  socket.on('join', (data) => {
    if (world.players.has(socket.id)) return;
    if (world.players.size >= MAX_PLAYERS) { socket.emit('feed', 'Serveur complet'); return; }
    world.addPlayer(socket.id, data?.name, data?.save);
  });
  for (const type of ['state', 'enter', 'exit', 'shoot', 'ram', 'crash', 'chat', 'action', 'buy', 'cancel']) {
    socket.on(type, (data) => {
      // Une donnee mal formee d'un client ne doit jamais arreter le serveur.
      try { world.handle(socket.id, type, data ?? {}); } catch (error) { console.warn(type, error.message); }
    });
  }
  socket.on('disconnect', (reason) => { if (process.env.DEBUG) console.log('disconnect', reason); world.removePlayer(socket.id); });
  if (process.env.DEBUG) socket.onAny((t, d) => { if (t !== 'state') console.log('recv', t, JSON.stringify(d), JSON.stringify(world.players.get(socket.id), ['x','z','weapon','dead','stars','health'])); });
});

let previous = performance.now();
let lag = 0;
let count = 0;
setInterval(() => {
  const now = performance.now();
  lag = Math.min(0.25, lag + (now - previous) / 1000);
  previous = now;
  while (lag >= TICK) {
    world.tick(TICK);
    lag -= TICK;
    if (++count % 2 === 0) io.volatile.emit('snapshot', world.snapshot());   // 15 Hz
  }
  for (const { type, data, to } of world.takeEvents()) (to ? io.to(to) : io).emit(type, data);
}, 1000 * TICK);

httpServer.listen(PORT, () => console.log(`Jeu disponible sur http://localhost:${PORT}`));
