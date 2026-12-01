# Défense du château

Un jeu de défense médiéval pour téléphone, à jouer dans le navigateur : on pose des tours
le long du chemin, on envoie un héros barrer la route et on déclenche des pouvoirs pour
arrêter quinze vagues de squelettes et cinq boss avant qu'ils n'atteignent le château.

## Jouer

Le jeu est en ligne : **https://prometaieurl.github.io/defense-du-chateau/**

- Au départ, choisir son héros :
  - **chevalier** : solide, retient trois ennemis ;
  - **archère** : tire vite et loin ;
  - **magicien** : boules de feu qui touchent tout un groupe, mais fragile.

  Chacun a deux sorts et deux talents, qui se débloquent après les vagues 2, 5 et 8.
- Choisir une défense dans la barre du bas, puis toucher une case libre pour la construire.
  Quatre défenses : archers (tir rapide), catapulte (explosion), baliste (gros dégâts, perce
  les boucliers) et tour de givre (ralentit les ennemis).
- Toucher une tour déjà posée pour l'améliorer (trois niveaux) ou la revendre.
- Le héros : toucher son portrait, à droite, puis un endroit du chemin. Il s'y poste et
  combat. S'il tombe, il ne revient qu'à la vague suivante.
- Pendant une vague, la barre du bas montre les deux sorts du héros (bleus) et les trois
  pouvoirs ultimes (dorés). Chaque bouton se remplit pendant sa recharge et s'illumine quand
  il est prêt. Les pouvoirs se rechargent à chaque ennemi vaincu, d'autant plus lentement
  qu'ils sont puissants (flèches, puis boulets, puis foudre).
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

- `config.js` : tous les réglages (prix et force des tours, ennemis, vagues, héros, pouvoirs).
  C'est là qu'on équilibre le jeu.
- `main.js` : le jeu lui-même (boucle, tours, ennemis, interface).
- `hero.js` et `powers.js` : les héros (et leurs sorts) et les trois pouvoirs ultimes.
- `scenery.js` et `ground.js` : le décor et le sol.
- `fx.js` et `audio.js` : les effets visuels et les sons.
- `simulate.js` : un outil qui joue des parties accélérées pour mesurer la difficulté après
  un changement (dans la console du navigateur : `__sim.report()`).

Les modèles 3D utilisés par le jeu sont dans `modeles/`. Le jeu ne les charge pas un par un :
`npm run paquets` les regroupe en un fichier par pack dans `public/models/` (`medieval.json`,
`skeletons.json`, `heroes.json`). Le dossier `modeles-en-reserve/` contient d'autres modèles des
mêmes packs, pas encore utilisés ; pour s'en servir, en copier un dans `modeles/` et relancer
`npm run paquets`.

## Crédits

- Modèles 3D : packs KayKit « Medieval Hexagon Pack », « Character Pack : Skeletons » et
  « Character Pack : Adventurers » (les héros) de
  [Kay Lousberg](https://www.kaylousberg.com), licence CC0.
- Bruitages : créés avec Fish Audio ; ceux du héros, du givre et des pouvoirs sont fabriqués
  par le programme.
- Moteur 3D : [three.js](https://threejs.org).
- Code écrit avec Claude.
