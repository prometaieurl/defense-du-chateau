// Tous les réglages du jeu sont ici : c'est le fichier à modifier pour équilibrer une partie.

// Plateau : 7 colonnes x 12 lignes, pensé pour un écran de téléphone tenu à la verticale.
// La ligne 0 est en haut de l'écran (le château), la ligne 11 en bas (l'arrivée des ennemis).
export const GRID = { cols: 7, rows: 12 };

// Chemin suivi par les ennemis, en [colonne, ligne]. Il commence une case sous le plateau
// et se termine devant la porte du château.
export const PATH = [
  [1, 12],
  [1, 9],
  [5, 9],
  [5, 6],
  [1, 6],
  [1, 3],
  [3, 3],
  [3, 0.5],
];

export const CASTLE = { col: 3, row: 0, hp: 10 };

// Cases occupées par le décor (village, arbres) : on ne peut pas y construire.
// Elles sont toutes loin du chemin. Ce qu'on y voit est décrit dans scenery.js.
export const DECOR = [
  [0, 0], [1, 0], [5, 0], [6, 0],
  [0, 1], [6, 1],
  [5, 2], [6, 2],
  [5, 3], [6, 3],
  [6, 4],
  [5, 11], [6, 11],
];

export const START_GOLD = 100;
export const WAVE_BONUS = 25; // or gagné à la fin de chaque vague

// Défenses que le joueur peut construire.
// fireDelay : secondes entre deux tirs. splash : rayon de l'explosion (0 = une seule cible).
// model : fichier 3D de la tour. turret / arm : noms des pièces qui pivotent, s'il y en a.
// upgrades : améliorations successives. Chacune a un prix (cost) et ne liste que ce qui
// change par rapport au niveau précédent. Une tour a donc 1 + upgrades.length niveaux.
export const TOWERS = {
  archers: {
    name: 'Archers',
    model: 'building_tower_A_blue',
    cost: 50,
    range: 2.2,
    fireDelay: 0.8,
    damage: 1,
    projectileSpeed: 9,
    splash: 0,
    upgrades: [
      { cost: 50, damage: 2, range: 2.5 },
      { cost: 90, damage: 3, fireDelay: 0.6, range: 2.8, model: 'building_tower_B_blue' },
    ],
  },
  catapulte: {
    name: 'Catapulte',
    model: 'building_tower_catapult_blue',
    turret: 'catapult_turret_blue',
    arm: 'catapult_arm_blue',
    cost: 90,
    range: 3.4,
    fireDelay: 2.2,
    damage: 2,
    projectileSpeed: 5,
    splash: 1.1,
    upgrades: [
      { cost: 80, damage: 3, splash: 1.3, range: 3.7 },
      { cost: 130, damage: 5, fireDelay: 1.8, splash: 1.5, range: 4 },
    ],
  },
};

// Part de l'or dépensé pour une tour (achat et améliorations) qu'on récupère en la vendant.
export const SELL_REFUND = 0.6;

// Types d'ennemis. reward : or gagné à sa mort. damage : points de vie retirés au château.
// model : personnage 3D. gear : objets tenus en main droite (r) et gauche (l).
// scale : taille. anim / animSpeed : animation de marche et sa vitesse.
// heal : le mage rend `amount` points de vie (multipliés comme ceux de la vague) à chaque
// squelette blessé à moins de `radius` cases, toutes les `every` secondes.
// boss : son arrivée est annoncée à l'écran. tint : teinte donnée au modèle.
export const ENEMIES = {
  soldat: {
    name: 'squelette',
    model: 'Skeleton_Minion',
    gear: { r: 'Skeleton_Blade' },
    hp: 3,
    speed: 1.2,
    reward: 5,
    damage: 1,
    scale: 0.36,
    anim: 'Running_A',
    animSpeed: 1.1,
  },
  eclaireur: {
    name: 'éclaireur',
    model: 'Skeleton_Rogue',
    gear: {},
    hp: 2,
    speed: 2.2,
    reward: 4,
    damage: 1,
    scale: 0.3,
    anim: 'Running_B',
    animSpeed: 1.9,
  },
  brute: {
    name: 'brute',
    model: 'Skeleton_Warrior',
    gear: { r: 'Skeleton_Axe', l: 'Skeleton_Shield_Large_A' },
    hp: 16,
    speed: 0.75,
    reward: 20,
    damage: 3,
    scale: 0.5,
    anim: 'Walking_C',
    animSpeed: 1.25,
  },
  mage: {
    name: 'mage',
    model: 'Skeleton_Mage',
    gear: { r: 'Skeleton_Staff' },
    hp: 7,
    speed: 0.95,
    reward: 12,
    damage: 1,
    scale: 0.38,
    anim: 'Walking_A',
    animSpeed: 1.5,
    heal: { amount: 0.5, radius: 1.6, every: 4 },
  },
  chef: {
    name: 'chef',
    model: 'Skeleton_Warrior',
    gear: { r: 'Skeleton_Axe', l: 'Skeleton_Shield_Large_B' },
    tint: 0xff9a84,
    boss: true,
    hp: 60,
    speed: 0.5,
    reward: 100,
    damage: 6,
    scale: 0.8,
    anim: 'Walking_C',
    animSpeed: 0.85,
  },
};

// Vagues : chaque vague enchaîne des groupes d'ennemis, dans l'ordre.
// interval : secondes entre deux ennemis du groupe. hpScale : multiplie leurs points de vie.
export const GROUP_PAUSE = 1.5; // secondes de répit entre deux groupes d'une même vague

export const WAVES = [
  // 1 à 5 : apprentissage
  { hpScale: 1, groups: [{ type: 'soldat', count: 6, interval: 1.0 }] },
  {
    hpScale: 1,
    groups: [
      { type: 'soldat', count: 6, interval: 0.9 },
      { type: 'eclaireur', count: 3, interval: 0.8 },
    ],
  },
  { hpScale: 1.4, groups: [{ type: 'soldat', count: 12, interval: 0.6 }] },
  {
    hpScale: 1.7,
    groups: [
      { type: 'brute', count: 1, interval: 1 },
      { type: 'soldat', count: 6, interval: 0.8 },
      { type: 'eclaireur', count: 5, interval: 0.5 },
    ],
  },
  { hpScale: 2.1, groups: [{ type: 'soldat', count: 16, interval: 0.5 }] },
  // 6 à 8 : les mages arrivent, au milieu des troupes qu'ils soignent
  {
    hpScale: 2.4,
    groups: [
      { type: 'brute', count: 2, interval: 3 },
      { type: 'mage', count: 1, interval: 1 },
      { type: 'eclaireur', count: 8, interval: 0.45 },
    ],
  },
  {
    hpScale: 2.7,
    groups: [
      { type: 'soldat', count: 6, interval: 0.5 },
      { type: 'mage', count: 1, interval: 1.5 },
      { type: 'soldat', count: 6, interval: 0.5 },
      { type: 'brute', count: 2, interval: 3 },
      { type: 'eclaireur', count: 8, interval: 0.4 },
    ],
  },
  {
    hpScale: 2.7,
    groups: [
      { type: 'brute', count: 3, interval: 2.5 },
      { type: 'mage', count: 1, interval: 1.5 },
      { type: 'soldat', count: 14, interval: 0.5 },
      { type: 'eclaireur', count: 8, interval: 0.4 },
    ],
  },
  // 9 à 11 : il faut des tours améliorées
  {
    hpScale: 3.2,
    groups: [
      { type: 'soldat', count: 10, interval: 0.4 },
      { type: 'mage', count: 3, interval: 1.2 },
      { type: 'soldat', count: 12, interval: 0.4 },
    ],
  },
  {
    hpScale: 3.5,
    groups: [
      { type: 'brute', count: 4, interval: 2.2 },
      { type: 'mage', count: 2, interval: 1.5 },
      { type: 'eclaireur', count: 14, interval: 0.35 },
    ],
  },
  {
    hpScale: 3.8,
    groups: [
      { type: 'soldat', count: 10, interval: 0.45 },
      { type: 'brute', count: 4, interval: 2.2 },
      { type: 'mage', count: 3, interval: 1.2 },
      { type: 'soldat', count: 8, interval: 0.45 },
      { type: 'eclaireur', count: 12, interval: 0.35 },
    ],
  },
  // 12 : le chef et son escorte
  {
    hpScale: 4,
    groups: [
      { type: 'soldat', count: 12, interval: 0.45 },
      { type: 'mage', count: 2, interval: 1.5 },
      { type: 'chef', count: 1, interval: 1 },
      { type: 'brute', count: 4, interval: 2.5 },
      { type: 'eclaireur', count: 10, interval: 0.35 },
    ],
  },
];
