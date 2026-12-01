// Regroupe les modèles 3D du dossier « modeles/ » en un fichier de données par pack :
// public/models/medieval.json et public/models/skeletons.json. Le jeu ne charge que ces deux
// fichiers (plus une image de texture par pack), ce qui est bien plus rapide sur téléphone que
// d'aller chercher une centaine de petits fichiers.
//
// À relancer après avoir ajouté ou retiré un modèle dans « modeles/ » :  npm run paquets
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const SOURCE = 'modeles';
const TARGET = 'public/models';

// Un modèle en deux fichiers (.gltf + .bin) est d'abord réuni en un seul bloc au format GLB.
function toGlb(dir, name) {
  const gltf = JSON.parse(readFileSync(join(dir, `${name}.gltf`), 'utf8'));
  if (gltf.buffers.length !== 1) throw new Error(`${name} : un seul fichier de données attendu`);
  let bin = readFileSync(join(dir, gltf.buffers[0].uri));
  gltf.buffers = [{ byteLength: bin.length }];
  const binPad = (4 - (bin.length % 4)) % 4;
  if (binPad) bin = Buffer.concat([bin, Buffer.alloc(binPad)]);
  let json = Buffer.from(JSON.stringify(gltf), 'utf8');
  const jsonPad = (4 - (json.length % 4)) % 4;
  if (jsonPad) json = Buffer.concat([json, Buffer.alloc(jsonPad, 0x20)]);

  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0); // « glTF »
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + json.length + 8 + bin.length, 8);
  const jsonHead = Buffer.alloc(8);
  jsonHead.writeUInt32LE(json.length, 0);
  jsonHead.writeUInt32LE(0x4e4f534a, 4); // « JSON »
  const binHead = Buffer.alloc(8);
  binHead.writeUInt32LE(bin.length, 0);
  binHead.writeUInt32LE(0x004e4942, 4); // « BIN »
  return Buffer.concat([header, jsonHead, json, binHead, bin]);
}

for (const pack of readdirSync(SOURCE)) {
  const dir = join(SOURCE, pack);
  const models = {};
  let bytes = 0;
  for (const file of readdirSync(dir).sort()) {
    const dot = file.lastIndexOf('.');
    const name = file.slice(0, dot);
    const extension = file.slice(dot + 1);
    if (extension !== 'glb' && extension !== 'gltf') continue;
    const glb = extension === 'glb' ? readFileSync(join(dir, file)) : toGlb(dir, name);
    models[name] = glb.toString('base64'); // le binaire, écrit en texte pour tenir dans un fichier .json
    bytes += glb.length;
  }
  const out = join(TARGET, `${pack}.json`);
  writeFileSync(out, JSON.stringify(models));
  console.log(`${out} : ${Object.keys(models).length} modèles, ${(bytes / 1048576).toFixed(1)} Mo de données`);
}
