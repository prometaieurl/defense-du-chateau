// Le héros : le joueur en choisit un (chevalier, archère, magicien) au début de la partie.
// Il sort du château et tient le chemin là où on l'envoie : il retient les ennemis qui
// arrivent sur lui et les combat, à l'épée ou à distance. Ses talents se débloquent au fil
// des vagues. S'il tombe, il ne revient qu'à la vague suivante.
// Tous ses réglages sont dans config.js (HEROES).
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { HEROES, HERO_WOUND } from './config.js';
import { heroCharacters } from './assets.js';
import { pointOnPath, pathLength } from './grid.js';

const HOME = pathLength - 0.55; // sa place de départ : devant la porte du château
const FIRST_POST = 1; // il ne descend pas plus bas que l'entrée du plateau
const BODY_HEIGHT = 2.3; // hauteur d'un héros dans son fichier 3D, avant mise à l'échelle
const BAR_W = 0.7;
const CAST_TIME = 0.8; // durée du geste d'un sort
const LIE_TIME = 3; // secondes pendant lesquelles on le voit à terre

// `engage(ennemi, héros)` arrête un ennemi pour qu'il se batte, `release(ennemi)` le laisse
// repartir, `explode(point, réglages)` fait une explosion : ces fonctions sont dans main.js,
// avec le reste de la vie des ennemis et des projectiles.
export function createHero({ scene, camera, fx, state, enemies, projectiles, hitEnemy, explode, engage, release, play, addMark, arrowGeometry, changed }) {
  // ---------- Ce qu'on voit ----------

  const group = new THREE.Group();
  scene.add(group);

  // Anneau doré à ses pieds, pour le repérer au milieu des squelettes.
  const flat = (geometry, color, opacity) => {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.04;
    return mesh;
  };
  const ring = flat(new THREE.RingGeometry(0.3, 0.37, 40), 0xffd76a, 0.85);
  // Cercle de l'aura du magicien (rayon 1, agrandi à la bonne taille quand elle est acquise).
  const auraRing = flat(new THREE.RingGeometry(0.96, 1, 64), 0xc9a2ff, 0.5);
  auraRing.visible = false;
  // Bulle dorée du rempart du chevalier.
  const bubble = new THREE.Mesh(
    new THREE.SphereGeometry(0.62, 20, 14),
    new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  bubble.position.y = 0.55;
  bubble.visible = false;

  // Barre de vie bleue, toujours tournée vers la caméra.
  const bar = new THREE.Group();
  bar.quaternion.copy(camera.quaternion);
  const fill = new THREE.Mesh(new THREE.PlaneGeometry(BAR_W, 0.09), new THREE.MeshBasicMaterial({ color: 0x62b0ff, toneMapped: false }));
  fill.position.z = 0.01;
  bar.add(new THREE.Mesh(new THREE.PlaneGeometry(BAR_W + 0.05, 0.14), new THREE.MeshBasicMaterial({ color: 0x1b140c, toneMapped: false })), fill);
  group.add(ring, auraRing, bubble, bar);

  // Projectiles des héros qui tirent : carreau d'arbalète et boule de feu.
  const boltMaterial = new THREE.MeshLambertMaterial({ color: 0x8fd0ff, emissive: 0x2a6ea8 });
  const fireGeometry = new THREE.SphereGeometry(0.11, 10, 8);
  const fireMaterial = new THREE.MeshBasicMaterial({ color: 0xffb347, toneMapped: false });

  // Un personnage animé par type de héros, fabriqué la première fois qu'on le choisit.
  const rigs = {};
  function rigOf(id) {
    if (rigs[id]) return rigs[id];
    const def = HEROES[id];
    const character = heroCharacters[id];
    const model = cloneSkinned(character.scene);
    model.scale.setScalar(def.scale);
    const mixer = new THREE.AnimationMixer(model);
    const action = (name, once) => {
      const made = mixer.clipAction(character.clips[name]);
      if (once) {
        made.setLoop(THREE.LoopOnce);
        made.clampWhenFinished = true;
      }
      return made;
    };
    const attacks = def.attack.map((name) => action(name, true));
    // Le geste d'attaque dure au plus le temps entre deux attaques.
    for (const attack of attacks) attack.timeScale = Math.max(1, attack.getClip().duration / def.hitDelay);
    // L'archère lance ses sorts avec son geste de tir : même animation, on ne la règle qu'une fois.
    const cast = def.cast === def.attack[0] ? attacks[0] : action(def.cast, true);
    if (cast !== attacks[0]) cast.timeScale = cast.getClip().duration / CAST_TIME;
    return (rigs[id] = { model, mixer, attacks, cast, idle: action('Idle'), run: action('Running_A'), death: action('Death_A', true) });
  }

  // ---------- Son état ----------

  // dist : sa position le long du chemin, mesurée comme celle des ennemis. post : l'endroit
  // où il doit se tenir. fallen : il est tombé et ne reviendra qu'à la vague suivante.
  // ordered : le joueur l'a déjà envoyé quelque part. shield : secondes de rempart restantes.
  const hero = { type: null, dist: HOME, post: HOME, pos: new THREE.Vector3(), hp: 1, maxHp: 1, damage: 1, fallen: false, cooldown: 0, ignore: 0, moving: false, ordered: false, shield: 0 };
  const waits = {}; // identifiant du sort -> secondes de recharge restantes
  const there = new THREE.Vector3();
  let def = null;
  let rig = null;
  let yaw = 0;
  let shown = null;
  let swingIndex = 0;
  let swingTime = 0;
  let pending = null; // attaque en cours : { target, wait }
  let punch = 0;
  let clock = 0;
  let lie = 0;
  let shots = 0;

  function show(next, fade = 0.12) {
    if (shown === next) return;
    next.reset().fadeIn(fade).play();
    shown?.fadeOut(fade);
    shown = next;
  }

  const skillOf = (id) => def.skills.find((skill) => skill.id === id);
  // Vrai si le héros actuel possède ce talent et l'a débloqué.
  const has = (id) => {
    const skill = skillOf(id);
    return Boolean(skill) && state.wave >= skill.wave;
  };
  const actives = () => def.skills.filter((skill) => skill.kind === 'active');
  const blocks = () => (hero.shield > 0 ? skillOf('rempart').blocks : def.blocks);

  // Il devient plus fort à chaque vague repoussée.
  function train() {
    hero.maxHp = Math.round(def.hp + def.hpPerWave * state.wave);
    hero.damage = def.damage + def.damagePerWave * state.wave;
  }

  const foes = () => enemies.filter((e) => e.blocker === hero);
  const near = (e, radius) => (e.group.position.x - hero.pos.x) ** 2 + (e.group.position.z - hero.pos.z) ** 2 <= radius * radius;
  const chest = () => ({ x: hero.pos.x, y: 0.6, z: hero.pos.z });

  function releaseAll() {
    for (const e of foes()) release(e);
    pending = null;
  }

  function fall() {
    hero.hp = 0;
    hero.fallen = true;
    hero.moving = false;
    hero.shield = 0;
    lie = LIE_TIME;
    releaseAll();
    swingTime = 0;
    show(rig.death, 0.08);
    play('fall');
    fx.floatText({ x: hero.pos.x, y: 1.5, z: hero.pos.z }, `${def.name} à terre`, '#ffb9a3');
    changed();
  }

  function stand() {
    hero.fallen = false;
    hero.hp = hero.maxHp;
    hero.dist = HOME;
    hero.cooldown = 0;
    pointOnPath(hero.dist, hero.pos);
    group.visible = true;
    shown = null;
    rig.death.stop();
    show(rig.idle, 0.01);
  }

  // Coup reçu (ennemi retenu, carreau d'arbalétrier). `amount` : force brute de l'ennemi.
  function hurt(amount) {
    if (hero.fallen || hero.shield > 0) return;
    hero.hp -= amount * HERO_WOUND * (has('armure') ? skillOf('armure').armor : 1);
    punch = 1;
    fx.burst({ x: hero.pos.x, y: 0.7, z: hero.pos.z }, 3, { hue: 0xff7a5c, from: 0.12, to: 0.03, life: 0.35, speed: 1.2, up: 0.8, lit: 1, spread: 0.2 });
    play('sword', { volume: 0.5, rate: 0.75 });
    if (hero.hp <= 0) fall();
  }

  // ---------- Attaques ----------

  // Tir d'un héros à distance : il suit sa cible comme les flèches des tours.
  function shoot(target, damage, { splash = 0, big = false } = {}) {
    const fire = def.splash > 0 || splash > 0;
    const mesh = fire && def.splash > 0 ? new THREE.Mesh(fireGeometry, fireMaterial) : new THREE.Mesh(arrowGeometry, boltMaterial);
    mesh.scale.setScalar(big ? 2 : 1.2);
    mesh.position.set(hero.pos.x, 0.65, hero.pos.z);
    scene.add(mesh);
    const blast = splash || def.splash;
    projectiles.push({ mesh, target, def: { damage, projectileSpeed: fire ? 7.5 : 13, splash: blast, pierce: big, fire: def.splash > 0, shake: big ? 0.3 : 0.05 } });
    play(def.splash > 0 ? 'fire' : 'arrow', def.splash > 0 ? undefined : { rate: 1.25 });
  }

  // Ennemi le plus avancé à portée (ou le plus résistant si `strongest`).
  function pickTarget(range, strongest = false) {
    let best = null;
    for (const e of enemies) {
      if (!near(e, range)) continue;
      if (!best || (strongest ? e.hp > best.hp : e.dist > best.dist)) best = e;
    }
    return best;
  }

  function strike(target) {
    if (target.dead) return;
    if (def.range === 0) {
      const at = target.group.position;
      fx.burst({ x: at.x, y: target.height * 0.6, z: at.z }, 5, { hue: 0xfff1b8, from: 0.16, to: 0.04, life: 0.25, speed: 1.6, up: 0.7, lit: 1, alpha: 0.9 });
      play('sword');
      hitEnemy(target, hero.damage);
      return;
    }
    // Œil de lynx : un tir sur quatre fait bien plus mal.
    shots += 1;
    const lynx = has('lynx') && shots % skillOf('lynx').every === 0;
    shoot(target, hero.damage * (lynx ? skillOf('lynx').factor : 1), { big: lynx });
  }

  // ---------- Sorts ----------

  // Chaque sort renvoie false s'il n'y avait personne à viser (il n'est alors pas dépensé).
  const SPELLS = {
    // Chevalier : frappe tous les ennemis autour de lui.
    tourbillon(skill) {
      const hit = enemies.filter((e) => near(e, skill.radius));
      if (hit.length === 0) return false;
      for (const e of hit) hitEnemy(e, hero.damage * skill.power);
      addMark(hero.pos.x, hero.pos.z, skill.radius, 0xffe9ad, 0.45, false, 0.9);
      addMark(hero.pos.x, hero.pos.z, skill.radius, 0xffe9ad, 0.45, true, 0.25);
      fx.burst(chest(), 16, { hue: 0xfff1b8, from: 0.2, to: 0.04, life: 0.4, speed: 3.2, up: 0.3, lit: 1, spread: 0.3 });
      fx.shake(0.25);
      play('sword', { volume: 1.6, rate: 0.7 });
      return true;
    },
    // Chevalier : invulnérable quelques secondes, il retient deux fois plus d'ennemis.
    rempart(skill) {
      hero.shield = skill.time;
      fx.burst(chest(), 14, { hue: 0xffe08a, from: 0.18, to: 0.04, life: 0.7, speed: 1.2, up: 1.8, lit: 1, spread: 0.5 });
      play('ready');
      return true;
    },
    // Archère : un carreau sur chacun des ennemis les plus avancés à portée.
    salve(skill) {
      const targets = enemies.filter((e) => near(e, def.range * 1.25)).sort((a, b) => b.dist - a.dist).slice(0, skill.targets);
      if (targets.length === 0) return false;
      for (const e of targets) shoot(e, hero.damage * skill.power);
      return true;
    },
    // Archère : un carreau qui explose sur l'ennemi le plus résistant à portée.
    explosive(skill) {
      const target = pickTarget(def.range * 1.5, true);
      if (!target) return false;
      shoot(target, hero.damage * skill.power, { splash: skill.splash, big: true });
      return true;
    },
    // Magicien : gèle sur place les ennemis proches.
    gel(skill) {
      const hit = enemies.filter((e) => near(e, skill.radius));
      if (hit.length === 0) return false;
      for (const e of hit) e.stun = Math.max(e.stun, e.def.boss ? skill.stun / 2 : skill.stun); // les boss se dégagent plus vite
      addMark(hero.pos.x, hero.pos.z, skill.radius, 0x9fe4ff, 0.7, false, 0.9);
      addMark(hero.pos.x, hero.pos.z, skill.radius, 0x9fe4ff, 0.7, true, 0.22);
      fx.burst(chest(), 22, { hue: 0xcff3ff, from: 0.16, to: 0.03, life: 0.7, speed: 3, up: 0.5, lit: 1, spread: 0.4 });
      play('frost', { volume: 2.5, rate: 0.8 });
      return true;
    },
    // Magicien : une boule de feu tombe du ciel sur le groupe le plus fourni à portée.
    meteore(skill) {
      const inRange = enemies.filter((e) => near(e, def.range * 1.6));
      if (inRange.length === 0) return false;
      const crowd = (center) => inRange.filter((e) => e.group.position.distanceToSquared(center.group.position) <= skill.splash ** 2).length;
      const target = inRange.reduce((best, e) => (crowd(e) > crowd(best) ? e : best));
      const to = new THREE.Vector3(target.group.position.x, 0.08, target.group.position.z);
      const mesh = new THREE.Mesh(fireGeometry, fireMaterial);
      mesh.scale.setScalar(4);
      mesh.position.set(to.x + 1.2, 9, to.z - 3);
      scene.add(mesh);
      projectiles.push({ mesh, def: { splash: skill.splash, damage: hero.damage * skill.power, fire: true }, from: mesh.position.clone(), to, t: 0, duration: 0.75, trail: 0, arc: 0 });
      play('fire', { volume: 1.8, rate: 0.6 });
      return true;
    },
  };

  // Déclenche le sort actif numéro `index` (0 ou 1). Renvoie '' si c'est fait, sinon la raison
  // du refus, à afficher au joueur.
  function cast(index) {
    const skill = actives()[index];
    if (!skill) return 'Pas de sort';
    if (hero.fallen) return `${def.name} à terre`;
    if (state.wave < skill.wave) return `Débloqué après la vague ${skill.wave}`;
    if (waits[skill.id] > 0) return `${skill.name} : encore ${Math.ceil(waits[skill.id])} s`;
    if (!SPELLS[skill.id](skill)) return 'Aucun ennemi à portée';
    waits[skill.id] = skill.cooldown;
    show(rig.cast, 0.06);
    if (shown === rig.cast) rig.cast.reset().play();
    swingTime = CAST_TIME;
    fx.floatText({ x: hero.pos.x, y: 1.6, z: hero.pos.z }, skill.name, '#bfe3ff');
    changed();
    return '';
  }

  // ---------- Déroulement ----------

  // Fait avancer la partie du héros de `dt` secondes : qui il retient, les coups, la marche.
  function update(dt) {
    for (const id of Object.keys(waits)) waits[id] = Math.max(0, waits[id] - dt);
    if (hero.fallen) return;
    hero.ignore = Math.max(0, hero.ignore - dt);
    hero.shield = Math.max(0, hero.shield - dt);
    pointOnPath(hero.dist, hero.pos);

    // Les ennemis qui arrivent à sa hauteur s'arrêtent pour se battre, quelques-uns à la fois ;
    // les suivants s'arrêtent un peu avant, pour ne pas s'empiler au même endroit. Certains
    // (spectres, faucheur) lui glissent entre les doigts.
    let held = foes().length;
    if (hero.ignore === 0) {
      for (const e of enemies) {
        if (held >= blocks()) break;
        if (e.blocker || e.dead || e.def.ghost || e.def.evasive) continue;
        const gap = hero.dist - e.dist;
        if (gap < -0.25 || gap > 0.45 + 0.22 * held) continue;
        engage(e, hero);
        held += 1;
      }
    }

    const fighting = foes();
    // Coups reçus : chaque ennemi retenu frappe une fois par seconde (sauf s'il est paralysé).
    for (const e of fighting) {
      if (e.stun > 0) continue;
      e.strike -= dt;
      if (e.strike > 0) continue;
      e.strike = 1;
      hurt(e.def.damage * e.hpScale);
      if (hero.fallen) return;
    }

    if (fighting.length === 0) {
      // Personne ne le retient : il rejoint son poste, puis reprend des forces.
      const gap = hero.post - hero.dist;
      hero.moving = Math.abs(gap) > 0.02;
      if (hero.moving) hero.dist += Math.sign(gap) * Math.min(Math.abs(gap), def.speed * dt);
    } else {
      hero.moving = false;
    }

    // Attaque : d'abord ceux qui le frappent (le plus affaibli), sinon, pour un tireur à
    // l'arrêt, l'ennemi le plus avancé à portée.
    hero.cooldown -= dt;
    if (hero.cooldown <= 0 && !pending && !hero.moving) {
      const target = fighting.length > 0 ? fighting.reduce((a, b) => (b.hp < a.hp ? b : a)) : def.range > 0 ? pickTarget(def.range) : null;
      if (target) {
        hero.cooldown = def.hitDelay;
        const swing = rig.attacks[swingIndex++ % rig.attacks.length];
        const length = swing.getClip().duration / swing.timeScale;
        pending = { target, wait: length * 0.3, facing: target };
        if (shown === swing) swing.reset().play();
        else show(swing, 0.06);
        swingTime = Math.min(def.hitDelay, length);
      } else if (fighting.length === 0) {
        hero.hp = Math.min(hero.maxHp, hero.hp + def.regen * dt);
      }
    }

    if (pending) {
      pending.wait -= dt;
      if (pending.wait <= 0) {
        const { target } = pending;
        pending = null;
        strike(target);
      }
    }
  }

  // Partie visible : animation, position, barre de vie. Appelée une fois par image.
  function animate(dt) {
    clock += dt;
    rig.mixer.update(dt);
    punch = Math.max(0, punch - dt * 6);
    rig.model.scale.setScalar(def.scale * (1 + 0.1 * punch));
    ring.scale.setScalar(1 + 0.06 * Math.sin(clock * 5));
    ring.visible = !hero.fallen;
    bubble.visible = hero.shield > 0;
    bubble.scale.setScalar(1 + 0.05 * Math.sin(clock * 9));
    auraRing.visible = !hero.fallen && has('aura');
    if (auraRing.visible) auraRing.scale.setScalar(skillOf('aura').radius);
    group.position.copy(hero.pos);
    if (hero.fallen) {
      bar.visible = false;
      lie -= dt;
      group.visible = lie > 0; // il disparaît après être resté un moment à terre
      return;
    }
    swingTime = Math.max(0, swingTime - dt);
    if (swingTime === 0) show(hero.moving ? rig.run : rig.idle);

    // Il regarde sa cible, sinon vers où il marche ; au repos, vers le bas du chemin, d'où
    // viennent les ennemis.
    const aim = pending?.facing;
    if (aim && !aim.dead) there.copy(aim.group.position);
    else pointOnPath(Math.max(0, Math.min(pathLength, hero.dist + (hero.moving ? Math.sign(hero.post - hero.dist) : -1) * 0.3)), there);
    const dx = there.x - hero.pos.x;
    const dz = there.z - hero.pos.z;
    if (dx * dx + dz * dz > 1e-6) {
      const wanted = Math.atan2(dx, dz);
      yaw += Math.atan2(Math.sin(wanted - yaw), Math.cos(wanted - yaw)) * Math.min(1, dt * 10);
      rig.model.rotation.y = yaw;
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

  // Nouvelle partie : il retourne devant la porte, en pleine forme, sorts rechargés.
  function reset() {
    Object.assign(hero, { dist: HOME, post: HOME, cooldown: 0, ignore: 0, moving: false, ordered: false, shield: 0 });
    for (const skill of def.skills) waits[skill.id] = 0;
    pending = null;
    swingTime = 0;
    shots = 0;
    train();
    stand();
  }

  // Change de héros (au début d'une partie).
  function choose(id) {
    if (rig) group.remove(rig.model);
    hero.type = id;
    def = HEROES[id];
    rig = rigOf(id);
    group.add(rig.model);
    bar.position.y = BODY_HEIGHT * def.scale + 0.25;
    for (const key of Object.keys(waits)) delete waits[key];
    reset();
  }

  // Entre deux vagues : il se relève s'il était tombé, se repose et gagne en force.
  // Renvoie les talents qu'il vient de débloquer.
  function rest() {
    train();
    if (hero.fallen) stand();
    hero.hp = hero.maxHp;
    return def.skills.filter((skill) => skill.wave === state.wave);
  }

  choose(Object.keys(HEROES)[0]);

  return {
    hero,
    group,
    home: HOME,
    choose,
    update,
    animate,
    sendTo,
    nearest,
    reset,
    rest,
    hurt,
    cast,
    // Sorts actifs du héros, pour les boutons : talent, débloqué ou non, recharge restante.
    spells: () => actives().map((skill) => ({ skill, unlocked: state.wave >= skill.wave, wait: waits[skill.id] ?? 0 })),
    // Aura arcane du magicien : de combien une tour tire plus vite (1 = pas d'effet).
    hasteFor: (tower) => (!hero.fallen && has('aura') && (tower.pos.x - hero.pos.x) ** 2 + (tower.pos.z - hero.pos.z) ** 2 <= skillOf('aura').radius ** 2 ? skillOf('aura').haste : 1),
  };
}
