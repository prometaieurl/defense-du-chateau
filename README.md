# Défense du château

Un jeu de défense médiéval pour téléphone, à jouer dans le navigateur : on pose des tours
d'archers et des catapultes le long du chemin pour arrêter douze vagues de squelettes avant
qu'elles n'atteignent le château.

## Jouer

Le jeu est en ligne : **https://prometaieurl.github.io/defense-du-chateau/**

- Choisir une défense dans la barre du bas, puis toucher une case libre pour la construire.
- Toucher une tour déjà posée pour l'améliorer (trois niveaux) ou la revendre.
- Le bouton « ×1 / ×2 » en haut à droite accélère la partie ; le haut-parleur coupe le son.

Sur téléphone, le menu du navigateur propose « Ajouter à l'écran d'accueil » : le jeu
s'ouvre alors en plein écran, comme une application.

## Modifier le jeu

Il faut [Node.js](https://nodejs.org) installé.

| Commande | Effet |
|---|---|
| `npm install` | Télécharge les bibliothèques (une seule fois) |
| `npm run dev` | Lance le jeu sur l'ordinateur, à l'adresse http://localhost:5173 |
| `npm run dev:phone` | Idem, et le rend accessible aux téléphones du même Wi-Fi |
| `npm run paquets` | Regroupe les modèles 3D du dossier `modeles/` (à relancer si on en ajoute) |
| `npm run page-claude` | Compile le jeu et prépare sa page privée pour Claude, dans `dist/` |
| `npm run publier` | Compile le jeu et le met en ligne sur GitHub Pages (compte GitHub requis) |

Les fichiers à connaître, dans `src/` :

- `config.js` : tous les réglages (prix et force des tours, ennemis, vagues). C'est là qu'on
  équilibre le jeu.
- `main.js` : le jeu lui-même (boucle, tours, ennemis, interface).
- `scenery.js` et `ground.js` : le décor et le sol.
- `fx.js` et `audio.js` : les effets visuels et les sons.
- `simulate.js` : un outil qui joue des parties accélérées pour mesurer la difficulté après
  un changement (dans la console du navigateur : `__sim.report()`).

Les modèles 3D utilisés par le jeu sont dans `modeles/`. Le jeu ne les charge pas un par un :
`npm run paquets` les regroupe en deux fichiers, `public/models/medieval.json` et
`public/models/skeletons.json`. Le dossier `modeles-en-reserve/` contient d'autres modèles des
mêmes packs, pas encore utilisés ; pour s'en servir, en copier un dans `modeles/` et relancer
`npm run paquets`.

## Crédits

- Modèles 3D : packs KayKit « Medieval Hexagon Pack » et « Character Pack : Skeletons » de
  [Kay Lousberg](https://www.kaylousberg.com), licence CC0.
- Bruitages : créés avec Fish Audio.
- Moteur 3D : [three.js](https://threejs.org).
- Code écrit avec Claude.
