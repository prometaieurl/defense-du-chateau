// Décor fixe : château, remparts, village, forêt et montagnes autour du plateau.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GRID } from './config.js';
import { models, packMaterial } from './assets.js';
import { cellToWorld, waypoints, seededRandom } from './grid.js';
import { GROUND, BOARD } from './ground.js';

// Feu de camp près de la tente : [colonne, ligne]. Les flammes sont animées dans main.js.
export const CAMPFIRE = [0.5, 1.08];

// Objets posés à la main : [modèle, colonne, ligne, rotation en degrés, taille].
// Les colonnes et lignes peuvent être à virgule, et sortir du plateau.
const PLACED = [
  ['building_castle_blue', 3, -0.5, 0, 1.05],

  // Village à droite du château
  ['building_home_B_blue', 5.05, -0.05, -20, 0.85],
  ['building_well_blue', 6.1, 0.3, 0, 0.9],
  ['building_home_A_blue', 6.05, 1.1, -90, 0.95],
  ['building_windmill_blue', 5.6, 2.25, -25, 1.15],
  ['building_grain', 5.75, 3.2, 0, 0.42],
  ['sack', 5.05, 2.75, 40, 1.6],
  ['sack', 5.2, 2.9, 110, 1.6],
  ['tree_single_B', 6.15, 3.95, 0, 0.95],
  ['rock_single_C', 6.3, 4.35, 30, 1.3],

  // Auberge et campement à gauche
  ['building_tavern_blue', 0.5, -0.1, 15, 0.85],
  ['tent', 0.0, 1.0, 20, 1.25],
  ['barrel', 0.38, 0.72, 0, 1.3],
  ['crate_A_big', -0.3, 0.52, 25, 1.2],
  ['weaponrack', 0.05, 1.42, -20, 1.5],
  ['resource_lumber', CAMPFIRE[0], CAMPFIRE[1], 35, 0.42],
  ['tree_single_A', -0.35, 1.38, 0, 0.9],

  // Bosquet en bas à droite
  ['trees_B_small', 5.6, 11.0, 40, 0.72],
  ['rock_single_E', 4.95, 11.38, 0, 1.5],
  ['tree_single_A', 6.3, 10.55, 0, 0.8],

  // Ville derrière les remparts
  ['building_church_blue', 1.0, -2.9, 0, 1.1],
  ['building_barracks_blue', 5.4, -3.1, 0, 1.05],
  ['building_home_B_blue', -0.6, -2.6, 15, 1],
  ['building_home_A_blue', 7.0, -2.5, -15, 1],
  ['building_blacksmith_blue', -2.4, -2.9, 10, 1.05],
  ['building_market_blue', 8.5, -3.0, -10, 1],
  ['building_home_A_blue', 3.2, -3.4, 5, 1],
  ['building_home_B_blue', -4.2, -2.7, -5, 1],
  ['building_home_A_blue', 10.2, -2.6, 20, 1],
];

// Remparts : une ligne de murs derrière le château, avec une tour tous les deux murs.
const WALL_ROW = -1.1;
for (let i = 0; i < 6; i++) {
  for (const side of [-1, 1]) {
    PLACED.push(['wall_straight', 3 + side * (2 + i * 2), WALL_ROW, 0, 1]);
    if (i % 2 === 1) PLACED.push(['building_tower_B_blue', 3 + side * (3 + i * 2), WALL_ROW, 0, 0.9]);
  }
}
PLACED.push(['building_tower_B_blue', -0.05, WALL_ROW + 0.05, 0, 0.82], ['building_tower_B_blue', 6.05, WALL_ROW + 0.05, 0, 0.82]);

// Végétation semée automatiquement autour du plateau, du plus petit (près) au plus grand (loin).
const NEAR = ['tree_single_A', 'tree_single_B', 'tree_single_B', 'rock_single_E', 'trees_B_small', 'trees_A_small', 'tree_single_A'];
const MIDDLE = ['trees_A_medium', 'trees_B_medium', 'trees_A_large', 'trees_B_large', 'hills_A_trees', 'hills_B_trees', 'hills_C_trees', 'trees_A_small'];
const FAR = ['trees_A_large', 'trees_A_large', 'mountain_A_grass_trees', 'mountain_B_grass_trees', 'mountain_C_grass_trees', 'hills_C_trees', 'trees_B_large'];
const ROCKS = ['rock_single_A', 'rock_single_B', 'rock_single_C', 'rock_single_D', 'rock_single_E'];

// Pièces qui tournent : elles ne sont pas fusionnées avec le reste du décor.
const SPINNING = { building_windmill_top_fan_blue: 1.1 }; // nom de la pièce -> vitesse de rotation

export const SCENERY_MODELS = [...new Set([...PLACED.map((p) => p[0]), ...NEAR, ...MIDDLE, ...FAR, ...ROCKS])];

export function buildScenery(scene) {
  const rand = seededRandom(1066);
  const range = (a, b) => a + rand() * (b - a);
  const pick = (list) => list[Math.floor(rand() * list.length)];

  const chunks = new Map(); // zone -> géométries à fusionner
  const spinning = [];
  const material = packMaterial('medieval');
  const origin = new THREE.Vector3();

  // Le décor est découpé en zones : celles qui sont hors de l'écran ne coûtent rien.
  const zoneOf = (x, z) => {
    const column = x < BOARD.minX - 0.6 ? 'gauche' : x > BOARD.maxX + 0.6 ? 'droite' : 'centre';
    const row = z < BOARD.minZ - 2.2 ? 'fond' : z > BOARD.maxZ + 0.6 ? 'avant' : 'milieu';
    return `${column}-${row}`;
  };

  function place(name, col, row, degrees = 0, scale = 1) {
    const part = models[name].clone();
    cellToWorld(col, row, part.position);
    part.rotation.y = THREE.MathUtils.degToRad(degrees);
    part.scale.setScalar(scale);
    part.updateMatrixWorld(true);

    const zone = zoneOf(part.position.x, part.position.z);
    if (!chunks.has(zone)) chunks.set(zone, []);
    part.traverse((node) => {
      if (!node.isMesh) return;
      const geometry = node.geometry.clone();
      for (const attribute of Object.keys(geometry.attributes)) {
        if (!['position', 'normal', 'uv'].includes(attribute)) geometry.deleteAttribute(attribute);
      }
      if (node.name in SPINNING) {
        // La pièce garde sa place et son orientation, mais reste un objet à part.
        const mesh = new THREE.Mesh(geometry, material);
        node.matrixWorld.decompose(mesh.position, mesh.quaternion, mesh.scale);
        mesh.castShadow = true;
        scene.add(mesh);
        spinning.push({ mesh, speed: SPINNING[node.name] });
        return;
      }
      chunks.get(zone).push(geometry.applyMatrix4(node.matrixWorld));
    });
  }

  for (const item of PLACED) place(...item);

  // Cailloux au bord du chemin.
  for (let i = 0; i < waypoints.length - 1; i++) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    const length = a.distanceTo(b);
    for (let d = 0.3; d < length - 0.2; d += range(0.5, 1.3)) {
      origin.lerpVectors(a, b, d / length);
      const sideways = (rand() < 0.5 ? -1 : 1) * range(0.44, 0.52);
      const x = origin.x + ((b.z - a.z) / length) * sideways;
      const z = origin.z - ((b.x - a.x) / length) * sideways;
      place(pick(ROCKS), x + (GRID.cols - 1) / 2, z + (GRID.rows - 1) / 2, rand() * 360, range(0.5, 0.95));
    }
  }

  // Forêt et montagnes : une grille irrégulière qui évite le plateau, la ville et la route.
  const road = waypoints[0];
  const STEP = 1.75;
  for (let z = GROUND.minZ + 1; z < GROUND.maxZ - 0.5; z += STEP) {
    for (let x = GROUND.minX + 1; x < GROUND.maxX - 0.5; x += STEP) {
      const px = x + range(-0.6, 0.6);
      const pz = z + range(-0.6, 0.6);
      const outside = Math.max(BOARD.minX - px, px - BOARD.maxX, BOARD.minZ - 1.3 - pz, pz - BOARD.maxZ, 0);
      const inTown = pz > BOARD.minZ - 4.6 && pz < BOARD.minZ - 0.6 && Math.abs(px) < 9.5;
      const onRoad = pz > BOARD.maxZ - 0.5 && Math.abs(px - road.x) < 1.25;
      if (outside < 0.55 || inTown || onRoad || rand() < 0.1) continue;
      const list = outside < 1.4 ? NEAR : outside < 4.5 ? MIDDLE : FAR;
      const size = outside < 1.4 ? range(0.75, 1.05) : outside < 4.5 ? range(0.9, 1.2) : range(1.15, 1.7);
      place(pick(list), px + (GRID.cols - 1) / 2, pz + (GRID.rows - 1) / 2, rand() * 360, size);
    }
  }

  for (const geometries of chunks.values()) {
    if (geometries.length === 0) continue;
    const mesh = new THREE.Mesh(mergeGeometries(geometries), material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    for (const geometry of geometries) geometry.dispose();
  }

  return {
    update(dt) {
      for (const part of spinning) part.mesh.rotateZ(part.speed * dt);
    },
  };
}
