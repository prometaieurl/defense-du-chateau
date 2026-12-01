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
// text : description affichée quand on la choisit dans la boutique.
// fireDelay : secondes entre deux tirs. splash : rayon de l'explosion (0 = une seule cible).
// model : fichier 3D de la tour. turret / arm : noms des pièces qui pivotent, s'il y en a.
// top : pièce d'un autre fichier 3D posée au sommet, qui pivote vers la cible.
// pierce : ses tirs ignorent les boucliers. aim: 'strong' : vise l'ennemi le plus résistant
// (les autres tours visent le plus avancé).
// slow : la tour ne tire pas, elle ralentit tous les ennemis à portée (0.6 = ils avancent à
// 60 % de leur vitesse) pendant slowTime secondes. crystal : hauteur de son cristal.
// upgrades : améliorations successives. Chacune a un prix (cost) et ne liste que ce qui
// change par rapport au niveau précédent. Une tour a donc 1 + upgrades.length niveaux.
export const TOWERS = {
  archers: {
    name: 'Archers',
    text: 'tir rapide, pas cher',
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
    text: 'explosion qui touche tout un groupe',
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
  baliste: {
    name: 'Baliste',
    text: 'vise le plus costaud, perce les boucliers',
    model: 'building_tower_base_blue',
    top: { model: 'Skeleton_Crossbow', y: 1.52, scale: 0.9 },
    cost: 110,
    range: 4,
    fireDelay: 2.4,
    damage: 7,
    projectileSpeed: 16,
    splash: 0,
    pierce: true,
    aim: 'strong',
    upgrades: [
      { cost: 100, damage: 12, range: 4.4 },
      { cost: 160, damage: 20, fireDelay: 2, range: 4.8 },
    ],
  },
  givre: {
    name: 'Givre',
    text: 'ralentit les ennemis autour d’elle',
    model: 'building_tower_base_blue',
    tint: 0xb4d8ff,
    crystal: 1.85,
    cost: 70,
    range: 1.9,
    fireDelay: 1.5,
    damage: 0,
    slow: 0.6,
    slowTime: 1.8,
    projectileSpeed: 0,
    splash: 0,
    upgrades: [
      { cost: 60, slow: 0.5, range: 2.2 },
      { cost: 110, slow: 0.4, range: 2.5, damage: 1 },
    ],
  },
};

// Part de l'or dépensé pour une tour (achat et améliorations) qu'on récupère en la vendant.
export const SELL_REFUND = 0.6;

// Types d'ennemis. reward : or gagné à sa mort. damage : points de vie retirés au château,
// et force de ses coups contre le héros.
// model : personnage 3D. gear : objets tenus en main droite (r) et gauche (l).
// scale : taille. anim / animSpeed : animation de marche et sa vitesse.
// shield : part des dégâts des flèches qu'il subit (0.5 = son bouclier en arrête la moitié).
// heal : le mage rend `amount` points de vie (multipliés comme ceux de la vague) à chaque
// squelette blessé à moins de `radius` cases, toutes les `every` secondes.
// summon : fait surgir `count` ennemis du type donné toutes les `every` secondes.
// boss : son arrivée est annoncée à l'écran (texte `banner`). tint : teinte donnée au modèle.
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
  osselet: {
    name: 'osselet',
    model: 'Skeleton_Minion',
    gear: {},
    hp: 1,
    speed: 2.6,
    reward: 2,
    damage: 1,
    scale: 0.23,
    anim: 'Running_A',
    animSpeed: 2.2,
  },
  garde: {
    name: 'garde',
    model: 'Skeleton_Minion',
    gear: { r: 'Skeleton_Blade', l: 'Skeleton_Shield_Small_A' },
    tint: 0xa9c4f2,
    shield: 0.5,
    hp: 6,
    speed: 1,
    reward: 8,
    damage: 1,
    scale: 0.41,
    anim: 'Walking_D_Skeletons',
    animSpeed: 1.7,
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
    banner: 'Le chef arrive !',
    hp: 60,
    speed: 0.5,
    reward: 100,
    damage: 6,
    scale: 0.8,
    anim: 'Walking_C',
    animSpeed: 0.85,
  },
  roi: {
    name: 'roi liche',
    model: 'Skeleton_Mage',
    gear: { r: 'Skeleton_Staff' },
    tint: 0xdcc2ff,
    boss: true,
    banner: 'Le roi liche !',
    hp: 110,
    speed: 0.42,
    reward: 200,
    damage: 10,
    scale: 0.78,
    anim: 'Walking_A',
    animSpeed: 0.7,
    summon: { type: 'osselet', count: 3, every: 6 },
  },
};

// Héros : un chevalier unique qui sort du château et se poste sur le chemin, là où le joueur
// l'envoie. Il retient les ennemis qui arrivent sur lui (`blocks` à la fois) et les frappe.
// hp / damage : au début de la partie ; hpPerWave / damagePerWave : ce qu'il gagne à chaque
// vague passée. hitDelay : secondes entre deux coups d'épée. speed : cases par seconde.
// regen : points de vie retrouvés par seconde quand il ne se bat pas.
// wound : part de la force des ennemis qu'il encaisse (ils frappent une fois par seconde).
// respawn : secondes avant son retour au château quand il est tombé.
// hide : pièces du fichier 3D qu'on n'affiche pas (le chevalier est livré avec tout son arsenal).
export const HERO = {
  name: 'Chevalier',
  model: 'Knight',
  hide: ['1H_Sword_Offhand', 'Rectangle_Shield', 'Round_Shield', 'Spike_Shield', '2H_Sword'],
  scale: 0.47,
  hp: 30,
  hpPerWave: 5,
  damage: 1.5,
  damagePerWave: 0.22,
  hitDelay: 0.75,
  blocks: 3,
  speed: 2.8,
  regen: 1.5,
  wound: 0.6,
  respawn: 18,
};

// Pouvoirs ultimes. Une jauge se remplit à chaque ennemi vaincu (autant de points que d'or
// gagné) ; pleine, elle permet de déclencher un des trois pouvoirs, puis repart de zéro.
// charge : points à accumuler la première fois. growth : points en plus à chaque pouvoir
// déjà utilisé, pour que les pouvoirs restent rares quand les vagues grossissent.
// damage est multiplié comme les points de vie de la vague en cours (hpScale), pour que les
// pouvoirs restent utiles jusqu'à la fin.
export const POWER = {
  charge: 110,
  growth: 45,
  list: {
    // Blesse tous les ennemis présents, en `hits` salves.
    fleches: { name: 'Volée de flèches', text: 'touche tous les ennemis', damage: 3.2, hits: 3 },
    // Frappe les `jumps` ennemis les plus résistants (chacun un peu moins fort : fade) et les
    // paralyse `stun` secondes.
    foudre: { name: 'Foudre', text: 'foudroie les plus costauds', damage: 14, jumps: 6, fade: 0.85, stun: 2.5 },
    // `count` boulets tirés du château sur les ennemis les plus avancés.
    boulets: { name: 'Pluie de boulets', text: 'écrase la tête de colonne', damage: 6, count: 6, splash: 1.3 },
  },
};

// Vagues : chaque vague enchaîne des groupes d'ennemis, dans l'ordre.
// interval : secondes entre deux ennemis du groupe. hpScale : multiplie leurs points de vie.
export const GROUP_PAUSE = 1.5; // secondes de répit entre deux groupes d'une même vague

const group = (type, count, interval = 1) => ({ type, count, interval });

export const WAVES = [
  // 1 à 4 : apprentissage
  { hpScale: 1, groups: [group('soldat', 6, 1)] },
  { hpScale: 1.1, groups: [group('soldat', 7, 0.9), group('eclaireur', 4, 0.8)] },
  { hpScale: 1.4, groups: [group('soldat', 10, 0.6), group('osselet', 6, 0.3)] },
  { hpScale: 1.8, groups: [group('brute', 1), group('soldat', 8, 0.7), group('eclaireur', 6, 0.5)] },
  // 5 à 7 : les gardes à bouclier, puis les mages qui soignent
  { hpScale: 2.2, groups: [group('garde', 6, 1), group('soldat', 14, 0.5)] },
  { hpScale: 2.6, groups: [group('brute', 2, 3), group('mage', 1), group('eclaireur', 9, 0.45), group('osselet', 12, 0.25)] },
  {
    hpScale: 2.9,
    groups: [group('soldat', 9, 0.5), group('mage', 1, 1.5), group('garde', 7, 0.8), group('brute', 2, 3), group('eclaireur', 9, 0.4)],
  },
  // 8 : le chef et son escorte
  {
    hpScale: 3.4,
    groups: [group('garde', 7, 0.8), group('mage', 1, 1.5), group('chef', 1), group('soldat', 14, 0.5), group('osselet', 14, 0.25)],
  },
  // 9 à 11 : il faut des tours améliorées
  { hpScale: 4, groups: [group('soldat', 14, 0.4), group('mage', 3, 1.2), group('garde', 9, 0.7), group('soldat', 12, 0.4)] },
  { hpScale: 4.6, groups: [group('brute', 6, 2.2), group('mage', 2, 1.5), group('eclaireur', 16, 0.35), group('osselet', 18, 0.22)] },
  {
    hpScale: 5,
    groups: [group('garde', 12, 0.6), group('brute', 5, 2.2), group('mage', 3, 1.2), group('soldat', 14, 0.45), group('eclaireur', 14, 0.35)],
  },
  // 12 à 14 : des armées entières
  {
    hpScale: 5.8,
    groups: [group('soldat', 16, 0.4), group('mage', 2, 1.5), group('chef', 1), group('brute', 5, 2.5), group('garde', 9, 0.6), group('eclaireur', 12, 0.35)],
  },
  { hpScale: 7, groups: [group('osselet', 35, 0.18), group('brute', 7, 2), group('mage', 3, 1.2), group('garde', 12, 0.6)] },
  {
    hpScale: 8.4,
    groups: [group('soldat', 18, 0.35), group('garde', 14, 0.5), group('mage', 5, 1.2), group('brute', 7, 2), group('eclaireur', 18, 0.3)],
  },
  // 15 : le roi liche, qui fait surgir des osselets tout le long du chemin
  {
    hpScale: 9,
    groups: [
      group('garde', 12, 0.5),
      group('mage', 3, 1.5),
      group('chef', 1),
      group('brute', 6, 2.5),
      group('roi', 1),
      group('soldat', 16, 0.4),
      group('osselet', 23, 0.2),
    ],
  },
];
