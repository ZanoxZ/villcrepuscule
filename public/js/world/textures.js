// Toutes les textures sont peintes en pixel-art sur canvas : aucun fichier image a charger.
import * as THREE from 'three';
import { makeRandom } from '../config.js';

const rand = makeRandom(7);
const pick = (list) => list[Math.floor(rand() * list.length)];

export function canvasTexture(w, h, paint, { repeat = false } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  paint(canvas.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;                 // pixels nets de pres
  tex.minFilter = THREE.NearestMipmapLinearFilter;     // sans scintillement au loin
  tex.anisotropy = 8;
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function speckle(g, w, h, colors, count, size = 2) {
  for (let i = 0; i < count; i++) {
    g.fillStyle = pick(colors);
    g.fillRect(Math.floor(rand() * w / size) * size, Math.floor(rand() * h / size) * size, size, size);
  }
}

// Facade : 4 travees x 4 etages. Renvoie la couleur et la carte emissive (fenetres allumees).
export function facadeTextures(style) {
  const windows = [];
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      const lit = rand() < 0.34;
      windows.push({ x: x * 64 + 12, y: y * 64 + 10, lit, color: lit ? pick(['#ffc46b', '#ffa94d', '#ffe0a3', '#9fd8ff']) : null, blind: rand() * 22, person: rand() < 0.2 });
    }
  }
  const drawWindow = (g, win) => {
    g.fillStyle = win.color;
    g.fillRect(win.x + 3, win.y + 3, 34, 40);
    g.fillStyle = 'rgba(90,35,20,0.55)';
    g.fillRect(win.x + 3, win.y + 3, 34, win.blind);
    g.fillRect(win.x + 3, win.y + 3, 6, 40);
    if (win.person) {
      g.fillStyle = 'rgba(40,18,30,0.8)';
      g.fillRect(win.x + 20, win.y + 20, 10, 10);
      g.fillRect(win.x + 16, win.y + 30, 18, 13);
    }
    g.fillStyle = '#2a1c2c';
    g.fillRect(win.x + 19, win.y + 3, 2, 40);
    g.fillRect(win.x + 3, win.y + 22, 34, 2);
  };

  const map = canvasTexture(256, 256, (g) => {
    g.fillStyle = style.mortar;
    g.fillRect(0, 0, 256, 256);
    if (style.brick) {
      for (let y = 0; y < 256; y += 8) {
        for (let x = (y / 8) % 2 ? -8 : 0; x < 256; x += 16) {
          g.fillStyle = pick(style.colors);
          g.fillRect(x, y, 15, 7);
        }
      }
    } else {
      g.fillStyle = style.colors[0];
      g.fillRect(0, 0, 256, 256);
      speckle(g, 256, 256, style.colors, 900);
    }
    for (let y = 0; y < 4; y++) {
      g.fillStyle = style.trim;
      g.fillRect(0, y * 64 + 58, 256, 4);
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(0, y * 64 + 62, 256, 2);
    }
    for (const win of windows) {
      g.fillStyle = style.trim;
      g.fillRect(win.x - 2, win.y - 4, 44, 52);
      g.fillStyle = '#17142a';
      g.fillRect(win.x, win.y, 40, 46);
      if (win.lit) {
        drawWindow(g, win);
      } else {
        g.fillStyle = '#39406b';
        g.fillRect(win.x + 3, win.y + 3, 34, 40);
        g.fillStyle = '#5a6397';
        for (let i = 0; i < 12; i++) g.fillRect(win.x + 5 + i * 2, win.y + 30 - i * 2, 4, 2);
        g.fillStyle = '#17142a';
        g.fillRect(win.x + 19, win.y + 3, 2, 40);
      }
    }
  }, { repeat: true });

  const glow = canvasTexture(256, 256, (g) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, 256, 256);
    for (const win of windows) if (win.lit) drawWindow(g, win);
  }, { repeat: true });

  return { map, glow };
}

// Vitrine complete : enseigne, porte, vitres eclairees et marchandises.
export function shopTexture(shop) {
  const paint = (emissive) => (g, w, h) => {
    g.fillStyle = emissive ? '#000' : shop.wall;
    g.fillRect(0, 0, w, h);
    // Bandeau d'enseigne
    g.fillStyle = emissive ? '#160509' : shop.band;
    g.fillRect(4, 4, w - 8, 36);
    g.fillStyle = shop.text;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `${shop.font} 27px Georgia, serif`;
    g.fillText(shop.name, w / 2, 23, w - 30);
    for (let x = 10; x < w - 8; x += 12) g.fillRect(x, 41, 3, 3);
    // Vitrines
    for (const [x, width] of [[10, 118], [192, 118]]) {
      const grad = g.createLinearGradient(0, 50, 0, 118);
      grad.addColorStop(0, emissive ? '#a86a35' : '#ffcf86');
      grad.addColorStop(1, emissive ? '#55291c' : '#a9583c');
      g.fillStyle = grad;
      g.fillRect(x, 50, width, 68);
      const r = makeRandom(shop.name.length * 31 + x);
      for (let shelf = 72; shelf < 118; shelf += 22) {
        g.fillStyle = emissive ? '#1b0b08' : '#4a2420';
        g.fillRect(x, shelf + 12, width, 3);
        for (let i = x + 4; i < x + width - 10; i += 11) {
          g.fillStyle = emissive ? '#2a120c' : ['#7a2e3a', '#2f5d62', '#c4843a', '#3d3a6b'][Math.floor(r() * 4)];
          const tall = 6 + Math.floor(r() * 9);
          g.fillRect(i, shelf + 12 - tall, 7, tall);
        }
      }
      g.fillStyle = emissive ? '#000' : '#241625';
      g.fillRect(x + width / 2 - 2, 50, 4, 68);
      g.fillRect(x, 62, width, 3);
    }
    // Porte
    g.fillStyle = emissive ? '#000' : '#2c1a28';
    g.fillRect(136, 48, 48, 80);
    g.fillStyle = emissive ? '#6b4020' : '#d99a5b';
    g.fillRect(142, 55, 16, 46);
    g.fillRect(162, 55, 16, 46);
    if (shop.poster) {
      g.fillStyle = '#e8326b';
      g.fillRect(36, 56, 66, 58);
      g.fillStyle = '#7ff5e0';
      g.font = 'bold 13px sans-serif';
      g.fillText(shop.poster, 69, 66);
      g.fillRect(56, 76, 16, 20);
      g.fillRect(56, 88, 30, 9);
      g.fillStyle = '#fff3c4';
      for (const x of [58, 68, 78]) g.fillRect(x, 99, 7, 7);
      g.font = 'bold 9px sans-serif';
      g.fillText('TOUTES TAILLES', 69, 111);
    }
    if (!emissive) {
      g.fillStyle = '#3a2a3e';
      g.fillRect(0, 122, w, 6);
    }
  };
  return { map: canvasTexture(320, 128, paint(false)), glow: canvasTexture(320, 128, paint(true)) };
}

// Une cellule de chaussee (64 m) : les rues longent les quatre bords du canvas.
export function roadTexture() {
  return canvasTexture(1024, 1024, (g, S) => {
    const m = S / 64; // pixels par metre
    g.fillStyle = '#262736';
    g.fillRect(0, 0, S, S);
    speckle(g, S, S, ['#20212e', '#2c2d3e', '#232433', '#31324a'], 26000, 3);
    for (let i = 0; i < 4; i++) {
      // La cellule est tournee de 90 degres a chaque passage pour dessiner les 4 bords.
      g.save();
      g.translate(S / 2, S / 2);
      g.rotate((i * Math.PI) / 2);
      g.translate(-S / 2, -S / 2);
      const from = 13 * m;
      const length = S - 26 * m;
      g.fillStyle = '#d6a23c';                      // double ligne centrale
      g.fillRect(from, 0.12 * m, length, 0.14 * m);
      g.fillStyle = '#b9bccb';
      for (let x = from; x < from + length; x += 6 * m) g.fillRect(x, 3.9 * m, 3 * m, 0.15 * m);
      g.fillRect(from, 5.6 * m, length, 0.1 * m);   // bande de stationnement
      g.fillRect(10.9 * m, 0, 0.45 * m, 8 * m);     // lignes d'arret
      g.fillRect(S - 11.35 * m, 0, 0.45 * m, 8 * m);
      for (let y = 0.5; y < 7.6; y += 1.3) {        // passages pietons
        g.fillRect(8.2 * m, y * m, 2.4 * m, 0.7 * m);
        g.fillRect(S - 10.6 * m, y * m, 2.4 * m, 0.7 * m);
      }
      g.restore();
    }
    speckle(g, S, S, ['#262736'], 5000, 2);         // usure de la peinture
  }, { repeat: true });
}

// Dalles de trottoir (4 m x 4 m par repetition).
export function sidewalkTexture() {
  return canvasTexture(128, 128, (g) => {
    g.fillStyle = '#6d6880';
    g.fillRect(0, 0, 128, 128);
    speckle(g, 128, 128, ['#645f77', '#76718a', '#5d5870'], 900);
    g.fillStyle = '#45415a';
    for (const p of [0, 64]) {
      g.fillRect(p, 0, 2, 128);
      g.fillRect(0, p, 128, 2);
    }
  }, { repeat: true });
}

// Frise en zigzag le long des trottoirs.
export function friezeTexture() {
  return canvasTexture(64, 32, (g) => {
    g.fillStyle = '#5e3040';
    g.fillRect(0, 0, 64, 32);
    g.fillStyle = '#94665f';
    g.fillRect(0, 2, 64, 3);
    g.fillRect(0, 27, 64, 3);
    for (let x = 0; x < 64; x += 2) g.fillRect(x, 8 + Math.abs((x % 32) - 16), 3, 4);
  }, { repeat: true });
}

export function leafTexture(colors) {
  return canvasTexture(64, 64, (g) => {
    for (let i = 0; i < 90; i++) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * 27;
      g.fillStyle = pick(colors);
      const x = Math.round(32 + Math.cos(a) * r);
      const y = Math.round(32 + Math.sin(a) * r);
      g.fillRect(x - 3, y - 1, 7, 3);
      g.fillRect(x - 1, y - 3, 3, 7);
    }
  });
}

export function rimTexture() {
  return canvasTexture(64, 64, (g) => {
    g.fillStyle = '#141318';
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#b9bdcc';
    g.beginPath(); g.arc(32, 32, 22, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#34343f';
    for (let i = 0; i < 6; i++) {
      g.beginPath();
      g.moveTo(32, 32);
      g.arc(32, 32, 18, i * 1.047 + 0.2, i * 1.047 + 0.8);
      g.fill();
    }
    g.fillStyle = '#d8dbe6';
    g.beginPath(); g.arc(32, 32, 6, 0, Math.PI * 2); g.fill();
  });
}

export function labelTexture(text, bg, fg, w = 128, h = 32, font = 'bold 20px sans-serif') {
  return canvasTexture(w, h, (g) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = fg;
    g.lineWidth = 2;
    g.strokeRect(2, 2, w - 4, h - 4);
    g.fillStyle = fg;
    g.font = font;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 1, w - 10);
  });
}

// Halo doux pour lampadaires et flaques de lumiere.
export function glowTexture() {
  const tex = canvasTexture(64, 64, (g) => {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.35)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  });
  tex.magFilter = THREE.LinearFilter;
  return tex;
}
