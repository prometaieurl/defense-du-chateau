import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import './style.css';
import { GRID, START_GOLD, WAVE_BONUS, GROUP_PAUSE, TOWERS, ENEMIES, WAVES, CASTLE, SELL_REFUND } from './config.js';
import { loadAssets, models, characters } from './assets.js';
import { cellToWorld, worldToCell, inGrid, key, waypoints, pointOnPath, pathLength, blocked } from './grid.js';
import { createGround, createPlotTexture, createCloudShadows, BOARD } from './ground.js';
import { buildScenery, CAMPFIRE } from './scenery.js';
import { createFx } from './fx.js';
import { play, blip, tickAudio, isMuted, setMuted, setSilent, audioReport } from './audio.js';

const $ = (id) => document.getElementById(id);
const ui = {
  canvas: $('game'),
  hud: $('hud'),
  bar: $('bar'),
  gold: $('gold'),
  hp: $('hp'),
  wave: $('wave'),
  hint: $('hint'),
  shop: $('shop'),
  towerMenu: $('tower-menu'),
  upgrade: $('upgrade'),
  upgradeLabel: $('upgrade-label'),
  upgradeCost: $('upgrade-cost'),
  upgradePrice: $('upgrade-price'),
  sell: $('sell'),
  sellValue: $('sell-value'),
  closeMenu: $('close-menu'),
  start: $('start'),
  loading: $('loading'),
  toast: $('toast'),
  banner: $('banner'),
  flash: $('flash'),
  title: $('title'),
  mute: $('mute'),
  speed: $('speed'),
  play: $('play'),
  end: $('end'),
  endTitle: $('end-title'),
  endText: $('end-text'),
  restart: $('restart'),
};

// ---------- Scène, caméra, lumières ----------

const HAZE = 0xb9d3c4; // brume des lointains

const renderer = new THREE.WebGLRenderer({ canvas: ui.canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // ombres aux bords adoucis
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.background = new THREE.Color(HAZE);
scene.fog = new THREE.Fog(HAZE, 30, 60);

// Caméra placée au sud du plateau, qui regarde vers le château en plongée.
const FOV = 28;
const TILT = THREE.MathUtils.degToRad(33); // angle par rapport à la verticale
const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 160);
const viewDir = new THREE.Vector3(0, Math.cos(TILT), Math.sin(TILT)); // du plateau vers la caméra
const cameraTarget = new THREE.Vector3();
const cameraBase = new THREE.Vector3();
camera.position.copy(viewDir).multiplyScalar(30);
camera.lookAt(0, 0, 0);

// Lumière de fin d'après-midi : ciel bleuté d'un côté, soleil chaud et bas de l'autre.
scene.add(new THREE.HemisphereLight(0xdcebff, 0x6f7c48, 1.3));
const sun = new THREE.DirectionalLight(0xffe2b8, 3);
sun.position.set(-7.5, 12, 6.5);
sun.target.position.set(0, 0, -1);
sun.castShadow = true;
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);

// Règle la zone couverte par les ombres pour qu'elle englobe juste ce qu'on voit.
function fitShadows(halfWidth) {
  const shadowCamera = sun.shadow.camera;
  shadowCamera.position.copy(sun.position);
  shadowCamera.lookAt(sun.target.position);
  shadowCamera.updateMatrixWorld();
  const toLight = shadowCamera.matrixWorld.clone().invert();
  const box = new THREE.Box3();
  const corner = new THREE.Vector3();
  for (const x of [-halfWidth, halfWidth]) {
    for (const y of [0, 5]) {
      for (const z of [BOARD.minZ - 5.5, BOARD.maxZ + 1.5]) box.expandByPoint(corner.set(x, y, z).applyMatrix4(toLight));
    }
  }
  Object.assign(shadowCamera, { left: box.min.x, right: box.max.x, bottom: box.min.y, top: box.max.y, near: -box.max.z - 1, far: -box.min.z + 1 });
  shadowCamera.updateProjectionMatrix();
}

try {
  await loadAssets();
} catch (error) {
  ui.loading.textContent = 'Impossible de charger les modèles du jeu.';
  throw error;
}

// ---------- Décor ----------

scene.add(createGround(renderer));
const scenery = buildScenery(scene);
const clouds = createCloudShadows();
scene.add(clouds.mesh);
const fx = createFx(scene, camera);

// Un cadre discret marque chaque case où l'on peut construire.
const QUARTER = Math.PI / 2;
const origin = new THREE.Vector3();
const plotGeometries = [];
for (let r = 0; r < GRID.rows; r++) {
  for (let c = 0; c < GRID.cols; c++) {
    if (blocked.has(key(c, r))) continue;
    cellToWorld(c, r, origin);
    plotGeometries.push(new THREE.PlaneGeometry(0.9, 0.9).rotateX(-QUARTER).translate(origin.x, 0.015, origin.z));
  }
}
const plotMaterial = new THREE.MeshBasicMaterial({ map: createPlotTexture(), transparent: true, opacity: 0.3, depthWrite: false });
const plots = new THREE.Mesh(mergeGeometries(plotGeometries), plotMaterial);
plots.renderOrder = -3;
scene.add(plots);
for (const geometry of plotGeometries) geometry.dispose();

const gate = waypoints[waypoints.length - 1]; // porte du château, au bout du chemin

// ---------- État du jeu ----------

// phase : 'build' (entre deux vagues), 'wave' (vague en cours), 'won', 'lost'
const state = {
  phase: 'build',
  gold: START_GOLD,
  castleHp: CASTLE.hp,
  wave: 0,
  spawnTimer: 0,
  selected: Object.keys(TOWERS)[0], // défense choisie dans la barre du bas
  picked: null, // tour du plateau que le joueur a touchée (menu améliorer / vendre)
  speed: 1, // 1 = vitesse normale, 2 = jeu accéléré
};
const enemies = [];
const corpses = [];
const towers = [];
const projectiles = [];
const marks = [];
const spawnQueue = [];
const occupied = new Map(); // case -> tour posée dessus

const playing = () => state.phase === 'build' || state.phase === 'wave';

// ---------- Tours : modèles ----------

const TOWER_SCALE = 0.66;
const TURRET_FACING = 0; // direction vers laquelle la catapulte pointe dans son fichier 3D
const ARM_SWING = 1.25; // rotation du bras de la catapulte au moment du tir (vers l'avant)

const LEVEL_GROWTH = 0.07; // la tour grossit un peu à chaque niveau

// Caractéristiques d'une tour à un niveau donné : celles de base, plus chaque amélioration
// déjà achetée (level 0 = tour neuve).
function towerStats(type, level) {
  const { upgrades, ...base } = TOWERS[type];
  return Object.assign(base, ...upgrades.slice(0, level).map(({ cost, ...changes }) => changes));
}

// Étoiles dorées affichées au-dessus d'une tour améliorée (2 étoiles = niveau 2...).
const starTextures = new Map();
function starTexture(count) {
  if (starTextures.has(count)) return starTextures.get(count);
  const canvas = document.createElement('canvas');
  canvas.width = 64 * count;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.lineJoin = 'round';
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#4a2f06';
  ctx.fillStyle = '#ffd24a';
  for (let star = 0; star < count; star++) {
    ctx.beginPath();
    for (let point = 0; point < 10; point++) {
      const radius = point % 2 === 0 ? 25 : 11;
      const angle = (point * Math.PI) / 5 - Math.PI / 2;
      ctx.lineTo(32 + 64 * star + Math.cos(angle) * radius, 34 + Math.sin(angle) * radius);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  starTextures.set(count, texture);
  return texture;
}

function buildTowerMesh(type, level = 0) {
  const stats = towerStats(type, level);
  const scale = TOWER_SCALE * (1 + LEVEL_GROWTH * level);
  const group = models[stats.model].clone();
  group.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
  });
  const turret = stats.turret ? group.getObjectByName(stats.turret) : null;
  const arm = stats.arm ? group.getObjectByName(stats.arm) : null;
  const height = new THREE.Box3().setFromObject(group).max.y;
  group.scale.setScalar(scale);
  if (level > 0) {
    const stars = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTexture(level + 1), transparent: true, depthWrite: false, toneMapped: false }));
    stars.position.y = height + (turret ? 0.75 : 0.3);
    stars.scale.set(0.3 * (level + 1), 0.3, 1);
    group.add(stars);
  }
  return { stats, scale, group, turret, arm, restX: arm ? arm.rotation.x : 0, muzzleY: (turret ? height : height * 0.72) * scale };
}

// ---------- Interface ----------

// Les icônes de la boutique sont des photos des vraies tours, prises au lancement du jeu.
function renderTowerIcon(type) {
  const { group } = buildTowerMesh(type);
  const studio = new THREE.Scene();
  studio.background = new THREE.Color(0x4a3d29);
  const light = new THREE.DirectionalLight(0xfff0d8, 2.6);
  light.position.set(-3, 6, 5);
  studio.add(new THREE.HemisphereLight(0xffffff, 0x8a7a5a, 1.7), light, group);
  const box = new THREE.Box3().setFromObject(group);
  const center = box.getCenter(new THREE.Vector3());
  const half = box.getSize(new THREE.Vector3()).length() * 0.42;
  const lens = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, 50);
  lens.position.set(center.x + 3, center.y + 3.4, center.z + 5);
  lens.lookAt(center);
  renderer.setPixelRatio(1);
  renderer.setSize(160, 160, false);
  renderer.render(studio, lens);
  return ui.canvas.toDataURL('image/png');
}

const shopButtons = {};
for (const [id, def] of Object.entries(TOWERS)) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'card';
  button.innerHTML = `
    <img class="card-icon" src="${renderTowerIcon(id)}" alt="" />
    <span class="card-text">
      <span class="card-name">${def.name}</span>
      <span class="card-cost"><i class="coin"></i>${def.cost}</span>
    </span>`;
  button.addEventListener('click', () => {
    blip();
    state.selected = id;
    refreshUi();
  });
  ui.shop.append(button);
  shopButtons[id] = button;
}

const french = (number) => number.toLocaleString('fr-FR'); // 2.4 -> « 2,4 »

// « 6 squelettes · 4 éclaireurs »
function describeWave(wave) {
  const counts = new Map();
  for (const g of wave.groups) counts.set(g.type, (counts.get(g.type) ?? 0) + g.count);
  return [...counts].map(([type, n]) => `${n} ${ENEMIES[type].name}${n > 1 ? 's' : ''}`).join(' · ');
}

// Met à jour un compteur et le fait « sauter » quand sa valeur change.
function setStat(element, value) {
  const text = String(value);
  if (element.textContent === text) return;
  element.textContent = text;
  element.classList.remove('bump');
  void element.offsetWidth; // relance l'animation
  element.classList.add('bump');
}

function refreshUi() {
  const ended = !playing();
  const waveNo = Math.min(state.wave + 1, WAVES.length);
  setStat(ui.gold, state.gold);
  setStat(ui.hp, Math.max(0, state.castleHp));
  setStat(ui.wave, `${waveNo}/${WAVES.length}`);

  const firstSteps = state.phase === 'build' && state.wave === 0 && towers.length === 0;
  ui.hint.textContent = firstSteps
    ? 'Choisissez une défense, puis touchez une case libre'
    : `Vague ${waveNo} : ${describeWave(WAVES[waveNo - 1])}`;

  for (const [id, button] of Object.entries(shopButtons)) {
    button.setAttribute('aria-pressed', String(id === state.selected));
    button.classList.toggle('poor', state.gold < TOWERS[id].cost);
  }

  // Une tour est touchée : son menu remplace la boutique, ses chiffres remplacent le conseil.
  if (ended && state.picked) setPicked(null);
  const picked = state.picked;
  ui.shop.hidden = picked !== null;
  ui.towerMenu.hidden = picked === null;
  if (picked) {
    const { stats } = picked;
    const next = TOWERS[picked.type].upgrades[picked.level];
    ui.hint.textContent = `${stats.name} niv. ${picked.level + 1} · dégâts ${stats.damage} · portée ${french(stats.range)} · tir ${french(stats.fireDelay)} s`;
    ui.upgrade.disabled = !next;
    ui.upgrade.classList.toggle('poor', Boolean(next) && state.gold < next.cost);
    ui.upgradeLabel.textContent = next ? 'Améliorer' : 'Niveau max';
    ui.upgradeCost.hidden = !next;
    if (next) ui.upgradePrice.textContent = next.cost;
    ui.sellValue.textContent = refundOf(picked);
  }

  ui.start.disabled = state.phase !== 'build';
  if (state.phase === 'build') ui.start.textContent = `Lancer la vague ${state.wave + 1}`;
  if (state.phase === 'wave') ui.start.textContent = 'Vague en cours…';
  ui.end.hidden = !ended;
  ui.end.classList.toggle('lost', state.phase === 'lost');
  if (ended) {
    ui.endTitle.textContent = state.phase === 'won' ? 'Victoire !' : 'Le château est tombé';
    ui.endText.textContent =
      state.phase === 'won'
        ? `Les ${WAVES.length} vagues sont repoussées. Le royaume est sauf.`
        : `Les squelettes ont percé à la vague ${waveNo}.`;
  }
}

let toastTimer = 0;
function toast(text) {
  blip(170, 0.14, 0.12); // les messages sont tous des refus
  ui.toast.textContent = text;
  ui.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (ui.toast.hidden = true), 1400);
}

// Relance une animation CSS (bandeau « Vague 3 », éclair rouge quand le château est touché).
function replay(element, text) {
  if (text) element.textContent = text;
  element.classList.remove('show');
  void element.offsetWidth;
  element.classList.add('show');
}

// ---------- Marques au sol (cercle de portée, impact de catapulte) ----------

const markGeos = new Map();

function addMark(x, z, radius, color, life, filled, opacity = 0.6) {
  const id = `${filled}:${radius}`;
  if (!markGeos.has(id)) {
    markGeos.set(id, filled ? new THREE.CircleGeometry(radius, 48) : new THREE.RingGeometry(radius - 0.07, radius, 64));
  }
  const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
  const mesh = new THREE.Mesh(markGeos.get(id), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0.035, z);
  scene.add(mesh);
  marks.push({ mesh, life, maxLife: life, opacity });
}

function updateMarks(dt) {
  for (let i = marks.length - 1; i >= 0; i--) {
    const mark = marks[i];
    mark.life -= dt;
    mark.mesh.material.opacity = Math.max(0, mark.life / mark.maxLife) * mark.opacity;
    if (mark.life <= 0) {
      scene.remove(mark.mesh);
      mark.mesh.material.dispose();
      marks.splice(i, 1);
    }
  }
}

// ---------- Tours ----------

const GROW_TIME = 0.4;
// Courbe « rebond » : la tour dépasse un peu sa taille avant de se stabiliser.
const easeOutBack = (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;

function showRange(tower) {
  addMark(tower.pos.x, tower.pos.z, tower.stats.range, 0xfff2c4, 1.5, false, 0.85);
  addMark(tower.pos.x, tower.pos.z, tower.stats.range, 0xfff2c4, 1.5, true, 0.12);
}

function tryBuild(c, r, type = state.selected) {
  if (!playing() || !inGrid(c, r)) return false;
  const k = key(c, r);
  // Toucher une tour déjà posée ouvre son menu.
  if (occupied.has(k)) return pick(occupied.get(k)), false;
  if (blocked.has(k)) return toast('Impossible de construire ici'), false;
  const def = TOWERS[type];
  if (state.gold < def.cost) return toast("Pas assez d'or"), false;

  // level : niveau d'amélioration (0 = neuve). spent : or dépensé pour elle, pour la revente.
  const tower = { type, level: 0, spent: def.cost, cell: [c, r], ...buildTowerMesh(type), cooldown: 0, kick: 0, grow: 0, yaw: 0, aimYaw: 0 };
  tower.pos = tower.group.position;
  tower.group.userData.tower = tower;
  tower.group.scale.setScalar(0.01);
  cellToWorld(c, r, tower.pos);
  scene.add(tower.group);
  towers.push(tower);
  occupied.set(k, tower);
  state.gold -= def.cost;
  showRange(tower);
  play('build');
  fx.burst({ x: tower.pos.x, y: 0.1, z: tower.pos.z }, 14, { hue: 0xd8c8a0, from: 0.25, to: 0.65, life: 0.6, speed: 1.5, up: 0.35, drag: 3, alpha: 0.55, spread: 0.5 });
  refreshUi();
  return true;
}

// `kick` vaut 1 au moment du tir puis retombe à 0 : le bras de la catapulte se rabat.
function animateTower(tower, dt) {
  if (tower.grow < 1) {
    tower.grow = Math.min(1, tower.grow + dt / GROW_TIME);
    tower.group.scale.setScalar(tower.scale * Math.max(0.01, easeOutBack(tower.grow)));
  }
  tower.kick = Math.max(0, tower.kick - dt * 1.6);
  if (tower.turret) {
    const turn = Math.atan2(Math.sin(tower.aimYaw - tower.yaw), Math.cos(tower.aimYaw - tower.yaw));
    tower.yaw += turn * Math.min(1, dt * 12);
    tower.turret.rotation.y = tower.yaw + TURRET_FACING;
  }
  if (tower.arm) tower.arm.rotation.x = tower.restX + ARM_SWING * tower.kick ** 2;
}

function pickTarget(tower) {
  const maxDist2 = tower.stats.range * tower.stats.range;
  let best = null;
  for (const e of enemies) {
    const dx = e.group.position.x - tower.pos.x;
    const dz = e.group.position.z - tower.pos.z;
    if (dx * dx + dz * dz > maxDist2) continue;
    if (!best || e.dist > best.dist) best = e; // vise l'ennemi le plus avancé
  }
  return best;
}

// ---------- Tour touchée : portée affichée, amélioration, revente ----------

const flatRing = (inner, outer, color, opacity) => {
  const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
  const mesh = new THREE.Mesh(inner > 0 ? new THREE.RingGeometry(inner, outer, 72) : new THREE.CircleGeometry(outer, 72), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.04;
  mesh.visible = false;
  scene.add(mesh);
  return mesh;
};
const pickRing = flatRing(0.5, 0.58, 0xffd76a, 0.95); // anneau doré au pied de la tour
const rangeRing = flatRing(0.975, 1, 0xfff2c4, 0.85); // portée : rayon 1, agrandi à la bonne taille
const rangeDisc = flatRing(0, 1, 0xfff2c4, 0.1);
const pickMarks = [pickRing, rangeRing, rangeDisc];

function setPicked(tower) {
  state.picked = tower;
  for (const mesh of pickMarks) mesh.visible = tower !== null;
  if (!tower) return;
  for (const mesh of pickMarks) mesh.position.set(tower.pos.x, mesh.position.y, tower.pos.z);
  rangeRing.scale.setScalar(tower.stats.range);
  rangeDisc.scale.setScalar(tower.stats.range);
}

// Sélectionne une tour (ou aucune avec null) et met la barre du bas à jour.
function pick(tower) {
  setPicked(tower);
  refreshUi();
}

const refundOf = (tower) => Math.round(tower.spent * SELL_REFUND);

function upgradeTower(tower) {
  const next = tower && TOWERS[tower.type].upgrades[tower.level];
  if (!next || !playing()) return false;
  if (state.gold < next.cost) return toast("Pas assez d'or"), false;
  state.gold -= next.cost;
  tower.spent += next.cost;
  tower.level += 1;

  // La tour est remplacée par sa version du niveau suivant, à la même place.
  const fresh = buildTowerMesh(tower.type, tower.level);
  fresh.group.position.copy(tower.pos);
  fresh.group.userData.tower = tower;
  scene.remove(tower.group);
  scene.add(fresh.group);
  Object.assign(tower, fresh, { pos: fresh.group.position, grow: 0.45 });

  const { x, z } = tower.pos;
  play('build', { rate: 1.3, vary: 0 });
  fx.burst({ x, y: 0.5, z }, 18, { hue: 0xffd76a, from: 0.16, to: 0.04, life: 0.8, speed: 0.9, up: 2.4, gravity: 3, lit: 1, spread: 0.5 });
  fx.burst({ x, y: 0.1, z }, 10, { hue: 0xd8c8a0, from: 0.25, to: 0.6, life: 0.55, speed: 1.4, up: 0.3, drag: 3, alpha: 0.5, spread: 0.5 });
  fx.floatText({ x, y: 1.9, z }, `Niveau ${tower.level + 1}`, '#ffe9ad');
  pick(tower);
  return true;
}

function sellTower(tower) {
  if (!tower || !playing()) return false;
  const refund = refundOf(tower);
  state.gold += refund;
  scene.remove(tower.group);
  towers.splice(towers.indexOf(tower), 1);
  occupied.delete(key(...tower.cell));
  const { x, z } = tower.pos;
  play('coins', { volume: 1.3 });
  fx.burst({ x, y: 0.2, z }, 14, { hue: 0xd8c8a0, from: 0.3, to: 0.75, life: 0.65, speed: 1.5, up: 0.6, drag: 3, alpha: 0.55, spread: 0.5 });
  fx.floatText({ x, y: 1.2, z }, `+${refund}`);
  pick(null);
  return true;
}

// ---------- Ennemis ----------

const BODY_HEIGHT = 2.3; // hauteur d'un squelette dans son fichier 3D, avant mise à l'échelle
const BAR_W = 0.62;
const barGeo = new THREE.PlaneGeometry(BAR_W, 0.085);
const barBackGeo = new THREE.PlaneGeometry(BAR_W + 0.05, 0.135);
const barBackMat = new THREE.MeshBasicMaterial({ color: 0x1b140c, toneMapped: false });
const barFillMat = new THREE.MeshBasicMaterial({ color: 0x8fe35a, toneMapped: false });
const ahead = new THREE.Vector3();

function spawnEnemy(type, hpScale) {
  const def = ENEMIES[type];
  const character = characters[type];
  const hp = Math.max(1, Math.round(def.hp * hpScale));
  const height = BODY_HEIGHT * def.scale;

  const model = cloneSkinned(character.scene);
  model.scale.setScalar(def.scale);
  const mixer = new THREE.AnimationMixer(model);
  const walk = mixer.clipAction(character.clips[def.anim]);
  walk.timeScale = def.animSpeed;
  walk.time = Math.random() * walk.getClip().duration; // chacun marche à son propre rythme
  walk.play();

  // Barre de vie, toujours tournée vers la caméra ; elle n'apparaît qu'après un premier coup.
  const bar = new THREE.Group();
  bar.position.y = height + 0.22;
  bar.scale.setScalar(Math.max(0.75, def.scale / 0.3) * 0.85);
  bar.quaternion.copy(camera.quaternion);
  bar.visible = false;
  const fill = new THREE.Mesh(barGeo, barFillMat);
  fill.position.z = 0.01;
  bar.add(new THREE.Mesh(barBackGeo, barBackMat), fill);

  const group = new THREE.Group();
  group.add(model, bar);
  scene.add(group);
  const enemy = { def, character, group, model, mixer, bar, fill, height, hp, maxHp: hp, hpScale, dist: 0, yaw: null, punch: 0, dead: false };
  if (def.heal) enemy.healTimer = def.heal.every * (0.4 + Math.random() * 0.6);
  moveEnemy(enemy, 0);
  enemies.push(enemy);
  if (def.boss) {
    replay(ui.banner, 'Le chef arrive !');
    play('horn', { rate: 0.7, vary: 0 });
    fx.shake(0.45);
  }
}

// Avance l'ennemi sur le chemin et le tourne en douceur dans le sens de la marche.
function moveEnemy(enemy, dt) {
  enemy.dist += enemy.def.speed * dt;
  pointOnPath(enemy.dist, enemy.group.position);
  pointOnPath(enemy.dist + 0.2, ahead);
  const dx = ahead.x - enemy.group.position.x;
  const dz = ahead.z - enemy.group.position.z;
  if (dx * dx + dz * dz > 1e-6) {
    const wanted = Math.atan2(dx, dz);
    if (enemy.yaw === null) enemy.yaw = wanted;
    const turn = Math.atan2(Math.sin(wanted - enemy.yaw), Math.cos(wanted - enemy.yaw));
    enemy.yaw += turn * Math.min(1, dt * 9);
    enemy.model.rotation.y = enemy.yaw;
  }
  // Petit sursaut quand il vient d'être touché.
  enemy.punch = Math.max(0, enemy.punch - dt * 7);
  enemy.model.scale.setScalar(enemy.def.scale * (1 + 0.16 * enemy.punch));
  enemy.mixer.update(dt);
}

// Affiche la barre de vie dès que l'ennemi est blessé, la cache s'il est de nouveau indemne.
function showHealth(enemy) {
  const ratio = enemy.hp / enemy.maxHp;
  enemy.bar.visible = ratio < 1;
  enemy.fill.scale.x = ratio;
  enemy.fill.position.x = (-(1 - ratio) * BAR_W) / 2;
}

// Le mage soigne régulièrement les squelettes blessés autour de lui (jamais lui-même).
function castHeal(mage, dt) {
  mage.healTimer -= dt;
  if (mage.healTimer > 0) return;
  const { amount, radius, every } = mage.def.heal;
  const at = mage.group.position;
  let healed = 0;
  for (const other of enemies) {
    if (other === mage || other.hp >= other.maxHp) continue;
    const spot = other.group.position;
    if ((spot.x - at.x) ** 2 + (spot.z - at.z) ** 2 > radius * radius) continue;
    other.hp = Math.min(other.maxHp, other.hp + Math.max(1, Math.round(amount * mage.hpScale)));
    showHealth(other);
    fx.burst({ x: spot.x, y: other.height * 0.5, z: spot.z }, 4, { hue: 0x8dffa8, from: 0.13, to: 0.03, life: 0.7, speed: 0.3, up: 1.3, lit: 1, spread: 0.3 });
    healed += 1;
  }
  // Personne à soigner : il réessaie très vite, pour réagir au premier blessé.
  mage.healTimer = healed > 0 ? every : 0.4;
  if (healed === 0) return;
  addMark(at.x, at.z, radius, 0x8dffa8, 0.6, false, 0.75);
  addMark(at.x, at.z, radius, 0x8dffa8, 0.6, true, 0.14);
  play('heal');
}

function disposeEnemy(enemy) {
  scene.remove(enemy.group);
  enemy.mixer.stopAllAction();
  enemy.mixer.uncacheRoot(enemy.model);
  enemy.model.traverse((node) => node.isSkinnedMesh && node.skeleton.dispose());
}

const CORPSE_LIFE = 2.1;
const CORPSE_SINK = 0.5; // durée pendant laquelle le tas d'os s'enfonce dans le sol

// killed = true : le squelette s'effondre en tas d'os avant de disparaître.
function removeEnemy(enemy, killed) {
  enemy.dead = true;
  enemies.splice(enemies.indexOf(enemy), 1);
  if (!killed) return disposeEnemy(enemy);
  enemy.bar.visible = false;
  enemy.model.scale.setScalar(enemy.def.scale);
  enemy.mixer.stopAllAction();
  const die = enemy.mixer.clipAction(enemy.character.clips.Death_C_Skeletons);
  die.setLoop(THREE.LoopOnce);
  die.clampWhenFinished = true;
  die.timeScale = 1.5;
  die.play();
  corpses.push({ enemy, life: CORPSE_LIFE });
}

function updateCorpses(dt) {
  for (let i = corpses.length - 1; i >= 0; i--) {
    const corpse = corpses[i];
    corpse.life -= dt;
    corpse.enemy.mixer.update(dt);
    if (corpse.life < CORPSE_SINK) corpse.enemy.group.position.y = -(1 - corpse.life / CORPSE_SINK) * 0.35;
    if (corpse.life <= 0) {
      disposeEnemy(corpse.enemy);
      corpses.splice(i, 1);
    }
  }
}

function hitEnemy(enemy, damage) {
  if (enemy.dead) return;
  enemy.hp -= damage;
  enemy.punch = 1;
  const at = enemy.group.position;
  if (enemy.hp <= 0) {
    removeEnemy(enemy, true);
    state.gold += enemy.def.reward;
    if (enemy.def.boss) {
      play('impact', { rate: 0.7, vary: 0 });
      fx.shake(0.8);
      fx.burst({ x: at.x, y: 0.4, z: at.z }, 26, { hue: 0xefe8d4, from: 0.3, to: 1.1, life: 1, speed: 2.4, up: 1.6, drag: 2, alpha: 0.7, spread: 0.5 });
    }
    play('bones', { vary: 0.18 });
    play('coins', { volume: 0.8 });
    fx.burst({ x: at.x, y: enemy.height * 0.5, z: at.z }, 8, { hue: 0xefe8d4, from: 0.16, to: 0.5, life: 0.55, speed: 1, up: 0.9, drag: 2.5, alpha: 0.7, spread: 0.2 });
    fx.floatText({ x: at.x, y: enemy.height + 0.35, z: at.z }, `+${enemy.def.reward}`);
    refreshUi();
    return;
  }
  showHealth(enemy);
}

// ---------- Vagues ----------

function startWave() {
  if (state.phase !== 'build') return;
  // File d'apparition : chaque ennemi attend `wait` secondes après le précédent.
  spawnQueue.length = 0;
  WAVES[state.wave].groups.forEach((g, groupIndex) => {
    for (let i = 0; i < g.count; i++) {
      const firstOfGroup = i === 0;
      spawnQueue.push({ type: g.type, wait: firstOfGroup ? (groupIndex === 0 ? 0 : GROUP_PAUSE) : g.interval });
    }
  });
  state.spawnTimer = spawnQueue[0].wait;
  state.phase = 'wave';
  replay(ui.banner, state.wave === WAVES.length - 1 ? 'Dernière vague' : `Vague ${state.wave + 1}`);
  play('horn', { vary: 0.02 });
  refreshUi();
}

function endWave() {
  state.gold += WAVE_BONUS;
  state.wave += 1;
  state.phase = state.wave >= WAVES.length ? 'won' : 'build';
  if (state.phase === 'build') fx.floatText({ x: gate.x, y: 2.2, z: gate.z + 1 }, `+${WAVE_BONUS}`);
  play('coins', { volume: 1.4, rate: 0.85 });
  if (state.phase === 'won') play('horn', { rate: 1.33, vary: 0 }); // cor plus aigu : la victoire
  refreshUi();
}

function reset() {
  for (const e of enemies) disposeEnemy(e);
  for (const c of corpses) disposeEnemy(c.enemy);
  for (const t of towers) scene.remove(t.group);
  for (const p of projectiles) scene.remove(p.mesh);
  enemies.length = 0;
  corpses.length = 0;
  towers.length = 0;
  projectiles.length = 0;
  spawnQueue.length = 0;
  occupied.clear();
  setPicked(null);
  fx.clear();
  Object.assign(state, { phase: 'build', gold: START_GOLD, castleHp: CASTLE.hp, wave: 0, spawnTimer: 0 });
  refreshUi();
}

// ---------- Projectiles ----------

const ARC_HEIGHT = 1.7;
const aim = new THREE.Vector3();

// Flèche : une tige et une pointe, orientées vers l'avant.
const arrowGeometry = mergeGeometries([
  new THREE.CylinderGeometry(0.014, 0.014, 0.36, 5).rotateX(QUARTER),
  new THREE.ConeGeometry(0.04, 0.11, 6).rotateX(QUARTER).translate(0, 0, 0.22),
  new THREE.BoxGeometry(0.09, 0.008, 0.1).translate(0, 0, -0.16),
  new THREE.BoxGeometry(0.008, 0.09, 0.1).translate(0, 0, -0.16),
]);
const arrowMaterial = new THREE.MeshLambertMaterial({ color: 0xf2e6c8 });

function fire(tower, target) {
  const def = tower.stats; // caractéristiques au niveau actuel de la tour
  const targetPos = target.group.position;
  tower.aimYaw = Math.atan2(targetPos.x - tower.pos.x, targetPos.z - tower.pos.z);
  tower.kick = 1;
  play(def.splash > 0 ? 'catapult' : 'arrow');

  if (def.splash > 0) {
    // Pierre lancée en cloche vers l'endroit où se trouve la cible au moment du tir.
    const mesh = models.projectile_catapult.clone();
    mesh.traverse((node) => node.isMesh && (node.castShadow = true));
    mesh.position.set(tower.pos.x, tower.muzzleY, tower.pos.z);
    scene.add(mesh);
    const from = mesh.position.clone();
    const to = new THREE.Vector3(targetPos.x, 0.08, targetPos.z);
    const duration = Math.max(0.25, from.distanceTo(to) / def.projectileSpeed);
    projectiles.push({ mesh, def, from, to, t: 0, duration, trail: 0 });
  } else {
    const mesh = new THREE.Mesh(arrowGeometry, arrowMaterial);
    mesh.position.set(tower.pos.x, tower.muzzleY, tower.pos.z);
    scene.add(mesh);
    projectiles.push({ mesh, def, target }); // flèche qui suit sa cible
  }
}

function explode(at, def) {
  const radius2 = def.splash * def.splash;
  for (const e of [...enemies]) {
    const dx = e.group.position.x - at.x;
    const dz = e.group.position.z - at.z;
    if (dx * dx + dz * dz <= radius2) hitEnemy(e, def.damage);
  }
  addMark(at.x, at.z, def.splash, 0xffc070, 0.4, true, 0.45);
  play('impact', { vary: 0.12 });
  const ground = { x: at.x, y: 0.15, z: at.z };
  fx.emit({ ...ground, y: 0.3, life: 0.18, from: 1, to: 2, hue: 0xffb866, alpha: 0.4, lit: 1 });
  fx.burst(ground, 12, { hue: 0xa89270, from: 0.3, to: 0.95, life: 0.85, speed: 1.7, up: 0.9, drag: 2.2, alpha: 0.7, spread: 0.3 });
  fx.burst(ground, 9, { hue: 0x5c4a34, from: 0.1, to: 0.06, life: 0.75, speed: 2.3, up: 3.2, gravity: 10, spread: 0.2 });
  fx.shake(0.3);
}

// Renvoie true quand le projectile a fini sa course.
function moveProjectile(p, dt) {
  if (p.to) {
    p.t += dt / p.duration;
    if (p.t >= 1) return explode(p.to, p.def), true;
    p.mesh.position.lerpVectors(p.from, p.to, p.t);
    p.mesh.position.y += Math.sin(Math.PI * p.t) * ARC_HEIGHT;
    p.mesh.rotation.x += dt * 7;
    p.mesh.rotation.z += dt * 3;
    p.trail += dt;
    if (p.trail > 0.04) {
      p.trail = 0;
      const { x, y, z } = p.mesh.position;
      fx.emit({ x, y, z, life: 0.45, from: 0.16, to: 0.34, hue: 0xd9cfbb, alpha: 0.35, vy: 0.2 });
    }
    return false;
  }
  if (p.target.dead) return true; // la cible est morte avant l'impact
  aim.copy(p.target.group.position);
  aim.y += p.target.height * 0.55;
  const step = p.def.projectileSpeed * dt;
  if (p.mesh.position.distanceTo(aim) <= step) {
    fx.burst(aim, 4, { hue: 0xfff1b8, from: 0.14, to: 0.04, life: 0.25, speed: 1.4, up: 0.6, lit: 1, alpha: 0.9 });
    hitEnemy(p.target, p.def.damage);
    return true;
  }
  p.mesh.lookAt(aim);
  p.mesh.position.add(aim.sub(p.mesh.position).normalize().multiplyScalar(step));
  return false;
}

// ---------- Boucle de jeu ----------

function castleHit(enemy) {
  state.castleHp -= enemy.def.damage;
  if (state.castleHp <= 0) state.phase = 'lost';
  play('gate');
  if (state.phase === 'lost') play('horn', { rate: 0.62, vary: 0 }); // cor grave : la défaite
  const at = { x: gate.x, y: 0.6, z: gate.z - 0.2 };
  fx.burst(at, 14, { hue: 0xff8a45, from: 0.22, to: 0.06, life: 0.6, speed: 2.2, up: 2.4, gravity: 7, lit: 1, spread: 0.4 });
  fx.burst(at, 8, { hue: 0x6a6258, from: 0.35, to: 1, life: 0.9, speed: 1.1, up: 1.2, drag: 2, alpha: 0.6, spread: 0.5 });
  fx.shake(0.55);
  replay(ui.flash);
  refreshUi();
}

function update(dt) {
  // Apparition des ennemis, puis fin de vague quand le plateau est vide.
  if (state.phase === 'wave') {
    if (spawnQueue.length > 0) {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) {
        spawnEnemy(spawnQueue.shift().type, WAVES[state.wave].hpScale);
        if (spawnQueue.length > 0) state.spawnTimer = spawnQueue[0].wait;
      }
    } else if (enemies.length === 0) {
      endWave();
      return;
    }
  }

  // Déplacement des ennemis ; ceux qui atteignent le château lui retirent des points de vie.
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    moveEnemy(e, dt);
    if (e.def.heal) castHeal(e, dt);
    if (e.dist < pathLength) continue;
    removeEnemy(e, false);
    castleHit(e);
    if (state.phase === 'lost') return;
  }

  for (const t of towers) {
    t.cooldown -= dt;
    if (t.cooldown > 0) continue;
    const target = pickTarget(t);
    if (!target) continue;
    fire(t, target);
    t.cooldown = t.stats.fireDelay;
  }

  for (let i = projectiles.length - 1; i >= 0; i--) {
    if (!moveProjectile(projectiles[i], dt)) continue;
    scene.remove(projectiles[i].mesh);
    projectiles.splice(i, 1);
  }
}

// Vie du décor : feu de camp, pollen dans l'air, cadres des cases qui respirent, nuages.
const campfire = cellToWorld(...CAMPFIRE);
let fireTimer = 0;
let pollenTimer = 0;
let clock = 0;
function updateAmbience(dt) {
  clock += dt;
  scenery.update(dt);
  clouds.update(dt);
  pickRing.scale.setScalar(1 + 0.07 * Math.sin(clock * 6));
  fireTimer -= dt;
  if (fireTimer <= 0) {
    fireTimer = 0.07;
    const sway = (Math.random() - 0.5) * 0.1;
    fx.emit({ x: campfire.x + sway, y: 0.12, z: campfire.z + sway, vy: 0.55, life: 0.5, from: 0.2, to: 0.05, hue: Math.random() < 0.5 ? 0xffa23a : 0xffd45e, alpha: 0.9, lit: 1 });
    if (Math.random() < 0.3) fx.emit({ x: campfire.x, y: 0.35, z: campfire.z, vx: 0.12, vy: 0.5, life: 1.8, from: 0.14, to: 0.5, hue: 0xb9b3a6, alpha: 0.28 });
  }
  const wanted = state.phase === 'build' ? 0.3 + 0.1 * Math.sin(clock * 2.4) : 0.12;
  plotMaterial.opacity += (wanted - plotMaterial.opacity) * Math.min(1, dt * 4);
  pollenTimer -= dt;
  if (pollenTimer <= 0) {
    pollenTimer = 0.22;
    fx.emit({
      x: BOARD.minX + Math.random() * (BOARD.maxX - BOARD.minX),
      y: 0.3 + Math.random() * 1.6,
      z: BOARD.minZ + Math.random() * (BOARD.maxZ - BOARD.minZ),
      vx: 0.18 + Math.random() * 0.15,
      vy: 0.03,
      vz: -0.05,
      life: 4,
      from: 0.05,
      to: 0.07,
      hue: 0xfff6c8,
      alpha: 0.5,
      lit: 1,
    });
  }
}

// ---------- Qualité d'image automatique ----------

// Si le téléphone peine, le jeu baisse de lui-même la finesse de l'image, puis les ombres.
const QUALITY = [
  { pixelRatio: 2, shadows: 2048 },
  { pixelRatio: 1.5, shadows: 1024 },
  { pixelRatio: 1.25, shadows: 0 },
  { pixelRatio: 1, shadows: 0 },
];
let quality = 0;

function applyQuality() {
  const level = QUALITY[quality];
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, level.pixelRatio));
  sun.castShadow = level.shadows > 0;
  if (level.shadows > 0 && sun.shadow.mapSize.x !== level.shadows) {
    sun.shadow.mapSize.set(level.shadows, level.shadows);
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
  }
  resize();
}

const pace = { frames: 0, time: 0, slowRuns: 0, warmup: 3, before: 0, settled: false };
function watchPace(elapsed) {
  if (pace.settled || elapsed > 0.2 || document.hidden) return; // onglet en arrière-plan : mesure sans valeur
  if (pace.warmup > 0) return void (pace.warmup -= elapsed);
  pace.frames += 1;
  pace.time += elapsed;
  if (pace.time < 1.5) return;
  const rate = pace.frames / pace.time;
  pace.frames = 0;
  pace.time = 0;

  if (pace.before > 0) {
    // On vient de baisser la qualité. Si le jeu n'est pas plus fluide, la lenteur vient
    // d'ailleurs (économie d'énergie, écran limité à 30 images/s) : on revient en arrière.
    if (rate < pace.before * 1.15) {
      quality -= 1;
      pace.settled = true;
      return applyQuality();
    }
    pace.before = 0;
  }
  pace.slowRuns = rate < 40 ? pace.slowRuns + 1 : 0;
  if (pace.slowRuns >= 2 && quality < QUALITY.length - 1) {
    pace.before = rate;
    quality += 1;
    pace.slowRuns = 0;
    pace.warmup = 1.5;
    applyQuality();
  }
}

// Compteur de fluidité : ajouter ?fps à la fin de l'adresse du jeu pour l'afficher.
const fpsBox = new URLSearchParams(location.search).has('fps') ? $('fps') : null;
if (fpsBox) fpsBox.hidden = false;
const fps = { frames: 0, time: 0, worst: 0 };
function trackFps(elapsed) {
  if (!fpsBox) return;
  fps.frames += 1;
  fps.time += elapsed;
  fps.worst = Math.max(fps.worst, elapsed);
  if (fps.time < 0.5) return;
  const rate = Math.round(fps.frames / fps.time);
  fpsBox.textContent = `${rate} img/s · pire ${Math.round(fps.worst * 1000)} ms · ${enemies.length} ennemis · qualité ${QUALITY.length - quality}/${QUALITY.length}`;
  Object.assign(fps, { frames: 0, time: 0, worst: 0 });
}

// Fait vivre le jeu pendant `elapsed` secondes, puis le redessine : c'est une image.
function advance(elapsed) {
  const dt = Math.min(0.05, elapsed);
  trackFps(elapsed);
  watchPace(elapsed);
  // En accéléré, la partie avance de plusieurs petits pas par image : elle se déroule
  // exactement comme à vitesse normale, seulement plus vite.
  for (let turn = 0; turn < state.speed && playing(); turn++) update(dt);
  for (const t of towers) animateTower(t, dt * state.speed);
  updateCorpses(dt * state.speed);
  updateMarks(dt);
  updateAmbience(dt);
  fx.update(dt);
  tickAudio();
  camera.position.copy(cameraBase).add(fx.cameraOffset());
  renderer.render(scene, camera);
}

let last = performance.now();
function frame(now) {
  advance((now - last) / 1000);
  last = now;
  requestAnimationFrame(frame);
}

// ---------- Écran et commandes tactiles ----------

// Cadre le plateau dans l'espace libre entre le bandeau du haut et la barre du bas.
// Le château dépasse volontairement vers le haut, derrière les compteurs.
const CASTLE_ROOM = 1.2;
const fitPoints = [
  [BOARD.minX - 0.1, BOARD.minZ - CASTLE_ROOM],
  [BOARD.maxX + 0.1, BOARD.minZ - CASTLE_ROOM],
  [BOARD.minX - 0.1, BOARD.maxZ + 0.05],
  [BOARD.maxX + 0.1, BOARD.maxZ + 0.05],
];
const probe = new THREE.Vector3();

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();

  // Zone libre de l'écran, en coordonnées allant de -1 (bas) à 1 (haut).
  const top = 1 - (2 * ui.hud.offsetHeight) / h;
  const bottom = -1 + (2 * ui.bar.offsetHeight) / h;
  const tanHalf = Math.tan(THREE.MathUtils.degToRad(FOV) / 2);

  // On recule la caméra et on déplace son point de visée jusqu'à ce que le plateau tienne.
  let dist = 30;
  cameraTarget.set(0, 0, 0);
  for (let i = 0; i < 14; i++) {
    camera.position.copy(cameraTarget).addScaledVector(viewDir, dist);
    camera.updateMatrixWorld();
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [x, z] of fitPoints) {
      probe.set(x, 0, z).project(camera);
      minX = Math.min(minX, probe.x);
      maxX = Math.max(maxX, probe.x);
      minY = Math.min(minY, probe.y);
      maxY = Math.max(maxY, probe.y);
    }
    const grow = Math.max((maxX - minX) / 2, (maxY - minY) / (top - bottom));
    dist *= grow;
    cameraTarget.z += (((top + bottom) / 2 - (minY + maxY) / 2 / grow) * dist * tanHalf) / Math.cos(TILT);
  }
  camera.position.copy(cameraTarget).addScaledVector(viewDir, dist);
  cameraBase.copy(camera.position);

  // La brume commence derrière le château et noie les montagnes du fond.
  scene.fog.near = dist + 5;
  scene.fog.far = dist + 15;
  fitShadows(w / h < 0.9 ? 6 : 11);
  fx.resize(renderer.domElement.height);
}

const raycaster = new THREE.Raycaster();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const ndc = new THREE.Vector2();
const groundHit = new THREE.Vector3();
let pressed = null;

ui.canvas.addEventListener('pointerdown', (e) => {
  pressed = { x: e.clientX, y: e.clientY };
});

// Un appui compte comme un « toucher » seulement si le doigt n'a presque pas bougé.
ui.canvas.addEventListener('pointerup', (e) => {
  if (!pressed) return;
  const moved = Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y);
  pressed = null;
  if (moved > 12) return;

  const rect = ui.canvas.getBoundingClientRect();
  ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);

  // Les tours sont hautes : si le doigt tombe sur l'une d'elles, on ouvre son menu
  // au lieu de construire par erreur sur la case située derrière.
  const hit = playing() && raycaster.intersectObjects(towers.map((t) => t.group), true)[0];
  if (hit) {
    let node = hit.object;
    while (!node.userData.tower) node = node.parent;
    blip();
    return pick(node.userData.tower);
  }
  // Toucher ailleurs referme le menu de la tour, sans rien construire.
  if (state.picked) return pick(null);

  if (!raycaster.ray.intersectPlane(groundPlane, groundHit)) return;
  tryBuild(...worldToCell(groundHit));
});

ui.canvas.addEventListener('pointercancel', () => (pressed = null));
ui.start.addEventListener('click', startWave);
ui.upgrade.addEventListener('click', () => upgradeTower(state.picked));
ui.sell.addEventListener('click', () => sellTower(state.picked));
ui.closeMenu.addEventListener('click', () => {
  blip();
  pick(null);
});
ui.restart.addEventListener('click', reset);
ui.play.addEventListener('click', () => {
  blip();
  ui.title.hidden = true;
});

// Bouton haut-parleur : coupe ou remet le son, et s'en souvient pour la prochaine partie.
function showMuted() {
  ui.mute.setAttribute('aria-pressed', String(isMuted()));
  ui.mute.setAttribute('aria-label', isMuted() ? 'Remettre le son' : 'Couper le son');
}
ui.mute.addEventListener('click', () => {
  setMuted(!isMuted());
  showMuted();
  blip();
});
showMuted();

// Bouton de vitesse : passe de ×1 à ×2 et retour.
ui.speed.addEventListener('click', () => {
  state.speed = state.speed === 1 ? 2 : 1;
  ui.speed.textContent = `×${state.speed}`;
  ui.speed.setAttribute('aria-pressed', String(state.speed > 1));
  ui.speed.setAttribute('aria-label', state.speed > 1 ? 'Revenir à la vitesse normale' : 'Accélérer le jeu');
  blip(state.speed > 1 ? 780 : 520);
});
window.addEventListener('resize', resize);

refreshUi();
applyQuality();
ui.loading.hidden = true;
requestAnimationFrame(frame);

// Outils de test, disponibles uniquement en développement (console du navigateur : __game).
if (import.meta.env.DEV) {
  window.__game = {
    state,
    enemies,
    towers,
    tryBuild,
    upgrade: (c, r) => upgradeTower(occupied.get(key(c, r))),
    sell: (c, r) => sellTower(occupied.get(key(c, r))),
    startWave,
    reset,
    renderer,
    scene,
    camera,
    // Gros plan sur un point du plateau, pour inspecter un modèle. view() tout court : vue normale.
    view(x, z, distance = 8) {
      if (x === undefined) return resize();
      cameraBase.set(x, 0, z).addScaledVector(viewDir, distance);
    },
    // Avance la simulation de `seconds` secondes d'un coup.
    step(seconds) {
      setSilent(true);
      for (let t = 0; t < seconds && playing(); t += 0.05) update(0.05);
      setSilent(false);
    },
    audio: audioReport,
    play,
    // Joue une image « à la main », comme si `seconds` secondes venaient de passer. Utile
    // quand le navigateur met la page en veille et n'anime plus rien.
    frame: (seconds = 1 / 60) => advance(seconds),
  };
  // Joueurs simulés pour régler la difficulté : voir simulate.js (console : __sim.report()).
  import('./simulate.js').then((module) => module.installSimulator(window.__game));
}
