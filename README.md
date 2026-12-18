# Ville Crepuscule - etape 3

## Lancer
- Solo sans installation : double-cliquez sur `jouer.html`.
- Multijoueur : `npm install` puis `npm start`. Sur le meme reseau, les amis ouvrent `http://<IP-de-votre-PC>:3000`.
- Sur Internet : deployez le dossier sur un hebergeur Node (commande `npm start`, le port vient de la variable PORT).
- Apres une modification du code, `npm run build:standalone` regenere `jouer.html`.

## Commandes
| Touche (AZERTY / QWERTY) | Action |
|---|---|
| Clic | capturer la souris (Echap pour la liberer) |
| Souris | camera |
| ZQSD / WASD, ou fleches | marcher / conduire |
| Maj | courir |
| Espace | sauter / frein a main (drift) |
| E ou F | monter / descendre de voiture |
| 1 / 2 / 3, molette | pistolet / fusil / ranger |
| Clic droit / clic gauche | viser / tirer |
| T ou Entree | chat |
| V | accepter une mission, ouvrir la boutique, garage, course |
| X | abandonner la mission |
| N / H | radio (3 stations puis eteinte) / klaxon, en voiture |
| E pres d'un joueur au volant | monter en passager (3 places), on peut tirer |
| C | changer la couleur de la veste |
| R | recharger / remettre la voiture sur la route |
| G | qualite haute / basse |

## Architecture
`public/js/shared/sim.js` est la simulation autoritaire (trafic, pietons, police, tirs, sante). Le serveur l'execute en multijoueur, le navigateur en solo.
Les deplacements de chaque joueur sont calcules par son propre client : suffisant entre amis, pas protege contre la triche.

## Mettre en ligne
- Lien temporaire depuis votre PC Windows : double-cliquez sur `en-ligne.bat`.
- Lien permanent : poussez ce dossier sur GitHub, puis sur render.com choisissez New > Blueprint et ce depot (`render.yaml` est pret).

## Sons et crédits
Moteur, pneus, vent et radios sont de vrais enregistrements (dossier `public/audio`). Le klaxon et les chocs restent synthétisés par le code. Sans les fichiers (par exemple `jouer.html` ouvert seul), le jeu retombe sur des sons synthétisés.

- Musique des radios : « Syntheticity », « Thugs », « Crossroads » par Tanner Helland, licence CC BY 4.0, https://github.com/tannerhelland/free-music
- Moteur : MarlonHJ (Freesound 242740), CC0
- Pneus qui crissent : audible-edge (Tom Haigh), CC BY 3.0, via OpenGameArt (qubodup)
- Vent : OpenGameArt « wind whoosh loop », CC0
- Coup de feu (eaglaxle), pluie (liecio), accélération dans l'habitacle (freesound_community) : fichiers fournis par le joueur, licence Pixabay
- Fichiers récupérés via https://github.com/esensar/bugged-racing

## Jour, nuit et météo
Une journée de jeu dure 12 minutes réelles (24 h de jeu, on démarre à 18 h 30). L'heure, la pluie et les éclairs sont calculés à partir de l'horloge du serveur : tous les joueurs voient la même chose. La pluie et le tonnerre sont synthétisés ou issus des fichiers de `public/audio`. L'heure s'affiche en haut à gauche.

## Police à pied et barrages
- 3 étoiles : des policiers à pied convergent vers le suspect (3 par étoile au-dessus de 2), tirent et peuvent t'arrêter au contact si tu restes immobile.
- 4 étoiles : un barrage de 3 voitures coupe la rue devant toi (2 barrages à 5 étoiles), avec des agents postés derrière. Les voitures sont immobiles, mais on peut les détruire à l'arme ou les faire exploser.
- Les policiers se tuent à l'arme, en les écrasant ou avec une explosion, et se dispersent quand la recherche s'arrête. Ils apparaissent en bleu et rouge sur la mini-carte.
