// Le héros : un chevalier unique qui sort du château et tient le chemin là où on l'envoie.
// Il retient les ennemis qui arrivent sur lui et les frappe ; s'il tombe, il revient au
// château après un moment. Ses réglages sont dans config.js (HERO).
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { HERO } from './config.js';
import { heroCharacter } from './assets.js';
import { pointOnPath, pathLength } from './grid.js';

const HOME = pathLength - 0.55; // sa place de départ : devant la porte du château
const FIRST_POST = 1; // il ne descend pas plus bas que l'entrée du plateau
const BODY_HEIGHT = 2.3; // hauteur du chevalier dans son fichier 3D, avant mise à l'échelle
const BAR_W = 0.7;
const STRIKE_AT = 0.28; // le coup porte un instant après le début du geste
const LIE_TIME = 3; // secondes pendant lesquelles on le voit à terre

// `engage(ennemi, héros)` arrête un ennemi pour qu'il se batte, `release(ennemi)` le laisse
// repartir : ces deux fonctions sont dans main.js, avec le reste de la vie des ennemis.
export function createHero({ scene, camera, fx, state, enemies, hitEnemy, engage, release, play, addMark, changed }) {
  const model = cloneSkinned(heroCharacter.scene);
  model.scale.setScalar(HERO.scale);
  const mixer = new THREE.AnimationMixer(model);
  const action = (name, once = false) => {
    const made = mixer.clipAction(heroCharacter.clips[name]);
    if (once) {
      made.setLoop(THREE.LoopOnce);
      made.clampWhenFinished = true;
    }
    return made;
  };
  const idle = action('Idle');
  const run = action('Running_A');
  const death = action('Death_A', true);
  const swings = ['1H_Melee_Attack_Chop', '1H_Melee_Attack_Slice_Diagonal', '1H_Melee_Attack_Slice_Horizontal'].map((name) => action(name, true));
  for (const swing of swings) swing.timeScale = swing.getClip().duration / HERO.hitDelay; // un geste par coup

  // Anneau doré à ses pieds, pour le repérer au milieu des squelettes.
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.3, 0.37, 40),
    new THREE.MeshBasicMaterial({ color: 0xffd76a, transparent: true, opacity: 0.85, depthWrite: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;

  // Barre de vie bleue, toujours tournée vers la caméra.
  const bar = new THREE.Group();
  bar.position.y = BODY_HEIGHT * HERO.scale + 0.25;
  bar.quaternion.copy(camera.quaternion);
  const fill = new THREE.Mesh(new THREE.PlaneGeometry(BAR_W, 0.09), new THREE.MeshBasicMaterial({ color: 0x62b0ff, toneMapped: false }));
  fill.position.z = 0.01;
  bar.add(new THREE.Mesh(new THREE.PlaneGeometry(BAR_W + 0.05, 0.14), new THREE.MeshBasicMaterial({ color: 0x1b140c, toneMapped: false })), fill);

  const group = new THREE.Group();
  group.add(model, ring, bar);
  scene.add(group);

  // dist : sa position le long du chemin, mesurée comme celle des ennemis. post : l'endroit
  // où il doit se tenir. down : secondes avant son retour quand il est tombé (0 = debout).
  // ordered : le joueur l'a déjà envoyé quelque part.
  const hero = { dist: HOME, post: HOME, hp: HERO.hp, maxHp: HERO.hp, damage: HERO.damage, down: 0, cooldown: 0, ignore: 0, moving: false, ordered: false };
  const there = new THREE.Vector3();
  let yaw = 0;
  let shown = null;
  let swingIndex = 0;
  let swingTime = 0;
  let pending = null; // coup d'épée en cours : { target, wait }
  let punch = 0;
  let clock = 0;

  function show(next, fade = 0.12) {
    if (shown === next) return;
    next.reset().fadeIn(fade).play();
    shown?.fadeOut(fade);
    shown = next;
  }

  // Il devient plus fort à chaque vague repoussée.
  function train() {
    hero.maxHp = Math.round(HERO.hp + HERO.hpPerWave * state.wave);
    hero.damage = HERO.damage + HERO.damagePerWave * state.wave;
  }

  const foes = () => enemies.filter((e) => e.blocker === hero);

  function releaseAll() {
    for (const e of foes()) release(e);
    pending = null;
  }

  function fall() {
    hero.hp = 0;
    hero.down = HERO.respawn;
    hero.moving = false;
    releaseAll();
    swingTime = 0;
    show(death, 0.08);
    play('fall');
    const at = group.position;
    fx.floatText({ x: at.x, y: 1.5, z: at.z }, 'Chevalier à terre', '#ffb9a3');
    changed();
  }

  function revive() {
    hero.down = 0;
    hero.hp = hero.maxHp;
    hero.dist = HOME;
    hero.cooldown = 0;
    group.visible = true;
    shown = null;
    death.stop();
    show(idle, 0.01);
    pointOnPath(hero.dist, there);
    fx.burst({ x: there.x, y: 0.5, z: there.z }, 14, { hue: 0xffe9ad, from: 0.16, to: 0.04, life: 0.8, speed: 0.9, up: 2.2, gravity: 3, lit: 1, spread: 0.5 });
    changed();
  }

  function hurt(amount) {
    hero.hp -= amount;
    punch = 1;
    const at = group.position;
    fx.burst({ x: at.x, y: 0.7, z: at.z }, 3, { hue: 0xff7a5c, from: 0.12, to: 0.03, life: 0.35, speed: 1.2, up: 0.8, lit: 1, spread: 0.2 });
    play('sword', { volume: 0.5, rate: 0.75 });
    if (hero.hp <= 0) fall();
  }

  // Fait avancer la partie du héros de `dt` secondes : qui il retient, les coups, la marche.
  function update(dt) {
    if (hero.down > 0) {
      hero.down -= dt;
      if (hero.down <= 0) revive();
      return;
    }
    hero.ignore = Math.max(0, hero.ignore - dt);

    // Les ennemis qui arrivent à sa hauteur s'arrêtent pour se battre, quelques-uns à la fois ;
    // les suivants s'arrêtent un peu avant, pour ne pas s'empiler au même endroit.
    let held = foes().length;
    if (hero.ignore === 0) {
      for (const e of enemies) {
        if (held >= HERO.blocks) break;
        if (e.blocker || e.dead) continue;
        const gap = hero.dist - e.dist;
        if (gap < -0.25 || gap > 0.45 + 0.22 * held) continue;
        engage(e, hero);
        held += 1;
      }
    }

    const fighting = foes();
    if (fighting.length > 0) {
      hero.moving = false;
      // Coups reçus : chaque ennemi retenu frappe une fois par seconde (sauf s'il est paralysé).
      for (const e of fighting) {
        if (e.stun > 0) continue;
        e.strike -= dt;
        if (e.strike > 0) continue;
        e.strike = 1;
        hurt(e.def.damage * e.hpScale * HERO.wound);
        if (hero.down > 0) return;
      }
      // Coups donnés : il achève d'abord le plus affaibli.
      hero.cooldown -= dt;
      if (hero.cooldown <= 0 && !pending) {
        hero.cooldown = HERO.hitDelay;
        pending = { target: fighting.reduce((a, b) => (b.hp < a.hp ? b : a)), wait: STRIKE_AT };
        const swing = swings[swingIndex++ % swings.length];
        if (shown === swing) swing.reset().play();
        else show(swing, 0.06);
        swingTime = HERO.hitDelay;
      }
    } else {
      // Personne à combattre : il rejoint son poste, puis reprend des forces.
      const gap = hero.post - hero.dist;
      hero.moving = Math.abs(gap) > 0.02;
      if (hero.moving) hero.dist += Math.sign(gap) * Math.min(Math.abs(gap), HERO.speed * dt);
      else hero.hp = Math.min(hero.maxHp, hero.hp + HERO.regen * dt);
    }

    if (pending) {
      pending.wait -= dt;
      if (pending.wait <= 0) {
        const { target } = pending;
        pending = null;
        if (!target.dead) {
          const at = target.group.position;
          fx.burst({ x: at.x, y: target.height * 0.6, z: at.z }, 5, { hue: 0xfff1b8, from: 0.16, to: 0.04, life: 0.25, speed: 1.6, up: 0.7, lit: 1, alpha: 0.9 });
          play('sword');
          hitEnemy(target, hero.damage);
        }
      }
    }
  }

  // Partie visible : animation, position, barre de vie. Appelée une fois par image.
  function animate(dt) {
    clock += dt;
    mixer.update(dt);
    punch = Math.max(0, punch - dt * 6);
    model.scale.setScalar(HERO.scale * (1 + 0.1 * punch));
    ring.scale.setScalar(1 + 0.06 * Math.sin(clock * 5));
    ring.visible = hero.down === 0;
    if (hero.down > 0) {
      bar.visible = false;
      group.visible = hero.down > HERO.respawn - LIE_TIME; // il disparaît après être resté à terre
      return;
    }
    swingTime = Math.max(0, swingTime - dt);
    if (swingTime === 0) show(hero.moving ? run : idle);

    pointOnPath(hero.dist, group.position);
    // Il regarde vers où il marche ; à l'arrêt, vers le bas du chemin, d'où viennent les ennemis.
    const look = hero.moving ? Math.sign(hero.post - hero.dist) : -1;
    pointOnPath(Math.max(0, Math.min(pathLength, hero.dist + look * 0.3)), there);
    const dx = there.x - group.position.x;
    const dz = there.z - group.position.z;
    if (dx * dx + dz * dz > 1e-6) {
      const wanted = Math.atan2(dx, dz);
      yaw += Math.atan2(Math.sin(wanted - yaw), Math.cos(wanted - yaw)) * Math.min(1, dt * 10);
      model.rotation.y = yaw;
    }

    const ratio = Math.max(0, hero.hp / hero.maxHp);
    bar.visible = ratio < 0.995;
    fill.scale.x = Math.max(0.001, ratio);
    fill.position.x = (-(1 - ratio) * BAR_W) / 2;
  }

  // Envoie le héros se poster à `dist` cases du début du chemin.
  function sendTo(dist) {
    hero.post = Math.max(FIRST_POST, Math.min(HOME, dist));
    hero.ordered = true;
    // Il rompt le combat en cours et laisse passer les ennemis le temps de se dégager.
    releaseAll();
    hero.ignore = 0.9;
    pointOnPath(hero.post, there);
    addMark(there.x, there.z, 0.42, 0xffd76a, 1.4, false, 0.95);
    addMark(there.x, there.z, 0.42, 0xffd76a, 1.4, true, 0.2);
    changed();
  }

  // Point du chemin le plus proche d'un endroit touché : { dist, gap (écart en cases) }.
  function nearest(point) {
    let best = { dist: HOME, gap: Infinity };
    for (let dist = FIRST_POST; dist <= HOME; dist += 0.1) {
      pointOnPath(dist, there);
      const gap = Math.hypot(there.x - point.x, there.z - point.z);
      if (gap < best.gap) best = { dist, gap };
    }
    return best;
  }

  // Nouvelle partie : il retourne devant la porte, en pleine forme.
  function reset() {
    Object.assign(hero, { dist: HOME, post: HOME, down: 0, cooldown: 0, ignore: 0, moving: false, ordered: false });
    train();
    hero.hp = hero.maxHp;
    pending = null;
    swingTime = 0;
    group.visible = true;
    death.stop();
    shown = null;
    show(idle, 0.01);
  }

  // Entre deux vagues : il se repose (et se relève s'il était tombé), puis gagne en force.
  function rest() {
    train();
    if (hero.down > 0) revive();
    hero.hp = hero.maxHp;
  }

  reset();
  return { hero, group, update, animate, sendTo, nearest, reset, rest, home: HOME };
}
