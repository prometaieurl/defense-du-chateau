// Chargement des modèles 3D : packs KayKit de Kay Lousberg (licence CC0), dans public/models.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { TOWERS, ENEMIES, HEROES } from './config.js';
import { SCENERY_MODELS } from './scenery.js';

THREE.Cache.enabled = true; // tous les modèles d'un pack partagent la même image de texture

const BASE = `${import.meta.env.BASE_URL}models/`;
const loader = new GLTFLoader();

export const models = {}; // nom -> objet 3D à cloner (bâtiments, nature, projectiles)
export const characters = {}; // type d'ennemi -> { scene, clips } : personnage animé prêt à cloner
export const heroCharacters = {}; // identifiant du héros -> { scene, clips }, même principe

// Chaque pack n'utilise qu'une seule image de texture : le jeu la charge une fois, et tous
// les modèles du pack partagent le même matériau, simple à calculer pour un téléphone.
// (Les fichiers des modèles ne contiennent plus cette image : voir le dossier public/models.)
// Les héros font exception : chacun a sa propre image, donc son propre matériau (« hero:mage »).
const PACKS = ['medieval', 'skeletons', 'heroes'];
const PACK_TEXTURES = { medieval: 'medieval/hexagons_medieval.png', skeletons: 'skeletons/skeleton_texture.png' };
for (const [id, def] of Object.entries(HEROES)) PACK_TEXTURES[`hero:${id}`] = `heroes/${def.texture}`;
const materials = {};
export const packMaterial = (pack) => materials[pack];
const eyeMaterial = new THREE.MeshBasicMaterial({ color: 0xffe65c });

async function loadPackMaterial(pack) {
  const map = await new THREE.TextureLoader().loadAsync(`${BASE}${PACK_TEXTURES[pack]}`);
  map.flipY = false; // les modèles glTF attendent l'image dans ce sens
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  materials[pack] = new THREE.MeshLambertMaterial({ map });
}

function shareMaterial(material, root) {
  root.traverse((node) => {
    if (!node.isMesh) return;
    const original = node.material;
    node.material = original.name === 'Glow' ? eyeMaterial : materials[material]; // Glow : yeux luisants
    original.map?.dispose();
    original.dispose();
  });
}

// Les modèles de chaque pack arrivent regroupés dans un seul fichier de données, fabriqué par
// tools/paquets.mjs à partir du dossier « modeles/ » : deux fichiers à charger au lieu de cent.
const packs = {};
async function loadPack(pack) {
  const response = await fetch(`${BASE}${pack}.json`);
  if (!response.ok) throw new Error(`Paquet de modèles « ${pack} » introuvable`);
  packs[pack] = await response.json();
}

// Dans ce fichier, chaque modèle est écrit sous forme de texte ; on le retransforme en octets.
function toBytes(text) {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

// material : matériau à donner au modèle, celui de son pack sauf pour les héros.
async function loadModel(pack, name, material = pack) {
  const data = packs[pack][name];
  if (!data) throw new Error(`Modèle « ${name} » absent du paquet « ${pack} » : relancer « npm run paquets »`);
  const gltf = await loader.parseAsync(toBytes(data), '');
  shareMaterial(material, gltf.scene);
  return gltf;
}

// ---------- Personnages : tout fusionner en un seul maillage animé ----------

const SKIN_ATTRIBUTES = ['position', 'normal', 'uv', 'skinIndex', 'skinWeight'];

function keepOnly(geometry, names) {
  for (const name of Object.keys(geometry.attributes)) if (!names.includes(name)) geometry.deleteAttribute(name);
  if (!geometry.index) geometry.setIndex([...Array(geometry.attributes.position.count).keys()]);
  return geometry;
}

// Transforme un objet rigide (casque, arme) en morceau « collé » à un os du squelette,
// pour pouvoir le fusionner avec le corps.
function rigidToSkinned(mesh, toBone, boneIndex, skeleton, like) {
  const geometry = keepOnly(mesh.geometry.clone(), ['position', 'normal', 'uv']);
  const boneBind = skeleton.boneInverses[boneIndex].clone().invert();
  geometry.applyMatrix4(boneBind.multiply(toBone));
  const count = geometry.attributes.position.count;
  const index = new like.skinIndex.array.constructor(count * 4);
  const weight = new like.skinWeight.array.constructor(count * 4);
  const full = like.skinWeight.normalized ? 2 ** (weight.BYTES_PER_ELEMENT * 8) - 1 : 1;
  for (let i = 0; i < count; i++) {
    index[i * 4] = boneIndex;
    weight[i * 4] = full;
  }
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4, like.skinIndex.normalized));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4, like.skinWeight.normalized));
  return geometry;
}

// Un personnage KayKit est fait d'une dizaine de morceaux. Les dessiner séparément coûterait
// cher avec 30 ennemis à l'écran : on les fusionne en un corps (et une paire d'yeux).
// opacity : transparence du corps (les spectres). material : matériau du corps.
function bakeCharacter(gltf, { gear = {}, tint, opacity = 1, hide = [], material = 'skeletons' }) {
  // On travaille sur une copie : le même fichier sert à plusieurs ennemis (brute et chef).
  const root = cloneSkinned(gltf.scene);
  // Pièces livrées avec le personnage mais dont on ne veut pas (armes de rechange du héros).
  for (const name of hide) root.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name))?.removeFromParent();
  root.updateMatrixWorld(true);

  const skinned = [];
  const rigid = [];
  root.traverse((node) => {
    if (node.isSkinnedMesh) skinned.push(node);
    else if (node.isMesh) rigid.push(node);
  });
  const skeleton = skinned[0].skeleton;
  const rig = skinned[0].parent;
  const like = skinned.find((m) => m.material !== eyeMaterial).geometry.attributes;
  // Le chargeur retire les points des noms : « handslot.r » devient « handslotr ».
  const boneNamed = (name) => skeleton.bones.findIndex((bone) => bone.name === THREE.PropertyBinding.sanitizeNodeName(name));

  const body = [];
  const eyes = [];
  for (const mesh of skinned) {
    const isEye = mesh.material === eyeMaterial;
    const geometry = keepOnly(mesh.geometry.clone(), isEye ? SKIN_ATTRIBUTES.filter((n) => n !== 'uv') : SKIN_ATTRIBUTES);
    (isEye ? eyes : body).push(geometry);
    mesh.removeFromParent();
  }

  // Casques, capes... : objets rigides attachés à un os dans le fichier d'origine.
  for (const mesh of rigid) {
    let bone = mesh.parent;
    const toBone = mesh.matrix.clone();
    while (bone && !bone.isBone) {
      toBone.premultiply(bone.matrix);
      bone = bone.parent;
    }
    body.push(rigidToSkinned(mesh, toBone, skeleton.bones.indexOf(bone), skeleton, like));
    mesh.removeFromParent();
  }

  // Armes et boucliers, placés dans les mains.
  for (const [hand, name] of Object.entries(gear)) {
    const boneIndex = boneNamed(`handslot.${hand}`);
    models[name].updateMatrixWorld(true);
    models[name].traverse((node) => {
      if (node.isMesh) body.push(rigidToSkinned(node, node.matrixWorld, boneIndex, skeleton, like));
    });
  }

  const identity = new THREE.Matrix4();
  const addSkinned = (geometries, skin, castShadow) => {
    if (geometries.length === 0) return;
    const mesh = new THREE.SkinnedMesh(mergeGeometries(geometries), skin);
    mesh.frustumCulled = false; // la boîte englobante d'un modèle animé n'est pas fiable
    mesh.castShadow = castShadow;
    rig.add(mesh);
    mesh.bind(skeleton, identity);
    for (const geometry of geometries) geometry.dispose();
  };
  let bodyMaterial = materials[material];
  if (tint !== undefined || opacity < 1) {
    bodyMaterial = materials[material].clone();
    if (tint !== undefined) bodyMaterial.color.set(tint);
    bodyMaterial.transparent = opacity < 1;
    bodyMaterial.opacity = opacity;
  }
  addSkinned(body, bodyMaterial, opacity === 1);
  addSkinned(eyes, eyeMaterial, false);

  return { scene: root, clips: Object.fromEntries(gltf.animations.map((clip) => [clip.name, clip])) };
}

// ---------- Chargement ----------

export async function loadAssets() {
  // Modèle de base de chaque tour, plus ceux qu'elle prend en s'améliorant.
  const towerModels = Object.values(TOWERS).flatMap((def) => [def.model, ...def.upgrades.map((step) => step.model).filter(Boolean)]);
  const medieval = [...new Set([...towerModels, 'projectile_catapult', ...SCENERY_MODELS])];
  const enemyDefs = Object.values(ENEMIES);
  // Objets du pack des squelettes : armes et boucliers des ennemis, arbalète de la baliste.
  const tops = Object.values(TOWERS).flatMap((def) => (def.top ? [def.top.model] : []));
  const gear = [...new Set([...enemyDefs.flatMap((def) => Object.values(def.gear)), ...tops])];
  const characterNames = [...new Set(enemyDefs.map((def) => def.model))];

  await Promise.all([...Object.keys(PACK_TEXTURES).map(loadPackMaterial), ...PACKS.map(loadPack)]);
  const loadInto = async (pack, name) => (models[name] = (await loadModel(pack, name)).scene);
  const heroIds = Object.keys(HEROES);
  const [, , heroFiles, ...characterFiles] = await Promise.all([
    Promise.all(medieval.map((name) => loadInto('medieval', name))),
    Promise.all(gear.map((name) => loadInto('skeletons', name))),
    Promise.all(heroIds.map((id) => loadModel('heroes', HEROES[id].model, `hero:${id}`))),
    ...characterNames.map((name) => loadModel('skeletons', name)),
  ]);
  for (const pack of Object.keys(packs)) delete packs[pack]; // les paquets ne servent plus : on libère la mémoire

  // Un personnage prêt à l'emploi par type d'ennemi (même squelette, équipement différent).
  for (const [type, def] of Object.entries(ENEMIES)) {
    characters[type] = bakeCharacter(characterFiles[characterNames.indexOf(def.model)], def);
  }
  heroIds.forEach((id, i) => (heroCharacters[id] = bakeCharacter(heroFiles[i], { hide: HEROES[id].hide, material: `hero:${id}` })));
}
