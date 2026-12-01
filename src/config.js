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
// shoot : tire sur le héros quand il est à moins de `range` cases, toutes les `every` secondes.
// ghost : le héros ne peut pas le retenir et le givre ne le ralentit pas. evasive : le héros
// ne peut pas le retenir. opacity : transparence du modèle (1 = opaque).
// rage : il accélère en perdant ses points de vie, jusqu'à `rage` fois sa vitesse.
// rally : les ennemis à moins de `radius` cases de lui avancent `boost` fois plus vite.
// stomp : toutes les `every` secondes, il assomme `stun` secondes les tours à moins de
// `radius` cases (elles ne tirent plus).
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
  arbaletrier: {
    name: 'arbalétrier',
    model: 'Skeleton_Rogue',
    gear: { r: 'Skeleton_Crossbow' },
    shoot: { range: 2.4, every: 1.8, damage: 1.2 },
    hp: 4,
    speed: 1.05,
    reward: 7,
    damage: 1,
    scale: 0.36,
    anim: 'Walking_A',
    animSpeed: 1.7,
  },
  spectre: {
    name: 'spectre',
    model: 'Skeleton_Rogue',
    gear: {},
    tint: 0x9fe8ff,
    opacity: 0.55,
    ghost: true,
    hp: 5,
    speed: 1.3,
    reward: 8,
    damage: 1,
    scale: 0.4,
    anim: 'Walking_D_Skeletons',
    animSpeed: 2.1,
  },
  berserker: {
    name: 'berserker',
    model: 'Skeleton_Warrior',
    gear: { r: 'Skeleton_Axe' },
    tint: 0xff9a78,
    rage: 2.2,
    hp: 9,
    speed: 0.9,
    reward: 12,
    damage: 2,
    scale: 0.42,
    anim: 'Running_A',
    animSpeed: 0.9,
  },
  heraut: {
    name: 'héraut',
    model: 'Skeleton_Minion',
    gear: { r: 'Skeleton_Staff' },
    tint: 0xffe08a,
    rally: { radius: 1.8, boost: 1.35 },
    hp: 8,
    speed: 1,
    reward: 14,
    damage: 1,
    scale: 0.42,
    anim: 'Walking_A',
    animSpeed: 1.6,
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
  faucheur: {
    name: 'faucheur',
    model: 'Skeleton_Rogue',
    gear: { r: 'Skeleton_Blade', l: 'Skeleton_Blade' },
    tint: 0x9dffb0,
    boss: true,
    banner: 'Le Faucheur !',
    evasive: true,
    hp: 32,
    speed: 1.05,
    reward: 70,
    damage: 4,
    scale: 0.7,
    anim: 'Running_B',
    animSpeed: 0.9,
  },
  archimage: {
    name: 'archimage',
    model: 'Skeleton_Mage',
    gear: { r: 'Skeleton_Staff' },
    tint: 0x8fe8ff,
    boss: true,
    banner: 'L’Archimage !',
    heal: { amount: 1, radius: 2.2, every: 3.5 },
    hp: 70,
    speed: 0.55,
    reward: 120,
    damage: 5,
    scale: 0.7,
    anim: 'Walking_A',
    animSpeed: 0.9,
  },
  colosse: {
    name: 'colosse',
    model: 'Skeleton_Warrior',
    gear: { r: 'Skeleton_Axe', l: 'Skeleton_Shield_Large_A' },
    tint: 0xaab6c9,
    boss: true,
    banner: 'Le Colosse !',
    shield: 0.5,
    stomp: { every: 8, radius: 2, stun: 2 },
    hp: 110,
    speed: 0.38,
    reward: 160,
    damage: 8,
    scale: 1,
    anim: 'Walking_C',
    animSpeed: 0.7,
  },
};

// Héros : le joueur en choisit un au début de la partie. Il sort du château et se poste sur
// le chemin, là où on l'envoie ; il retient les ennemis qui arrivent sur lui (`blocks` à la
// fois) et les combat. S'il tombe, il ne revient qu'à la vague suivante.
// hp / damage : au début de la partie ; hpPerWave / damagePerWave : ce qu'il gagne à chaque
// vague repoussée. hitDelay : secondes entre deux attaques. speed : cases par seconde.
// range : portée de ses tirs en cases (0 = il se bat au corps à corps). splash : rayon
// d'explosion de ses tirs. regen : points de vie retrouvés par seconde hors combat.
// attack / cast : animations de ses attaques et de ses sorts.
// hide : pièces du fichier 3D qu'on n'affiche pas (chaque héros est livré avec tout un arsenal).
// skills : ses talents, dans l'ordre où ils se débloquent. wave : nombre de vagues à
// repousser pour l'obtenir. kind 'passive' : toujours actif. kind 'active' : sort que le
// joueur déclenche, puis qui se recharge en `cooldown` secondes. power : dégâts du sort, en
// multiple des dégâts normaux du héros.
export const HEROES = {
  chevalier: {
    name: 'Chevalier',
    text: 'Solide : retient trois ennemis et encaisse les coups.',
    model: 'Knight',
    texture: 'knight_texture.png',
    hide: ['1H_Sword_Offhand', 'Rectangle_Shield', 'Round_Shield', 'Spike_Shield', '2H_Sword'],
    attack: ['1H_Melee_Attack_Chop', '1H_Melee_Attack_Slice_Diagonal', '1H_Melee_Attack_Slice_Horizontal'],
    cast: '2H_Melee_Attack_Spin',
    scale: 0.47,
    hp: 34,
    hpPerWave: 5,
    damage: 1.8,
    damagePerWave: 0.22,
    hitDelay: 0.75,
    range: 0,
    splash: 0,
    blocks: 3,
    speed: 2.8,
    regen: 1.5,
    skills: [
      { id: 'garde', kind: 'passive', wave: 0, name: 'Garde', text: 'retient 3 ennemis à la fois' },
      { id: 'tourbillon', kind: 'active', wave: 2, name: 'Tourbillon', text: 'frappe tous les ennemis autour de lui', cooldown: 12, radius: 1.3, power: 4 },
      { id: 'armure', kind: 'passive', wave: 5, name: 'Armure lourde', text: 'subit 30 % de dégâts en moins', armor: 0.7 },
      { id: 'rempart', kind: 'active', wave: 8, name: 'Rempart', text: 'invulnérable 5 s, retient 6 ennemis', cooldown: 30, time: 5, blocks: 6 },
    ],
  },
  archere: {
    name: 'Archère',
    text: 'Tire vite et loin, mais ne retient qu’un ennemi.',
    model: 'Rogue_Hooded',
    texture: 'rogue_texture.png',
    hide: ['Knife_Offhand', '1H_Crossbow', 'Knife', 'Throwable'],
    attack: ['2H_Ranged_Shoot'],
    cast: '2H_Ranged_Shoot',
    scale: 0.46,
    hp: 20,
    hpPerWave: 3.5,
    damage: 1.3,
    damagePerWave: 0.2,
    hitDelay: 0.6,
    range: 2.6,
    splash: 0,
    blocks: 1,
    speed: 3.2,
    regen: 1.2,
    skills: [
      { id: 'tir', kind: 'passive', wave: 0, name: 'Tir à distance', text: 'touche les ennemis à 2,6 cases' },
      { id: 'salve', kind: 'active', wave: 2, name: 'Salve', text: 'un carreau sur 6 ennemis à portée', cooldown: 10, targets: 6, power: 2.5 },
      { id: 'lynx', kind: 'passive', wave: 5, name: 'Œil de lynx', text: 'un tir sur quatre fait triple dégâts', every: 4, factor: 3 },
      { id: 'explosive', kind: 'active', wave: 8, name: 'Carreau explosif', text: 'explosion sur l’ennemi le plus costaud', cooldown: 22, power: 9, splash: 1.4 },
    ],
  },
  mage: {
    name: 'Magicien',
    text: 'Ses boules de feu touchent tout un groupe. Fragile.',
    model: 'Mage',
    texture: 'mage_texture.png',
    hide: ['Spellbook', 'Spellbook_open', '1H_Wand'],
    attack: ['Spellcast_Shoot'],
    cast: 'Spellcast_Raise',
    scale: 0.46,
    hp: 18,
    hpPerWave: 3,
    damage: 1.6,
    damagePerWave: 0.26,
    hitDelay: 1.5,
    range: 2.4,
    splash: 0.9,
    blocks: 1,
    speed: 2.6,
    regen: 1.2,
    skills: [
      { id: 'feu', kind: 'passive', wave: 0, name: 'Boule de feu', text: 'ses tirs explosent sur 0,9 case' },
      { id: 'gel', kind: 'active', wave: 2, name: 'Nova de givre', text: 'gèle 3 s les ennemis proches', cooldown: 16, radius: 2, stun: 3 },
      { id: 'aura', kind: 'passive', wave: 5, name: 'Aura arcane', text: 'les tours proches tirent 25 % plus vite', radius: 2.2, haste: 1.25 },
      { id: 'meteore', kind: 'active', wave: 8, name: 'Météore', text: 'gros dégâts sur un groupe', cooldown: 28, power: 6, splash: 1.8 },
    ],
  },
};

// Part de la force des ennemis que les héros encaissent (ils frappent une fois par seconde).
export const HERO_WOUND = 0.6;

// Pouvoirs ultimes. Chacun a sa propre jauge, qui se remplit à chaque ennemi vaincu (autant
// de points que d'or gagné) ; pleine, elle permet de déclencher le pouvoir, puis repart de
// zéro. Plus un pouvoir est puissant, plus sa jauge est longue à remplir.
// charge : points à accumuler la première fois. growth : points en plus à chaque utilisation,
// pour que les pouvoirs restent rares quand les vagues grossissent.
// damage est multiplié comme les points de vie de la vague en cours (hpScale), pour que les
// pouvoirs restent utiles jusqu'à la fin.
export const POWERS = {
  // Blesse tous les ennemis présents, en `hits` salves.
  fleches: { name: 'Flèches', text: 'blesse tous les ennemis', charge: 140, growth: 55, damage: 2.4, hits: 3 },
  // `count` boulets tirés du château sur les ennemis les plus avancés.
  boulets: { name: 'Boulets', text: 'écrase la tête de colonne', charge: 220, growth: 90, damage: 6, count: 6, splash: 1.3 },
  // Frappe les `jumps` ennemis les plus résistants (chacun un peu moins fort : fade) et les
  // paralyse `stun` secondes.
  foudre: { name: 'Foudre', text: 'foudroie et paralyse les plus costauds', charge: 330, growth: 140, damage: 14, jumps: 6, fade: 0.85, stun: 2.5 },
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
  { hpScale: 1.8, groups: [group('brute', 1), group('soldat', 8, 0.7), group('arbaletrier', 4, 0.9)] },
  // 5 : premier boss, le Faucheur, que le héros ne peut pas retenir
  { hpScale: 2.2, groups: [group('garde', 6, 1), group('faucheur', 1), group('soldat', 12, 0.5)] },
  // 6 et 7 : mages qui soignent, spectres insaisissables, berserkers et hérauts
  { hpScale: 2.6, groups: [group('brute', 2, 3), group('mage', 1), group('spectre', 6, 0.7), group('osselet', 12, 0.25)] },
  {
    hpScale: 3,
    groups: [group('soldat', 9, 0.5), group('heraut', 1), group('berserker', 4, 1.2), group('garde', 6, 0.8), group('eclaireur', 8, 0.4)],
  },
  // 8 : le chef et son escorte
  {
    hpScale: 3.4,
    groups: [group('garde', 7, 0.8), group('mage', 1, 1.5), group('chef', 1), group('arbaletrier', 6, 0.7), group('soldat', 12, 0.5)],
  },
  { hpScale: 4.1, groups: [group('soldat', 14, 0.4), group('heraut', 2, 2), group('spectre', 8, 0.6), group('garde', 9, 0.7)] },
  // 10 : l'Archimage, qui soigne toute sa troupe
  {
    hpScale: 4.6,
    groups: [group('brute', 4, 2.2), group('archimage', 1), group('berserker', 6, 1), group('eclaireur', 14, 0.35), group('osselet', 16, 0.22)],
  },
  {
    hpScale: 5.2,
    groups: [group('garde', 10, 0.6), group('arbaletrier', 8, 0.6), group('mage', 3, 1.2), group('brute', 4, 2.2), group('spectre', 10, 0.5)],
  },
  // 12 : le Colosse, qui assomme les tours autour de lui
  {
    hpScale: 5.8,
    groups: [group('soldat', 14, 0.4), group('heraut', 2, 2), group('colosse', 1), group('berserker', 6, 1), group('garde', 9, 0.6)],
  },
  // 13 et 14 : des armées entières, menées par deux boss
  {
    hpScale: 7.4,
    groups: [group('osselet', 30, 0.18), group('faucheur', 2, 3), group('brute', 6, 2), group('mage', 3, 1.2), group('arbaletrier', 10, 0.5)],
  },
  {
    hpScale: 8.4,
    groups: [group('soldat', 16, 0.35), group('chef', 1), group('garde', 12, 0.5), group('archimage', 1), group('spectre', 12, 0.45), group('berserker', 8, 0.8)],
  },
  // 15 : le roi liche, qui fait surgir des osselets tout le long du chemin, et le Colosse
  {
    hpScale: 7.5,
    groups: [
      group('garde', 10, 0.5),
      group('heraut', 2, 2),
      group('colosse', 1),
      group('brute', 5, 2.5),
      group('roi', 1),
      group('arbaletrier', 10, 0.5),
      group('osselet', 22, 0.2),
    ],
  },
];
