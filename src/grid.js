// Grille du plateau et chemin des ennemis, calculés une fois à partir de config.js.
import * as THREE from 'three';
import { GRID, PATH, CASTLE, DECOR } from './config.js';

// Une case mesure 1 unité. Le centre du plateau est à l'origine ; l'herbe est à la hauteur 0.
export const offX = (GRID.cols - 1) / 2;
export const offZ = (GRID.rows - 1) / 2;
export const cellToWorld = (col, row, out = new THREE.Vector3()) => out.set(col - offX, 0, row - offZ);
export const worldToCell = (p) => [Math.round(p.x + offX), Math.round(p.z + offZ)];
export const inGrid = (c, r) => c >= 0 && c < GRID.cols && r >= 0 && r < GRID.rows;
export const key = (c, r) => `${c},${r}`;

export const waypoints = PATH.map(([c, r]) => cellToWorld(c, r));
const segLengths = [];
let total = 0;
for (let i = 0; i < waypoints.length - 1; i++) {
  const len = waypoints[i].distanceTo(waypoints[i + 1]);
  segLengths.push(len);
  total += len;
}
export const pathLength = total;

// Position sur le chemin après avoir parcouru `dist` cases.
export function pointOnPath(dist, out) {
  let d = dist;
  for (let i = 0; i < segLengths.length; i++) {
    if (d <= segLengths[i]) return out.lerpVectors(waypoints[i], waypoints[i + 1], d / segLengths[i]);
    d -= segLengths[i];
  }
  return out.copy(waypoints[waypoints.length - 1]);
}

// Cases du chemin, dans l'ordre de marche.
export const pathOrder = [PATH[0]];
for (let i = 0; i < PATH.length - 1; i++) {
  const [c0, r0] = PATH[i];
  const [c1, r1] = PATH[i + 1];
  const steps = Math.floor(Math.hypot(c1 - c0, r1 - r0) + 1e-6);
  for (let s = 1; s <= steps; s++) pathOrder.push([c0 + Math.sign(c1 - c0) * s, r0 + Math.sign(r1 - r0) * s]);
}

// Cases où l'on ne peut pas construire : le chemin, le château et le décor.
export const blocked = new Set(pathOrder.map(([c, r]) => key(c, r)));
for (let c = CASTLE.col - 1; c <= CASTLE.col + 1; c++) blocked.add(key(c, CASTLE.row));
for (const [c, r] of DECOR) blocked.add(key(c, r));

// Générateur de nombres pseudo-aléatoires reproductible : le décor est identique à chaque partie.
export function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
