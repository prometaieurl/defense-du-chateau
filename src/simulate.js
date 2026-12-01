// Outil de réglage, chargé uniquement en développement. Il joue des parties accélérées avec
// des joueurs simulés pour mesurer la difficulté après un changement dans config.js.
// Dans la console du navigateur :  __sim.report(30)   (30 parties par type de joueur)
import { GRID, TOWERS, ENEMIES, WAVES, HEROES, POWERS } from './config.js';
import { blocked, pathOrder, key } from './grid.js';

export function installSimulator(game) {
  // Cases libres qui touchent le chemin : là où un joueur moyen pose ses tours.
  const pathCells = new Set(pathOrder.map(([c, r]) => key(c, r)));
  const nearPath = [];
  for (let r = 0; r < GRID.rows; r++) {
    for (let c = 0; c < GRID.cols; c++) {
      if (blocked.has(key(c, r))) continue;
      let touches = false;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) touches ||= pathCells.has(key(c + dc, r + dr));
      if (touches) nearPath.push([c, r]);
    }
  }
  // Cases d'où une tour d'archers couvre le plus de chemin : le choix d'un joueur appliqué,
  // qui regarde où passe l'ennemi avant de construire.
  const reach = TOWERS.archers.range;
  const coverage = ([c, r]) => pathOrder.filter(([pc, pr]) => Math.hypot(pc - c, pr - r) <= reach).length;
  const goodCells = [...nearPath].sort((a, b) => coverage(b) - coverage(a)).slice(0, Math.ceil(nearPath.length / 2));
  // Meilleures cases, choisies à la main : celles d'un joueur qui connaît le plateau.
  const best = [[2, 8], [4, 8], [2, 7], [4, 7], [3, 8], [3, 7], [2, 5], [2, 4], [3, 5], [4, 5], [3, 4], [2, 10], [3, 10], [6, 8], [6, 7]];

  const shuffled = (list) => list.map((item) => [Math.random(), item]).sort((a, b) => a[0] - b[0]).map((pair) => pair[1]);
  const nextCost = (tower) => TOWERS[tower.type].upgrades[tower.level]?.cost;

  // Défense choisie au hasard parmi celles qu'on peut payer ; les archers restent les plus
  // fréquents, et deux tours de givre suffisent.
  const TASTE = { archers: 4, catapulte: 3, baliste: 2, givre: 1.5 };
  function chooseTower() {
    const frosts = game.towers.filter((t) => t.type === 'givre').length;
    // Le givre ne blesse pas : personne ne commence par lui, et on n'en pose pas plus de deux.
    const frostOk = game.towers.length >= 3 && frosts < 2;
    const options = Object.keys(TOWERS).filter((type) => TOWERS[type].cost <= game.state.gold && (type !== 'givre' || frostOk));
    let roll = Math.random() * options.reduce((sum, type) => sum + TASTE[type], 0);
    return options.find((type) => (roll -= TASTE[type]) < 0) ?? options[0];
  }

  // Dépense l'or disponible : améliore une tour avec la probabilité `upgradeChance`, sinon
  // construit sur la première case libre de la liste.
  function buyer(cells, upgradeChance) {
    return () => {
      for (let guard = 0; guard < 60; guard++) {
        const upgradable = game.towers.filter((t) => nextCost(t) !== undefined && nextCost(t) <= game.state.gold);
        if (upgradable.length > 0 && Math.random() < upgradeChance) {
          game.upgrade(...upgradable[Math.floor(Math.random() * upgradable.length)].cell);
          continue;
        }
        const free = cells().find(([c, r]) => !game.towers.some((t) => t.cell[0] === c && t.cell[1] === r));
        if (free && game.state.gold >= TOWERS.archers.cost) {
          game.tryBuild(free[0], free[1], chooseTower());
        } else if (upgradable.length > 0) {
          game.upgrade(...upgradable[0].cell);
        } else {
          break;
        }
      }
    };
  }

  // Pouvoirs ultimes : chacun a sa jauge. Le joueur avisé garde la foudre pour les costauds,
  // les flèches pour les foules ; le débutant les lance un peu au hasard.
  function castPowers(wise) {
    const foes = game.enemies;
    if (foes.length < 4) return;
    const tough = foes.filter((e) => e.def.boss || e.maxHp >= 12 * e.hpScale).length;
    for (const id of Object.keys(POWERS)) {
      if (!game.powerReady(id)) continue;
      if (wise && id === 'foudre' && tough < 2 && !foes.some((e) => e.def.boss)) continue;
      if (wise && id === 'fleches' && foes.length < 8) continue;
      if (wise && id === 'boulets' && foes.length < 5) continue;
      if (!wise && Math.random() < 0.5) continue;
      game.usePower(id);
    }
  }

  // Sorts du héros : lancés dès qu'ils sont prêts (le héros refuse de lui-même s'il n'a
  // personne à portée). Le débutant y pense moins souvent.
  function castSpells(wise) {
    if (game.state.phase !== 'wave' || game.hero.fallen) return;
    game.heroSpells().forEach(({ skill, unlocked, wait }, index) => {
      if (!unlocked || wait > 0) return;
      if (!wise && Math.random() < 0.6) return;
      // Le rempart du chevalier se garde pour les mauvais moments.
      if (skill.id === 'rempart' && game.hero.hp > game.hero.maxHp * 0.5) return;
      game.castSpell(index, true);
    });
  }

  // hero : héros joué. heroPost(hero) : où le joueur l'envoie (null = il le laisse devant le
  // château).
  function playOnce({ buy, heroPost, wise }, hero) {
    game.chooseHero(hero);
    game.reset();
    const post = heroPost(hero);
    if (post !== null) game.sendHero(post);
    for (let guard = 0; guard < 3000 && (game.state.phase === 'build' || game.state.phase === 'wave'); guard++) {
      if (game.state.phase === 'build') {
        buy();
        game.startWave();
      }
      game.step(1);
      castPowers(wise);
      castSpells(wise);
    }
    return { won: game.state.phase === 'won', hp: game.state.castleHp, wave: game.state.wave + 1 };
  }

  const between = (low, high) => low + Math.random() * (high - low);
  const PLAYERS = {
    'débutant, pose au hasard le long du chemin': () => ({ buy: buyer(() => shuffled(nearPath), 0.5), heroPost: () => (Math.random() < 0.5 ? null : between(2, 18)), wise: false }),
    'appliqué, choisit de bonnes cases': () => ({ buy: buyer(() => shuffled(goodCells), 0.5), heroPost: () => between(6, 14), wise: true }),
    // L'expert poste le chevalier au cœur de ses tours, et les tireurs un peu en retrait.
    'expert, connaît les meilleures cases': () => ({ buy: buyer(() => best, 0.5), heroPost: (hero) => (hero === 'chevalier' ? 12 : 13.5), wise: true }),
    'débutant qui n’améliore jamais': () => ({ buy: buyer(() => shuffled(nearPath), 0), heroPost: () => null, wise: false }),
  };
  const heroIds = Object.keys(HEROES);

  // Joue `games` parties avec un type de joueur et résume le résultat. hero : le héros joué
  // (par défaut, un héros au hasard à chaque partie).
  function series(player, games = 30, hero = null) {
    const results = Array.from({ length: games }, () => playOnce(PLAYERS[player](), hero ?? heroIds[Math.floor(Math.random() * heroIds.length)]));
    const wins = results.filter((r) => r.won);
    const losses = results.filter((r) => !r.won);
    const average = (list, pick) => (list.length ? +(list.reduce((sum, r) => sum + pick(r), 0) / list.length).toFixed(1) : null);
    game.reset();
    return {
      joueur: player,
      heros: hero ?? 'au hasard',
      victoires: `${wins.length}/${games}`,
      vieRestanteSiVictoire: average(wins, (r) => r.hp),
      // nombre de défaites à chaque vague, par exemple { 7: 3, 9: 1 }
      defaitesParVague: losses.reduce((count, r) => ({ ...count, [r.wave]: (count[r.wave] ?? 0) + 1 }), {}),
    };
  }

  window.__sim = {
    // Les réglages en cours : on peut les modifier ici pour essayer une valeur sans recharger
    // la page, par exemple  __sim.config.ENEMIES.mage.hp = 10  puis  __sim.report()
    config: { TOWERS, ENEMIES, WAVES, HEROES, POWERS },
    players: Object.keys(PLAYERS),
    series,
    report: (games = 30) => Object.keys(PLAYERS).map((player) => series(player, games)),
  };
}
