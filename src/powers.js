// Pouvoirs ultimes : volée de flèches, foudre, pluie de boulets. Leurs réglages sont dans
// config.js (POWER) ; main.js gère la jauge et les boutons.
import * as THREE from 'three';
import { POWER, WAVES } from './config.js';
import { pointOnPath, pathLength } from './grid.js';
import { models } from './assets.js';

const MAX_ARROWS = 150;
const ARROW_FLIGHT = 0.35; // secondes de chute d'une flèche
const ARROW_STAY = 0.9; // secondes pendant lesquelles elle reste plantée dans le sol
const BOULDER_FLIGHT = 1.15;
const TIP = new THREE.Vector3(0, 0, 1); // sens de la pointe dans le modèle de flèche

// paceOf(ennemi) : allure actuelle de l'ennemi (0 = arrêté, 1 = normale), pour viser où il sera.
// flash() : éclair blanc sur tout l'écran.
export function createPowers({ scene, fx, state, enemies, projectiles, hitEnemy, paceOf, play, addMark, gate, viewDir, arrowGeometry, arrowMaterial, flash }) {
  // Actions à venir (une salve, un boulet...) : { delay: secondes restantes, run }.
  const timers = [];
  const later = (delay, run) => timers.push({ delay, run });
  // Les pouvoirs frappent d'autant plus fort que les ennemis de la vague sont résistants.
  const waveScale = () => WAVES[Math.min(state.wave, WAVES.length - 1)].hpScale;
  const spot = new THREE.Vector3();

  // ---------- Volée de flèches ----------

  // Toutes les flèches de la volée sont dessinées en une seule fois.
  const rain = new THREE.InstancedMesh(arrowGeometry, arrowMaterial, MAX_ARROWS);
  rain.count = 0;
  rain.frustumCulled = false;
  scene.add(rain);
  const arrows = []; // { from, to, quaternion, t (0 = départ, 1 = plantée), stay }
  const arrowSize = new THREE.Vector3(2, 2, 2);
  const matrix = new THREE.Matrix4();

  function dropArrow(x, z) {
    if (arrows.length >= MAX_ARROWS) return;
    const to = new THREE.Vector3(x, 0.12, z);
    const from = new THREE.Vector3(x + (Math.random() - 0.5) * 0.6, 7, z - 3.2); // elles viennent du château
    const quaternion = new THREE.Quaternion().setFromUnitVectors(TIP, to.clone().sub(from).normalize());
    arrows.push({ from, to, quaternion, t: 0, stay: ARROW_STAY });
  }

  function castArrows() {
    const { damage, hits } = POWER.list.fleches;
    const perHit = (damage * waveScale()) / hits;
    for (let i = 0; i < hits; i++) {
      const start = 0.15 + i * 0.4;
      later(start, () => {
        play('arrow', { volume: 1.6, rate: 0.85 });
        // Une flèche par ennemi, là où il sera à l'arrivée, plus quelques-unes au hasard.
        for (const e of enemies.slice(0, 36)) {
          pointOnPath(Math.min(pathLength, e.dist + e.def.speed * paceOf(e) * ARROW_FLIGHT), spot);
          dropArrow(spot.x + (Math.random() - 0.5) * 0.3, spot.z + (Math.random() - 0.5) * 0.3);
        }
        for (let stray = 0; stray < 12; stray++) {
          pointOnPath(Math.random() * pathLength, spot);
          dropArrow(spot.x + (Math.random() - 0.5) * 1.2, spot.z + (Math.random() - 0.5) * 1.2);
        }
      });
      later(start + ARROW_FLIGHT, () => {
        for (const e of [...enemies]) hitEnemy(e, perHit, { power: true });
        fx.shake(0.15);
      });
    }
  }

  // ---------- Foudre ----------

  const bolts = []; // éclairs visibles : { meshes, life }
  const boltMaterial = (color) =>
    new THREE.MeshBasicMaterial({ color, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const side = new THREE.Vector3();
  const along = new THREE.Vector3();

  // Ligne brisée entre deux points, comme un éclair.
  function jagged(from, to, into) {
    const steps = Math.max(2, Math.round(from.distanceTo(to) / 0.45));
    for (let i = 0; i < steps; i++) {
      const point = from.clone().lerp(to, i / steps);
      if (i > 0) point.add(spot.set(Math.random() - 0.5, (Math.random() - 0.5) * 0.5, Math.random() - 0.5).multiplyScalar(0.36));
      into.push(point);
    }
  }

  // Ruban plat tourné vers la caméra qui suit une suite de points (un trait de 1 pixel serait
  // invisible sur un téléphone).
  function ribbon(points, half) {
    const positions = [];
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      side.crossVectors(along.subVectors(b, a), viewDir).normalize().multiplyScalar(half);
      positions.push(
        a.x - side.x, a.y - side.y, a.z - side.z, a.x + side.x, a.y + side.y, a.z + side.z, b.x + side.x, b.y + side.y, b.z + side.z,
        a.x - side.x, a.y - side.y, a.z - side.z, b.x + side.x, b.y + side.y, b.z + side.z, b.x - side.x, b.y - side.y, b.z - side.z,
      );
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    return geometry;
  }

  function drawBolt(path) {
    const points = [];
    for (let i = 0; i < path.length - 1; i++) jagged(path[i], path[i + 1], points);
    points.push(path[path.length - 1]);
    const meshes = [new THREE.Mesh(ribbon(points, 0.16), boltMaterial(0x6fb0ff)), new THREE.Mesh(ribbon(points, 0.045), boltMaterial(0xffffff))];
    for (const mesh of meshes) {
      mesh.frustumCulled = false;
      mesh.renderOrder = 20;
      scene.add(mesh);
    }
    bolts.push({ meshes, life: 0.4 });
  }

  function removeBolt(bolt) {
    for (const mesh of bolt.meshes) {
      scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }

  function castBolt() {
    const { damage, jumps, fade, stun } = POWER.list.foudre;
    const strongest = [...enemies].sort((a, b) => b.hp - a.hp).slice(0, jumps);
    // L'éclair tombe sur le plus résistant, puis saute de proche en proche.
    const chain = [strongest.shift()];
    while (strongest.length > 0) {
      const last = chain[chain.length - 1].group.position;
      strongest.sort((a, b) => a.group.position.distanceToSquared(last) - b.group.position.distanceToSquared(last));
      chain.push(strongest.shift());
    }
    const chest = (e) => new THREE.Vector3(e.group.position.x, e.height * 0.6, e.group.position.z);
    const path = chain.map(chest);
    path.unshift(new THREE.Vector3(path[0].x - 0.8, 9, path[0].z - 2.5)); // il vient du ciel

    let force = damage * waveScale();
    chain.forEach((e, i) => {
      const at = path[i + 1];
      e.stun = Math.max(e.stun, e.def.boss ? stun / 2 : stun); // les chefs se reprennent plus vite
      hitEnemy(e, force, { power: true });
      force *= fade;
      fx.burst(at, 10, { hue: 0xcfe6ff, from: 0.18, to: 0.03, life: 0.45, speed: 2.4, up: 1.2, lit: 1, spread: 0.2 });
      addMark(at.x, at.z, 0.5, 0xbfdcff, 0.5, true, 0.5);
    });
    // Trois tracés successifs : l'éclair tremble.
    drawBolt(path);
    later(0.1, () => drawBolt(path));
    later(0.22, () => drawBolt(path));
    flash();
    fx.shake(0.7);
    play('thunder');
  }

  // ---------- Pluie de boulets ----------

  function castBoulders() {
    const { damage, count, splash } = POWER.list.boulets;
    // Cibles : les ennemis les plus avancés, là où ils seront à l'arrivée du boulet, en
    // évitant de viser deux fois le même endroit.
    const spots = [];
    for (const e of [...enemies].sort((a, b) => b.dist - a.dist)) {
      if (spots.length >= count) break;
      const ahead = pointOnPath(Math.min(pathLength, e.dist + e.def.speed * paceOf(e) * (BOULDER_FLIGHT + 0.15 * spots.length)), new THREE.Vector3());
      if (spots.every((other) => other.distanceTo(ahead) >= 0.7)) spots.push(ahead);
    }
    // Moins de cibles que de boulets : les boulets restants retombent autour des mêmes.
    const targets = spots.length;
    for (let i = 0; spots.length < count; i++) {
      spots.push(spots[i % targets].clone().add(spot.set(Math.random() - 0.5, 0, Math.random() - 0.5).multiplyScalar(1.3)));
    }
    const power = { splash, damage: damage * waveScale(), power: true };
    spots.forEach((to, i) =>
      later(i * 0.15, () => {
        const mesh = models.projectile_catapult.clone();
        mesh.scale.setScalar(1.35);
        mesh.traverse((node) => node.isMesh && (node.castShadow = true));
        mesh.position.set(gate.x + (Math.random() - 0.5) * 1.6, 2.4, gate.z - 0.8); // tirés du haut du château
        scene.add(mesh);
        projectiles.push({ mesh, def: power, from: mesh.position.clone(), to: new THREE.Vector3(to.x, 0.08, to.z), t: 0, duration: BOULDER_FLIGHT, trail: 0, arc: 3.4 });
        play('catapult', { rate: 0.8 });
      }),
    );
  }

  const CAST = { fleches: castArrows, foudre: castBolt, boulets: castBoulders };

  return {
    // Déclenche un pouvoir. Il faut au moins un ennemi sur le plateau.
    cast: (id) => CAST[id](),

    // Fait avancer les actions programmées de `dt` secondes de jeu.
    update(dt) {
      for (const timer of [...timers]) {
        timer.delay -= dt;
        if (timer.delay > 0) continue;
        timers.splice(timers.indexOf(timer), 1);
        timer.run();
      }
    },

    // Partie visible : chute des flèches, éclairs qui s'éteignent. Appelée une fois par image.
    animate(dt) {
      for (let i = arrows.length - 1; i >= 0; i--) {
        const arrow = arrows[i];
        if (arrow.t < 1) {
          arrow.t = Math.min(1, arrow.t + dt / ARROW_FLIGHT);
          if (arrow.t === 1) fx.emit({ x: arrow.to.x, y: 0.1, z: arrow.to.z, vy: 0.5, life: 0.4, from: 0.14, to: 0.36, hue: 0xd8c8a0, alpha: 0.45 });
        } else {
          arrow.stay -= dt;
          if (arrow.stay <= 0) arrows.splice(i, 1);
        }
      }
      rain.count = arrows.length;
      arrows.forEach((arrow, i) => rain.setMatrixAt(i, matrix.compose(spot.lerpVectors(arrow.from, arrow.to, arrow.t), arrow.quaternion, arrowSize)));
      rain.instanceMatrix.needsUpdate = true;

      for (let i = bolts.length - 1; i >= 0; i--) {
        const bolt = bolts[i];
        bolt.life -= dt;
        if (bolt.life <= 0) {
          removeBolt(bolt);
          bolts.splice(i, 1);
          continue;
        }
        const glow = bolt.life > 0.2 ? 0.55 + Math.random() * 0.45 : bolt.life / 0.2;
        bolt.meshes[0].material.opacity = glow * 0.55;
        bolt.meshes[1].material.opacity = glow;
      }
    },

    // Nouvelle partie : plus rien en cours.
    clear() {
      timers.length = 0;
      arrows.length = 0;
      rain.count = 0;
      for (const bolt of bolts) removeBolt(bolt);
      bolts.length = 0;
    },
  };
}
