// Le sol est une grande image peinte par le programme au lancement : herbe, chemin de terre,
// parvis du château. Pas de fichier image à fournir, et tout suit le tracé défini dans config.js.
import * as THREE from 'three';
import { GRID } from './config.js';
import { waypoints, offX, offZ, seededRandom } from './grid.js';

// Zone couverte par le sol, en unités du monde (bien plus large que le plateau).
export const GROUND = { minX: -14, maxX: 14, minZ: -19, maxZ: 11 };
const SIZE = 2048; // côté de l'image, en pixels

const GRASS = ['#6f9632', '#8fb445', '#9cbd4c', '#74993a', '#a9c556', '#658c2e'];
const DIRT = { edge: '#6b4f2c', main: '#b18d57', light: '#c9a56c', dark: '#8a6a3d' };

// Rectangle aux coins arrondis ; coins droits sur les navigateurs anciens qui ne savent pas faire.
function roundedRect(ctx, x, y, w, h, radius) {
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, radius);
  else ctx.rect(x, y, w, h);
}

function tracePath(ctx, points) {
  ctx.beginPath();
  points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.z) : ctx.lineTo(p.x, p.z)));
}

// Points régulièrement espacés le long d'une ligne brisée, avec la direction de marche.
function samplePath(points, step) {
  const samples = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    for (let d = 0; d < len; d += step) {
      const t = d / len;
      samples.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, dx: (b.x - a.x) / len, dz: (b.z - a.z) / len });
    }
  }
  return samples;
}

export function createGround(renderer) {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  const width = GROUND.maxX - GROUND.minX;
  const depth = GROUND.maxZ - GROUND.minZ;
  // À partir d'ici on dessine directement en unités du monde (x, z).
  ctx.setTransform(SIZE / width, 0, 0, SIZE / depth, (-GROUND.minX * SIZE) / width, (-GROUND.minZ * SIZE) / depth);

  const rand = seededRandom(2026);
  const range = (a, b) => a + rand() * (b - a);
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const anywhere = () => [range(GROUND.minX, GROUND.maxX), range(GROUND.minZ, GROUND.maxZ)];

  // 1. Herbe : un fond, de grandes taches douces, puis des milliers de brins.
  ctx.fillStyle = '#7fa43a';
  ctx.fillRect(GROUND.minX, GROUND.minZ, width, depth);

  for (let i = 0; i < 700; i++) {
    const [x, z] = anywhere();
    const radius = range(0.5, 2.8);
    const blot = ctx.createRadialGradient(x, z, 0, x, z, radius);
    const color = pick(GRASS);
    blot.addColorStop(0, `${color}88`);
    blot.addColorStop(1, `${color}00`);
    ctx.fillStyle = blot;
    ctx.fillRect(x - radius, z - radius, radius * 2, radius * 2);
  }

  // Touffes : quelques brins en éventail, sombres à la base et clairs à la pointe.
  ctx.lineCap = 'round';
  for (const [color, alpha, count, thick] of [
    ['#557a26', 0.6, 3600, 0.03],
    ['#6a8f2f', 0.6, 3600, 0.026],
    ['#b6cf5c', 0.55, 3000, 0.02],
    ['#d0de7a', 0.4, 1500, 0.016],
  ]) {
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = thick;
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const [x, z] = anywhere();
      const blades = 2 + Math.floor(rand() * 3);
      for (let b = 0; b < blades; b++) {
        const lean = (b - (blades - 1) / 2) * 0.045 + range(-0.015, 0.015);
        ctx.moveTo(x + lean * 0.3, z);
        ctx.lineTo(x + lean, z - range(0.06, 0.14));
      }
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Petits bouquets de fleurs.
  for (let i = 0; i < 150; i++) {
    const [x, z] = anywhere();
    ctx.fillStyle = pick(['#fff6d6', '#ffe169', '#f6b7d2', '#ffffff', '#ffd27a']);
    for (let j = 0; j < 6; j++) {
      ctx.beginPath();
      ctx.arc(x + range(-0.22, 0.22), z + range(-0.22, 0.22), range(0.018, 0.034), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 2. Chemin de terre : il sort du plateau par le bas et continue hors de l'écran.
  const first = waypoints[0];
  const road = [{ x: first.x, z: GROUND.maxZ + 1 }, ...waypoints];
  const samples = samplePath(road, 0.11);
  ctx.lineJoin = 'round';

  ctx.save();
  ctx.shadowColor = 'rgba(40, 52, 14, 0.55)';
  ctx.shadowBlur = 22;
  ctx.strokeStyle = DIRT.edge;
  ctx.lineWidth = 0.92;
  tracePath(ctx, road);
  ctx.stroke();
  ctx.restore();

  ctx.strokeStyle = DIRT.main;
  ctx.lineWidth = 0.8;
  tracePath(ctx, road);
  ctx.stroke();

  // Bords irréguliers : la terre déborde par endroits, l'herbe regagne à d'autres.
  for (const s of samples) {
    const inward = rand() < 0.45;
    const sideways = (rand() < 0.5 ? -1 : 1) * (inward ? range(0.36, 0.44) : range(0.38, 0.5));
    const x = s.x - s.dz * sideways;
    const z = s.z + s.dx * sideways;
    ctx.fillStyle = inward ? pick(['#7fa43a', '#74993a', '#6f9632']) : DIRT.main;
    ctx.beginPath();
    ctx.ellipse(x, z, range(0.04, 0.1), range(0.03, 0.07), rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = DIRT.light;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 0.42;
  tracePath(ctx, road);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Taches, ornières et cailloux.
  for (const s of samples) {
    if (rand() < 0.5) {
      const side = range(-0.33, 0.33);
      ctx.fillStyle = rand() < 0.5 ? `${DIRT.dark}55` : `${DIRT.light}66`;
      ctx.beginPath();
      ctx.ellipse(s.x - s.dz * side, s.z + s.dx * side, range(0.05, 0.16), range(0.03, 0.08), rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const rut of [-0.17, 0.17]) {
      if (rand() < 0.3) continue;
      ctx.fillStyle = 'rgba(96, 70, 38, 0.22)';
      ctx.beginPath();
      ctx.arc(s.x - s.dz * rut, s.z + s.dx * rut, 0.035, 0, Math.PI * 2);
      ctx.fill();
    }
    if (rand() < 0.16) {
      const side = range(-0.36, 0.36);
      ctx.fillStyle = pick(['#8d8a80', '#a39d8d', '#756f63']);
      ctx.beginPath();
      ctx.ellipse(s.x - s.dz * side, s.z + s.dx * side, range(0.025, 0.05), range(0.02, 0.035), rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 3. Parvis pavé devant le château, au bout du chemin.
  const end = waypoints[waypoints.length - 1];
  const plaza = { x: end.x, z: end.z - 0.35, rx: 1.75, rz: 0.85 };
  ctx.save();
  ctx.shadowColor = 'rgba(40, 52, 14, 0.5)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#8f8676';
  ctx.beginPath();
  ctx.ellipse(plaza.x, plaza.z, plaza.rx, plaza.rz, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(plaza.x, plaza.z, plaza.rx - 0.04, plaza.rz - 0.04, 0, 0, Math.PI * 2);
  ctx.clip();
  for (let row = 0; row < 12; row++) {
    for (let col = 0; col < 22; col++) {
      const x = plaza.x - plaza.rx + col * 0.17 + (row % 2) * 0.085;
      const z = plaza.z - plaza.rz + row * 0.15;
      ctx.fillStyle = pick(['#a59c8a', '#b3aa97', '#978e7c', '#bdb5a3']);
      ctx.beginPath();
      roundedRect(ctx, x, z, 0.15, 0.13, 0.03);
      ctx.fill();
    }
  }
  ctx.restore();

  // 4. Les abords s'assombrissent : le regard reste sur le plateau.
  const shade = ctx.createRadialGradient(0, -1, 5, 0, -1, 17);
  shade.addColorStop(0, 'rgba(24, 44, 18, 0)');
  shade.addColorStop(1, 'rgba(24, 44, 18, 0.5)');
  ctx.fillStyle = shade;
  ctx.fillRect(GROUND.minX, GROUND.minZ, width, depth);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();

  const geometry = new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ map: texture }));
  mesh.position.set((GROUND.minX + GROUND.maxX) / 2, 0, (GROUND.minZ + GROUND.maxZ) / 2);
  mesh.receiveShadow = true;
  return mesh;
}

// Motif posé sur chaque case constructible : un cadre arrondi discret.
export function createPlotTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const glow = ctx.createRadialGradient(64, 64, 20, 64, 64, 64);
  glow.addColorStop(0, 'rgba(255, 255, 255, 0)');
  glow.addColorStop(1, 'rgba(255, 255, 255, 0.28)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  roundedRect(ctx, 8, 8, 112, 112, 26);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.lineWidth = 5;
  ctx.setLineDash([26, 14]);
  ctx.beginPath();
  roundedRect(ctx, 10, 10, 108, 108, 24);
  ctx.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// Ombres de nuages qui glissent lentement sur le paysage.
export function createCloudShadows() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const rand = seededRandom(7);
  // Chaque tache est aussi dessinée sur les bords opposés : l'image se répète sans raccord.
  for (let i = 0; i < 9; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const radius = 30 + rand() * 50;
    for (const dx of [-256, 0, 256]) {
      for (const dy of [-256, 0, 256]) {
        const blot = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, radius);
        blot.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
        blot.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = blot;
        ctx.fillRect(x + dx - radius, y + dy - radius, radius * 2, radius * 2);
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1.6, 1.6);

  const width = GROUND.maxX - GROUND.minX;
  const depth = GROUND.maxZ - GROUND.minZ;
  const material = new THREE.MeshBasicMaterial({ map: texture, color: 0x0c1a10, transparent: true, opacity: 0.2, depthWrite: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2), material);
  mesh.position.set((GROUND.minX + GROUND.maxX) / 2, 0.02, (GROUND.minZ + GROUND.maxZ) / 2);
  mesh.renderOrder = -2;
  return { mesh, update: (dt) => (texture.offset.x += dt * 0.012) };
}

// Bords du plateau, pour cadrer la caméra : gauche, droite, haut (derrière le château), bas.
export const BOARD = {
  minX: -offX - 0.5,
  maxX: offX + 0.5,
  minZ: -offZ - 0.5,
  maxZ: GRID.rows - 1 - offZ + 0.5,
};
