// Regroupe le jeu (Three.js inclus) en un seul fichier jouer.html, ouvrable par double-clic.
import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';

const result = await build({
  entryPoints: ['public/js/main.js'],
  bundle: true, format: 'iife', minify: true, write: false, target: 'es2020',
});
const js = result.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
const css = await readFile('public/css/style.css', 'utf8');
const html = (await readFile('public/index.html', 'utf8'))
  .replace('<link rel="stylesheet" href="css/style.css">', () => `<style>${css}</style>`)
  .replace('<script src="/socket.io/socket.io.js"></script>', '')
  .replace(/<script type="importmap">[\s\S]*?<\/script>/, '')
  .replace('<script type="module" src="js/main.js"></script>', () => `<script>${js}</script>`);
await writeFile('jouer.html', html);
console.log('jouer.html genere');
